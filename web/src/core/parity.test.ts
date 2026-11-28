/**
 * Paridad con la referencia Python: mismos datos anonimizados (fixtures/anon)
 * → mismos resultados que `tools/export_golden.py` (fixtures/golden).
 *
 * Los datos de prueba NO están en el repo (derivan de datos reales). Si faltan,
 * estos tests se saltan; para generarlos en local:
 *   python tools/make_fixtures.py && python tools/export_golden.py
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildClientesTable, buildZonasTable, MESES, type SeguimientoRow } from './clientes'
import { buildDatasets, type Datasets } from './columns'
import { calculateCompras, type CompraRow } from './compras'
import { parseCsv } from './csv'

const FIX = resolve(dirname(fileURLToPath(import.meta.url)), '../../../fixtures')
const TODAY = new Date(2026, 10, 28)
const ID_COLS = ['Artículo', 'Código Artículo', 'Cliente']

const csv = (name: string) =>
  parseCsv(readFileSync(resolve(FIX, 'anon', `${name}.csv`), 'utf8'), { stringColumns: ID_COLS })
const golden = (name: string) => JSON.parse(readFileSync(resolve(FIX, 'golden', name), 'utf8'))

const HAS_FIXTURES = ['anon/ventas.csv', 'golden/compras_H2_0.json'].every((f) => existsSync(resolve(FIX, f)))

const ds: Datasets | null = HAS_FIXTURES
  ? buildDatasets({
    ventas: csv('ventas'), stock: csv('stock'), recepciones: csv('recepciones'), inventario: csv('inventario'),
  })
  : null

/** Igualdad numérica con tolerancia relativa (sumas en distinto orden que pandas). */
function close(a: number | null, b: number | null, rel = 1e-9, abs = 1e-9): boolean {
  if (a === null || b === null) return a === b
  return Math.abs(a - b) <= Math.max(abs, rel * Math.max(Math.abs(a), Math.abs(b)))
}

type Diff = { key: string; field: string; ts: unknown; py: unknown }

function compare(key: string, pairs: [string, unknown, unknown][], diffs: Diff[]) {
  for (const [field, ts, py] of pairs) {
    const ok = typeof py === 'number' || py === null && typeof ts === 'number'
      ? close(ts as number | null, py as number | null)
      : (ts ?? null) === (py ?? null)
    if (!ok) diffs.push({ key, field, ts, py })
  }
}

const compraPairs = (r: CompraRow, g: Record<string, unknown>, year: number): [string, unknown, unknown][] => [
  ['Marca', r.marca, g['Marca']],
  ['Descripción', r.descripcion, g['Descripción']],
  ['Estado', r.estado, g['Estado']],
  ['Stock', r.stock, g['Stock']],
  ['Cartera', r.cartera, g['Cartera']],
  ['Reservas', r.reservas, g['Reservas']],
  ['Pendiente Servir', r.pendienteServir, g['Pendiente Servir']],
  ['Pendiente Recibir', r.pendienteRecibir, g['Pendiente Recibir']],
  ['Disponible Teorico', r.disponibleTeorico, g['Disponible Teorico']],
  ['Stock Valor', r.stockValor, g['Stock Valor']],
  ['Precio Compra', r.precioCompra, g['Precio Compra']],
  ['Margen', r.margen, g['Margen']],
  ['Precio Venta medio', r.precioVentaMedio, g['Precio Venta medio']],
  ['Meses activos', r.mesesActivos, g['Meses activos']],
  ['Meses con venta 12M', r.mesesConVenta12M, g['Meses con venta 12M']],
  ['Demanda 12M', r.demanda12M, g['Demanda 12M']],
  ['Demanda prevista', r.demandaPrevista, g['Demanda prevista meses de compra']],
  ['Demanda mensual', r.demandaMensual, g['Demanda mensual prevista']],
  ['Estacionalidad', r.factorEstacional, g['Estacionalidad']],
  ['Perfil estacional', r.fuenteEstacional, g['Perfil estacional']],
  ['Referencia', r.referencia, g['Referencia']],
  ['Tendencia %/mes', r.tendenciaPct, g['Tendencia %/mes']],
  ['Tendencia', r.tendencia, g['Tendencia']],
  ['Patrón', r.patron, g['Patrón demanda']],
  ['PEDIDO', r.pedido, g['PEDIDO']],
  ['Necesidad', r.necesidad, g['Necesidad']],
  ['Meses de Stock', r.mesesStock, g['Meses de Stock']],
  ['VALOR PEDIDO', r.valorPedido, g['VALOR PEDIDO']],
  ['MARGEN PEDIDO', r.margenPedido, g['MARGEN PEDIDO']],
  ['Alerta', r.alerta, g['Alerta']],
  ['Motivo', r.motivo, g['Motivo']],
  [`Ventas ${year - 2}`, r.ventasAnio[0], g[`Ventas ${year - 2}`]],
  [`Ventas ${year - 1}`, r.ventasAnio[1], g[`Ventas ${year - 1}`]],
  [`Ventas ${year}`, r.ventasAnio[2], g[`Ventas ${year}`]],
]

if (!HAS_FIXTURES) {
  describe.skip('paridad con Python (faltan fixtures/anon y fixtures/golden)', () => {
    it('genera los datos con tools/make_fixtures.py y tools/export_golden.py', () => {})
  })
} else {
describe.each([['compras_H2_0.json'], ['compras_H3_5.json'], ['compras_H2_0_sin_estacionalidad.json'], ['compras_H2_0_ajustes.json']])('compras %s', (file) => {
  const g = golden(file)
  const res = calculateCompras(ds!, {
    horizonMonths: g.horizon_months, today: TODAY, seasonal: g.seasonal,
    modosTemporada: g.modos_temporada ?? {}, referencias: g.referencias ?? {},
  })

  it('mismos SKUs en el mismo orden', () => {
    expect(res.rows.map((r) => r.sku)).toEqual(g.compras.map((r: { SKU: string }) => r.SKU))
  })

  it('mismas filas de margen excluidas', () => {
    expect(res.invalidMarginRows).toBe(g.invalid_margin_rows)
  })

  it('todas las columnas coinciden', () => {
    const diffs: Diff[] = []
    let compared = 0
    res.rows.forEach((r, i) => {
      const pairs = compraPairs(r, g.compras[i], res.year)
      compared += pairs.filter(([, , py]) => py !== undefined).length
      compare(r.sku, pairs, diffs)
    })
    expect(diffs.slice(0, 15)).toEqual([])
    // 34 columnas × 415 SKUs: el test compara de verdad, no contra `undefined`.
    expect(compared).toBe(34 * g.compras.length)
  })

  it('totales del pedido', () => {
    const pedidos = res.rows.filter((r) => r.pedido > 0)
    const gp = g.compras.filter((r: { PEDIDO: number }) => r.PEDIDO > 0)
    expect(pedidos.length).toBe(gp.length)
    expect(pedidos.length).toBeGreaterThan(100)
    const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
    expect(total(res.rows.map((r) => r.valorPedido)))
      .toBeCloseTo(total(g.compras.map((r: { 'VALOR PEDIDO': number }) => r['VALOR PEDIDO'])), 6)
  })
})

const seguimientoPairs = (r: SeguimientoRow, g: Record<string, unknown>, anios: [number, number]): [string, unknown, unknown][] => [
  ...MESES.filter((m) => m in g).map((m): [string, unknown, unknown] => [m, r.meses[m], g[m]]),
  ['Mes en curso', r.mesEnCurso, g['Mes en curso (parcial)']],
  ['YTD', r.ytd, g['YTD']],
  ['YTD_PY', r.ytdPy, g['YTD_PY']],
  ['Var_YTD_abs', r.varYtdAbs, g['Var_YTD_abs']],
  ['Var_YTD_%', r.varYtdPct, g['Var_YTD_%']],
  ['L3M', r.l3m, g['L3M']],
  ['L3M_PY', r.l3mPy, g['L3M_PY']],
  ['Var_L3M_YoY_%', r.varL3mPct, g['Var_L3M_YoY_%']],
  ['Pend_%/mes', r.pendPctMes, g['Pend_%/mes']],
  ['R2', r.r2, g['R2']],
  ['Meses_sin_compra', r.mesesSinCompra, g['Meses_sin_compra']],
  ['Tendencia', r.tendencia, g['Tendencia']],
  ['Cuota_%', r.cuotaPct, g['Cuota_%']],
  [`Año ${anios[0]}`, r.anios[0], g[`Año ${anios[0]}`]],
  [`Año ${anios[1]}`, r.anios[1], g[`Año ${anios[1]}`]],
  ['Ranking YTD', r.rankingYtd, g['Ranking YTD']],
  ['Ranking PY', r.rankingPy, g['Ranking PY']],
  ['Cambio Ranking', r.cambioRanking, g['Cambio Ranking']],
  ['Ticket Medio', r.ticketMedio, g['Ticket Medio']],
  ['Recurrencia %', r.recurrenciaPct, g['Recurrencia %']],
  ['ABC', r.abc, g['ABC']],
]

describe('clientes', () => {
  const g = golden('clientes.json')
  const res = buildClientesTable(ds!.ventas, TODAY)!

  it('mismo orden de clientes', () => {
    expect(res.rows.map((r) => r.cod)).toEqual(g.rows.map((r: { Cod: string }) => String(r.Cod)))
  })

  it('todas las columnas coinciden', () => {
    const diffs: Diff[] = []
    res.rows.forEach((r, i) => compare(r.cod, [
      ['Cliente', r.cliente, g.rows[i]['Cliente']],
      ['Zona', r.zona, g.rows[i]['Zona']],
      ...seguimientoPairs(r, g.rows[i], res.anios),
    ], diffs))
    expect(diffs.slice(0, 15)).toEqual([])
  })
})

describe('zonas', () => {
  const g = golden('zonas.json')
  const res = buildZonasTable(ds!.ventas, TODAY)!

  it('todas las columnas coinciden', () => {
    expect(res.rows.map((r) => r.zona)).toEqual(g.rows.map((r: { Zona: string }) => r.Zona))
    const diffs: Diff[] = []
    res.rows.forEach((r, i) => compare(r.zona, [
      ['Clientes Totales', r.clientesTotales, g.rows[i]['Clientes Totales']],
      ['Clientes Activos', r.clientesActivos, g.rows[i]['Clientes Activos']],
      ['Venta Media por Cliente', r.ventaMediaCliente, g.rows[i]['Venta Media por Cliente']],
      ...seguimientoPairs(r, g.rows[i], res.anios),
    ], diffs))
    expect(diffs.slice(0, 15)).toEqual([])
  })
})
}
