/**
 * Previsión mensual por SKU y cálculo del pedido.
 * Port de `reference/forecasting.py` (forecast_sku, calcular_pedido, build_motivo…).
 */
import { median, polyfit1, pyFixed0, pyG, varPop } from './num'

export interface ForecastConfig {
  horizonMonths: number
  phiUp: number
  phiDown: number
  winsorK: number
  window: number
  wmaMonths: number
  trendR2Min: number
  minSalesMonths: number
  gapResetMonths: number
  youngMonths: number
  /** Estacionalidad: perfil de los últimos 12 meses confirmado con los 12 anteriores. */
  seasonal: boolean
  seasonalMinRatios: number
  seasonalClip: [number, number]
  seasonalMinAmplitude: number
  seasonalSkuMinMean: number
  /** Cobertura desde hoy: meses ya pasados tras el último cerrado y fracción que queda del mes en curso. */
  horizonOffset: number
  firstFraction: number
}

export const defaultForecastConfig = (horizonMonths = 2, seasonal = true): ForecastConfig => ({
  horizonMonths,
  phiUp: 0.5,
  phiDown: 1.0,
  winsorK: 2.0,
  window: 12,
  wmaMonths: 6,
  trendR2Min: 0.5,
  minSalesMonths: 3,
  gapResetMonths: 6,
  youngMonths: 6,
  seasonal,
  seasonalMinRatios: 18,
  seasonalClip: [0.3, 3.0],
  seasonalMinAmplitude: 0.1,
  seasonalSkuMinMean: 3.0,
  horizonOffset: 0,
  firstFraction: 1,
})

export const PATRON_LABELS = {
  MADURO: 'Histórico continuo',
  REACTIVADO: 'Reactivado tras inactividad',
  NUEVO: 'Nuevo (<6 meses)',
  ESPORADICO: 'Esporádico',
  SIN_ROTACION: 'Sin rotación',
  REFERENCIA: 'Nuevo con referencia',
} as const

export type Patron = (typeof PATRON_LABELS)[keyof typeof PATRON_LABELS]

export interface Forecast {
  patron: Patron
  nMeses: number
  mesesConVenta: number
  nivel: number
  tendenciaAbs: number
  tendenciaPct: number
  demandaH: number
  /** Índice medio de los meses del horizonte (1 = sin ajuste estacional). */
  factorEstacional: number
}

/**
 * Pesos de los meses j (= último mes cerrado + j) para cubrir H meses desde hoy. Los `offset` meses
 * ya pasados no cuentan, del mes en curso solo la fracción que queda (`first`) y el último mes lo que
 * falte para completar H. Sin offset y con first = 1 equivale a sumar H meses completos.
 */
export function horizonWeights(H: number, offset = 0, first = 1): [number, number][] {
  const out: [number, number][] = []
  let left = H
  let j = offset + 1
  let w = Math.min(first, left)
  out.push([j, w])
  left -= w
  j++
  while (left > 1e-9) {
    w = Math.min(1, left)
    out.push([j, w])
    left -= w
    j++
  }
  return out
}

/** Índice desde el que la serie se considera reiniciada tras `gap` meses a cero. */
function restartIndex(s: number[], gap: number): number {
  for (let i = s.length - 1; i > gap - 1; i--) {
    if (s[i] > 0 && !s.slice(i - gap, i).some((v) => v !== 0)) return i
  }
  return 0
}

const countPositive = (s: number[]): number => s.reduce((n, v) => n + (v > 0 ? 1 : 0), 0)
const sum = (s: number[]): number => s.reduce((a, b) => a + b, 0)
const mean = (s: number[]): number => sum(s) / s.length
const mod12 = (x: number): number => ((x % 12) + 12) % 12

/** Índices estacionales por posición de los últimos 12 meses (0 = hace 12 meses). */
export type SeasonalIndex = number[]
export type FuenteEstacional = 'Artículo' | 'Marca' | 'Empresa'

export type SeasonalMode = 'Auto' | 'Artículo' | 'Marca' | 'Empresa' | 'No'
export const SEASONAL_MODES: SeasonalMode[] = ['Auto', 'Artículo', 'Marca', 'Empresa', 'No']

/**
 * Ratio de cada mes a su media móvil centrada de 12 meses: así una subida o bajada de fondo
 * (lanzamientos, crecimiento) no se confunde con temporada. El índice de cada posición es la
 * mediana de sus ratios. La correlación r entre el último año de ratios y el anterior mide si el
 * patrón se repite; el índice se encoge hacia 1 en proporción a r (r <= 0: sin ajuste).
 */
export function seasonalProfile(monthly: readonly number[], cfg: ForecastConfig): { si: SeasonalIndex | null; r: number } {
  const s = monthly
  const n = s.length
  if (n < 12 + cfg.seasonalMinRatios) return { si: null, r: 0 }
  const ratio = new Array<number>(n).fill(NaN)
  for (let t = 6; t < n - 6; t++) {
    let mid = 0
    for (let k = t - 5; k < t + 6; k++) mid += s[k]
    const c = (0.5 * s[t - 6] + mid + 0.5 * s[t + 6]) / 12
    if (c > 0) ratio[t] = s[t] / c
  }
  const pos = (t: number) => mod12(t - (n - 12))
  const last = n - 7
  const y1 = new Array<number>(12).fill(NaN)
  const y2 = new Array<number>(12).fill(NaN)
  for (let t = 0; t < n; t++) {
    if (Number.isNaN(ratio[t])) continue
    if (t > last - 12) y1[pos(t)] = ratio[t]
    else if (t > last - 24) y2[pos(t)] = ratio[t]
  }
  const x: number[] = []
  const y: number[] = []
  for (let p = 0; p < 12; p++) {
    if (!Number.isNaN(y1[p]) && !Number.isNaN(y2[p])) {
      x.push(y1[p])
      y.push(y2[p])
    }
  }
  if (x.length < 6) return { si: null, r: 0 }
  if (varPop(x) === 0 || varPop(y) === 0) return { si: null, r: 0 }
  const mx = mean(x)
  const my = mean(y)
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - mx) * (y[i] - my)
    sxx += (x[i] - mx) ** 2
    syy += (y[i] - my) ** 2
  }
  const r = sxy / Math.sqrt(sxx * syy)
  if (!(r > 0)) return { si: null, r }
  const raw = new Array<number>(12).fill(1)
  for (let p = 0; p < 12; p++) {
    const vals: number[] = []
    for (let t = 0; t < n; t++) if (pos(t) === p && !Number.isNaN(ratio[t])) vals.push(ratio[t])
    if (vals.length) raw[p] = median(vals)
  }
  const [lo, hi] = cfg.seasonalClip
  const clip = (v: number) => Math.min(hi, Math.max(lo, v))
  const c1 = raw.map((v) => clip(1 + r * (v - 1)))
  const mc = mean(c1)
  const si = c1.map((v) => clip(v / mc))
  if (Math.max(...si.map((v) => Math.abs(v - 1))) < cfg.seasonalMinAmplitude) return { si: null, r }
  return { si, r }
}

/**
 * Perfil por SKU. En modo 'Auto': el propio si vende lo bastante, si no el de su marca y si no el
 * de la empresa. 'Artículo', 'Marca' y 'Empresa' fuerzan ese perfil (si existe) y 'No' lo desactiva.
 * `filas` sustituye la serie propia de algunos SKU (historial heredado) sin tocar marca y empresa.
 */
export function seasonalProfiles(
  matrix: ReadonlyMap<string, readonly number[]>, marcaOf: (sku: string) => string | null, cfg: ForecastConfig,
  modos: Record<string, SeasonalMode> = {}, filas: ReadonlyMap<string, readonly number[]> = new Map(),
): Map<string, { si: SeasonalIndex; fuente: FuenteEstacional }> {
  const out = new Map<string, { si: SeasonalIndex; fuente: FuenteEstacional }>()
  if (!cfg.seasonal || matrix.size === 0) return out
  const byBrand = new Map<string, number[]>()
  let total: number[] | null = null
  for (const [sku, row] of matrix) {
    total = total ? total.map((v, i) => v + row[i]) : [...row]
    const m = marcaOf(sku)
    if (m === null) continue
    const acc = byBrand.get(m)
    byBrand.set(m, acc ? acc.map((v, i) => v + row[i]) : [...row])
  }
  const brands = new Map([...byBrand].map(([m, row]) => [m, seasonalProfile(row, cfg).si]))
  const glob = total ? seasonalProfile(total, cfg).si : null
  const rows = new Map<string, readonly number[]>(matrix)
  for (const [sku, row] of filas) rows.set(sku, row)
  for (const [sku, row] of rows) {
    const modo = modos[sku] ?? 'Auto'
    if (modo === 'No') continue
    if (modo === 'Artículo' || (modo === 'Auto' && mean(row.slice(-12)) >= cfg.seasonalSkuMinMean)) {
      const own = seasonalProfile(row, cfg).si
      if (own) { out.set(sku, { si: own, fuente: 'Artículo' }); continue }
      if (modo === 'Artículo') continue
    }
    const m = marcaOf(sku)
    const b = m === null ? null : brands.get(m) ?? null
    if ((modo === 'Auto' || modo === 'Marca') && b) { out.set(sku, { si: b, fuente: 'Marca' }); continue }
    if ((modo === 'Auto' || modo === 'Empresa') && glob) out.set(sku, { si: glob, fuente: 'Empresa' })
  }
  return out
}

/** Meses desde la primera venta (incluido el de la venta); 0 si nunca ha vendido. */
export function monthsSinceFirstSale(row: readonly number[]): number {
  const i = row.findIndex((v) => v > 0)
  return i < 0 ? 0 : row.length - i
}

/**
 * Demanda de un artículo nuevo apoyada en otro parecido: el peso del parecido baja linealmente
 * hasta desaparecer cuando el nuevo tiene `fullMonths` meses propios.
 */
export function blendReference(own: number, ref: number, factor: number, nOwn: number, fullMonths = 6): [number, number] {
  const w = Math.min(nOwn, fullMonths) / fullMonths
  return [w * own + (1 - w) * factor * ref, 1 - w]
}

/**
 * Predice unidades en el horizonte con WMA y tendencia amortiguada. Con `seasonal` la serie se
 * desestacionaliza, se prevé el nivel de un mes medio y cada mes del horizonte se multiplica por
 * el índice del mismo mes del año anterior.
 */
export function forecastSku(monthly: readonly number[], cfg: ForecastConfig, seasonal: SeasonalIndex | null = null): Forecast {
  const raw = monthly
  const n0 = raw.length
  const full = seasonal ? raw.map((v, i) => v / seasonal[mod12(i - (n0 - 12))]) : raw
  let s = full.slice(-cfg.window)
  const H = cfg.horizonMonths
  const out: Forecast = {
    patron: PATRON_LABELS.SIN_ROTACION,
    nMeses: s.length,
    mesesConVenta: countPositive(s),
    nivel: 0,
    tendenciaAbs: 0,
    tendenciaPct: 0,
    demandaH: 0,
    factorEstacional: 1,
  }
  if (s.length === 0 || sum(s) <= 0) return out

  const r = restartIndex(s, cfg.gapResetMonths)
  const reactivado = r > 0
  s = s.slice(r)
  const n = s.length
  const ms = countPositive(s)
  out.nMeses = n
  out.mesesConVenta = ms
  const young = n < cfg.youngMonths

  if (reactivado && (n < 3 || ms < 3)) return { ...out, patron: PATRON_LABELS.ESPORADICO }
  if (young && n <= 2) {
    // Con 1-2 meses de historia sólo se cubren tantos meses como se han observado.
    // Sin ajuste estacional: dos meses no bastan para separar temporada y lanzamiento.
    const lvl = sum(raw.slice(-n)) / n
    return { ...out, patron: PATRON_LABELS.NUEVO, nivel: lvl, demandaH: lvl * Math.min(H, n) }
  }
  if (ms < cfg.minSalesMonths) return { ...out, patron: PATRON_LABELS.ESPORADICO }

  if (n >= cfg.youngMonths) {
    const med = median(s)
    const mad = 1.4826 * median(s.map((v) => Math.abs(v - med)))
    const cap = med + cfg.winsorK * Math.max(mad, Math.sqrt(Math.max(med, 0)))
    if (s.slice(-3).filter((v) => v > cap).length < 2) s = s.map((v) => Math.min(v, cap))
  }

  const l = s.slice(-cfg.wmaMonths)
  const k = l.length
  let wsum = 0
  let wl = 0
  let wlag = 0
  for (let i = 0; i < k; i++) {
    const w = i + 1
    wsum += w
    wl += l[i] * w
    wlag += w * (k - 1 - i)
  }
  const wma = wl / wsum
  const lag = wlag / wsum
  let b = 0
  if (k >= cfg.wmaMonths && varPop(l) > 0) {
    const x = l.map((_, i) => i)
    const [sl, ic] = polyfit1(x, l)
    const lm = sum(l) / k
    let ssRes = 0
    let ssTot = 0
    for (let i = 0; i < k; i++) {
      ssRes += (l[i] - (sl * x[i] + ic)) ** 2
      ssTot += (l[i] - lm) ** 2
    }
    const r2 = 1 - ssRes / ssTot
    if (r2 >= cfg.trendR2Min) b = sl * (sl < 0 ? cfg.phiDown : cfg.phiUp)
  }
  const si = seasonal ? (j: number) => seasonal[(j - 1) % 12] : () => 1
  const pesos = horizonWeights(H, cfg.horizonOffset, cfg.firstFraction)
  let dem = 0
  let fe = 0
  for (const [j, w] of pesos) {
    dem += w * Math.max(0, wma + b * (lag + j)) * si(j)
    fe += w * si(j)
  }
  const patron = reactivado ? PATRON_LABELS.REACTIVADO : young ? PATRON_LABELS.NUEVO : PATRON_LABELS.MADURO
  return {
    ...out,
    patron,
    nivel: wma,
    tendenciaAbs: b,
    tendenciaPct: wma > 0 ? b / wma : 0,
    demandaH: dem,
    factorEstacional: fe / H,
  }
}

export interface Pedido {
  pedido: number
  disponible: number
  faltante: number
  necesidad: number
}

/** Pedido = max(demanda H − disponible teórico, 0), redondeado. Sin stock de seguridad. */
export function calcularPedido(
  fc: Forecast, stock: number, recibir: number, cartera: number, reservas: number, comprable: boolean,
): Pedido {
  const comprometido = cartera + reservas
  const disponible = stock + recibir - comprometido
  const faltante = Math.max(0, -disponible)
  const raw = Math.max(0, fc.demandaH - disponible)
  const pedido = comprable ? Math.max(0, Math.floor(raw + 0.5)) : 0
  return { pedido, disponible, faltante, necesidad: fc.demandaH + comprometido }
}

export function isDescatalogadoOObsoleto(estado: unknown): boolean {
  const s = String(estado ?? '').trim().toUpperCase()
  if (s === '' || s === 'NAN' || s === 'NONE') return false
  return s.startsWith('D') || s.startsWith('O') || s.includes('DESCATALOG') || s.includes('OBSOLET')
}

export const tendenciaLabel = (v: number): 'Creciente' | 'Decreciente' | 'Estable' =>
  v > 0.02 ? 'Creciente' : v < -0.02 ? 'Decreciente' : 'Estable'

export interface MotivoInput {
  estado: string
  disponible: number
  stock: number
  patron: string
  mesesActivos: number
  pedido: number
  demandaH: number
  pendienteServir: number
  pendienteRecibir: number
  mesesCompra: number
  tendencia: string
  factorEstacional?: number
  fuenteEstacional?: FuenteEstacional | ''
  referencia?: string
}

/** Frase sobre el ajuste estacional si cambia la demanda al menos un 5 %. */
function temporadaMsg(r: MotivoInput): string {
  const fuente = r.fuenteEstacional ?? ''
  const factor = r.factorEstacional ?? 1
  if (!fuente || Math.abs(factor - 1) < 0.05) return ''
  const que = factor > 1 ? 'más' : 'menos'
  const origen = { Artículo: 'del artículo', Marca: 'de la marca', Empresa: 'de toda la empresa' }[fuente]
  return ` Temporada: estos meses suelen vender un ${pyFixed0(Math.abs(factor - 1) * 100)} % ${que} que un mes medio (perfil ${origen}).`
}

/** Explicación en texto de la recomendación (`build_motivo`). */
export function buildMotivo(r: MotivoInput): string {
  const estado = r.estado.trim()
  const disp = r.disponible
  const f = Math.max(0, -disp)
  const p = r.patron

  if (isDescatalogadoOObsoleto(estado)) {
    if (f > 0) {
      return `Situación ${estado}: no se compra. Faltante vendido sin cubrir: ${pyFixed0(f)} uds (Alerta FALTANTE_DO: requiere gestionar con proveedor o cancelar con cliente).`
    }
    if (r.stock > 0 || disp > 0) {
      return `Situación ${estado}: no se compra. Stock disponible para liquidar: ${pyFixed0(Math.max(r.stock, disp))} uds (Alerta LIQUIDACION).`
    }
    return `Situación ${estado}: no se compra.`
  }

  const suffixF = f > 0 ? ` Faltante vendido sin cubrir: ${pyFixed0(f)} uds.` : ''
  if (p === PATRON_LABELS.SIN_ROTACION) return `Sin ventas en los últimos 12 meses: no se compra.${suffixF}`

  let revisar = ''
  if (p === PATRON_LABELS.NUEVO) {
    revisar = ` [REVISAR: Producto nuevo con solo ${r.mesesActivos} meses de datos; verificar si la demanda inicial se mantendrá antes de pedir].`
  } else if (p === PATRON_LABELS.REACTIVADO) {
    revisar = ' [REVISAR: Reactivado tras +6 meses sin compras; validar si la venta reciente fue puntual o recurrente antes de cursar pedido].'
  } else if (p === PATRON_LABELS.ESPORADICO) {
    revisar = ' [REVISAR: Demanda esporádica (<3 meses con venta en el último año); confirmar necesidad con cliente antes de comprar].'
  } else if (p === PATRON_LABELS.REFERENCIA) {
    revisar = ' [REVISAR: Previsión apoyada en un artículo de referencia; confirmar que se comportará igual antes de pedir].'
  }

  const temporada = temporadaMsg(r) + (r.referencia ? ` Referencia: ${r.referencia}.` : '')
  if (r.pedido > 0) {
    return (
      `Comprar ${pyFixed0(r.pedido)}: demanda prevista ${pyFixed0(r.demandaH)} uds en ${pyG(r.mesesCompra)} meses (${r.tendencia}), ` +
      `pendiente servir ${pyFixed0(r.pendienteServir)}, disponible teórico ${pyFixed0(disp)} (stock ${pyFixed0(r.stock)} + recibir ${pyFixed0(r.pendienteRecibir)} - servir ${pyFixed0(r.pendienteServir)}).` +
      temporada + suffixF + revisar
    )
  }
  if (p === PATRON_LABELS.ESPORADICO) {
    return `Ventas esporádicas (<3 meses con venta en 12): sin compra automática.${suffixF}${f > 0 ? revisar : ''}`
  }
  return `No comprar: disponible teórico ${pyFixed0(disp)} cubre la demanda prevista de ${pyFixed0(r.demandaH)} uds.${temporada}${suffixF}${f > 0 ? revisar : ''}`
}
