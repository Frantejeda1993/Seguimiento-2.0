/**
 * Seguimiento de clientes y zonas. Port de `reference/clientes.py`
 * (build_clientes_table, build_zonas_table, client_sku_drivers, zona_sku_drivers).
 */
import type { Venta } from './columns'
import { KahanAcc, mean, polyfit1, roundHalfEven, stdSample } from './num'
import { period, periodMonth, periodOfDate, periodRange, periodYear, type Period } from './periods'

export const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'] as const

export type TendenciaCliente =
  'Inactivo' | 'Sin compra reciente' | 'Nuevo' | 'Creciente' | 'Decreciente' | 'Irregular' | 'Estable'

/** Métricas comunes a clientes y zonas. */
export interface SeguimientoRow {
  /** Importe por mes del año en curso hasta el último mes cerrado (clave: 'Ene', 'Feb'…). */
  meses: Record<string, number>
  mesEnCurso: number
  ytd: number
  ytdPy: number
  varYtdAbs: number
  /** % (×100). null si no es comparable (PY = 0 y YTD > 0). */
  varYtdPct: number | null
  l3m: number
  l3mPy: number
  varL3mPct: number | null
  pendPctMes: number
  r2: number
  mesesSinCompra: number | null
  tendencia: TendenciaCliente
  cuotaPct: number
  /** Importe de los dos años completos anteriores: [año-2, año-1]. */
  anios: [number, number]
  rankingYtd: number
  rankingPy: number
  cambioRanking: number
  ticketMedio: number
  recurrenciaPct: number
  abc: 'A' | 'B' | 'C'
}

export interface ClienteRow extends SeguimientoRow {
  cod: string
  cliente: string | null
  zona: string
}

/** Métricas de un grupo de clientes (zona o representante). */
export interface GrupoRow extends SeguimientoRow {
  clientesTotales: number
  clientesActivos: number
  ventaMediaCliente: number
}

export interface ZonaRow extends GrupoRow {
  zona: string
  /** Representantes de comisión con ventas en la zona, de mayor a menor importe. */
  representantes: string[]
}

export interface RepresentanteRow extends GrupoRow {
  representante: string
  /** Zonas en las que vende, de mayor a menor importe. */
  zonas: string[]
}

export interface SeguimientoResult<T> {
  rows: T[]
  /** Último mes cerrado. */
  end: Period
  /** Años de la columna `anios`. */
  anios: [number, number]
}

const varPct = (a: number, b: number): number | null => (b > 0 ? ((a - b) / b) * 100 : a > 0 ? null : 0)

export function cleanZona(v: unknown): string {
  if (v === null || v === undefined) return 'Sin Zona'
  const s = String(v).trim()
  return s === '' || s === 'nan' || s === 'None' ? 'Sin Zona' : s
}

export const SIN_REPRESENTANTE = 'Sin Representante'

export function cleanRep(v: string | null): string {
  const s = v === null ? '' : v.trim()
  return s === '' || s === 'nan' || s === 'None' ? SIN_REPRESENTANTE : s
}

/** Python ordena por número si la clave es numérica (código de cliente entero). */
function keyCompare(a: string, b: string): number {
  const na = /^-?\d+$/.test(a) ? Number(a) : NaN
  const nb = /^-?\d+$/.test(b) ? Number(b) : NaN
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb
  return a < b ? -1 : a > b ? 1 : 0
}

type Monthly = Map<string, Map<Period, KahanAcc>>

function buildMonthly(rows: { key: string; p: Period; importe: number }[]): Monthly {
  const m: Monthly = new Map()
  for (const r of rows) {
    let byP = m.get(r.key)
    if (!byP) m.set(r.key, (byP = new Map()))
    let acc = byP.get(r.p)
    if (!acc) byP.set(r.p, (acc = new KahanAcc()))
    acc.add(r.importe)
  }
  return m
}

const at = (byP: Map<Period, KahanAcc> | undefined, p: Period): number => byP?.get(p)?.sum ?? 0
const sumAt = (byP: Map<Period, KahanAcc> | undefined, ps: Period[]): number =>
  ps.reduce((s, p) => s + at(byP, p), 0)

interface Core {
  key: string
  base: Omit<SeguimientoRow, 'cuotaPct' | 'rankingYtd' | 'rankingPy' | 'cambioRanking' | 'abc'>
}

/** Cálculo compartido por clientes y zonas sobre un agrupador `key`. */
function computeCore(
  rows: { key: string; p: Period; importe: number }[], asOf: Date,
): { cores: Core[]; end: Period; year: number } | null {
  if (!rows.length) return null
  const maxP = rows.reduce((m, r) => Math.max(m, r.p), -Infinity)
  const currentP = periodOfDate(asOf)
  const end = Math.min(maxP, currentP - 1)
  const year = periodYear(end)
  const monthly = buildMonthly(rows)
  const keys = [...monthly.keys()].sort(keyCompare)
  const currentMonths = periodRange(period(year, 1), end)
  const last3 = periodRange(end - 2, end)
  const six = periodRange(end - 5, end)
  const prior = periodRange(end - 12, end - 3)
  const x = [0, 1, 2, 3, 4, 5]

  const lastPurchase = new Map<string, Period>()
  for (const r of rows) {
    if (r.importe > 0) lastPurchase.set(r.key, Math.max(lastPurchase.get(r.key) ?? -Infinity, r.p))
  }

  const cores = keys.map((key): Core => {
    const byP = monthly.get(key)
    const meses: Record<string, number> = {}
    for (const p of currentMonths) meses[MESES[periodMonth(p) - 1]] = at(byP, p)
    const ytd = sumAt(byP, currentMonths)
    const ytdPy = sumAt(byP, currentMonths.map((p) => p - 12))
    const l3m = sumAt(byP, last3)
    const l3mPy = sumAt(byP, last3.map((p) => p - 12))

    const y = six.map((p) => at(byP, p))
    const [slope, intercept] = polyfit1(x, y)
    const ym = mean(y)
    const total = y.reduce((s, v) => s + (v - ym) ** 2, 0)
    const res = y.reduce((s, v, i) => s + (v - (slope * x[i] + intercept)) ** 2, 0)
    const pendPctMes = ym > 0 ? slope / ym : 0
    const r2 = total ? 1 - res / total : 0

    const lp = lastPurchase.get(key)
    const mesesSinCompra = lp === undefined ? null : Math.max(0, end - lp)
    const hasPrior = sumAt(byP, prior) > 0
    const sd = stdSample(y)
    const cv6 = ym === 0 ? NaN : sd / ym
    const varYtdPct = varPct(ytd, ytdPy)

    const tendencia: TendenciaCliente =
      ytd <= 0 && ytdPy > 0 ? 'Inactivo'
        : mesesSinCompra !== null && mesesSinCompra >= 3 && hasPrior ? 'Sin compra reciente'
          : varYtdPct === null ? 'Nuevo'
            : pendPctMes > 0.02 && r2 >= 0.5 ? 'Creciente'
              : pendPctMes < -0.02 && r2 >= 0.5 ? 'Decreciente'
                : cv6 > 0.5 ? 'Irregular'
                  : 'Estable'

    const mesesConCompra = MESES.slice(0, periodMonth(end)).filter((m) => (meses[m] ?? 0) > 0).length
    return {
      key,
      base: {
        meses,
        mesEnCurso: at(byP, currentP),
        ytd,
        ytdPy,
        varYtdAbs: ytd - ytdPy,
        varYtdPct,
        l3m,
        l3mPy,
        varL3mPct: varPct(l3m, l3mPy),
        pendPctMes,
        r2,
        mesesSinCompra,
        tendencia,
        anios: [
          sumAt(byP, periodRange(period(year - 2, 1), period(year - 2, 12))),
          sumAt(byP, periodRange(period(year - 1, 1), period(year - 1, 12))),
        ],
        ticketMedio: mesesConCompra > 0 ? ytd / mesesConCompra : 0,
        recurrenciaPct: roundHalfEven((mesesConCompra / periodMonth(end)) * 100, 1),
      },
    }
  })
  return { cores, end, year }
}

/** Ordena por YTD y YTD_PY descendentes (estable) y calcula ranking, cuota y ABC. */
function rank<T extends Core>(cores: T[]): (T & { rank: Omit<SeguimientoRow, keyof Core['base']> })[] {
  const totalYtd = cores.reduce((s, c) => s + c.base.ytd, 0)
  const sorted = cores
    .map((c, i) => ({ c, i }))
    .sort((a, b) => b.c.base.ytd - a.c.base.ytd || b.c.base.ytdPy - a.c.base.ytdPy || a.i - b.i)
    .map((e) => e.c)
  const byPy = sorted
    .map((c, i) => ({ v: c.base.ytdPy, i }))
    .sort((a, b) => b.v - a.v || a.i - b.i)
  const rankPy = new Array<number>(sorted.length)
  byPy.forEach((e, r) => (rankPy[e.i] = r + 1))
  let cum = 0
  return sorted.map((c, i) => {
    const cuotaPct = totalYtd ? Math.max(0, (c.base.ytd / totalYtd) * 100) : 0
    cum += cuotaPct
    return {
      ...c,
      rank: {
        cuotaPct,
        rankingYtd: i + 1,
        rankingPy: rankPy[i],
        cambioRanking: rankPy[i] - (i + 1),
        abc: cum <= 80 ? 'A' : cum <= 95 ? 'B' : 'C',
      },
    }
  })
}

export function buildClientesTable(ventas: Venta[], asOf: Date): SeguimientoResult<ClienteRow> | null {
  const rows = ventas.map((v) => ({ key: v.cliente, p: period(v.anio, v.mes), importe: v.importe }))
  const core = computeCore(rows, asOf)
  if (!core) return null
  const nombre = new Map<string, string>()
  const zona = new Map<string, unknown>()
  for (const v of ventas) {
    if (v.nombreCliente !== null && !nombre.has(v.cliente)) nombre.set(v.cliente, v.nombreCliente)
    if (v.zona !== null && !zona.has(v.cliente)) zona.set(v.cliente, v.zona)
  }
  const out = rank(core.cores).map((c): ClienteRow => ({
    cod: c.key,
    cliente: nombre.get(c.key) ?? null,
    zona: cleanZona(zona.get(c.key)),
    ...c.base,
    ...c.rank,
  }))
  return { rows: out, end: core.end, anios: [core.year - 2, core.year - 1] }
}

/** Tabla de un agrupador de clientes (`build_zonas_table`): métricas comunes más clientes totales y activos. */
function buildGrupoTable(
  ventas: Venta[], asOf: Date, keyOf: (v: Venta) => string,
): { rows: (GrupoRow & { key: string })[]; end: Period; year: number } | null {
  const withKey = ventas.map((v) => ({ v, key: keyOf(v), p: period(v.anio, v.mes) }))
  const core = computeCore(withKey.map((r) => ({ key: r.key, p: r.p, importe: r.v.importe })), asOf)
  if (!core) return null
  const last3 = new Set(periodRange(core.end - 2, core.end))
  const total = new Map<string, Set<string>>()
  const activos = new Map<string, Set<string>>()
  for (const r of withKey) {
    if (!total.has(r.key)) total.set(r.key, new Set())
    total.get(r.key)!.add(r.v.cliente)
    if (r.v.importe > 0 && last3.has(r.p)) {
      if (!activos.has(r.key)) activos.set(r.key, new Set())
      activos.get(r.key)!.add(r.v.cliente)
    }
  }
  const rows = rank(core.cores).map((c) => {
    const act = activos.get(c.key)?.size ?? 0
    return {
      key: c.key,
      clientesTotales: total.get(c.key)?.size ?? 0,
      clientesActivos: act,
      ventaMediaCliente: act > 0 ? c.base.ytd / act : 0,
      ...c.base,
      ...c.rank,
    }
  })
  return { rows, end: core.end, year: core.year }
}

const hasRep = (ventas: Venta[]) => ventas.some((v) => v.repComision !== null)

/**
 * Para cada valor de `de`, los valores de `a` con ventas en él, de mayor a menor importe
 * (empate: por nombre). No incluye «Sin Zona» ni «Sin Representante» (`relacionados`).
 */
export function relacionados(ventas: Venta[], de: (v: Venta) => string, a: (v: Venta) => string, excluir: string): Map<string, string[]> {
  const tot = new Map<string, Map<string, KahanAcc>>()
  for (const v of ventas) {
    const b = a(v)
    if (b === excluir) continue
    const k = de(v)
    let m = tot.get(k)
    if (!m) tot.set(k, (m = new Map()))
    let acc = m.get(b)
    if (!acc) m.set(b, (acc = new KahanAcc()))
    acc.add(v.importe)
  }
  const out = new Map<string, string[]>()
  for (const [k, m] of tot) {
    out.set(k, [...m.entries()].sort(([na, x], [nb, y]) => y.sum - x.sum || (na < nb ? -1 : na > nb ? 1 : 0)).map(([n]) => n))
  }
  return out
}

const zonaOf = (v: Venta) => cleanZona(v.zona)
const repOf = (v: Venta) => cleanRep(v.repComision)

export function buildZonasTable(ventas: Venta[], asOf: Date): SeguimientoResult<ZonaRow> | null {
  const g = buildGrupoTable(ventas, asOf, zonaOf)
  if (!g) return null
  const reps = hasRep(ventas) ? relacionados(ventas, zonaOf, repOf, SIN_REPRESENTANTE) : new Map<string, string[]>()
  const rows = g.rows.map(({ key, ...r }): ZonaRow => ({ zona: key, representantes: reps.get(key) ?? [], ...r }))
  return { rows, end: g.end, anios: [g.year - 2, g.year - 1] }
}

/** Igual que zonas, agrupando por «Representante Comisión». null si las ventas no traen esa columna. */
export function buildRepresentantesTable(ventas: Venta[], asOf: Date): SeguimientoResult<RepresentanteRow> | null {
  if (!hasRep(ventas)) return null
  const g = buildGrupoTable(ventas, asOf, repOf)
  if (!g) return null
  const zonas = relacionados(ventas, repOf, zonaOf, 'Sin Zona')
  const rows = g.rows.map(({ key, ...r }): RepresentanteRow => ({ representante: key, zonas: zonas.get(key) ?? [], ...r }))
  return { rows, end: g.end, anios: [g.year - 2, g.year - 1] }
}

export interface SkuDriver {
  articulo: string
  deltaImporte: number
  deltaUnidades: number
}

/** SKUs que más suben y bajan el YTD de un conjunto de ventas (`client_sku_drivers`). */
export function skuDrivers(ventas: Venta[], asOf: Date, top = 10): { up: SkuDriver[]; down: SkuDriver[] } {
  if (!ventas.length) return { up: [], down: [] }
  const maxP = ventas.reduce((m, v) => Math.max(m, period(v.anio, v.mes)), -Infinity)
  const end = Math.min(maxP, periodOfDate(asOf) - 1)
  const ey = periodYear(end)
  const em = periodMonth(end)
  const d = new Map<string, { imp: number; un: number }>()
  for (const v of ventas) {
    if (v.mes > em) continue
    const sign = v.anio === ey ? 1 : v.anio === ey - 1 ? -1 : 0
    if (!sign) continue
    const e = d.get(v.articulo) ?? { imp: 0, un: 0 }
    e.imp += sign * v.importe
    e.un += sign * v.unidades
    d.set(v.articulo, e)
  }
  const list = [...d.entries()].map(([articulo, e]) => ({ articulo, deltaImporte: e.imp, deltaUnidades: e.un }))
  const up = [...list].sort((a, b) => b.deltaImporte - a.deltaImporte).slice(0, top)
  const down = [...list].sort((a, b) => a.deltaImporte - b.deltaImporte).slice(0, top)
  return { up, down }
}
