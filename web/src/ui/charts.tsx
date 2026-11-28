/**
 * Gráficos sencillos en SVG, sin librerías. Paleta validada (azul/naranja, apta para
 * daltonismo); el texto va siempre en los colores de texto, nunca en el de la serie.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'

export const SERIE_ACTUAL = '#2a78d6'
export const SERIE_ANTERIOR = '#eb6834'

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(600)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, e.contentRect.width)))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

/** Máximo "redondo" del eje, sin dejar más de un tercio de hueco. */
const niceMax = (v: number) => {
  if (v <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(v))
  const n = v / p
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((s) => n <= s) ?? 10) * p
}

/** Barras agrupadas: periodo actual frente al anterior (p. ej. cada mes frente al mismo del año anterior). */
export function PairedBars({ data, fmt, fmtAxis, labels, height = 220 }: {
  data: { label: string; actual: number; anterior: number; tooltip?: string }[]
  fmt: (v: number) => string
  fmtAxis: (v: number) => string
  labels: [string, string]
  height?: number
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const padL = 56
  const padB = 22
  const padT = 8
  const plotW = width - padL - 8
  const plotH = height - padB - padT
  const max = niceMax(Math.max(0, ...data.flatMap((d) => [d.actual, d.anterior])))
  const group = plotW / Math.max(1, data.length)
  const bar = Math.max(3, Math.min(18, (group - 8) / 2))
  const y = (v: number) => padT + plotH - (Math.max(0, v) / max) * plotH
  const ticks = [0, 0.5, 1].map((t) => t * max)
  const h = hover !== null ? data[hover] : null
  const rounded = (x: number, top: number, w: number) => {
    const bottom = padT + plotH
    const hgt = bottom - top
    if (hgt <= 0) return ''
    const r = Math.min(4, w / 2, hgt)
    return `M${x},${bottom}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${bottom}Z`
  }
  return (
    <div className="chart" ref={ref}>
      <div className="legend">
        <span><i style={{ background: SERIE_ACTUAL }} />{labels[0]}</span>
        <span><i style={{ background: SERIE_ANTERIOR }} />{labels[1]}</span>
      </div>
      <svg width={width} height={height} role="img" aria-label={`${labels[0]} frente a ${labels[1]}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={width - 8} y1={y(t)} y2={y(t)} className="grid" />
            <text x={padL - 6} y={y(t) + 4} textAnchor="end" className="axis">{fmtAxis(t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x0 = padL + i * group + (group - (bar * 2 + 2)) / 2
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={padL + i * group} y={padT} width={group} height={plotH} fill="transparent" />
              <path d={rounded(x0, y(d.actual), bar)} fill={SERIE_ACTUAL} opacity={hover === null || hover === i ? 1 : 0.45} />
              <path d={rounded(x0 + bar + 2, y(d.anterior), bar)} fill={SERIE_ANTERIOR} opacity={hover === null || hover === i ? 1 : 0.45} />
              <text x={padL + i * group + group / 2} y={height - 6} textAnchor="middle" className="axis">{d.label}</text>
            </g>
          )
        })}
      </svg>
      {h && hover !== null && (
        <div className="tooltip" style={{ left: Math.min(width - 190, padL + hover * group + group / 2 + 8), top: 30 }}>
          <b>{h.tooltip ?? h.label}</b>
          <div><i style={{ background: SERIE_ACTUAL }} />{labels[0]}: {fmt(h.actual)}</div>
          <div><i style={{ background: SERIE_ANTERIOR }} />{labels[1]}: {fmt(h.anterior)}</div>
          {h.anterior > 0 && <div className="muted">Variación: {((h.actual / h.anterior - 1) * 100).toLocaleString('es-ES', { maximumFractionDigits: 1, signDisplay: 'always' })} %</div>}
        </div>
      )}
    </div>
  )
}

/** Barras horizontales de una sola serie (ranking), con el valor escrito al final. */
export function RankBars({ data, fmt, onClick }: {
  data: { label: string; value: number; title?: string }[]
  fmt: (v: number) => string
  onClick?: (label: string) => void
}) {
  const max = Math.max(0, ...data.map((d) => d.value)) || 1
  return (
    <ul className="rank-bars">
      {data.map((d) => (
        <li key={d.label} title={d.title ?? d.label} onClick={onClick ? () => onClick(d.label) : undefined} className={onClick ? 'clickable' : ''}>
          <span className="rank-label">{d.label}</span>
          <span className="rank-track"><span style={{ width: `${(d.value / max) * 100}%`, background: SERIE_ACTUAL }} /></span>
          <span className="rank-value">{fmt(d.value)}</span>
        </li>
      ))}
    </ul>
  )
}

/** Indicador: valor grande, explicación del periodo y comparaciones. */
export function Kpi({ label, value, sub, children, help }: { label: string; value: string; sub?: string; children?: ReactNode; help?: string }) {
  return (
    <div className="kpi" title={help}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {sub && <div className="kpi-sub">{sub}</div>}
      {children}
    </div>
  )
}

/** Variación con flecha y signo (el color acompaña, no sustituye al texto). */
export function Delta({ v, label }: { v: number | null; label: string }) {
  if (v === null) return <div className="delta muted">{label}: sin base</div>
  const cls = v > 0.005 ? 'pos' : v < -0.005 ? 'neg' : ''
  const arrow = v > 0.005 ? '▲' : v < -0.005 ? '▼' : '='
  return (
    <div className="delta">
      <span className={cls}>{arrow} {(v * 100).toLocaleString('es-ES', { maximumFractionDigits: 1, signDisplay: 'always' })} %</span>{' '}
      <span className="muted">{label}</span>
    </div>
  )
}
