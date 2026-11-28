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
}

export const defaultForecastConfig = (horizonMonths = 2): ForecastConfig => ({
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
})

export const PATRON_LABELS = {
  MADURO: 'Histórico continuo',
  REACTIVADO: 'Reactivado tras inactividad',
  NUEVO: 'Nuevo (<6 meses)',
  ESPORADICO: 'Esporádico',
  SIN_ROTACION: 'Sin rotación',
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
}

function horizonSum(f: (k: number) => number, H: number): number {
  const full = Math.floor(H)
  const frac = H - full
  let total = 0
  for (let k = 1; k <= full; k++) total += f(k)
  return total + (frac > 1e-9 ? frac * f(full + 1) : 0)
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

/** Predice unidades en el horizonte con WMA y tendencia amortiguada. */
export function forecastSku(monthly: readonly number[], cfg: ForecastConfig): Forecast {
  let s = monthly.slice(-cfg.window)
  const H = cfg.horizonMonths
  const out: Forecast = {
    patron: PATRON_LABELS.SIN_ROTACION,
    nMeses: s.length,
    mesesConVenta: countPositive(s),
    nivel: 0,
    tendenciaAbs: 0,
    tendenciaPct: 0,
    demandaH: 0,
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
    const lvl = sum(s) / n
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
  const dem = horizonSum((j) => Math.max(0, wma + b * (lag + j)), H)
  const patron = reactivado ? PATRON_LABELS.REACTIVADO : young ? PATRON_LABELS.NUEVO : PATRON_LABELS.MADURO
  return {
    ...out,
    patron,
    nivel: wma,
    tendenciaAbs: b,
    tendenciaPct: wma > 0 ? b / wma : 0,
    demandaH: dem,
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
  }

  if (r.pedido > 0) {
    return (
      `Comprar ${pyFixed0(r.pedido)}: demanda prevista ${pyFixed0(r.demandaH)} uds en ${pyG(r.mesesCompra)} meses (${r.tendencia}), ` +
      `pendiente servir ${pyFixed0(r.pendienteServir)}, disponible teórico ${pyFixed0(disp)} (stock ${pyFixed0(r.stock)} + recibir ${pyFixed0(r.pendienteRecibir)} - servir ${pyFixed0(r.pendienteServir)}).` +
      suffixF + revisar
    )
  }
  if (p === PATRON_LABELS.ESPORADICO) {
    return `Ventas esporádicas (<3 meses con venta en 12): sin compra automática.${suffixF}${f > 0 ? revisar : ''}`
  }
  return `No comprar: disponible teórico ${pyFixed0(disp)} cubre la demanda prevista de ${pyFixed0(r.demandaH)} uds.${suffixF}${f > 0 ? revisar : ''}`
}
