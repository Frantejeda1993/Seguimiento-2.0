/**
 * Seguimiento de clientes, zonas o representantes (de comisión): ranking, ABC, tendencia y
 * comparación con el año anterior, con tabla virtualizada, filtros instantáneos y detalle con
 * los artículos que más suben y bajan.
 */
import { useEffect, useMemo, useState } from 'react'
import type { ClienteRow, GrupoRow, RepresentanteRow, SeguimientoResult, SeguimientoRow, ZonaRow } from '../core/clientes'
import type { EngineClient } from '../worker/client'
import type { Drivers } from '../worker/engine'
import { CATEGORICAS, Kpi, LinesChart, RankBars } from './charts'
import { fmtDec, fmtEur0, fmtInt, fmtPeriod } from './format'
import { VirtualTable, type Column } from './VirtualTable'
import { Icon } from './Icon'

type Kind = 'clientes' | 'zonas' | 'representantes'
type Row = ClienteRow | ZonaRow | RepresentanteRow

const pct = (v: number | null) => (v === null ? 'nuevo' : `${v > 0 ? '+' : ''}${fmtDec(v)} %`)
const pctCls = (v: number | null) => (v === null ? 'muted' : v > 0.5 ? 'pos' : v < -0.5 ? 'neg' : '')
const idOf = (kind: Kind, r: Row) =>
  kind === 'clientes' ? (r as ClienteRow).cod : kind === 'zonas' ? (r as ZonaRow).zona : (r as RepresentanteRow).representante
const nameOf = (kind: Kind, r: Row) => (kind === 'clientes' ? (r as ClienteRow).cliente ?? (r as ClienteRow).cod : idOf(kind, r))
/** Valores relacionados: zona del cliente, representantes de la zona o zonas del representante. */
const relOf = (kind: Kind, r: Row): string[] =>
  kind === 'clientes' ? [(r as ClienteRow).zona] : kind === 'zonas' ? (r as ZonaRow).representantes : (r as RepresentanteRow).zonas
const lista = (l: string[]) => (l.length ? l.join(', ') : '—')

const TEXTOS: Record<Kind, {
  activos: string; inactivos: string; buscar: string; tipo: 'cliente' | 'zona' | 'representante'; relTodos: string; relLabel: string
}> = {
  clientes: {
    activos: 'Clientes activos', inactivos: 'Sin compra reciente o inactivos', buscar: 'Buscar cliente, código o zona',
    tipo: 'cliente', relTodos: 'Todas las zonas', relLabel: 'Zona',
  },
  zonas: {
    activos: 'Zonas activas', inactivos: 'Sin compra reciente o inactivas', buscar: 'Buscar zona o representante',
    tipo: 'zona', relTodos: 'Todos los representantes', relLabel: 'Representantes',
  },
  representantes: {
    activos: 'Representantes activos', inactivos: 'Sin compra reciente o inactivos', buscar: 'Buscar representante o zona',
    tipo: 'representante', relTodos: 'Todas las zonas', relLabel: 'Zonas',
  },
}

export function Seguimiento({ kind, data, client, marcas }: { kind: Kind; data: SeguimientoResult<Row>; client: EngineClient; marcas: string[] }) {
  const [q, setQ] = useState('')
  const [zona, setZona] = useState('')
  const [tendencia, setTendencia] = useState('')
  const [abc, setAbc] = useState<'' | 'A' | 'B' | 'C'>('')
  const [sel, setSel] = useState<string | null>(null)
  // Comparativa: hasta 6, cada uno con su color fijo según el orden en que se eligió.
  const [cmp, setCmp] = useState<string[]>([])
  const [verCmp, setVerCmp] = useState(false)
  const toggleCmp = (id: string) => setCmp((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < CATEGORICAS.length ? [...c, id] : c))
  const anio = Math.floor(data.end / 12)

  const zonas = useMemo(() => [...new Set(data.rows.flatMap((r) => relOf(kind, r)))].sort(), [kind, data])
  const tendencias = useMemo(() => [...new Set(data.rows.map((r) => r.tendencia))].sort(), [data])
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    return data.rows.filter((r) => {
      if (zona && !relOf(kind, r).includes(zona)) return false
      if (tendencia && r.tendencia !== tendencia) return false
      if (abc && r.abc !== abc) return false
      if (!t) return true
      return idOf(kind, r).toLowerCase().includes(t) || nameOf(kind, r).toLowerCase().includes(t) ||
        relOf(kind, r).some((x) => x.toLowerCase().includes(t))
    })
  }, [data, q, zona, tendencia, abc, kind])

  const k = useMemo(() => {
    let ytd = 0
    let ytdPy = 0
    let activos = 0
    let inactivos = 0
    for (const r of data.rows) {
      ytd += r.ytd
      ytdPy += r.ytdPy
      if (r.l3m > 0) activos++
      if (r.tendencia === 'Inactivo' || r.tendencia === 'Sin compra reciente') inactivos++
    }
    return { ytd, ytdPy, activos, inactivos }
  }, [data])

  const columns = useMemo((): Column<Row>[] => {
    const comunes: Column<Row>[] = [
      { key: 'rank', header: 'Ranking', width: 76, align: 'right', sort: (r) => r.rankingYtd, render: (r) => fmtInt(r.rankingYtd) },
      { key: 'abc', header: 'ABC', width: 52, align: 'center', sort: (r) => r.abc, render: (r) => <span className={`abc abc-${r.abc}`}>{r.abc}</span> },
      { key: 'ytd', header: `${anio}`, width: 104, align: 'right', sort: (r) => r.ytd, title: `Enero a ${fmtPeriod(data.end)}`, render: (r) => fmtEur0(r.ytd) },
      { key: 'ytdpy', header: `${anio - 1}`, width: 104, align: 'right', sort: (r) => r.ytdPy, title: 'Mismo periodo del año anterior', render: (r) => fmtEur0(r.ytdPy) },
      { key: 'var', header: 'Var.', width: 76, align: 'right', sort: (r) => r.varYtdPct ?? Infinity, render: (r) => <span className={pctCls(r.varYtdPct)}>{pct(r.varYtdPct)}</span> },
      { key: 'l3m', header: 'Últ. 3 meses', width: 104, align: 'right', sort: (r) => r.l3m, render: (r) => fmtEur0(r.l3m) },
      { key: 'varl3m', header: 'Var. 3m', width: 76, align: 'right', sort: (r) => r.varL3mPct ?? Infinity, title: 'Últimos 3 meses frente a los mismos del año anterior', render: (r) => <span className={pctCls(r.varL3mPct)}>{pct(r.varL3mPct)}</span> },
      { key: 'tend', header: 'Tendencia', width: 130, sort: (r) => r.tendencia, render: (r) => r.tendencia },
      { key: 'cambio', header: 'Cambio rank.', width: 96, align: 'right', sort: (r) => r.cambioRanking, title: 'Puestos ganados (+) o perdidos (−) respecto al año anterior', render: (r) => <span className={r.cambioRanking > 0 ? 'pos' : r.cambioRanking < 0 ? 'neg' : ''}>{r.cambioRanking > 0 ? '+' : ''}{fmtInt(r.cambioRanking)}</span> },
      { key: 'ticket', header: 'Ticket medio', width: 100, align: 'right', sort: (r) => r.ticketMedio, render: (r) => fmtEur0(r.ticketMedio) },
      { key: 'rec', header: 'Recurrencia', width: 92, align: 'right', sort: (r) => r.recurrenciaPct, title: 'Meses con compra sobre los meses del periodo', render: (r) => `${fmtDec(r.recurrenciaPct)} %` },
      { key: 'cuota', header: 'Cuota', width: 72, align: 'right', sort: (r) => r.cuotaPct, render: (r) => `${fmtDec(r.cuotaPct)} %` },
      { key: 'sin', header: 'Meses sin compra', width: 116, align: 'right', sort: (r) => r.mesesSinCompra, render: (r) => fmtInt(r.mesesSinCompra) },
    ]
    const check: Column<Row> = {
      key: 'cmp', header: '', width: 40, align: 'center', title: 'Marcar para comparar (hasta 6)',
      render: (r) => (
        <span className="cmp-check" onClick={(e) => e.stopPropagation()}>
          <input type="checkbox" checked={cmp.includes(idOf(kind, r))} aria-label={`Comparar ${nameOf(kind, r)}`}
            disabled={!cmp.includes(idOf(kind, r)) && cmp.length >= CATEGORICAS.length}
            onChange={() => toggleCmp(idOf(kind, r))} />
        </span>
      ),
    }
    if (kind === 'clientes') {
      return [
        check,
        { key: 'cliente', header: 'Cliente', width: 260, sort: (r) => (r as ClienteRow).cliente ?? '', render: (r) => <span className="ellipsis" title={(r as ClienteRow).cliente ?? ''}>{(r as ClienteRow).cliente ?? '—'}</span> },
        { key: 'cod', header: 'Código', width: 80, sort: (r) => (r as ClienteRow).cod, render: (r) => <span className="mono">{(r as ClienteRow).cod}</span> },
        { key: 'zona', header: 'Zona', width: 150, sort: (r) => (r as ClienteRow).zona, render: (r) => <span className="ellipsis">{(r as ClienteRow).zona}</span> },
        ...comunes,
      ]
    }
    const g = (r: Row) => r as GrupoRow
    const relTitle = kind === 'zonas'
      ? 'Representantes de comisión con ventas en la zona, de más a menos ventas'
      : 'Zonas en las que vende, de más a menos ventas'
    return [
      check,
      { key: 'nombre', header: kind === 'zonas' ? 'Zona' : 'Representante', width: 200, sort: (r) => idOf(kind, r), render: (r) => <span className="ellipsis" title={idOf(kind, r)}>{idOf(kind, r)}</span> },
      { key: 'rel', header: TEXTOS[kind].relLabel, width: 220, title: relTitle, sort: (r) => relOf(kind, r).join(', '), render: (r) => <span className="ellipsis" title={relOf(kind, r).join(', ')}>{lista(relOf(kind, r))}</span> },
      { key: 'clientes', header: 'Clientes', width: 80, align: 'right', sort: (r) => g(r).clientesTotales, render: (r) => fmtInt(g(r).clientesTotales) },
      { key: 'activos', header: 'Activos', width: 76, align: 'right', sort: (r) => g(r).clientesActivos, title: 'Clientes con compra en los últimos 3 meses', render: (r) => fmtInt(g(r).clientesActivos) },
      ...comunes,
      { key: 'media', header: 'Venta media cliente', width: 140, align: 'right', sort: (r) => g(r).ventaMediaCliente, render: (r) => fmtEur0(g(r).ventaMediaCliente) },
    ]
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, anio, data.end, cmp])

  const selected = sel ? data.rows.find((r) => idOf(kind, r) === sel) ?? null : null
  const varTotal = k.ytdPy > 0 ? ((k.ytd - k.ytdPy) / k.ytdPy) * 100 : null

  return (
    <section className="seguimiento">
      <div className="kpis compact">
        <Kpi label={TEXTOS[kind].activos} value={fmtInt(k.activos)} sub="con compra en los últimos 3 meses" />
        <Kpi label={TEXTOS[kind].inactivos} value={fmtInt(k.inactivos)} />
        <Kpi label={`Ventas ${anio} (ene–${fmtPeriod(data.end).slice(0, 3)})`} value={fmtEur0(k.ytd)}>
          <div className="delta"><span className={pctCls(varTotal)}>{pct(varTotal)}</span> <span className="muted">vs mismo periodo de {anio - 1}</span></div>
        </Kpi>
      </div>
      <div className="toolbar">
        <input className="search" type="search" placeholder={TEXTOS[kind].buscar}
          value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
        {zonas.length > 0 && (
          <select value={zona} onChange={(e) => setZona(e.target.value)} aria-label={TEXTOS[kind].relLabel}>
            <option value="">{TEXTOS[kind].relTodos}</option>
            {zonas.map((z) => <option key={z} value={z}>{z}</option>)}
          </select>
        )}
        <select value={tendencia} onChange={(e) => setTendencia(e.target.value)} aria-label="Tendencia">
          <option value="">Todas las tendencias</option>
          {tendencias.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <div className="seg" role="group" aria-label="Clase ABC">
          {(['', 'A', 'B', 'C'] as const).map((a) => (
            <button key={a || 'todas'} type="button" className={abc === a ? 'on' : ''} onClick={() => setAbc(a)}
              title={a === 'A' ? 'El 80 % de las ventas' : a === 'B' ? 'El siguiente 15 %' : a === 'C' ? 'El 5 % restante' : undefined}>
              {a || 'Todas'}
            </button>
          ))}
        </div>
        <span className="muted small">{fmtInt(rows.length)} de {fmtInt(data.rows.length)}</span>
        <button type="button" className={cmp.length >= 2 ? 'primary' : ''} disabled={cmp.length < 2}
          title="Marca de 2 a 6 en la primera columna" onClick={() => setVerCmp((v) => !v)}>
          {verCmp && cmp.length >= 2 ? 'Ocultar comparativa' : `Comparar (${cmp.length})`}
        </button>
        {cmp.length > 0 && <button type="button" className="link" onClick={() => { setCmp([]); setVerCmp(false) }}>Quitar marcas</button>}
      </div>
      {verCmp && cmp.length >= 2 && (
        <Comparativa kind={kind} rows={cmp.map((id) => data.rows.find((r) => idOf(kind, r) === id)).filter((r): r is Row => !!r)}
          end={data.end} onQuitar={toggleCmp} />
      )}
      <div className="pedidos-body">
        <div className="table-wrap">
          <VirtualTable rows={rows} columns={columns} rowKey={(r) => idOf(kind, r)} selectedKey={sel}
            onRowClick={(r) => setSel(idOf(kind, r) === sel ? null : idOf(kind, r))}
            initialSort={{ key: 'ytd', desc: true }} empty="Nada cumple los filtros" />
        </div>
        {selected && <SeguimientoDetail kind={kind} r={selected} end={data.end} anios={data.anios} client={client} marcas={marcas} onClose={() => setSel(null)} />}
      </div>
    </section>
  )
}

function SeguimientoDetail({ kind, r, end, anios, client, marcas, onClose }: {
  kind: Kind; r: Row; end: number; anios: [number, number]; client: EngineClient; marcas: string[]; onClose: () => void
}) {
  const [drivers, setDrivers] = useState<Drivers | null>(null)
  const id = idOf(kind, r)
  useEffect(() => {
    let vivo = true
    setDrivers(null)
    client.drivers({ tipo: TEXTOS[kind].tipo, ids: [id], marcas }).then((d) => vivo && setDrivers(d)).catch(() => undefined)
    return () => { vivo = false }
  }, [client, kind, id, marcas])
  const meses = Object.entries(r.meses).map(([label, value]) => ({ label, value }))
  const s: SeguimientoRow = r
  return (
    <aside className="detail" aria-label={`Detalle de ${nameOf(kind, r)}`}>
      <header>
        <div>
          {kind === 'clientes' && <div className="mono">{(r as ClienteRow).cod}</div>}
          <h3>{nameOf(kind, r)}</h3>
          <div className="muted small">
            {kind === 'clientes' ? (r as ClienteRow).zona : `${fmtInt((r as GrupoRow).clientesTotales)} clientes, ${fmtInt((r as GrupoRow).clientesActivos)} activos`}
            {' · '}Clase {s.abc} · puesto {fmtInt(s.rankingYtd)}
          </div>
        </div>
        <button type="button" className="icon" onClick={onClose} aria-label="Cerrar detalle"><Icon name="x" /></button>
      </header>
      <dl className="kv">
        <dt>Ventas {Math.floor(end / 12)} (ene–{fmtPeriod(end).slice(0, 3)})</dt><dd><b>{fmtEur0(s.ytd)}</b></dd>
        <dt>Mismo periodo {Math.floor(end / 12) - 1}</dt><dd>{fmtEur0(s.ytdPy)} <span className={pctCls(s.varYtdPct)}>({pct(s.varYtdPct)})</span></dd>
        <dt>Últimos 3 meses</dt><dd>{fmtEur0(s.l3m)} <span className={pctCls(s.varL3mPct)}>({pct(s.varL3mPct)})</span></dd>
        <dt>Mes en curso (parcial)</dt><dd>{fmtEur0(s.mesEnCurso)}</dd>
        <dt>Tendencia</dt><dd>{s.tendencia}</dd>
        {kind !== 'clientes' && <><dt>{TEXTOS[kind].relLabel}</dt><dd>{lista(relOf(kind, r))}</dd></>}
        <dt>Ticket medio</dt><dd>{fmtEur0(s.ticketMedio)}</dd>
        <dt>Recurrencia</dt><dd>{fmtDec(s.recurrenciaPct)} %</dd>
        <dt>Meses sin compra</dt><dd>{fmtInt(s.mesesSinCompra)}</dd>
        <dt>Año {anios[0]} · {anios[1]}</dt><dd>{fmtEur0(s.anios[0])} · {fmtEur0(s.anios[1])}</dd>
      </dl>
      <h4>Ventas por mes de {Math.floor(end / 12)}</h4>
      {meses.length ? <RankBars data={meses} fmt={fmtEur0} /> : <p className="muted">Sin meses cerrados este año.</p>}
      <h4>Artículos que más suben</h4>
      <DriverList list={drivers?.up} />
      <h4>Artículos que más bajan</h4>
      <DriverList list={drivers?.down} />
    </aside>
  )
}

function DriverList({ list }: { list: Drivers['up'] | undefined }) {
  if (!list) return <p className="muted small">Calculando…</p>
  const shown = list.filter((d) => d.deltaImporte !== 0)
  if (!shown.length) return <p className="muted small">Ninguno.</p>
  return (
    <table className="simple">
      <tbody>
        {shown.map((d) => (
          <tr key={d.articulo}>
            <td className="mono">{d.articulo}</td>
            <td className="ellipsis" title={d.descripcion ?? ''}>{d.descripcion ?? '—'}</td>
            <td className={`right ${d.deltaImporte > 0 ? 'pos' : 'neg'}`}>{d.deltaImporte > 0 ? '+' : ''}{fmtEur0(d.deltaImporte)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Varios clientes, zonas o representantes frente a frente: ventas por mes del año y métricas clave. */
function Comparativa({ kind, rows, end, onQuitar }: { kind: Kind; rows: Row[]; end: number; onQuitar: (id: string) => void }) {
  const anio = Math.floor(end / 12)
  const meses = Object.keys(rows[0]?.meses ?? {})
  const series = rows.map((r, i) => ({ name: nameOf(kind, r), color: CATEGORICAS[i], values: meses.map((m) => r.meses[m] ?? 0) }))
  const compacto = new Intl.NumberFormat('es-ES', { notation: 'compact', maximumFractionDigits: 1 })
  const filas: [string, (r: Row) => React.ReactNode][] = [
    [kind === 'clientes' ? 'Zona' : TEXTOS[kind].relLabel, (r) => lista(relOf(kind, r))],
    ['Ranking', (r) => fmtInt(r.rankingYtd)],
    ['Clase ABC', (r) => r.abc],
    [`Ventas ${anio}`, (r) => fmtEur0(r.ytd)],
    [`Mismo periodo ${anio - 1}`, (r) => fmtEur0(r.ytdPy)],
    ['Variación', (r) => <span className={pctCls(r.varYtdPct)}>{pct(r.varYtdPct)}</span>],
    ['Últimos 3 meses', (r) => fmtEur0(r.l3m)],
    ['Var. 3 meses', (r) => <span className={pctCls(r.varL3mPct)}>{pct(r.varL3mPct)}</span>],
    ['Tendencia', (r) => r.tendencia],
    ['Ticket medio', (r) => fmtEur0(r.ticketMedio)],
    ['Recurrencia', (r) => `${fmtDec(r.recurrenciaPct)} %`],
    ['Meses sin compra', (r) => fmtInt(r.mesesSinCompra)],
    ...(kind !== 'clientes' ? [['Clientes (activos)', (r: Row) => `${fmtInt((r as GrupoRow).clientesTotales)} (${fmtInt((r as GrupoRow).clientesActivos)})`] as [string, (r: Row) => React.ReactNode]] : []),
  ]
  return (
    <div className="card compare">
      <h4>Comparativa · ventas por mes de {anio} (hasta {fmtPeriod(end)})</h4>
      {meses.length ? (
        <LinesChart labels={meses} series={series} fmt={fmtEur0} fmtAxis={(v) => compacto.format(v)} />
      ) : <p className="muted">Aún no hay meses cerrados este año.</p>}
      <table className="simple">
        <thead>
          <tr>
            <th />
            {rows.map((r, i) => (
              <th key={idOf(kind, r)} className="right">
                <i className="swatch" style={{ background: CATEGORICAS[i] }} />{nameOf(kind, r)}{' '}
                <button type="button" className="icon" onClick={() => onQuitar(idOf(kind, r))} aria-label={`Quitar ${nameOf(kind, r)}`}><Icon name="x" /></button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map(([label, f]) => (
            <tr key={label}>
              <td className="muted">{label}</td>
              {rows.map((r) => <td key={idOf(kind, r)} className="right">{f(r)}</td>)}
            </tr>
          ))}
          {meses.map((m) => (
            <tr key={m}>
              <td className="muted">{m}</td>
              {rows.map((r) => <td key={idOf(kind, r)} className="right">{fmtEur0(r.meses[m] ?? 0)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
