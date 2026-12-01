/**
 * Histórico de ventas por meses (carga incremental).
 *
 * Los meses cerrados se guardan una vez en Firestore (un documento por mes, con
 * las filas comprimidas). En el día a día solo se exporta desde el día 1 del mes
 * anterior y la app junta lo guardado con lo nuevo. Ver docs/ANALISIS_Y_PLAN_MIGRACION.md §8.
 */
import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate'
import {
  ColumnMappingError, detectZonaColumn, REP_COMISION_ALIASES, FECHA_ALIASES, findColumn, headerMap, MARGIN_COLUMN_ALIASES, REQUIRED_VENTAS_COLUMNS,
  resolveColumns, type RawRow,
} from './columns'
import { toNumber0 } from './num'
import { parseDate, periodLabel, type Period } from './periods'

/** Cabeceras con las que se guardan las ventas (las que `buildDatasets` reconoce sin ayuda). */
export const CANON = {
  articulo: 'Artículo', marca: 'Clave 1', descripcion: 'Descripción Artículo', precioCoste: 'Precio Coste',
  nombreCliente: 'Nombre Cliente', cliente: 'Cliente', anio: 'Año Factura', mes: 'Mes Factura',
  importe: 'Importe Neto', unidades: 'Unidades Venta', margen: MARGIN_COLUMN_ALIASES[0],
  zona: 'Representante del cliente', fecha: 'Fecha Factura', repComision: REP_COMISION_ALIASES[0],
} as const

const LOGICAL_TO_CANON: Record<string, string> = {
  'Artículo': CANON.articulo, 'Clave 1': CANON.marca, 'Descripción Artículo': CANON.descripcion,
  'Precio Coste': CANON.precioCoste, 'Nombre Cliente': CANON.nombreCliente, 'Cliente': CANON.cliente,
  'Año Factura': CANON.anio, 'Mes Factura': CANON.mes, 'Importe Neto': CANON.importe,
  'Unidades Venta': CANON.unidades, 'Margen': CANON.margen,
}


/** Formato de los datos guardados. Subir la versión si cambia `CANON` o la codificación. */
export const HISTORY_VERSION = 1
/** Meses que se conservan en el histórico (12 para el forecast + 24 para comparar con el año anterior). */
export const RETENTION_MONTHS = 36

/** Ventas de un fichero con las cabeceras estándar (`CANON`). Lanza `ColumnMappingError`. */
export function canonicalizeVentas(
  rows: RawRow[], overrides: Record<string, string> = {}, extraMarginAliases: string[] = [],
): RawRow[] {
  const hm = headerMap(rows)
  const req = { ...REQUIRED_VENTAS_COLUMNS, Margen: [...extraMarginAliases, ...MARGIN_COLUMN_ALIASES] }
  const { resolved, issue } = resolveColumns('Ventas', hm.headers, req, overrides)
  if (issue) throw new ColumnMappingError([issue])
  const pairs = Object.entries(resolved).map(([logical, col]) => [LOGICAL_TO_CANON[logical], hm.original(col)] as const)
  const zona = detectZonaColumn(hm.headers)
  if (zona) pairs.push([CANON.zona, hm.original(zona)])
  const fecha = findColumn(hm.headers, FECHA_ALIASES)
  if (fecha) pairs.push([CANON.fecha, hm.original(fecha)])
  const rep = findColumn(hm.headers, REP_COMISION_ALIASES)
  if (rep) pairs.push([CANON.repComision, hm.original(rep)])
  return rows.map((r) => {
    const o: RawRow = {}
    for (const [canon, orig] of pairs) o[canon] = r[orig] ?? null
    return o
  })
}

export const mesDe = (r: RawRow): string => {
  const y = Math.trunc(toNumber0(r[CANON.anio]))
  const m = Math.trunc(toNumber0(r[CANON.mes]))
  return `${y}-${String(m).padStart(2, '0')}`
}

export function splitByMonth(rows: RawRow[]): Map<string, RawRow[]> {
  const out = new Map<string, RawRow[]>()
  for (const r of rows) {
    const k = mesDe(r)
    let list = out.get(k)
    if (!list) out.set(k, (list = []))
    list.push(r)
  }
  return new Map([...out.entries()].sort(([a], [b]) => (a < b ? -1 : 1)))
}

/** Hash rápido (cyrb53) para detectar si un mes ha cambiado. */
export function hash53(s: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

const toBase64 = (bytes: Uint8Array): string => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
const fromBase64 = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))

/** Resumen de un mes guardado (también es la entrada del índice). */
export interface MonthSummary {
  mes: string
  filas: number
  importe: number
  unidades: number
  /** Primer y último día con factura, si el fichero trae fecha; null si no. */
  minDia: number | null
  maxDia: number | null
  hash: string
  version: number
}

export interface EncodedMonth extends MonthSummary {
  /** Filas en columnas, JSON → gzip → base64. */
  datos: string
}

export function summarize(mes: string, rows: RawRow[]): Omit<MonthSummary, 'hash' | 'version'> {
  let importe = 0
  let unidades = 0
  let minDia: number | null = null
  let maxDia: number | null = null
  for (const r of rows) {
    importe += toNumber0(r[CANON.importe])
    unidades += toNumber0(r[CANON.unidades])
    const d = parseDate(r[CANON.fecha])
    if (d) {
      const day = d.getDate()
      minDia = minDia === null ? day : Math.min(minDia, day)
      maxDia = maxDia === null ? day : Math.max(maxDia, day)
    }
  }
  return { mes, filas: rows.length, importe: Math.round(importe * 100) / 100, unidades, minDia, maxDia }
}

export function encodeMonth(mes: string, rows: RawRow[]): EncodedMonth {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))].sort()
  const data = cols.map((c) => rows.map((r) => r[c] ?? null))
  const json = JSON.stringify({ cols, data })
  const datos = toBase64(gzipSync(strToU8(json), { level: 9 }))
  return { ...summarize(mes, rows), hash: hash53(json), version: HISTORY_VERSION, datos }
}

export function decodeMonth(datos: string): RawRow[] {
  const { cols, data } = JSON.parse(strFromU8(gunzipSync(fromBase64(datos)))) as { cols: string[]; data: unknown[][] }
  const n = data[0]?.length ?? 0
  const rows: RawRow[] = new Array(n)
  for (let i = 0; i < n; i++) {
    const o: RawRow = {}
    for (let j = 0; j < cols.length; j++) o[cols[j]] = data[j][i]
    rows[i] = o
  }
  return rows
}

export type Accion = 'nuevo' | 'reemplazar' | 'igual' | 'conflicto' | 'parcial'

export interface PlanItem {
  mes: string
  accion: Accion
  /** true si se aplica sin preguntar. */
  automatico: boolean
  antes: MonthSummary | null
  despues: MonthSummary
  motivo: string
}

/**
 * Decide qué hacer con cada mes del fichero subido:
 * - nuevo: no estaba guardado → se guarda.
 * - igual: mismo contenido → no se toca.
 * - reemplazar: mes en curso o anterior → se sustituye sin preguntar (facturas y abonos tardíos).
 * - parcial: el fichero empieza más tarde que lo guardado (p. ej. exportado desde el día 15) → pide confirmar.
 * - conflicto: un mes antiguo ha cambiado → pide confirmar y muestra la diferencia.
 */
export function planUpload(index: Record<string, MonthSummary>, months: MonthSummary[], todayP: Period): PlanItem[] {
  const autoDesde = periodLabel(todayP - 1)
  return months.map((m): PlanItem => {
    const antes = index[m.mes] ?? null
    if (!antes) return { mes: m.mes, accion: 'nuevo', automatico: true, antes, despues: m, motivo: 'Mes nuevo en el histórico' }
    if (antes.hash === m.hash && antes.version === m.version) {
      return { mes: m.mes, accion: 'igual', automatico: true, antes, despues: m, motivo: 'Sin cambios' }
    }
    if (antes.minDia !== null && m.minDia !== null && m.minDia > antes.minDia) {
      return {
        mes: m.mes, accion: 'parcial', automatico: false, antes, despues: m,
        motivo: `El fichero empieza el día ${m.minDia} y lo guardado el día ${antes.minDia}: parece un mes incompleto`,
      }
    }
    if (m.mes >= autoDesde) {
      return { mes: m.mes, accion: 'reemplazar', automatico: true, antes, despues: m, motivo: 'Mes en curso o anterior: se actualiza' }
    }
    const mismasCifras = antes.filas === m.filas && antes.importe === m.importe && antes.unidades === m.unidades
    return {
      mes: m.mes, accion: 'conflicto', automatico: false, antes, despues: m,
      motivo: mismasCifras
        ? 'Mismas filas, importe y unidades: cambian otras columnas (p. ej. el fichero trae «Representante Comisión»). Reemplazar para guardarlas'
        : 'Mes cerrado con cambios: revisar antes de reemplazar',
    }
  })
}

/** Junta el histórico con lo subido: los meses del fichero sustituyen a los guardados. */
export function mergeVentas(historico: Map<string, RawRow[]>, subido: Map<string, RawRow[]>): RawRow[] {
  const out: RawRow[] = []
  const meses = [...new Set([...historico.keys(), ...subido.keys()])].sort()
  for (const m of meses) out.push(...(subido.get(m) ?? historico.get(m) ?? []))
  return out
}

/** Meses guardados más antiguos que la retención. */
export function mesesCaducados(index: Record<string, MonthSummary>, todayP: Period, keep = RETENTION_MONTHS): string[] {
  const limite = periodLabel(todayP - keep)
  return Object.keys(index).filter((m) => m < limite).sort()
}
