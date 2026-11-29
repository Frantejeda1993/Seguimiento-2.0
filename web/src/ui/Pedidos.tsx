/** Pantalla de pedido: revisar, ajustar y exportar las cantidades a comprar. */
import { useCallback, useMemo, useState } from 'react'
import type { Alerta, CompraRow, ComprasResult, Liquidacion, Referencia } from '../core/compras'
import type { SeasonalMode } from '../core/forecast'
import { fmtDec, fmtDec2, fmtEur, fmtInt, fmtPct, fmtPeriod } from './format'

const fmtFecha = (iso: string) => iso.split('-').reverse().join('/')
import { VirtualTable, type Column } from './VirtualTable'
import { Icon } from './Icon'
const ORIGEN = { Artículo: 'del artículo', Marca: 'de la marca', Empresa: 'de toda la empresa' } as const

export interface Edits {
  pedidoFinal: Record<string, number>
  notas: Record<string, string>
}

interface Props {
  compras: ComprasResult
  marcas: string[]
  /** Filtro de marca común a toda la app (vacío = todas). */
  marcasSel: string[]
  edits: Edits
  onEdit: (sku: string, pedido: number | null) => void
  onNota: (sku: string, nota: string) => void
  onClearEdits: () => void
  horizonByMarca: Record<string, number>
  horizonMonths: number
  onHorizonByMarca: (m: Record<string, number>) => void
  onExport: (skus: string[], soloConPedido: boolean, completo: boolean) => void
  exporting: boolean
  /** Ajustes por artículo compartidos. */
  modos: Record<string, SeasonalMode>
  referencias: Record<string, Referencia>
  onModo: (sku: string, modo: SeasonalMode) => void
  onReferencia: (sku: string, ref: Referencia | null) => void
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

const LIQ_INFO: Record<Liquidacion, { label: string; help: string }> = {
  'sin-demanda': { label: 'Sin demanda', help: 'No se ha vendido nada en los últimos 12 meses: hay que liquidarlo activamente.' },
  lenta: { label: 'Lenta', help: 'Al ritmo de los últimos 12 meses tardaría más de 12 meses en venderse.' },
  'con-salida': { label: 'Con salida', help: 'Al ritmo de los últimos 12 meses se vende en 12 meses o menos.' },
  parado: {
    label: 'Activo sin ventas',
    help: 'No está descatalogado, pero tiene stock y no ha vendido nada en 12 meses; no se está comprando, no tiene pedidos de clientes y no ha entrado en los últimos 6 meses.',
  },
}

/** Alerta y, en las de liquidar, cuánta salida tiene el stock. */
function AlertCell({ r }: { r: CompraRow }) {
  if (!r.liquidacion) return <AlertChip a={r.alerta} />
  const i = LIQ_INFO[r.liquidacion]
  return (
    <span className="alert-cell" title={i.help}>
      <AlertChip a="LIQUIDACION" />
      <span className={`liq liq-${r.liquidacion}`}>
        {i.label}{r.mesesParaVender !== null ? ` · ${r.mesesParaVender >= 100 ? '+99' : fmtInt(Math.ceil(r.mesesParaVender))} m` : ''}
      </span>
    </span>
  )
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
  const [soloPedido, setSoloPedido] = useState(true)
  const [soloEditados, setSoloEditados] = useState(false)
  const [sel, setSel] = useState<string | null>(null)
  const [soloNuevos, setSoloNuevos] = useState(false)
  const [liq, setLiq] = useState<'' | Liquidacion>('')
  const [showHorizon, setShowHorizon] = useState(false)
  const [sorted, setSorted] = useState<CompraRow[]>([])

  const final = useCallback((r: CompraRow) => edits.pedidoFinal[r.sku] ?? r.pedido, [edits.pedidoFinal])
  /** Vista de compra: con pedido o con una alerta que exige decidir (no las de liquidar). */
  const relevante = useCallback((r: CompraRow) => final(r) > 0 || r.alerta === 'REVISAR' || r.alerta === 'FALTANTE_DO', [final])

  const base = useMemo(() => {
    const marcaSet = new Set(p.marcasSel)
    return compras.rows.filter((r) => !marcaSet.size || (r.marca !== null && marcaSet.has(r.marca)))
  }, [compras.rows, p.marcasSel])


  const counts = useMemo(() => {
    const c = { todas: 0, FALTANTE_DO: 0, LIQUIDACION: 0, REVISAR: 0, sin: 0 }
    for (const r of base) {
      // Las alertas se cuentan siempre; "Todas" y "Sin alerta" respetan el filtro de pedido.
      // "Liquidar" incluye los activos sin ventas (`liquidacion` sin alerta de cálculo).
      if (r.alerta && r.alerta !== 'LIQUIDACION') c[r.alerta]++
      if (r.liquidacion) c.LIQUIDACION++
      if (soloPedido && !relevante(r)) continue
      c.todas++
      if (!r.alerta && !r.liquidacion) c.sin++
    }
    return c
  }, [base, soloPedido, relevante])

  // Nuevos dentro de la vista actual (respeta "Solo con pedido o a revisar").
  const nNuevos = useMemo(() => base.filter((r) => r.nuevo && (!soloPedido || relevante(r))).length, [base, soloPedido, relevante])

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return base.filter((r) => {
      // Al elegir una alerta concreta se ven todos sus artículos, tengan pedido o no.
      const porAlerta = alerta !== 'todas' && alerta !== 'sin'
      if (soloPedido && !porAlerta && !relevante(r)) return false
      if (soloEditados && edits.pedidoFinal[r.sku] === undefined) return false
      if (soloNuevos && !r.nuevo) return false
      if (alerta === 'LIQUIDACION' && liq && r.liquidacion !== liq) return false
      if (alerta === 'LIQUIDACION' ? !r.liquidacion
        : alerta === 'sin' ? r.alerta !== '' || !!r.liquidacion
          : alerta !== 'todas' && r.alerta !== alerta) return false
      if (needle && !r.sku.toLowerCase().includes(needle) && !(r.descripcion ?? '').toLowerCase().includes(needle)) return false
      return true
    })
  }, [base, q, alerta, liq, soloPedido, soloEditados, soloNuevos, relevante, edits.pedidoFinal])

  // Resumen de lo que hay que liquidar (con el filtro de marca), valorado a precio de compra.
  const liquidar = useMemo(() => {
    const c = { 'sin-demanda': { n: 0, uds: 0, valor: 0 }, lenta: { n: 0, uds: 0, valor: 0 }, 'con-salida': { n: 0, uds: 0, valor: 0 }, parado: { n: 0, uds: 0, valor: 0 } }
    for (const r of base) {
      if (!r.liquidacion) continue
      const x = c[r.liquidacion]
      x.n++
      x.uds += r.unidadesLiquidar
      x.valor += r.valorLiquidar
    }
    return c
  }, [base])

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
    {
      key: 'sku', header: 'SKU', width: 168, sort: (r) => r.sku,
      render: (r) => <span className="sku-cell"><span className="mono">{r.sku}</span><NuevoChip r={r} /></span>,
    },
    { key: 'desc', header: 'Descripción', width: 260, sort: (r) => r.descripcion ?? '', render: (r) => <span className="ellipsis" title={r.descripcion ?? ''}>{r.descripcion ?? '—'}</span> },
    { key: 'marca', header: 'Marca', width: 110, sort: (r) => r.marca ?? '', render: (r) => r.marca ?? '—' },
    {
      key: 'alerta', header: 'Alerta', width: 196, render: (r) => <AlertCell r={r} />,
      // Ordena por alerta y, dentro de liquidar, de menos a más salida.
      sort: (r) => `${r.alerta}|${r.liquidacion === 'sin-demanda' ? 0 : r.liquidacion === 'lenta' ? 1 : r.liquidacion ? 2 : 3}|${String(Math.round(9999 - (r.mesesParaVender ?? 9999))).padStart(4, '0')}`,
    },
    { key: 'stock', header: 'Stock', width: 70, align: 'right', sort: (r) => r.stock, render: (r) => fmtInt(r.stock) },
    { key: 'recibir', header: 'Recibir', width: 74, align: 'right', sort: (r) => r.pendienteRecibir, title: 'Pendiente de recibir (compras, fabricación y tránsito)', render: (r) => fmtInt(r.pendienteRecibir) },
    { key: 'servir', header: 'Servir', width: 70, align: 'right', sort: (r) => r.pendienteServir, title: 'Pendiente de servir (cartera + reservas)', render: (r) => fmtInt(r.pendienteServir) },
    { key: 'disp', header: 'Disponible', width: 88, align: 'right', sort: (r) => r.disponibleTeorico, title: 'Disponible teórico = stock + recibir − servir', render: (r) => <span className={r.disponibleTeorico < 0 ? 'neg' : ''}>{fmtInt(r.disponibleTeorico)}</span> },
    { key: 'dem', header: 'Demanda', width: 82, align: 'right', sort: (r) => r.demandaPrevista, title: 'Demanda prevista en los meses de compra', render: (r) => fmtDec(r.demandaPrevista) },
    {
      key: 'temp', header: 'Temporada', width: 90, align: 'right', sort: (r) => r.factorEstacional,
      title: 'Ventas de los meses de compra frente a un mes medio, según el año anterior (×1 = sin ajuste)',
      render: (r) => r.fuenteEstacional
        ? <span className={r.factorEstacional >= 1.05 ? 'pos' : r.factorEstacional <= 0.95 ? 'neg' : ''} title={`Perfil ${ORIGEN[r.fuenteEstacional]}`}>×{fmtDec2(r.factorEstacional)}</span>
        : <span className="muted">—</span>,
    },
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
          <button type="button" onClick={() => setShowHorizon((v) => !v)} aria-expanded={showHorizon}
            title="Meses de compra específicos por marca (plazo del proveedor + revisión)">
            Meses por marca{marcaHorizons.length ? ` (${marcaHorizons.length})` : ''} <Icon name="chevronDown" size={14} />
          </button>
          {showHorizon && (
            <HorizonPanel marcas={p.marcas} value={p.horizonByMarca} global={p.horizonMonths}
              onChange={p.onHorizonByMarca} onClose={() => setShowHorizon(false)} />
          )}
        </div>
        <label className="check"><input type="checkbox" checked={soloPedido} onChange={(e) => setSoloPedido(e.target.checked)} /> Solo con pedido o a revisar</label>
        <label className="check"><input type="checkbox" checked={soloEditados} onChange={(e) => setSoloEditados(e.target.checked)} /> Solo editados ({nEdits})</label>
        <label className="check" title="Empezaron a venderse en los últimos 6 meses, o aún no han vendido pero tienen compras en camino">
          <input type="checkbox" checked={soloNuevos} onChange={(e) => setSoloNuevos(e.target.checked)} /> Solo nuevos ({fmtInt(nNuevos)})
        </label>
        {nEdits > 0 && <button type="button" className="link" onClick={p.onClearEdits}>Descartar ediciones</button>}
      </div>

      {alerta === 'LIQUIDACION' && (
        <div className="toolbar liq-bar">
          <span className="muted small">Stock a liquidar (valorado a coste) según lo vendido en los últimos 12 meses:</span>
          <div className="seg" role="group" aria-label="Salida del stock a liquidar">
            <button type="button" className={liq === '' ? 'on' : ''} onClick={() => setLiq('')}>Todas</button>
            {(Object.keys(LIQ_INFO) as Liquidacion[]).map((k) => (
              <button key={k} type="button" className={liq === k ? 'on' : ''} onClick={() => setLiq(k)} title={LIQ_INFO[k].help}>
                {LIQ_INFO[k].label} <span className="count">{fmtInt(liquidar[k].n)}</span>
                <span className="muted small"> · {fmtEur(liquidar[k].valor)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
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
        {selected && (
          <Detail r={selected} final={final(selected)} nota={edits.notas[selected.sku] ?? ''} onNota={(n) => p.onNota(selected.sku, n)}
            onClose={() => setSel(null)} cutoff={compras.cutoff} rows={compras.rows}
            modo={p.modos[selected.sku] ?? 'Auto'} onModo={(m) => p.onModo(selected.sku, m)}
            referencia={p.referencias[selected.sku] ?? null} onReferencia={(ref) => p.onReferencia(selected.sku, ref)} />
        )}
      </div>

      <div className="totals" aria-live="polite">
        <span><b>{fmtInt(totals.lineas)}</b> líneas</span>
        <span><b>{fmtInt(totals.unidades)}</b> unidades</span>
        <span>Valor <b>{fmtEur(totals.valor)}</b></span>
        <span>Margen <b>{fmtEur(totals.margen)}</b></span>
        <span className="muted small" title="Del mes en curso solo se prevé lo que queda: lo ya vendido está descontado del stock">
          Cubre del {fmtFecha(compras.cobertura.desde)} al {fmtFecha(compras.cobertura.hasta)} · meses cerrados hasta {fmtPeriod(compras.cutoff)}
        </span>
        <button type="button" className="primary" disabled={p.exporting || totals.lineas === 0}
          onClick={() => p.onExport(sorted.map((r) => r.sku), true, false)}>
          {p.exporting ? 'Generando…' : 'Exportar pedido (Excel)'}
        </button>
        <button type="button" disabled={p.exporting} title="Pedido, clientes y zonas en un mismo Excel"
          onClick={() => p.onExport(sorted.map((r) => r.sku), true, true)}>
          Exportar todo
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

function Detail({ r, final, nota, onNota, onClose, cutoff, rows, modo, onModo, referencia, onReferencia }: {
  r: CompraRow; final: number; nota: string; onNota: (n: string) => void; onClose: () => void; cutoff: number
  rows: CompraRow[]; modo: SeasonalMode; onModo: (m: SeasonalMode) => void
  referencia: Referencia | null; onReferencia: (r: Referencia | null) => void
}) {
  return (
    <aside className="detail" aria-label={`Detalle de ${r.sku}`}>
      <header>
        <div>
          <div className="mono">{r.sku}</div>
          <h3>{r.descripcion ?? '—'}</h3>
          <div className="muted small">{r.marca ?? 'Sin marca'}{r.estado ? ` · ${r.estado}` : ''}</div>
        </div>
        <button type="button" className="icon" onClick={onClose} aria-label="Cerrar detalle"><Icon name="x" /></button>
      </header>
      {(r.alerta || r.nuevo) && <div className="chips">{r.alerta && <AlertCell r={r} />}<NuevoChip r={r} /></div>}
      {r.liquidacion && (
        <p className="muted small">
          A liquidar: {fmtInt(r.unidadesLiquidar)} uds ({fmtEur(r.valorLiquidar)} a coste).
          {' '}Vendidas en 12 meses: {fmtInt(r.demanda12M)}.
          {r.mesesParaVender !== null ? ` Al ritmo actual se venderían en unos ${fmtInt(Math.ceil(r.mesesParaVender))} meses.` : ' Sin ventas: no saldrá sola.'}
          {r.liquidacion === 'parado' ? ' No está descatalogado: confirmar antes de liquidar.' : ''}
        </p>
      )}
      <p className="motivo">{r.motivo}</p>
      <h4>Unidades vendidas · 12 meses hasta {fmtPeriod(cutoff)}</h4>
      <Sparkline values={r.serie12} />
      <TemporadaPanel r={r} cutoff={cutoff} modo={modo} onModo={onModo} />
      <ReferenciaPanel key={r.sku} r={r} rows={rows} referencia={referencia} onSave={onReferencia} />
      <dl className="kv">
        <dt>Patrón</dt><dd>{r.patron}</dd>
        <dt>Vende desde</dt><dd>{r.mesesVendiendo ? `${fmtPeriod(cutoff - r.mesesVendiendo + 1)} (${fmtInt(r.mesesVendiendo)} meses)` : 'Aún no ha vendido'}</dd>
        <dt>Tendencia</dt><dd>{r.tendencia} ({fmtPct(r.tendenciaPct)}/mes)</dd>
        <dt>Meses de compra</dt><dd>{fmtDec(r.mesesCompra)}</dd>
        <dt>Temporada</dt><dd>{r.fuenteEstacional ? <>×{fmtDec2(r.factorEstacional)} (perfil {ORIGEN[r.fuenteEstacional]})</> : 'Sin ajuste'}</dd>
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

const MODO_LABEL: Record<SeasonalMode, string> = {
  Auto: 'Automático (recomendado)', Artículo: 'Perfil del propio artículo', Marca: 'Perfil de la marca',
  Empresa: 'Perfil de toda la empresa', No: 'Sin temporada',
}

/** Perfil de temporada aplicado (12 barras: cada mes frente a un mes medio) y selector del modo. */
function TemporadaPanel({ r, cutoff, modo, onModo }: { r: CompraRow; cutoff: number; modo: SeasonalMode; onModo: (m: SeasonalMode) => void }) {
  const max = r.perfil ? Math.max(...r.perfil, 1.2) : 1
  return (
    <section className="panel-block">
      <h4>Temporada</h4>
      <select value={modo} onChange={(e) => onModo(e.target.value as SeasonalMode)} aria-label={`Temporada de ${r.sku}`}>
        {(Object.keys(MODO_LABEL) as SeasonalMode[]).map((m) => <option key={m} value={m}>{MODO_LABEL[m]}</option>)}
      </select>
      {r.perfil ? (
        <>
          <div className="season-bars" role="img" aria-label="Ventas de cada mes frente a un mes medio">
            {r.perfil.map((v, i) => (
              <div key={i} title={`${fmtPeriod(cutoff - 11 + i)}: ×${fmtDec2(v)}`}>
                <span style={{ height: `${(v / max) * 100}%` }} className={v >= 1.05 ? 'up' : v <= 0.95 ? 'down' : ''} />
                <small>{fmtPeriod(cutoff - 11 + i).slice(0, 3)}</small>
              </div>
            ))}
          </div>
          <p className="muted small">
            Los meses de compra venden ×{fmtDec2(r.factorEstacional)} respecto a un mes medio (perfil {r.fuenteEstacional ? ORIGEN[r.fuenteEstacional] : ''}).
          </p>
        </>
      ) : (
        <p className="muted small">
          {modo === 'No' ? 'Desactivada para este artículo.'
            : modo === 'Auto' ? 'Sin ajuste: no hay un patrón de temporada fiable (hacen falta unos 30 meses de historia que se repitan).'
              : 'Ese perfil no existe o no es fiable para este artículo: se calcula sin temporada.'}
        </p>
      )}
    </section>
  )
}

const COLORES = new Set(['black', 'white', 'blue', 'red', 'green', 'grey', 'gray', 'pink', 'purple', 'yellow', 'orange', 'negro',
  'blanco', 'azul', 'rojo', 'verde', 'gris', 'rosa', 'silver', 'gold', 'beige', 'navy', 'brown', 'marron', 'teal'])
const tokens = (t: string | null) => new Set((t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .split(/[^a-z0-9]+/).filter((x) => x.length > 1 && !COLORES.has(x)))

/** Artículo de referencia para artículos nuevos: sugerencias de la misma marca por descripción. */
function ReferenciaPanel({ r, rows, referencia, onSave }: {
  r: CompraRow; rows: CompraRow[]; referencia: Referencia | null; onSave: (ref: Referencia | null) => void
}) {
  const [tipo, setTipo] = useState<Referencia['tipo']>('parecido')
  const [ref, setRef] = useState('')
  const [pct, setPct] = useState(100)
  const [q, setQ] = useState('')
  const bySku = useMemo(() => new Map(rows.map((x) => [x.sku, x])), [rows])
  const sugerencias = useMemo(() => {
    const t = tokens(r.descripcion)
    const text = q.trim().toLowerCase()
    const pool = rows.filter((x) => x.sku !== r.sku && x.demanda12M > 0 && (text
      ? x.sku.toLowerCase().includes(text) || (x.descripcion ?? '').toLowerCase().includes(text)
      : x.marca === r.marca))
    const score = (x: CompraRow) => {
      const u = tokens(x.descripcion)
      let inter = 0
      for (const k of u) if (t.has(k)) inter++
      return inter / (t.size + u.size - inter || 1)
    }
    return pool.map((x) => ({ x, s: score(x) })).sort((a, b) => b.s - a.s || b.x.demanda12M - a.x.demanda12M).slice(0, 6)
  }, [rows, r.sku, r.descripcion, r.marca, q])

  if (referencia) {
    const otro = bySku.get(referencia.ref)
    return (
      <section className="panel-block">
        <h4>Artículo de referencia</h4>
        <p>
          {referencia.tipo === 'sustituye' ? 'Sustituye a' : 'Se comporta como'} <b className="mono">{referencia.ref}</b>
          {referencia.tipo === 'parecido' ? ` al ${fmtInt((referencia.factor ?? 1) * 100)} %` : ''}
          {otro?.descripcion ? <span className="muted"> · {otro.descripcion}</span> : null}
        </p>
        <p className="muted small">
          {r.referencia ? `Aplicada: ${r.referencia}.`
            : referencia.tipo === 'parecido' ? 'Ya no se aplica: el artículo tiene 6 meses de ventas propias.'
              : 'No se aplica: el artículo de referencia no tiene ventas en el periodo.'}
        </p>
        <button type="button" className="link" onClick={() => onSave(null)}>Quitar referencia</button>
      </section>
    )
  }
  const valid = bySku.has(ref) && ref !== r.sku
  return (
    <section className="panel-block">
      <h4>Artículo de referencia</h4>
      <p className="muted small">Para artículos nuevos: usa la venta de otro artículo mientras este no tenga historia propia.</p>
      <div className="ref-form">
        <select value={tipo} onChange={(e) => setTipo(e.target.value as Referencia['tipo'])} aria-label="Tipo de referencia">
          <option value="parecido">Se comporta como…</option>
          <option value="sustituye">Sustituye a… (hereda su historial)</option>
        </select>
        <input type="search" placeholder="Buscar SKU o descripción" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar artículo de referencia" />
        <ul className="ref-list">
          {sugerencias.map(({ x }) => (
            <li key={x.sku}>
              <button type="button" className={`link ${ref === x.sku ? 'on' : ''}`} onClick={() => setRef(x.sku)}>
                <span className="mono">{x.sku}</span> {x.descripcion ?? ''} <span className="muted">· {fmtInt(x.demanda12M)} uds/12m</span>
              </button>
            </li>
          ))}
          {!sugerencias.length && <li className="muted small">Sin sugerencias: busca por SKU o descripción.</li>}
        </ul>
        {tipo === 'parecido' && (
          <label className="small">
            Al <input type="number" min={10} max={300} step={10} value={pct} onChange={(e) => setPct(Number(e.target.value))} aria-label="Porcentaje de la venta del artículo de referencia" /> % de su venta
          </label>
        )}
        <button type="button" className="primary" disabled={!valid}
          onClick={() => onSave(tipo === 'parecido' ? { tipo, ref, factor: Math.max(0.1, pct / 100) } : { tipo, ref })}>
          {valid ? `Usar ${ref}` : 'Elige un artículo'}
        </button>
      </div>
    </section>
  )
}

/** Marca de artículo nuevo: empezó a venderse hace 6 meses o menos, o aún no ha vendido. */
function NuevoChip({ r }: { r: CompraRow }) {
  if (!r.nuevo) return null
  return r.nuevo === 'nuevo'
    ? <span className="chip chip-nuevo" title={`Empezó a venderse hace ${r.mesesVendiendo} ${r.mesesVendiendo === 1 ? 'mes' : 'meses'}`}>Nuevo</span>
    : <span className="chip chip-nuevo" title="Aún no ha vendido; tiene compras en camino">Nuevo · sin ventas</span>
}
