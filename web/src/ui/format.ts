/**
 * Formatos en español (es-ES): € con coma decimal y punto de miles.
 * `useGrouping: 'always'`: por norma es-ES no agrupa números de 4 cifras (8823,79); aquí sí, para leer columnas alineadas.
 */
const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' })
const eur0 = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' })
const int = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' })
const dec1 = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: 'always' })
const dec2 = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' })
const pct1 = new Intl.NumberFormat('es-ES', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 })

const ok = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v)

export const fmtEur = (v: number | null | undefined): string => (ok(v) ? eur.format(v) : '—')
export const fmtEur0 = (v: number | null | undefined): string => (ok(v) ? eur0.format(v) : '—')
export const fmtInt = (v: number | null | undefined): string => (ok(v) ? int.format(v) : '—')
export const fmtDec = (v: number | null | undefined): string => (ok(v) ? dec1.format(v) : '—')
export const fmtDec2 = (v: number | null | undefined): string => (ok(v) ? dec2.format(v) : '—')
/** `v` como fracción (0,25 → 25,0 %). */
export const fmtPct = (v: number | null | undefined): string => (ok(v) ? pct1.format(v) : '—')

const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const fmtPeriod = (p: number): string => `${MES[p % 12]} ${Math.floor(p / 12)}`

export const todayIso = (): string => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
