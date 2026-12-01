/**
 * Reconocimiento de columnas por alias y conversión a filas tipadas.
 * Equivale a `_normalize_column_name`, `_column_key`, `REQUIRED_*_COLUMNS`
 * y `get_zona_column` de la referencia Python.
 */
import { toNumber, toNumber0 } from './num'
import { parseDate } from './periods'

/** Columnas de fecha de factura (opcional): da el día de cada venta para comparar "hasta el mismo día". */
export const FECHA_ALIASES = ['Fecha Factura', 'Fecha_Factura', 'Fecha Facturacion', 'Fecha Facturación', 'Fecha',
  'Date', 'Fecha Albarán', 'Fecha Albaran']

export type RawRow = Record<string, unknown>

export const MARGIN_COLUMN_ALIASES = [
  'CR3: % Margen s/Venta + Transport',
  'CR3: %Margen s/Venta + Transport',
  'CR3: %Margen s/Venta + Transporte',
  'CR5: % Margen s/Venta + Marketing',
  'CR3:% Margen s/Venta + Transport',
  'CR2: %Margen s/Venta sin Transporte Athena',
  'CR2: % Margen s/Venta sin Transporte Athena',
] as const

export const REQUIRED_VENTAS_COLUMNS: Record<string, readonly string[]> = {
  'Artículo': ['Artículo', 'Articulo'],
  'Clave 1': ['Clave 1'],
  'Descripción Artículo': ['Descripción Artículo', 'Descripcion Articulo'],
  'Precio Coste': ['Precio Coste'],
  'Nombre Cliente': ['Nombre Cliente', 'Nombre_Cliente'],
  'Cliente': ['Cliente'],
  'Año Factura': ['Año Factura', 'Ano Factura', 'Año_Factura'],
  'Mes Factura': ['Mes Factura', 'Mes_Factura'],
  'Importe Neto': ['Importe Neto', 'Importe_Neto'],
  'Unidades Venta': ['Unidades Venta', 'Unidades_Venta'],
  'Margen': MARGIN_COLUMN_ALIASES,
}

export const REQUIRED_STOCK_COLUMNS: Record<string, readonly string[]> = {
  'Artículo': ['Artículo', 'Articulo'],
  'Situación': ['Situación', 'Situacion'],
  'Stock': ['Stock'],
  'Cartera': ['Cartera'],
  'Reservas': ['Reservas'],
  'Pendiente Recibir Compra': ['Pendiente Recibir Compra'],
  'Pendiente Entrar Fabricación': ['Pendiente Entrar Fabricación', 'Pendiente Entrar Fabricacion'],
  'En Tránsito': ['En Tránsito', 'En Transito'],
}

/** Columna opcional del representante que cobra la comisión (distinto del representante del cliente, que es la zona). */
export const REP_COMISION_ALIASES = ['Representante Comisión', 'Representante Comision', 'Representante_Comision',
  'Representante de Comisión', 'Representante de Comision']

const ZONA_ALIASES = [
  'representante del cliente', 'representantedelcliente', 'representante cliente', 'representante',
  'zona', 'zona cliente', 'zona_cliente', 'zona del cliente', 'comercial', 'vendedor', 'delegado',
  'delegacion', 'agente',
]

/** Espacios y saltos de línea colapsados a un espacio (`_normalize_column_name`). */
export const normalizeColumnName = (name: unknown): string => String(name).trim().replace(/\s+/g, ' ')

const stripAccents = (s: string): string => s.normalize('NFKD').replace(/\p{M}/gu, '')

/** Clave de comparación: normalizada, sin mayúsculas ni acentos (`_column_key`). */
export const columnKey = (name: unknown): string => stripAccents(normalizeColumnName(name).toLowerCase())

export function findColumn(headers: readonly string[], aliases: readonly string[]): string | null {
  const byKey = new Map<string, string>()
  // Como el dict de Python: si dos columnas comparten clave, gana la última.
  for (const h of headers) byKey.set(columnKey(h), h)
  for (const a of aliases) {
    const found = byKey.get(columnKey(a))
    if (found) return found
  }
  return null
}

export interface ColumnIssue {
  input: string
  resolved: Record<string, string>
  missing: string[]
  available: string[]
}

export class ColumnMappingError extends Error {
  readonly issues: ColumnIssue[]
  constructor(issues: ColumnIssue[]) {
    super(`Columnas sin resolver en: ${issues.map((i) => i.input).join(', ')}`)
    this.issues = issues
  }
}

/** Resuelve nombre lógico → columna real. `overrides` (elegidos por el usuario) tienen prioridad. */
export function resolveColumns(
  input: string,
  headers: readonly string[],
  required: Record<string, readonly string[]>,
  overrides: Record<string, string> = {},
): { resolved: Record<string, string>; issue: ColumnIssue | null } {
  const resolved: Record<string, string> = {}
  const missing: string[] = []
  for (const [logical, aliases] of Object.entries(required)) {
    const o = overrides[logical]
    if (o && headers.includes(o)) {
      resolved[logical] = o
      continue
    }
    const found = findColumn(headers, o ? [o, ...aliases] : aliases)
    if (found) resolved[logical] = found
    else missing.push(logical)
  }
  return {
    resolved,
    issue: missing.length ? { input, resolved, missing, available: [...headers] } : null,
  }
}

/** Columna de zona/representante (`get_zona_column`). */
export function detectZonaColumn(headers: readonly string[]): string | null {
  const map = new Map<string, string>()
  for (const col of headers) {
    const norm = stripAccents(String(col).replace(/[\s_]+/g, ' ').trim().toLowerCase())
    map.set(norm, col)
    map.set(norm.replace(/\s+/g, ''), col)
  }
  for (const alias of ZONA_ALIASES) {
    const a = stripAccents(alias)
    const spaced = a.replace(/[\s_]+/g, ' ').trim()
    if (map.has(spaced)) return map.get(spaced)!
    const noSpace = a.replace(/\s+/g, '')
    if (map.has(noSpace)) return map.get(noSpace)!
  }
  return null
}

// ---------------------------------------------------------------------------
// Filas tipadas
// ---------------------------------------------------------------------------

export interface Venta {
  articulo: string
  marca: string | null
  descripcion: string | null
  precioCoste: number
  nombreCliente: string | null
  cliente: string
  anio: number
  mes: number
  importe: number
  unidades: number
  /** Margen tal como viene en el fichero (puede ser NaN). */
  margenRaw: number
  /** Valor crudo de la columna de zona, o null si no hay columna o celda vacía. */
  zona: unknown
  /** «Representante Comisión», o null si no hay columna o celda vacía. */
  repComision: string | null
  /** Día del mes de la factura, si el fichero trae fecha; null si no. */
  dia: number | null
}

export interface StockRow {
  articulo: string
  situacion: string | null
  stock: number
  cartera: number
  reservas: number
  pendCompra: number
  pendFabricacion: number
  transito: number
  /** `Total Pendiente Recibir` si el fichero trae esa columna. */
  totalPendiente: number | null
  /** Descripción del artículo en el fichero de stock, si la trae. */
  descripcion: string | null
}

export interface Recepcion {
  articulo: string
  fecha: unknown
}

export interface InventarioRow {
  articulo: string | null
  unidades: number
  importe: number
  marca: string | null
  descripcion: string | null
}

const isBlank = (v: unknown): boolean =>
  v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v)) || (typeof v === 'string' && v === '')

export const idOf = (v: unknown): string | null => {
  if (isBlank(v)) return null
  if (typeof v === 'number' && Number.isInteger(v)) return String(v)
  return String(v)
}

const textOf = (v: unknown): string | null => (isBlank(v) ? null : String(v))

export interface Datasets {
  ventas: Venta[]
  stock: StockRow[]
  hasTotalPendiente: boolean
  recepciones: Recepcion[] | null
  inventario: InventarioRow[] | null
}

export interface RawDatasets {
  ventas: RawRow[]
  stock: RawRow[]
  recepciones?: RawRow[] | null
  inventario?: RawRow[] | null
}

export type ColumnOverrides = Partial<Record<'Ventas' | 'Stock', Record<string, string>>>

/** Normaliza cabeceras de todas las filas (colapsa espacios/saltos de línea). */
/**
 * Cabeceras normalizadas de un fichero y su nombre original. Se calcula una vez
 * por fichero (no por fila): con >100.000 filas, copiar cada fila cuesta ~1 s.
 */
export function headerMap(rows: RawRow[]): { headers: string[]; original: (normalized: string) => string } {
  const map = new Map<string, string>()
  for (const k of rows.length ? Object.keys(rows[0]) : []) map.set(normalizeColumnName(k), k)
  return { headers: [...map.keys()], original: (n) => map.get(n) ?? n }
}

export function normalizeHeaders(rows: RawRow[]): RawRow[] {
  return rows.map((r) => {
    const o: RawRow = {}
    for (const [k, v] of Object.entries(r)) o[normalizeColumnName(k)] = v
    return o
  })
}

/**
 * Convierte los ficheros crudos en filas tipadas. Lanza `ColumnMappingError`
 * con todos los problemas a la vez si faltan columnas obligatorias.
 */
export function buildDatasets(raw: RawDatasets, overrides: ColumnOverrides = {}, extraMarginAliases: string[] = []): Datasets {
  const ventasRaw = raw.ventas
  const stockRaw = raw.stock
  const vh = headerMap(ventasRaw)
  const sh = headerMap(stockRaw)
  const vHeaders = vh.headers
  const sHeaders = sh.headers
  const ventasReq = { ...REQUIRED_VENTAS_COLUMNS, Margen: [...extraMarginAliases, ...MARGIN_COLUMN_ALIASES] }
  const v = resolveColumns('Ventas', vHeaders, ventasReq, overrides.Ventas)
  const s = resolveColumns('Stock', sHeaders, REQUIRED_STOCK_COLUMNS, overrides.Stock)
  const issues = [v.issue, s.issue].filter((i): i is ColumnIssue => i !== null)
  if (issues.length) throw new ColumnMappingError(issues)
  // Nombres normalizados → claves originales de las filas.
  const vc = Object.fromEntries(Object.entries(v.resolved).map(([k, c]) => [k, vh.original(c)]))
  const sc = Object.fromEntries(Object.entries(s.resolved).map(([k, c]) => [k, sh.original(c)]))
  const zonaNorm = detectZonaColumn(vHeaders)
  const zonaCol = zonaNorm ? vh.original(zonaNorm) : null
  const fechaNorm = findColumn(vHeaders, FECHA_ALIASES)
  const fechaCol = fechaNorm ? vh.original(fechaNorm) : null
  const repNorm = findColumn(vHeaders, REP_COMISION_ALIASES)
  const repCol = repNorm ? vh.original(repNorm) : null

  const ventas: Venta[] = []
  for (const r of ventasRaw) {
    const articulo = idOf(r[vc['Artículo']])
    if (articulo === null) continue
    ventas.push({
      articulo,
      marca: textOf(r[vc['Clave 1']]),
      descripcion: textOf(r[vc['Descripción Artículo']]),
      precioCoste: toNumber0(r[vc['Precio Coste']]),
      nombreCliente: textOf(r[vc['Nombre Cliente']]),
      cliente: idOf(r[vc['Cliente']]) ?? '',
      anio: Math.trunc(toNumber(r[vc['Año Factura']])),
      mes: Math.trunc(toNumber(r[vc['Mes Factura']])),
      importe: toNumber0(r[vc['Importe Neto']]),
      unidades: toNumber0(r[vc['Unidades Venta']]),
      margenRaw: toNumber(r[vc['Margen']]),
      zona: zonaCol ? (isBlank(r[zonaCol]) ? null : r[zonaCol]) : null,
      repComision: repCol ? textOf(r[repCol]) : null,
      dia: fechaCol ? diaDe(r[fechaCol], r[vc['Año Factura']], r[vc['Mes Factura']]) : null,
    })
  }

  const totalNorm = sHeaders.find((h) => h.toLowerCase() === 'total pendiente recibir') ?? null
  const totalCol = totalNorm ? sh.original(totalNorm) : null
  const descNorm = findColumn(sHeaders, ['Descripción', 'Descripcion', 'Descripción Artículo', 'Descripcion Articulo'])
  const descCol = descNorm ? sh.original(descNorm) : null
  const stock: StockRow[] = []
  for (const r of stockRaw) {
    const articulo = idOf(r[sc['Artículo']])
    if (articulo === null) continue
    stock.push({
      articulo,
      situacion: textOf(r[sc['Situación']]),
      stock: toNumber0(r[sc['Stock']]),
      cartera: toNumber0(r[sc['Cartera']]),
      reservas: toNumber0(r[sc['Reservas']]),
      pendCompra: toNumber0(r[sc['Pendiente Recibir Compra']]),
      pendFabricacion: toNumber0(r[sc['Pendiente Entrar Fabricación']]),
      transito: toNumber0(r[sc['En Tránsito']]),
      totalPendiente: totalCol ? toNumber0(r[totalCol]) : null,
      descripcion: descCol ? textOf(r[descCol]) : null,
    })
  }

  let recepciones: Recepcion[] | null = null
  if (raw.recepciones?.length) {
    const rr = raw.recepciones
    const rh = headerMap(rr)
    if (rh.headers.includes('Fecha Recepción') && rh.headers.includes('Artículo')) {
      recepciones = []
      const ka = rh.original('Artículo')
      const kf = rh.original('Fecha Recepción')
      for (const r of rr) {
        const articulo = idOf(r[ka])
        if (articulo !== null) recepciones.push({ articulo, fecha: r[kf] })
      }
    }
  }

  let inventario: InventarioRow[] | null = null
  if (raw.inventario?.length) {
    const ir = raw.inventario
    const ih = headerMap(ir)
    const find = (aliases: string[]) => {
      const c = findColumn(ih.headers, aliases)
      return c ? ih.original(c) : null
    }
    const art = find(['Código Artículo', 'Codigo Articulo', 'Artículo', 'Articulo'])
    const units = find(['Unidades'])
    const amount = find(['Importe'])
    const brand = find(['Clave 1', 'Marca'])
    const desc = find(['Descripción Artículo', 'Descripcion Articulo', 'Descripción', 'Descripcion'])
    if (art && units && amount) {
      inventario = ir.map((r) => ({
        articulo: idOf(r[art]),
        unidades: toNumber0(r[units]),
        importe: toNumber0(r[amount]),
        marca: brand ? textOf(r[brand]) : null,
        descripcion: desc ? textOf(r[desc]) : null,
      }))
    }
  }

  return { ventas, stock, hasTotalPendiente: totalCol !== null, recepciones, inventario }
}

/** Día de la fecha si coincide con el año y mes de factura; null si no se puede leer. */
function diaDe(fecha: unknown, anio: unknown, mes: unknown): number | null {
  const d = parseDate(fecha)
  if (!d) return null
  return d.getFullYear() === Math.trunc(toNumber(anio)) && d.getMonth() + 1 === Math.trunc(toNumber(mes)) ? d.getDate() : null
}
