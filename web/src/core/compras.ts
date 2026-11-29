/**
 * Recomendación de compras por SKU. Port de `InventoryManager.calculate_compras`.
 */
import type { Datasets, StockRow, Venta } from './columns'
import {
  buildMotivo, calcularPedido, defaultForecastConfig, forecastSku, isDescatalogadoOObsoleto, PATRON_LABELS,
  blendReference, monthsSinceFirstSale, seasonalProfiles, type FuenteEstacional, type SeasonalMode,
  tendenciaLabel, type Forecast,
} from './forecast'
import { KahanAcc, median, pyFixed0 } from './num'
import { parseDate, period, periodOfDate, type Period } from './periods'

export type Alerta = '' | 'FALTANTE_DO' | 'LIQUIDACION' | 'REVISAR'

export interface CompraRow {
  sku: string
  marca: string | null
  /** Meses de compra aplicados a este SKU (global o de su marca). */
  mesesCompra: number
  descripcion: string | null
  estado: string
  stock: number
  cartera: number
  reservas: number
  pendienteServir: number
  pendienteRecibir: number
  disponibleTeorico: number
  stockUnidadesValor: number
  stockValor: number
  precioCompra: number
  margen: number
  precioVentaMedio: number
  mesesActivos: number
  mesesConVenta12M: number
  demanda12M: number
  demandaPrevista: number
  demandaMensual: number
  /** Índice estacional medio de los meses de compra (1 = sin ajuste). */
  factorEstacional: number
  /** De dónde sale el perfil estacional: '' si no se ha ajustado. */
  fuenteEstacional: FuenteEstacional | ''
  /** Índices estacionales aplicados por posición de los últimos 12 meses (null: sin temporada). */
  perfil: number[] | null
  /** Texto de la referencia aplicada ('' si no hay). */
  referencia: string
  tendenciaPct: number
  tendencia: string
  patron: string
  pedido: number
  necesidad: number
  /** null cuando no hay demanda prevista (pandas: NaN). */
  mesesStock: number | null
  valorPedido: number
  margenPedido: number
  /** Margen por unidad (precio de venta × margen %), para recalcular con el pedido editado. */
  margenUnitario: number
  alerta: Alerta
  motivo: string
  /** Unidades vendidas por año natural: [año-2, año-1, año actual]. */
  ventasAnio: [number, number, number]
  /** Serie mensual de unidades (últimos 12 meses cerrados) para gráficos. */
  serie12: number[]
  /** Meses desde su primera venta propia (incluido ese mes); 0 si nunca ha vendido. */
  mesesVendiendo: number
  /**
   * 'nuevo': empezó a venderse en los últimos 6 meses cerrados. 'sin-ventas': aún no ha
   * vendido pero tiene compras en camino. null en el resto.
   */
  nuevo: 'nuevo' | 'sin-ventas' | null
  /**
   * Descatalogados u obsoletos (LIQUIDACION), según lo vendido en 12 meses: 'sin-demanda' (nada),
   * 'lenta' (tardaría más de 12 meses en venderse) o 'con-salida' (12 o menos).
   * Activos: 'parado' si tienen stock, no han vendido en 12 meses, no se están comprando ni
   * tienen pedidos de clientes, y no son nuevos ni han entrado en los últimos 6 meses.
   */
  liquidacion: Liquidacion | null
  /** Meses que tardaría en venderse el stock a liquidar al ritmo de los últimos 12 meses (null si no vende). */
  mesesParaVender: number | null
  /** Unidades a liquidar: el mayor entre el stock y el disponible teórico. */
  unidadesLiquidar: number
  /** Valor de lo que hay que liquidar: a precio de compra o, si no lo hay, al coste del inventario valorado. */
  valorLiquidar: number
}

export interface ComprasResult {
  rows: CompraRow[]
  /** Último mes cerrado usado para la previsión. */
  cutoff: Period
  /** Filas de ventas con margen imposible excluidas de las medias. */
  invalidMarginRows: number
  horizonMonths: number
  year: number
  /** Periodo que cubre el pedido (meses de compra por defecto), en fechas ISO. */
  cobertura: { desde: string; hasta: string }
}

/** Margen a fracción; escala decidida por la mediana; fuera de ±100% → NaN. */
export function normalizeMargin(values: number[]): { values: number[]; invalid: number } {
  const nonzero = values.filter((m) => !Number.isNaN(m) && m !== 0).map(Math.abs)
  const percent = nonzero.length > 0 && median(nonzero) > 1
  let invalid = 0
  const out = values.map((m) => {
    const f = percent ? m / 100 : m
    if (Math.abs(f) > 1) {
      invalid++
      return NaN
    }
    return f
  })
  return { values: out, invalid }
}

interface AggStock {
  stock: number
  cartera: number
  reservas: number
  pendCompra: number
  pendFabricacion: number
  transito: number
  totalPendiente: number
  situacion: string | null
}

/** Una fila por artículo sumando almacenes (`aggregate_stock`). */
export function aggregateStock(rows: StockRow[]): Map<string, AggStock> {
  const m = new Map<string, AggStock>()
  for (const r of rows) {
    let a = m.get(r.articulo)
    if (!a) {
      a = { stock: 0, cartera: 0, reservas: 0, pendCompra: 0, pendFabricacion: 0, transito: 0, totalPendiente: 0, situacion: null }
      m.set(r.articulo, a)
    }
    a.stock += r.stock
    a.cartera += r.cartera
    a.reservas += r.reservas
    a.pendCompra += r.pendCompra
    a.pendFabricacion += r.pendFabricacion
    a.transito += r.transito
    a.totalPendiente += r.totalPendiente ?? 0
    if (a.situacion === null && r.situacion !== null && r.situacion.trim() !== '') a.situacion = r.situacion
  }
  return m
}

class Group {
  private m = new Map<string, KahanAcc>()
  add(k: string, v: number) {
    let a = this.m.get(k)
    if (!a) this.m.set(k, (a = new KahanAcc()))
    a.add(v)
  }
  get(k: string): number | undefined {
    return this.m.get(k)?.sum
  }
}

/** Media ponderada por SKU; filas con valor NaN no pesan. NaN si el peso total es 0. */
function weighted<T extends Venta>(rows: T[], value: (v: T) => number, weight: (v: T) => number): Map<string, number> {
  const num = new Group()
  const den = new Group()
  const keys = new Set<string>()
  for (const r of rows) {
    const x = value(r)
    const w = Number.isNaN(x) ? 0 : weight(r)
    keys.add(r.articulo)
    if (!Number.isNaN(x)) num.add(r.articulo, x * w)
    else num.add(r.articulo, 0)
    den.add(r.articulo, w)
  }
  const out = new Map<string, number>()
  for (const k of keys) {
    const d = den.get(k) ?? 0
    out.set(k, d === 0 ? NaN : (num.get(k) ?? 0) / d)
  }
  return out
}

/** Media simple por SKU ignorando NaN (pandas `groupby().mean()`). */
function meanBy<T extends Venta>(rows: T[], value: (v: T) => number): Map<string, number> {
  const s = new Group()
  const n = new Map<string, number>()
  const keys = new Set<string>()
  for (const r of rows) {
    keys.add(r.articulo)
    const x = value(r)
    if (Number.isNaN(x)) continue
    s.add(r.articulo, x)
    n.set(r.articulo, (n.get(r.articulo) ?? 0) + 1)
  }
  const out = new Map<string, number>()
  for (const k of keys) out.set(k, n.get(k) ? (s.get(k) ?? 0) / n.get(k)! : NaN)
  return out
}

const fillNaN = (v: number | undefined, fallback: number): number =>
  v === undefined || Number.isNaN(v) ? fallback : v

export interface ComprasOptions {
  /** Meses de compra por defecto (plazo de entrega + periodo de revisión). */
  horizonMonths: number
  today: Date
  /** Meses de compra específicos por marca; las demás usan `horizonMonths`. */
  horizonByMarca?: Record<string, number>
  /** Ajustar la previsión por temporada (por defecto, sí). */
  seasonal?: boolean
  /** Prever solo lo que queda del mes en curso (por defecto, sí). */
  prorratearMesEnCurso?: boolean
  /** Modo de temporada por artículo (por defecto 'Auto'). */
  modosTemporada?: Record<string, SeasonalMode>
  /** Artículo de referencia para artículos nuevos. */
  referencias?: Record<string, Referencia>
}

export interface Referencia {
  /** 'sustituye': hereda el historial; 'parecido': usa su previsión × factor hasta tener 6 meses propios. */
  tipo: 'sustituye' | 'parecido'
  ref: string
  factor?: number
}

/**
 * 'sin-demanda', 'lenta' y 'con-salida': descatalogado u obsoleto con stock, según su salida.
 * 'parado': artículo activo con stock y sin ventas en 12 meses (no cambia la alerta del cálculo).
 */
export type Liquidacion = 'sin-demanda' | 'lenta' | 'con-salida' | 'parado'
/** Por encima de estos meses para vender el stock, la liquidación se considera lenta. */
export const MESES_LIQUIDACION_LENTA = 12

/** Clasifica un artículo a liquidar según cuánto tardaría en venderse su stock. */
export function clasificarLiquidacion(unidades: number, vendido12M: number): { tipo: Liquidacion; meses: number | null } {
  if (vendido12M <= 0) return { tipo: 'sin-demanda', meses: null }
  const meses = unidades / (vendido12M / 12)
  return { tipo: meses > MESES_LIQUIDACION_LENTA ? 'lenta' : 'con-salida', meses }
}

/** Un artículo es nuevo si empezó a venderse en los últimos 6 meses cerrados. */
export const MESES_NUEVO = 6

export function calculateCompras(ds: Datasets, opts: ComprasOptions): ComprasResult {
  const H = opts.horizonMonths
  const todayP = periodOfDate(opts.today)
  const year = opts.today.getFullYear()
  const { values: margins, invalid } = normalizeMargin(ds.ventas.map((v) => v.margenRaw))
  const ventas = ds.ventas.map((v, i) => ({ ...v, margen: margins[i], p: period(v.anio, v.mes) }))
  const stockAgg = aggregateStock(ds.stock)

  // SKUs: unión ordenada de ventas y stock.
  const skus = [...new Set([...ventas.map((v) => v.articulo), ...stockAgg.keys()])].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0,
  )

  // Marca y descripción: primer valor no vacío en ventas.
  const marca = new Map<string, string>()
  const descripcion = new Map<string, string>()
  for (const v of ventas) {
    if (v.marca !== null && !marca.has(v.articulo)) marca.set(v.articulo, v.marca)
    if (v.descripcion !== null && !descripcion.has(v.articulo)) descripcion.set(v.articulo, v.descripcion)
  }
  // Artículos sin ventas: descripción del stock o, si no, del inventario valorado; marca del inventario.
  for (const s of ds.stock) {
    if (s.descripcion !== null && !descripcion.has(s.articulo)) descripcion.set(s.articulo, s.descripcion)
  }
  for (const r of ds.inventario ?? []) {
    if (r.articulo === null) continue
    if (r.descripcion !== null && !descripcion.has(r.articulo)) descripcion.set(r.articulo, r.descripcion)
    if (r.marca !== null && !marca.has(r.articulo)) marca.set(r.articulo, r.marca)
  }

  // Último mes cerrado y ventana de 12 meses.
  const maxP = ventas.reduce((m, v) => Math.max(m, v.p), -Infinity)
  const cutoff = Math.min(maxP, todayP - 1)
  const recent = ventas.filter((v) => v.p <= cutoff && v.p >= cutoff - 11)
  const base = recent.length ? recent : ventas

  const wCoste = weighted(base, (v) => v.precioCoste, (v) => v.unidades)
  const mCoste = meanBy(ventas, (v) => v.precioCoste)
  const wMargen = weighted(base, (v) => v.margen, (v) => v.importe)
  const mMargen = meanBy(ventas, (v) => v.margen)
  const revenue = new Group()
  const units = new Group()
  for (const v of base) {
    revenue.add(v.articulo, v.importe)
    units.add(v.articulo, v.unidades)
  }
  const demanda12 = new Group()
  for (const v of recent) demanda12.add(v.articulo, v.unidades)

  // Unidades por año natural.
  const ventasAnio = new Group()
  for (const v of ventas) ventasAnio.add(`${v.articulo}\u0000${v.anio}`, v.unidades)

  // Inventario valorado: unidades e importe por artículo.
  const invUnits = new Group()
  const invAmount = new Group()
  const useInventario = !!ds.inventario?.length
  if (ds.inventario) {
    for (const r of ds.inventario) {
      if (r.articulo === null) continue
      invUnits.add(r.articulo, r.unidades)
      invAmount.add(r.articulo, r.importe)
    }
  }

  // Matriz mensual de unidades (meses cerrados) desde el primer mes con ventas.
  const sales = ventas.filter((v) => v.p <= cutoff)
  const minP = sales.reduce((m, v) => Math.min(m, v.p), Infinity)
  const matrixLen = Number.isFinite(minP) ? cutoff - minP + 1 : 0
  const matrix = new Map<string, number[]>()
  for (const v of sales) {
    let row = matrix.get(v.articulo)
    if (!row) matrix.set(v.articulo, (row = new Array<number>(matrixLen).fill(0)))
    row[v.p - minP] += v.unidades
  }
  // Última recepción por artículo (para no proponer liquidar lo que acaba de entrar).
  const ultimaRecepcion = new Map<string, Period>()
  for (const r of ds.recepciones ?? []) {
    const d = parseDate(r.fecha)
    if (!d) continue
    const p = periodOfDate(d)
    if (p > (ultimaRecepcion.get(r.articulo) ?? -Infinity)) ultimaRecepcion.set(r.articulo, p)
  }

  if (ds.recepciones && matrix.size) {
    for (const r of ds.recepciones) {
      const d = parseDate(r.fecha)
      if (!d || periodOfDate(d) > cutoff || matrix.has(r.articulo)) continue
      matrix.set(r.articulo, new Array<number>(matrixLen).fill(0))
    }
  }

  const seasonal = opts.seasonal ?? true
  // Del mes en curso solo se prevé lo que queda: lo vendido ya está descontado del stock.
  const diasMes = new Date(opts.today.getFullYear(), opts.today.getMonth() + 1, 0).getDate()
  const cobertura = opts.prorratearMesEnCurso === false ? {} : {
    horizonOffset: Math.max(0, todayP - (cutoff + 1)),
    firstFraction: (diasMes - opts.today.getDate() + 1) / diasMes,
  }
  const cfgCache = new Map<number, ReturnType<typeof defaultForecastConfig>>()
  const cfgFor = (h: number) => {
    let c = cfgCache.get(h)
    if (!c) cfgCache.set(h, (c = { ...defaultForecastConfig(h, seasonal), ...cobertura }))
    return c
  }
  const refs = Object.entries(opts.referencias ?? {}).filter(([k, r]) => r.ref && r.ref !== k)
  const vacia = new Array<number>(matrixLen).fill(0)
  // "Sustituye a": el artículo nuevo hereda el historial del antiguo.
  const filas = new Map<string, number[]>()
  for (const [k, r] of refs) {
    const refRow = matrix.get(r.ref)
    if (r.tipo !== 'sustituye' || !refRow) continue
    const own = matrix.get(k) ?? vacia
    filas.set(k, own.map((v, i) => v + refRow[i]))
  }
  const serieOf = (sku: string): number[] => filas.get(sku) ?? matrix.get(sku) ?? []
  const perfiles = seasonalProfiles(matrix, (sku) => marca.get(sku) ?? null, cfgFor(H), opts.modosTemporada ?? {}, filas)
  const refBy = new Map(refs)
  const rows: CompraRow[] = skus.map((sku) => {
    const st = stockAgg.get(sku)
    const stock = st?.stock ?? 0
    const cartera = st?.cartera ?? 0
    const reservas = st?.reservas ?? 0
    const pendienteServir = cartera + reservas
    const pendienteRecibir = st
      ? ds.hasTotalPendiente ? st.totalPendiente : st.pendCompra + st.pendFabricacion + st.transito
      : 0
    const disponibleTeorico = stock + pendienteRecibir - pendienteServir
    const estado = st?.situacion ?? ''

    const precioCompra = fillNaN(fillNaN(wCoste.get(sku), mCoste.get(sku) ?? NaN), 0)
    const margen = fillNaN(fillNaN(wMargen.get(sku), mMargen.get(sku) ?? NaN), 0)
    const rev = revenue.get(sku)
    const un = units.get(sku)
    const precioVentaMedio = rev === undefined || !un ? 0 : fillNaN(rev / un, 0)

    const stockUnidadesValor = useInventario ? (invUnits.get(sku) ?? 0) : stock
    const stockValor = useInventario ? (invAmount.get(sku) ?? 0) : stock * precioCompra

    const marcaSku = marca.get(sku) ?? null
    const h = (marcaSku !== null ? opts.horizonByMarca?.[marcaSku] : undefined) ?? H
    const serie = serieOf(sku)
    // Se mide con sus ventas propias (no con el historial heredado de otro artículo).
    const mesesVendiendo = monthsSinceFirstSale(matrix.get(sku) ?? [])
    const perfil = perfiles.get(sku)
    let fc: Forecast = forecastSku(serie, cfgFor(h), perfil?.si ?? null)
    let referencia = ''
    const rf = refBy.get(sku)
    if (rf?.tipo === 'sustituye' && filas.has(sku)) {
      referencia = `sustituye a ${rf.ref}, se suma su historial`
    } else if (rf?.tipo === 'parecido' && matrix.has(rf.ref)) {
      const factor = rf.factor ?? 1
      const refFc = forecastSku(serieOf(rf.ref), cfgFor(h), perfiles.get(rf.ref)?.si ?? null)
      const [dem, peso] = blendReference(fc.demandaH, refFc.demandaH, factor, monthsSinceFirstSale(serie))
      if (peso > 0) {
        fc = { ...fc, demandaH: dem, patron: PATRON_LABELS.REFERENCIA }
        referencia = `parecido a ${rf.ref} al ${pyFixed0(factor * 100)} %, con un peso del ${pyFixed0(peso * 100)} %`
      }
    }
    const fuenteEstacional = perfil && fc.factorEstacional !== 1 ? perfil.fuente : ''
    const comprable = !isDescatalogadoOObsoleto(estado)
    const ped = calcularPedido(fc, stock, pendienteRecibir, cartera, reservas, comprable)
    const demandaMensual = fc.demandaH / h
    const mesesStock = demandaMensual > 0 ? Math.max(disponibleTeorico, 0) / demandaMensual : null

    const faltante = Math.max(0, -disponibleTeorico)
    const isRevisar =
      fc.patron === PATRON_LABELS.NUEVO || fc.patron === PATRON_LABELS.REACTIVADO || fc.patron === PATRON_LABELS.ESPORADICO ||
      fc.patron === PATRON_LABELS.REFERENCIA
    const alerta: Alerta = !comprable && faltante > 0
      ? 'FALTANTE_DO'
      : !comprable && (stock > 0 || disponibleTeorico > 0)
        ? 'LIQUIDACION'
        : comprable && isRevisar && (ped.pedido > 0 || faltante > 0)
          ? 'REVISAR'
          : ''
    const tendencia = tendenciaLabel(fc.tendenciaPct)
    const unidadesLiquidar = Math.max(stock, disponibleTeorico)
    const vendido12 = demanda12.get(sku) ?? 0
    const entroHacePoco = (ultimaRecepcion.get(sku) ?? -Infinity) > cutoff - MESES_NUEVO
    const parado = comprable && alerta === '' && stock > 0 && vendido12 <= 0 && pendienteRecibir <= 0 &&
      pendienteServir <= 0 && !entroHacePoco && !(mesesVendiendo >= 1 && mesesVendiendo <= MESES_NUEVO)
    const clase = alerta === 'LIQUIDACION' ? clasificarLiquidacion(unidadesLiquidar, vendido12)
      : parado ? { tipo: 'parado' as const, meses: null } : null
    const costeUnit = precioCompra > 0 ? precioCompra : stockUnidadesValor > 0 ? stockValor / stockUnidadesValor : 0
    const uLiq = alerta === 'LIQUIDACION' ? unidadesLiquidar : parado ? stock : 0
    const liquidar = { liquidacion: clase?.tipo ?? null, mesesParaVender: clase?.meses ?? null, unidadesLiquidar: uLiq, valorLiquidar: uLiq * costeUnit }

    // Margen del pedido: si no hay precio de venta, se deduce del coste y el margen.
    let pv = precioVentaMedio
    if (pv <= 0 && precioCompra > 0 && margen > 0 && margen < 1) pv = precioCompra / (1 - margen)

    return {
      sku,
      marca: marcaSku,
      mesesCompra: h,
      descripcion: descripcion.get(sku) ?? null,
      estado,
      stock,
      cartera,
      reservas,
      pendienteServir,
      pendienteRecibir,
      disponibleTeorico,
      stockUnidadesValor,
      stockValor,
      precioCompra,
      margen,
      precioVentaMedio,
      mesesActivos: fc.nMeses,
      mesesConVenta12M: fc.mesesConVenta,
      demanda12M: demanda12.get(sku) ?? 0,
      demandaPrevista: fc.demandaH,
      demandaMensual,
      factorEstacional: fc.factorEstacional,
      fuenteEstacional,
      perfil: fuenteEstacional && perfil ? perfil.si : null,
      referencia,
      tendenciaPct: fc.tendenciaPct,
      tendencia,
      patron: fc.patron,
      pedido: ped.pedido,
      necesidad: ped.necesidad,
      mesesStock,
      valorPedido: ped.pedido * precioCompra,
      margenPedido: ped.pedido * pv * margen,
      margenUnitario: pv * margen,
      alerta,
      motivo: buildMotivo({
        estado, disponible: disponibleTeorico, stock, patron: fc.patron, mesesActivos: fc.nMeses,
        pedido: ped.pedido, demandaH: fc.demandaH, pendienteServir, pendienteRecibir, mesesCompra: h, tendencia,
        factorEstacional: fc.factorEstacional, fuenteEstacional, referencia,
      }),
      ventasAnio: [
        ventasAnio.get(`${sku}\u0000${year - 2}`) ?? 0,
        ventasAnio.get(`${sku}\u0000${year - 1}`) ?? 0,
        ventasAnio.get(`${sku}\u0000${year}`) ?? 0,
      ],
      serie12: serie.slice(-12),
      mesesVendiendo,
      ...liquidar,
      nuevo: !comprable || matrixLen <= MESES_NUEVO ? null
        : mesesVendiendo >= 1 && mesesVendiendo <= MESES_NUEVO ? 'nuevo'
          // Sin ventas y con compras en camino: un lanzamiento. Con stock pero sin compras es stock parado, no nuevo.
          : mesesVendiendo === 0 && pendienteRecibir > 0 ? 'sin-ventas' : null,
    }
  })

  return { rows, cutoff, invalidMarginRows: invalid, horizonMonths: H, year, cobertura: coberturaDe(opts.today, H) }
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Desde hoy hasta hoy + H meses (los decimales de H se cuentan como fracción de 30 días). */
function coberturaDe(today: Date, H: number): { desde: string; hasta: string } {
  const full = Math.floor(H)
  const hasta = new Date(today.getFullYear(), today.getMonth() + full, today.getDate())
  hasta.setDate(hasta.getDate() + Math.round((H - full) * 30))
  return { desde: iso(today), hasta: iso(hasta) }
}
