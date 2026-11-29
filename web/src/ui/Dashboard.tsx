/**
 * Dashboard: ventas, stock y pedido con una única fecha de corte (el último mes cerrado
 * de los datos). Cada indicador dice exactamente qué periodo compara.
 */
import { useMemo, useState } from 'react'
import type { CompraRow } from '../core/compras'
import { variacion, type Dashboard as DashboardData, type TopSku } from '../core/dashboard'
import type { EngineClient } from '../worker/client'
import { Delta, Kpi, PairedBars, RankBars } from './charts'
import { fmtEur0, fmtInt, fmtPeriod } from './format'
import type { Edits } from './Pedidos'

const corto = (p: number) => `${fmtPeriod(p).slice(0, 3)} ${String(Math.floor(p / 12)).slice(2)}`
const compacto = new Intl.NumberFormat('es-ES', { notation: 'compact', maximumFractionDigits: 1 })

export function Dashboard({ client, data, sel, rows, edits }: {
  client: EngineClient; data: DashboardData; sel: string[]; rows: CompraRow[]; edits: Edits
}) {
  const [medida, setMedida] = useState<'importe' | 'unidades'>('importe')
  const [error, setError] = useState<string | null>(null)
  const [exportando, setExportando] = useState(false)
  const descargarTop = async () => {
    setExportando(true)
    try {
      const bytes = await client.exportTop(sel)
      const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `top20_${fmtPeriod(data.cutoff).replace(' ', '_')}.xlsx`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setExportando(false)
    }
  }


  const pedido = useMemo(() => {
    const set = new Set(sel)
    let lineas = 0
    let valor = 0
    let margen = 0
    const porMarca = new Map<string, number>()
    for (const r of rows) {
      if (set.size && (r.marca === null || !set.has(r.marca))) continue
      const f = edits.pedidoFinal[r.sku] ?? r.pedido
      if (f <= 0) continue
      lineas++
      valor += f * r.precioCompra
      margen += f * r.margenUnitario
      const m = r.marca ?? 'Sin marca'
      porMarca.set(m, (porMarca.get(m) ?? 0) + f * r.precioCompra)
    }
    const marcasTop = [...porMarca.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([label, value]) => ({ label, value }))
    return { lineas, valor, margen, marcasTop }
  }, [rows, edits, sel])

  const d = data
  const c = d.cutoff
  const fmtM = medida === 'importe' ? fmtEur0 : (v: number) => `${fmtInt(v)} uds`
  const porPeriodo = new Map(d.serie.map((s) => [s.periodo, s]))
  const barras = Array.from({ length: 12 }, (_, i) => c - 11 + i).map((p) => ({
    label: fmtPeriod(p).slice(0, 3),
    tooltip: `${fmtPeriod(p)} frente a ${fmtPeriod(p - 12)}`,
    actual: porPeriodo.get(p)?.[medida] ?? 0,
    anterior: porPeriodo.get(p - 12)?.[medida] ?? 0,
  }))
  const ec = d.enCurso
  const totalCob = d.cobertura.critico + d.cobertura.bajo + d.cobertura.normal + d.cobertura.alto

  return (
    <section className="dashboard">
      <div className="toolbar">
        {sel.length > 0 && <span className="chip chip-filtro">{sel.length === 1 ? sel[0] : `${sel.length} marcas`}</span>}
        <span className="muted small">
          Fecha de corte: último mes cerrado, <b>{fmtPeriod(c)}</b>. Las comparaciones son siempre entre periodos iguales.
        </span>
      </div>
      {error && <div className="banner error">{error}</div>}

      <div className="dash-body">
        <h3>Ventas</h3>
        <div className="kpis">
          <Kpi label={`Ventas ${fmtPeriod(c)}`} value={fmtEur0(d.mes.actual.importe)} sub={`${fmtInt(d.mes.actual.unidades)} unidades`}
            help="Importe neto facturado en el último mes cerrado">
            <Delta v={variacion(d.mes.actual.importe, d.mes.anterior.importe)} label={`vs ${corto(c - 1)}`} />
            <Delta v={variacion(d.mes.actual.importe, d.mes.anioAnterior.importe)} label={`vs ${corto(c - 12)}`} />
          </Kpi>
          <Kpi label={`Acumulado ${Math.floor(c / 12)}`} value={fmtEur0(d.ytd.actual.importe)}
            sub={`${fmtPeriod(d.ytd.desde).slice(0, 3)}–${fmtPeriod(c).slice(0, 3)} · ${fmtInt(d.ytd.actual.unidades)} uds`}
            help="De enero al último mes cerrado. No incluye el mes en curso, que está incompleto.">
            <Delta v={variacion(d.ytd.actual.importe, d.ytd.anioAnterior.importe)}
              label={`vs ${fmtPeriod(d.ytd.desde - 12).slice(0, 3)}–${corto(c - 12)}`} />
          </Kpi>
          <Kpi label={`${fmtPeriod(ec.periodo)} (en curso)`} value={fmtEur0(ec.actual.importe)}
            sub={ec.hastaDia !== null ? `Del 1 al ${ec.hastaDia}` : 'El fichero no trae fecha de factura'}
            help="Mes en curso hasta el último día con ventas, comparado con los mismos días">
            {ec.hastaDia !== null && ec.anioAnterior && ec.mesAnterior ? (
              <>
                <Delta v={variacion(ec.actual.importe, ec.anioAnterior.importe)} label={`vs 1–${ec.hastaDia} ${corto(ec.periodo - 12)}`} />
                <Delta v={variacion(ec.actual.importe, ec.mesAnterior.importe)} label={`vs 1–${ec.hastaDia} ${corto(ec.periodo - 1)}`} />
              </>
            ) : <div className="delta muted">Sin día de factura no se compara: sería un mes parcial frente a uno completo.</div>}
          </Kpi>
        </div>

        <div className="card">
          <div className="card-head">
            <h4>Ventas por mes · últimos 12 meses cerrados frente a los mismos meses del año anterior</h4>
            <div className="seg" role="group" aria-label="Medida">
              <button type="button" className={medida === 'importe' ? 'on' : ''} onClick={() => setMedida('importe')}>Importe</button>
              <button type="button" className={medida === 'unidades' ? 'on' : ''} onClick={() => setMedida('unidades')}>Unidades</button>
            </div>
          </div>
          <PairedBars data={barras} fmt={fmtM} fmtAxis={(v) => compacto.format(v)}
            labels={[`${corto(c - 11)} – ${corto(c)}`, `${corto(c - 23)} – ${corto(c - 12)}`]} />
        </div>

        <h3>Stock y compras</h3>
        <div className="kpis">
          <Kpi label="Stock valorado" value={fmtEur0(d.stock.valor)} help="Inventario valorado (o stock × precio de compra si no se cargó el inventario)" />
          <Kpi label="Pendiente de recibir" value={fmtEur0(d.stock.recibirValor)} sub={`${fmtInt(d.stock.recibirUds)} unidades`}
            help="Compras, fabricación y tránsito, valorados al precio de compra de los últimos 12 meses (el mismo que el pedido)" />
          <Kpi label="Pendiente de servir" value={fmtEur0(d.stock.servirValor)} sub={`${fmtInt(d.stock.servirUds)} unidades`}
            help="Cartera + reservas, valoradas al precio medio de venta de los últimos 12 meses">
            <div className="delta muted">Sin stock que lo cubra: {fmtInt(d.stock.sinCubrirUds)} uds ({fmtEur0(d.stock.sinCubrirValor)})</div>
          </Kpi>
          <Kpi label="Pedido final" value={fmtEur0(pedido.valor)} sub={`${fmtInt(pedido.lineas)} líneas · margen ${fmtEur0(pedido.margen)}`}
            help="Con las cantidades editadas en la pantalla de pedido" />
        </div>

        <div className="grid-2">
          <div className="card">
            <h4>Cobertura de stock</h4>
            <p className="muted small">Artículos comprables con demanda prevista, según los meses que cubre su disponible. {fmtInt(totalCob)} artículos.</p>
            <ul className="status-list">
              <li><span className="status critical">● Crítico</span> menos de 1 mes <b>{fmtInt(d.cobertura.critico)}</b></li>
              <li><span className="status serious">● Bajo</span> de 1 a 2 meses <b>{fmtInt(d.cobertura.bajo)}</b></li>
              <li><span className="status good">● Normal</span> de 2 a 4 meses <b>{fmtInt(d.cobertura.normal)}</b></li>
              <li><span className="status high">● Alto</span> 4 meses o más <b>{fmtInt(d.cobertura.alto)}</b></li>
            </ul>
          </div>
          <div className="card">
            <h4>Stock a liquidar</h4>
            <p className="muted small">Según lo vendido en los últimos 12 meses. Valorado a coste (precio de compra o inventario valorado).</p>
            <p className="muted small">Descatalogados u obsoletos:</p>
            <ul className="status-list liq-list">
              <li><span className="status critical">● Sin demanda</span> nada en 12 meses <b>{fmtInt(d.liquidar['sin-demanda'].n)} · {fmtEur0(d.liquidar['sin-demanda'].valor)}</b></li>
              <li><span className="status serious">● Lenta</span> más de 12 meses <b>{fmtInt(d.liquidar.lenta.n)} · {fmtEur0(d.liquidar.lenta.valor)}</b></li>
              <li><span className="status good">● Con salida</span> 12 meses o menos <b>{fmtInt(d.liquidar['con-salida'].n)} · {fmtEur0(d.liquidar['con-salida'].valor)}</b></li>
              <li><span className="status high">● Activo sin ventas</span> no descatalogado <b>{fmtInt(d.liquidar.parado.n)} · {fmtEur0(d.liquidar.parado.valor)}</b></li>
            </ul>
          </div>
          <div className="card">
            <h4>Pedido final por marca · 10 mayores</h4>
            {pedido.marcasTop.length ? <RankBars data={pedido.marcasTop} fmt={fmtEur0} /> : <p className="muted">No hay pedido.</p>}
          </div>
        </div>

        <div className="section-head">
          <h3>Artículos más vendidos · {corto(c - 11)} – {corto(c)}</h3>
          <button type="button" disabled={exportando} onClick={() => void descargarTop()}>
            {exportando ? 'Generando…' : 'Descargar top 20 (Excel)'}
          </button>
        </div>
        <div className="grid-2">
          <TopTable title="Por unidades" rows={d.top.unidades} />
          <TopTable title="Por importe" rows={d.top.importe} />
        </div>
      </div>
    </section>
  )
}

function TopTable({ title, rows }: { title: string; rows: TopSku[] }) {
  return (
    <div className="card">
      <h4>{title}</h4>
      <table className="simple">
        <colgroup><col style={{ width: 28 }} /><col style={{ width: 110 }} /><col /><col style={{ width: 80 }} /><col style={{ width: 104 }} /></colgroup>
        <thead><tr><th>#</th><th>SKU</th><th>Descripción</th><th className="right">Unidades</th><th className="right">Importe</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.sku}>
              <td className="muted">{i + 1}</td>
              <td className="mono">{r.sku}</td>
              <td className="ellipsis" title={r.descripcion ?? ''}>{r.descripcion ?? '—'}</td>
              <td className="right">{fmtInt(r.unidades)}</td>
              <td className="right">{fmtEur0(r.importe)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
