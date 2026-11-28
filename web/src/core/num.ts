/**
 * Utilidades numéricas que reproducen el comportamiento de numpy/pandas/Python
 * usado por la referencia (`reference/`). Mantener la paridad es la prioridad.
 */

/** Suma compensada (Kahan), como las sumas por grupo de pandas. */
export function ksum(values: Iterable<number>): number {
  let sum = 0
  let c = 0
  for (const v of values) {
    const y = v - c
    const t = sum + y
    c = t - sum - y
    sum = t
  }
  return sum
}

/** Acumulador Kahan incremental para agregaciones por clave. */
export class KahanAcc {
  sum = 0
  private c = 0
  add(v: number): void {
    const y = v - this.c
    const t = this.sum + y
    this.c = t - this.sum - y
    this.sum = t
  }
}

export function mean(values: number[]): number {
  return values.length ? ksum(values) / values.length : NaN
}

/** Mediana como numpy (media de los dos centrales si hay número par). */
export function median(values: number[]): number {
  if (!values.length) return NaN
  const s = [...values].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/** Varianza poblacional (numpy `var`, ddof=0). */
export function varPop(values: number[]): number {
  const m = mean(values)
  return mean(values.map((v) => (v - m) ** 2))
}

/** Desviación típica muestral (pandas `std`, ddof=1). */
export function stdSample(values: number[]): number {
  if (values.length < 2) return NaN
  const m = mean(values)
  return Math.sqrt(ksum(values.map((v) => (v - m) ** 2)) / (values.length - 1))
}

/** Recta de mínimos cuadrados (numpy `polyfit(x, y, 1)`): [pendiente, ordenada]. */
export function polyfit1(x: number[], y: number[]): [number, number] {
  const mx = mean(x)
  const my = mean(y)
  let sxy = 0
  let sxx = 0
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - mx) * (y[i] - my)
    sxx += (x[i] - mx) ** 2
  }
  const slope = sxx === 0 ? 0 : sxy / sxx
  return [slope, my - slope * mx]
}

/** Redondeo al par más cercano (numpy `rint`, Python `round`). */
export function rint(x: number): number {
  const f = Math.floor(x)
  const d = x - f
  if (d > 0.5) return f + 1
  if (d < 0.5) return f
  return f % 2 === 0 ? f : f + 1
}

/** numpy `round(x, decimals)` = rint(x * 10^d) / 10^d. */
export function roundHalfEven(x: number, decimals = 0): number {
  const p = 10 ** decimals
  return rint(x * p) / p
}

/** Formato Python `f"{x:.0f}"` (incluye el signo de -0). */
export function pyFixed0(x: number): string {
  const r = rint(x)
  if (r === 0 && (x < 0 || Object.is(x, -0))) return '-0'
  return String(r === 0 ? 0 : r)
}

/** Formato Python `f"{x:g}"` para los valores habituales (6 cifras significativas). */
export function pyG(x: number): string {
  if (Number.isInteger(x)) return String(x)
  return String(Number(x.toPrecision(6)))
}

/** pandas `to_numeric(errors='coerce')`: número o NaN. */
export function toNumber(v: unknown): number {
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  if (typeof v === 'string') {
    const t = v.trim()
    if (t === '') return NaN
    const n = Number(t)
    return Number.isFinite(n) || /^[-+]?inf(inity)?$/i.test(t) ? n : NaN
  }
  return NaN
}

/** `to_numeric(...).fillna(0)` */
export function toNumber0(v: unknown): number {
  const n = toNumber(v)
  return Number.isNaN(n) ? 0 : n
}
