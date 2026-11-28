/** Pantalla de pedido: revisar, ajustar y exportar las cantidades a comprar. */
import { useCallback, useMemo, useState } from 'react'
import type { Alerta, CompraRow, ComprasResult } from '../core/compras'
import { fmtDec, fmtEur, fmtInt, fmtPct, fmtPeriod } from './format'
import { VirtualTable, type Column } from './VirtualTable'

export interface Edits {
  pedidoFinal: Record<string, number>
  notas: Record<string, string>
}

interface Props {
  compras: ComprasResult
  marcas: string[]
  edits: Edits
  onEdit: (sku: string, pedido: number | null) => void
  onNota: (sku: string, nota: string) => void
  onClearEdits: () => void
  horizonByMarca: Record<string, number>
  horizonMonths: number
  onHorizonByMarca: (m: Record<string, number>) => void
  onExport: (skus: string[], soloConPedido: boolean) => void
  exporting: boolean
}

type AlertFilter = 'todas' | Exclude<Alerta, ''> | 'sin'

const ALERT_INFO: Record<Exclude<Alerta, ''>, { label: string; help: string }> = {
  FALTANTE_DO: { label: 'Faltante D/O', help: 'Descatalogado u obsoleto con venta comprometida sin cubrir: gestionar con proveedor o cliente.' },
  LIQUIDACION: { label: 'Liquidar', help: 'Descatalogado u obsoleto con stock: no se compra, conviene liquidar.' },
  REVISAR: { label: 'Revisar', help: 'Producto nuevo, reactivado o esporádico: validar la cantidad antes de pedir.' },
}

function AlertChip({ a }: { a: Alerta }) {
  if (!a) return null
  return <span className={`chip chip-${a.toLowerCase()}`} title={ALERT_INFO[a].help}>{ALERT_INFO[a].label}</span>
}

function Sparkline({ values }: { values: number[] }) {
  if (!values.length) return <span className="muted small">Sin ventas en los últimos 12 meses</span>
  const w = 220
  const h = 48
  const max = Math.max(1, ...values)
  const min = Math.min(0, ...values)
  const x = (i: number) => (values.length === 1 ? w / 2 : (i / (values.length - 1)) * (w - 8) + 4)
  const y = (v: number) => h - 4 - ((v - min) / (max - min || 1)) * (h - 8)
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  return (
    <svg width={w} height={h} className="spark" role="img" aria-label={`Unidades por mes: ${values.join(', ')}`}>
      <path d={d} fill="none" strokeWidth={2} />
      {values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={2.5}><title>{fmtInt(v)} uds</title></circle>)}
    </svg>
  )
}

export function Pedidos(p: Props) {
  const { compras, edits } = p
  const [q, setQ] = useState('')
  const [alerta, setAlerta] = useState<AlertFilter>('todas')
  const [marcasSel, setMarcasSel] = useState<string[]>([])
  const [soloPedido, setSoloPedido] = useState(true)
  const [soloEditados, setSoloEditados] = useState(false)
  const [sel, setSel] = useState<string | null>(null)
  const [showMarcas, setShowMarcas] = useState(false)
  const [showHorizon, setShowHorizon] = useState(false)
  const [sorted, setSorted] = useState<CompraRow[]>([])

  const final = useCallback((r: CompraRow) => edits.pedidoFinal[r.sku] ?? r.pedido, [edits.pedidoFinal])
  /** Vista de compra: con pedido o con una alerta que exige decidir (no las de liquidar). */
  const relevante = useCallback((r: CompraRow) => final(r) > 0 || r.alerta === 'REVISAR' || r.alerta === 'FALTANTE_DO', [final])

  const base = useMemo(() => {
    const marcaSet = new Set(marcasSel)
    return compras.rows.filter((r) => !marcaSet.size || (r.marca !== null && marcaSet.has(r.marca)))
  }, [compras.rows, marcasSel])

  const counts = useMemo(() => {
    const c = { todas: 0, FALTANTE_DO: 0, LIQUIDACION: 0, REVISAR: 0, sin: 0 }
    for (const r of base) {
      // Las alertas se cuentan siempre; "Todas" y "Sin alerta" respetan el filtro de pedido.
      if (r.alerta) c[r.alerta]++
      if (soloPedido && !relevante(r)) continue
      c.todas++
      if (!r.alerta) c.sin++
    }
    return c
  }, [base, soloPedido, relevante])

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return base.filter((r) => {
      // Al elegir una alerta concreta se ven todos sus artículos, tengan pedido o no.
      const porAlerta = alerta !== 'todas' && alerta !== 'sin'
      if (soloPedido && !porAlerta && !relevante(r)) return false
      if (soloEditados && edits.pedidoFinal[r.sku] === undefined) return false
      if (alerta === 'sin' ? r.alerta !== '' : alerta !== 'todas' && r.alerta !== alerta) return false
      if (needle && !r.sku.toLowerCase().includes(needle) && !(r.descripcion ?? '').toLowerCase().includes(needle)) return false
      return true
    })
  }, [base, q, alerta, soloPedido, soloEditados, relevante, edits.pedidoFinal])

  const totals = useMemo(() => {
    let lineas = 0
    let unidades = 0
    let valor = 0
    let margen = 0
    for (const r of rows) {
      const f = final(r)
      if (f <= 0) continue
      lineas++
      unidades += f
      valor += f * r.precioCompra
      margen += f * r.margenUnitario
    }
    return { lineas, unidades, valor, margen }
  }, [rows, final])

  const nEdits = Object.keys(edits.pedidoFinal).length
  const selected = sel ? compras.rows.find((r) => r.sku === sel) ?? null : null

  const columns = useMemo((): Column<CompraRow>[] => [
    { key: 'sku', header: 'SKU', width: 120, sort: (r) => r.sku, render: (r) => <span className="mono">{r.sku}</span> },
    { key: 'desc', header: 'Descripción', width: 260, sort: (r) => r.descripcion ?? '', render: (r) => <span className="ellipsis" title={r.descripcion ?? ''}>{r.descripcion ?? '—'}</span> },
    { key: 'marca', header: 'Marca', width: 110, sort: (r) => r.marca ?? '', render: (r) => r.marca ?? '—' },
    { key: 'alerta', header: 'Alerta', width: 100, sort: (r) => r.alerta, render: (r) => <AlertChip a={r.alerta} /> },
    { key: 'stock', header: 'Stock', width: 70, align: 'right', sort: (r) => r.stock, render: (r) => fmtInt(r.stock) },
    { key: 'recibir', header: 'Recibir', width: 74, align: 'right', sort: (r) => r.pendienteRecibir, title: 'Pendiente de recibir (compras, fabricación y tránsito)', render: (r) => fmtInt(r.pendienteRecibir) },
    { key: 'servir', header: 'Servir', width: 70, align: 'right', sort: (r) => r.pendienteServir, title: 'Pendiente de servir (cartera + reservas)', render: (r) => fmtInt(r.pendienteServir) },
    { key: 'disp', header: 'Disponible', width: 88, align: 'right', sort: (r) => r.disponibleTeorico, title: 'Disponible teórico = stock + recibir − servir', render: (r) => <span className={r.disponibleTeorico < 0 ? 'neg' : ''}>{fmtInt(r.disponibleTeorico)}</span> },
    { key: 'dem', header: 'Demanda', width: 82, align: 'right', sort: (r) => r.demandaPrevista, title: 'Demanda prevista en los meses de compra', render: (r) => fmtDec(r.demandaPrevista) },
    { key: 'mstock', header: 'Meses stock', width: 92, align: 'right', sort: (r) => r.mesesStock, render: (r) => fmtDec(r.mesesStock) },
    { key: 'prop', header: 'Propuesto', width: 84, align: 'right', sort: (r) => r.pedido, render: (r) => fmtInt(r.pedido) },
    {
      key: 'final', header: 'Pedido final', width: 104, align: 'right', sort: final,
      title: 'Cantidad que se exportará. Edítala para ajustar el pedido.',
      render: (r) => (
        <input
          className={`qty ${edits.pedidoFinal[r.sku] !== undefined ? 'edited' : ''}`}
          type="number"
          min={0}
          step={1}
          value={final(r)}
          aria-label={`Pedido final de ${r.sku}`}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            const v = e.target.value === '' ? 0 : Math.max(0, Math.round(Number(e.target.value)))
            p.onEdit(r.sku, v === r.pedido ? null : v)
          }}
        />
      ),
    },
    { key: 'valor', header: 'Valor', width: 104, align: 'right', sort: (r) => final(r) * r.precioCompra, render: (r) => fmtEur(final(r) * r.precioCompra) },
    { key: 'margen', header: 'Margen', width: 100, align: 'right', sort: (r) => final(r) * r.margenUnitario, render: (r) => fmtEur(final(r) * r.margenUnitario) },
  ], [edits.pedidoFinal, final, p.onEdit])

  const marcaHorizons = Object.entries(p.horizonByMarca)

  return (
    <section className="pedidos">
      <div className="toolbar">
        <input className="search" type="search" placeholder="Buscar SKU o descripción" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
        <div className="seg" role="group" aria-label="Filtrar por alerta">
          {(['todas', 'REVISAR', 'FALTANTE_DO', 'LIQUIDACION', 'sin'] as AlertFilter[]).map((a) => (
            <button key={a} type="button" className={alerta === a ? 'on' : ''} onClick={() => setAlerta(a)}
              title={a !== 'todas' && a !== 'sin' ? ALERT_INFO[a].help : undefined}>
              {a === 'todas' ? 'Todas' : a === 'sin' ? 'Sin alerta' : ALERT_INFO[a].label} <span className="count">{fmtInt(counts[a])}</span>
            </button>
          ))}
        </div>
        <div className="pop">
          <button type="button" onClick={() => setShowMarcas((v) => !v)} aria-expanded={showMarcas}>
            Marcas{marcasSel.length ? ` (${marcasSel.length})` : ''} ▾
          </button>
          {showMarcas && (
            <div className="pop-panel" role="dialog" aria-label="Filtrar por marca">
              <div className="pop-actions">
                <button type="button" className="link" onClick={() => setMarcasSel([])}>Todas</button>
                <button type="button" className="link" onClick={() => setShowMarcas(false)}>Cerrar</button>
              </div>
              <div className="pop-list">
                {p.marcas.map((m) => (
                  <label key={m} className="check">
                    <input type="checkbox" checked={marcasSel.includes(m)}
                      onChange={(e) => setMarcasSel((s) => (e.target.checked ? [...s, m] : s.filter((x) => x !== m)))} />
                    {m}
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="pop">
          <button type="button" onClick={() => setShowHorizon((v) => !v)} aria-expanded={showHorizon}
            title="Meses de compra específicos por marca (plazo del proveedor + revisión)">
            Meses por marca{marcaHorizons.length ? ` (${marcaHorizons.length})` : ''} ▾
          </button>
          {showHorizon && (
            <HorizonPanel marcas={p.marcas} value={p.horizonByMarca} global={p.horizonMonths}
              onChange={p.onHorizonByMarca} onClose={() => setShowHorizon(false)} />
          )}
        </div>
        <label className="check"><input type="checkbox" checked={soloPedido} onChange={(e) => setSoloPedido(e.target.checked)} /> Solo con pedido o a revisar</label>
        <label className="check"><input type="checkbox" checked={soloEditados} onChange={(e) => setSoloEditados(e.target.checked)} /> Solo editados ({nEdits})</label>
        {nEdits > 0 && <button type="button" className="link" onClick={p.onClearEdits}>Descartar ediciones</button>}
      </div>

      <div className="pedidos-body">
        <div className="table-wrap">
          <VirtualTable
            rows={rows}
            columns={columns}
            rowKey={(r) => r.sku}
            onRowClick={(r) => setSel(r.sku === sel ? null : r.sku)}
            selectedKey={sel}
            initialSort={{ key: 'valor', desc: true }}
            onSortedChange={setSorted}
            empty="Ningún artículo cumple los filtros"
          />
        </div>
        {selected && <Detail r={selected} final={final(selected)} nota={edits.notas[selected.sku] ?? ''} onNota={(n) => p.onNota(selected.sku, n)} onClose={() => setSel(null)} cutoff={compras.cutoff} />}
      </div>

      <div className="totals" aria-live="polite">
        <span><b>{fmtInt(totals.lineas)}</b> líneas</span>
        <span><b>{fmtInt(totals.unidades)}</b> unidades</span>
        <span>Valor <b>{fmtEur(totals.valor)}</b></span>
        <span>Margen <b>{fmtEur(totals.margen)}</b></span>
        <span className="muted small">Previsión con meses cerrados hasta {fmtPeriod(compras.cutoff)}</span>
        <button type="button" className="primary" disabled={p.exporting || totals.lineas === 0}
          onClick={() => p.onExport(sorted.map((r) => r.sku), true)}>
          {p.exporting ? 'Generando…' : 'Exportar pedido (Excel)'}
        </button>
      </div>
    </section>
  )
}

function HorizonPanel({ marcas, value, global, onChange, onClose }: {
  marcas: string[]; value: Record<string, number>; global: number
  onChange: (v: Record<string, number>) => void; onClose: () => void
}) {
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(value).map(([k, v]) => [k, String(v)])))
  const [filter, setFilter] = useState('')
  const apply = () => {
    const out: Record<string, number> = {}
    for (const [k, v] of Object.entries(draft)) {
      const n = Number(v.replace(',', '.'))
      if (v.trim() !== '' && Number.isFinite(n) && n > 0 && n <= 24) out[k] = n
    }
    onChange(out)
    onClose()
  }
  return (
    <div className="pop-panel wide" role="dialog" aria-label="Meses de compra por marca">
      <p className="muted small">Vacío = usa el valor general ({fmtDec(global)} meses).</p>
      <input type="search" placeholder="Buscar marca" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <div className="pop-list">
        {marcas.filter((m) => m.toLowerCase().includes(filter.toLowerCase())).map((m) => (
          <label key={m} className="map-row">
            <span>{m}</span>
            <input type="text" inputMode="decimal" placeholder={fmtDec(global)} value={draft[m] ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, [m]: e.target.value }))} aria-label={`Meses de compra de ${m}`} />
          </label>
        ))}
      </div>
      <div className="pop-actions">
        <button type="button" className="link" onClick={onClose}>Cancelar</button>
        <button type="button" className="primary" onClick={apply}>Aplicar y recalcular</button>
      </div>
    </div>
  )
}

function Detail({ r, final, nota, onNota, onClose, cutoff }: {
  r: CompraRow; final: number; nota: string; onNota: (n: string) => void; onClose: () => void; cutoff: number
}) {
  return (
    <aside className="detail" aria-label={`Detalle de ${r.sku}`}>
      <header>
        <div>
          <div className="mono">{r.sku}</div>
          <h3>{r.descripcion ?? '—'}</h3>
          <div className="muted small">{r.marca ?? 'Sin marca'}{r.estado ? ` · ${r.estado}` : ''}</div>
        </div>
        <button type="button" className="icon" onClick={onClose} aria-label="Cerrar detalle">✕</button>
      </header>
      {r.alerta && <AlertChip a={r.alerta} />}
      <p className="motivo">{r.motivo}</p>
      <h4>Unidades vendidas · 12 meses hasta {fmtPeriod(cutoff)}</h4>
      <Sparkline values={r.serie12} />
      <dl className="kv">
        <dt>Patrón</dt><dd>{r.patron}</dd>
        <dt>Tendencia</dt><dd>{r.tendencia} ({fmtPct(r.tendenciaPct)}/mes)</dd>
        <dt>Meses de compra</dt><dd>{fmtDec(r.mesesCompra)}</dd>
        <dt>Demanda prevista</dt><dd>{fmtDec(r.demandaPrevista)} uds ({fmtDec(r.demandaMensual)}/mes)</dd>
        <dt>Stock</dt><dd>{fmtInt(r.stock)}</dd>
        <dt>+ Pendiente recibir</dt><dd>{fmtInt(r.pendienteRecibir)}</dd>
        <dt>− Pendiente servir</dt><dd>{fmtInt(r.pendienteServir)} (cartera {fmtInt(r.cartera)} + reservas {fmtInt(r.reservas)})</dd>
        <dt>= Disponible teórico</dt><dd><b>{fmtInt(r.disponibleTeorico)}</b></dd>
        <dt>Pedido propuesto</dt><dd>{fmtInt(r.pedido)}</dd>
        <dt>Pedido final</dt><dd><b>{fmtInt(final)}</b></dd>
        <dt>Precio compra</dt><dd>{fmtEur(r.precioCompra)}</dd>
        <dt>Margen</dt><dd>{fmtPct(r.margen)}</dd>
        <dt>Demanda 12 meses</dt><dd>{fmtInt(r.demanda12M)}</dd>
        <dt>Ventas por año</dt><dd>{r.ventasAnio.map((v) => fmtInt(v)).join(' · ')}</dd>
      </dl>
      <label className="nota">
        <span>Nota para el pedido</span>
        <textarea value={nota} onChange={(e) => onNota(e.target.value)} rows={3} placeholder="Opcional: se incluye en el Excel" />
      </label>
    </aside>
  )
}
