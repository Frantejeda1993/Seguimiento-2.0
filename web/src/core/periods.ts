/**
 * Meses como enteros: `año * 12 + (mes - 1)`. Equivalen a `pd.Period(freq='M')`
 * y permiten restar meses directamente (`p - 12` = mismo mes del año anterior).
 */
export type Period = number

export const period = (year: number, month: number): Period => year * 12 + (month - 1)
export const periodYear = (p: Period): number => Math.floor(p / 12)
export const periodMonth = (p: Period): number => (p % 12) + 1
export const periodOfDate = (d: Date): Period => period(d.getFullYear(), d.getMonth() + 1)
export const periodLabel = (p: Period): string =>
  `${periodYear(p)}-${String(periodMonth(p)).padStart(2, '0')}`

/** Rango inclusivo de meses, como `pd.period_range(a, b, freq='M')`. */
export function periodRange(from: Period, to: Period): Period[] {
  const out: Period[] = []
  for (let p = from; p <= to; p++) out.push(p)
  return out
}

/**
 * Lee una fecha como día/mes/año. Acepta `Date`, número de serie de Excel,
 * ISO (`2026-06-19`, con o sin hora) y `dd/mm/aaaa` (también con `-` o `.`).
 */
export function parseDate(v: unknown): Date | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v
  if (typeof v === 'number' && Number.isFinite(v)) {
    // Serie de Excel (días desde 1899-12-30).
    const ms = Math.round((v - 25569) * 86400 * 1000)
    const d = new Date(ms)
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  }
  if (typeof v !== 'string') return null
  const t = v.trim()
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t)
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(t)
  if (m) {
    const y = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3])
    return new Date(y, Number(m[2]) - 1, Number(m[1]))
  }
  return null
}
