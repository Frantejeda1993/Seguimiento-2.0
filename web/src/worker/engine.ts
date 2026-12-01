/**
 * Motor de la app: guarda los ficheros leídos y calcula los resultados.
 * Sin DOM: se ejecuta dentro del Web Worker (`engine.worker.ts`) y en tests.
 */
import {
  buildClientesTable, buildRepresentantesTable, buildZonasTable, cleanRep, cleanZona, MESES, skuDrivers, type ClienteRow,
  type RepresentanteRow, type SeguimientoResult, type SeguimientoRow, type SkuDriver, type ZonaRow,
} from '../core/clientes'
import { buildDashboard, type Dashboard } from '../core/dashboard'
import { buildDatasets, ColumnMappingError, type ColumnIssue, type ColumnOverrides, type Datasets, type RawRow, type Venta } from '../core/columns'
import { calculateCompras, type ComprasResult, type Referencia } from '../core/compras'
import type { SeasonalMode } from '../core/forecast'
import { parseCsv } from '../core/csv'
import { detectKind, type FileKind } from '../core/detect'
import { canonicalizeVentas, decodeMonth, encodeMonth, mergeVentas, splitByMonth, summarize, type EncodedMonth } from '../core/historico'
import { readXlsx } from '../core/xlsx'
import { writeXlsx, type XlsxColumn } from '../core/xlsxWrite'

export interface ParsedFile {
  name: string
  kind: FileKind | null
  sheet: string
  headers: string[]
  rowCount: number
  preview: RawRow[]
  ms: number
  error?: string
}

export interface ComputeRequest {
  assignment: Partial<Record<FileKind, string>>
  horizonMonths: number
  horizonByMarca: Record<string, number>
  /** Ajustar la previsión por temporada (por defecto, sí). */
  seasonal?: boolean
  modosTemporada?: Record<string, SeasonalMode>
  referencias?: Record<string, Referencia>
  /** Fecha de cálculo (ISO aaaa-mm-dd). */
  today: string
  overrides: ColumnOverrides
  extraMarginAliases: string[]
}

export interface ComputeResult {
  ok: true
  compras: ComprasResult
  clientes: SeguimientoResult<ClienteRow> | null
  zonas: SeguimientoResult<ZonaRow> | null
  /** Por «Representante Comisión»; null si las ventas no traen esa columna. */
  representantes: SeguimientoResult<RepresentanteRow> | null
  /** Dashboard sin filtro de marca (con filtro: `Engine.dashboard`). */
  dashboard: Dashboard
  marcas: string[]
  ms: number
  /** De dónde salen las ventas: meses del histórico y meses del fichero subido. */
  fuente: { historico: string[]; fichero: string[]; avisos: string[] }
}

export interface MappingProblem {
  ok: false
  issues: ColumnIssue[]
}

export interface ExportRequest {
  /** SKUs en el orden de la tabla. */
  skus: string[]
  /** Cantidad final editada por el usuario (si difiere de la propuesta). */
  pedidoFinal: Record<string, number>
  notas: Record<string, string>
  soloConPedido: boolean
  /** Añade las hojas de Clientes, Zonas y Representantes. */
  completo?: boolean
  /** Filtro de marca para las hojas de Clientes y Zonas (vacío = todas). */
  marcas?: string[]
}

export interface DriversRequest {
  tipo: 'cliente' | 'zona' | 'representante'
  ids: string[]
  /** Solo ventas de estas marcas (vacío = todas). */
  marcas?: string[]
}

export interface Vista {
  marcas: string[]
  dashboard: Dashboard
  clientes: SeguimientoResult<ClienteRow> | null
  zonas: SeguimientoResult<ZonaRow> | null
  representantes: SeguimientoResult<RepresentanteRow> | null
}

export interface Drivers {
  up: (SkuDriver & { descripcion: string | null })[]
  down: (SkuDriver & { descripcion: string | null })[]
}

const ID_COLS = ['Artículo', 'Código Artículo', 'Cliente', 'Codigo Articulo', 'Articulo']

export class Engine {
  private sheets = new Map<string, RawRow[]>()
  private datasetsKey = ''
  private datasets: Datasets | null = null
  private last: ComputeResult | null = null
  private lastToday = new Date()
  /** Histórico de la nube ya decodificado: mes → filas con cabeceras estándar. */
  private history = new Map<string, RawRow[]>()
  private historyVersion = 0
  private fuente: ComputeResult['fuente'] = { historico: [], fichero: [], avisos: [] }

  parse(files: { name: string; data: ArrayBuffer }[]): ParsedFile[] {
    return files.map(({ name, data }) => {
      const t = performance.now()
      try {
        let rows: RawRow[]
        let headers: string[]
        let sheet = ''
        if (/\.csv$/i.test(name)) {
          rows = parseCsv(new TextDecoder('utf-8').decode(data), { stringColumns: ID_COLS })
          headers = rows.length ? Object.keys(rows[0]) : []
          sheet = 'CSV'
        } else {
          const s = readXlsx(new Uint8Array(data))
          rows = s.rows
          headers = s.headers
          sheet = s.name
        }
        this.sheets.set(name, rows)
        this.datasetsKey = ''
        return {
          name, kind: detectKind(headers), sheet, headers, rowCount: rows.length,
          preview: rows.slice(0, 5), ms: Math.round(performance.now() - t),
        }
      } catch (e) {
        return {
          name, kind: null, sheet: '', headers: [], rowCount: 0, preview: [],
          ms: Math.round(performance.now() - t), error: e instanceof Error ? e.message : String(e),
        }
      }
    })
  }

  remove(name: string): void {
    this.sheets.delete(name)
    this.datasetsKey = ''
  }

  /** Recibe los meses descargados de Firestore. */
  setHistory(months: { mes: string; datos: string }[]): { meses: number; filas: number } {
    this.history = new Map(months.map((m) => [m.mes, decodeMonth(m.datos)]))
    this.historyVersion++
    this.datasetsKey = ''
    let filas = 0
    for (const rows of this.history.values()) filas += rows.length
    return { meses: this.history.size, filas }
  }

  /** Prepara el fichero de ventas para guardarlo en el histórico: un bloque comprimido por mes. */
  prepareHistory(ventasFile: string, overrides: ColumnOverrides, extraMarginAliases: string[]): EncodedMonth[] | MappingProblem {
    const rows = this.sheets.get(ventasFile)
    if (!rows) throw new Error('No se encuentra el fichero de ventas')
    try {
      const canon = canonicalizeVentas(rows, overrides.Ventas, extraMarginAliases)
      return [...splitByMonth(canon)].map(([mes, r]) => encodeMonth(mes, r))
    } catch (e) {
      if (e instanceof ColumnMappingError) return { ok: false, issues: e.issues }
      throw e
    }
  }

  compute(req: ComputeRequest): ComputeResult | MappingProblem {
    const t = performance.now()
    const get = (k: FileKind) => (req.assignment[k] ? this.sheets.get(req.assignment[k]!) ?? null : null)
    const ventasFile = get('ventas')
    const stock = get('stock')
    if (!stock) throw new Error('Falta el fichero de stock')
    if (!ventasFile && !this.history.size) throw new Error('Faltan las ventas: sube el fichero o carga el histórico')
    const key = JSON.stringify([req.assignment, req.overrides, req.extraMarginAliases, this.historyVersion])
    if (key !== this.datasetsKey || !this.datasets) {
      const extra = { recepciones: get('recepciones'), inventario: get('inventario') }
      try {
        // Ventas con cabeceras estándar: fichero subido (si hay) sobre el histórico.
        let subido = new Map<string, RawRow[]>()
        if (ventasFile) {
          try {
            subido = splitByMonth(canonicalizeVentas(ventasFile, req.overrides.Ventas, req.extraMarginAliases))
          } catch (e) {
            // Para mostrar a la vez los problemas de ventas y de stock.
            if (e instanceof ColumnMappingError) buildDatasets({ ventas: ventasFile, stock, ...extra }, req.overrides, req.extraMarginAliases)
            throw e
          }
        }
        // Un mes del fichero que empieza más tarde que el guardado (exportado desde el día 15, p. ej.)
        // está incompleto: para calcular se usa el del histórico y se avisa.
        const avisos: string[] = []
        for (const [mes, rows] of subido) {
          const guardado = this.history.get(mes)
          if (!guardado) continue
          const nuevo = summarize(mes, rows)
          const antes = summarize(mes, guardado)
          if (nuevo.minDia !== null && antes.minDia !== null && nuevo.minDia > antes.minDia) {
            subido.delete(mes)
            avisos.push(`${mes}: el fichero empieza el día ${nuevo.minDia} y el histórico el día ${antes.minDia}; se usa el histórico para ese mes.`)
          }
        }
        const ventas = mergeVentas(this.history, subido)
        this.fuente = {
          historico: [...this.history.keys()].filter((m) => !subido.has(m)).sort(),
          fichero: [...subido.keys()].sort(),
          avisos,
        }
        this.datasets = buildDatasets({ ventas, stock, ...extra }, { Stock: req.overrides.Stock })
      } catch (e) {
        if (e instanceof ColumnMappingError) return { ok: false, issues: e.issues }
        throw e
      }
      this.datasetsKey = key
    }
    const ds = this.datasets
    const today = new Date(`${req.today}T00:00:00`)
    const compras = calculateCompras(ds, {
      horizonMonths: req.horizonMonths, today, horizonByMarca: req.horizonByMarca, seasonal: req.seasonal ?? true,
      modosTemporada: req.modosTemporada, referencias: req.referencias,
    })
    const marcas = [...new Set(compras.rows.map((r) => r.marca).filter((m): m is string => m !== null))].sort()
    this.lastToday = today
    this.last = {
      ok: true, compras,
      dashboard: buildDashboard(ds.ventas, compras.rows, compras.cutoff),
      clientes: buildClientesTable(ds.ventas, today),
      zonas: buildZonasTable(ds.ventas, today),
      representantes: buildRepresentantesTable(ds.ventas, today),
      marcas,
      ms: Math.round(performance.now() - t),
      fuente: this.fuente,
    }
    return this.last
  }

  /** Dashboard filtrado por marcas (vacío = todas). */
  dashboard(marcas: string[]): Dashboard {
    if (!this.last || !this.datasets) throw new Error('Primero hay que calcular')
    return buildDashboard(this.datasets.ventas, this.last.compras.rows, this.last.compras.cutoff, marcas)
  }

  /** Ventas de esas marcas (todas si la lista está vacía). */
  private ventasDe(marcas: string[]) {
    const ventas = this.datasets?.ventas ?? []
    if (!marcas.length) return ventas
    const set = new Set(marcas)
    return ventas.filter((v) => v.marca !== null && set.has(v.marca))
  }

  /** Dashboard, clientes y zonas calculados solo con las ventas de esas marcas. */
  vista(marcas: string[]): Vista {
    if (!this.last || !this.datasets) throw new Error('Primero hay que calcular')
    if (!marcas.length) {
      const { dashboard, clientes, zonas, representantes } = this.last
      return { marcas, dashboard, clientes, zonas, representantes }
    }
    const ventas = this.ventasDe(marcas)
    return {
      marcas,
      dashboard: this.dashboard(marcas),
      clientes: buildClientesTable(ventas, this.lastToday),
      zonas: buildZonasTable(ventas, this.lastToday),
      representantes: buildRepresentantesTable(ventas, this.lastToday),
    }
  }

  /** Top 20 de los últimos 12 meses (por unidades y por importe) en Excel, con el filtro de marca. */
  exportTop(marcas: string[]): Uint8Array {
    const { top } = this.dashboard(marcas)
    const columns: XlsxColumn[] = [
      { header: 'Puesto', format: 'int' }, { header: 'SKU', width: 16 }, { header: 'Descripción', width: 44 },
      { header: 'Marca', width: 22 }, { header: 'Unidades', format: 'int' }, { header: 'Importe', format: 'eur' },
    ]
    const rows = (list: typeof top.unidades) => list.map((t, i) => [i + 1, t.sku, t.descripcion, t.marca, t.unidades, t.importe])
    return writeXlsx([
      { name: 'Top unidades', columns, rows: rows(top.unidades) },
      { name: 'Top importe', columns, rows: rows(top.importe) },
    ])
  }

  /** Artículos que más suben y bajan en el año de los clientes, zonas o representantes elegidos. */
  drivers(req: DriversRequest): Drivers {
    if (!this.last || !this.datasets) throw new Error('Primero hay que calcular')
    const ids = new Set(req.ids)
    const keyOf = (v: Venta) => (req.tipo === 'cliente' ? v.cliente : req.tipo === 'zona' ? cleanZona(v.zona) : cleanRep(v.repComision))
    const ventas = this.ventasDe(req.marcas ?? []).filter((v) => ids.has(keyOf(v)))
    const desc = new Map(this.last.compras.rows.map((r) => [r.sku, r.descripcion]))
    const { up, down } = skuDrivers(ventas, this.lastToday, 10)
    const conDesc = (d: SkuDriver) => ({ ...d, descripcion: desc.get(d.articulo) ?? null })
    return { up: up.map(conDesc), down: down.map(conDesc) }
  }

  exportPedido(req: ExportRequest): Uint8Array {
    if (!this.last) throw new Error('Primero hay que calcular')
    const { rows, year } = this.last.compras
    const bySku = new Map(rows.map((r) => [r.sku, r]))
    const columns: XlsxColumn[] = [
      { header: 'SKU', width: 16 }, { header: 'Marca', width: 14 }, { header: 'Descripción', width: 40 },
      { header: 'Estado', width: 14 }, { header: 'Alerta', width: 12 }, { header: 'Salida liquidación', width: 18 }, { header: 'Meses para vender', format: 'dec' }, { header: 'Nuevo', width: 12 },
      { header: 'Pedido propuesto', format: 'int' }, { header: 'Pedido final', format: 'int' }, { header: 'Nota', width: 30 },
      { header: 'Precio compra', format: 'eur' }, { header: 'Valor pedido final', format: 'eur' },
      { header: 'Margen pedido final', format: 'eur' },
      { header: 'Meses de compra', format: 'dec' }, { header: 'Demanda prevista', format: 'dec' },
      { header: 'Demanda mensual', format: 'dec' }, { header: 'Temporada', format: 'dec' },
      { header: 'Perfil temporada', width: 14 }, { header: 'Tendencia', width: 12 }, { header: 'Patrón demanda', width: 24 },
      { header: 'Stock', format: 'int' }, { header: 'Pendiente recibir', format: 'int' },
      { header: 'Pendiente servir', format: 'int' }, { header: 'Disponible teórico', format: 'int' },
      { header: 'Meses de stock', format: 'dec' }, { header: 'Demanda 12M', format: 'int' },
      { header: `Ventas ${year - 2}`, format: 'int' }, { header: `Ventas ${year - 1}`, format: 'int' },
      { header: `Ventas ${year}`, format: 'int' }, { header: 'Margen %', format: 'pct' }, { header: 'Motivo', width: 80 },
    ]
    const data: unknown[][] = []
    for (const sku of req.skus) {
      const r = bySku.get(sku)
      if (!r) continue
      const final = req.pedidoFinal[sku] ?? r.pedido
      if (req.soloConPedido && final <= 0) continue
      const margenFinal = final * r.margenUnitario
      data.push([
        r.sku, r.marca, r.descripcion, r.estado, r.alerta,
        r.liquidacion === 'sin-demanda' ? 'Sin demanda' : r.liquidacion === 'lenta' ? 'Lenta' : r.liquidacion === 'con-salida' ? 'Con salida'
          : r.liquidacion === 'parado' ? 'Activo sin ventas 12 meses' : '',
        r.mesesParaVender,
        r.nuevo === 'nuevo' ? `Sí (${r.mesesVendiendo} meses)` : r.nuevo === 'sin-ventas' ? 'Sin ventas aún' : '', r.pedido, final, req.notas[sku] ?? '',
        r.precioCompra, final * r.precioCompra, margenFinal,
        r.mesesCompra, r.demandaPrevista, r.demandaMensual, r.factorEstacional, r.fuenteEstacional, r.tendencia, r.patron,
        r.stock, r.pendienteRecibir, r.pendienteServir, r.disponibleTeorico, r.mesesStock, r.demanda12M,
        r.ventasAnio[0], r.ventasAnio[1], r.ventasAnio[2], r.margen, r.motivo,
      ])
    }
    const sheets = [{ name: 'Pedido', columns, rows: data }]
    if (req.completo) {
      const { clientes, zonas, representantes } = this.vista(req.marcas ?? [])
      if (clientes) sheets.push(seguimientoSheet('Clientes', clientes, [
        { header: 'Código', width: 12 }, { header: 'Cliente', width: 36 }, { header: 'Zona', width: 18 },
      ], (r) => [r.cod, r.cliente, r.zona]))
      if (zonas) sheets.push(seguimientoSheet('Zonas', zonas, [
        { header: 'Zona', width: 22 }, { header: 'Representantes', width: 36 }, { header: 'Clientes', format: 'int' },
        { header: 'Clientes activos', format: 'int' }, { header: 'Venta media por cliente', format: 'eur' },
      ], (r) => [r.zona, r.representantes.join(', '), r.clientesTotales, r.clientesActivos, r.ventaMediaCliente]))
      if (representantes) sheets.push(seguimientoSheet('Representantes', representantes, [
        { header: 'Representante', width: 26 }, { header: 'Zonas', width: 36 }, { header: 'Clientes', format: 'int' },
        { header: 'Clientes activos', format: 'int' }, { header: 'Venta media por cliente', format: 'eur' },
      ], (r) => [r.representante, r.zonas.join(', '), r.clientesTotales, r.clientesActivos, r.ventaMediaCliente]))
    }
    return writeXlsx(sheets)
  }
}

/** Hoja de seguimiento (clientes o zonas) con las mismas métricas que la pantalla. */
function seguimientoSheet<T extends SeguimientoRow>(
  name: string, res: SeguimientoResult<T>, idCols: XlsxColumn[], ids: (r: T) => unknown[],
): { name: string; columns: XlsxColumn[]; rows: unknown[][] } {
  const meses = MESES.slice(0, (res.end % 12) + 1)
  const pct = (v: number | null) => (v === null ? null : v / 100)
  const columns: XlsxColumn[] = [
    ...idCols,
    { header: 'Ranking', format: 'int' }, { header: 'ABC', width: 6 },
    { header: 'YTD', format: 'eur' }, { header: 'YTD año anterior', format: 'eur' }, { header: 'Var. YTD %', format: 'pct' },
    { header: 'Últimos 3 meses', format: 'eur' }, { header: 'Últ. 3 meses año ant.', format: 'eur' }, { header: 'Var. 3 meses %', format: 'pct' },
    { header: 'Tendencia', width: 16 }, { header: 'Cambio ranking', format: 'int' }, { header: 'Ticket medio', format: 'eur' },
    { header: 'Recurrencia %', format: 'pct' }, { header: 'Cuota %', format: 'pct' }, { header: 'Meses sin compra', format: 'int' },
    ...meses.map((m): XlsxColumn => ({ header: m, format: 'eur' })),
    { header: `Año ${res.anios[0]}`, format: 'eur' }, { header: `Año ${res.anios[1]}`, format: 'eur' },
  ]
  const rows = res.rows.map((r) => [
    ...ids(r), r.rankingYtd, r.abc, r.ytd, r.ytdPy, pct(r.varYtdPct), r.l3m, r.l3mPy, pct(r.varL3mPct),
    r.tendencia, r.cambioRanking, r.ticketMedio, r.recurrenciaPct / 100, r.cuotaPct / 100, r.mesesSinCompra,
    ...meses.map((m) => r.meses[m] ?? 0), r.anios[0], r.anios[1],
  ])
  return { name, columns, rows }
}
