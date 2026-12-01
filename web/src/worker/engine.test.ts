import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { readXlsx } from '../core/xlsx'
import { writeXlsx } from '../core/xlsxWrite'
import { Engine, type ComputeResult } from './engine'

const ventasCols = ['Artículo', 'Clave 1', 'Descripción Artículo', 'Precio Coste', 'Nombre Cliente', 'Cliente',
  'Año Factura', 'Mes Factura', 'Importe Neto', 'Unidades Venta', 'CR5: % Margen s/Venta + Marketing', 'Representante del cliente']
const stockCols = ['\nArtículo', '\nSituación', '\nStock', '\nCartera', '\nReservas', 'Pendiente Recibir\nCompra',
  'Pendiente Entrar\nFabricación', 'En\nTránsito']

function xlsx(columns: string[], rows: unknown[][]): ArrayBuffer {
  const bytes = writeXlsx([{ name: 'Hoja', columns: columns.map((header) => ({ header })), rows }])
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

const ventas: unknown[][] = []
for (let m = 1; m <= 10; m++) {
  ventas.push(['A', 'MARCA1', 'Artículo A', 10, 'Cliente 1', 1, 2026, m, 200, 10, 30, 'ZONA 1', 'REP A'])
  ventas.push(['B', 'MARCA2', 'Artículo B', 5, 'Cliente 2', 2, 2026, m, 50, 5, 20, 'ZONA 2', 'REP B'])
}

describe('Engine', () => {
  const engine = new Engine()
  const parsed = engine.parse([
    { name: 'ventas.xlsx', data: xlsx([...ventasCols, 'Representante Comisión'], ventas) },
    { name: 'stock.xlsx', data: xlsx(stockCols, [['A', null, 5, 0, 0, 0, 0, 0], ['B', 'D - DESCATALOGADO', 3, 0, 0, 0, 0, 0]]) },
  ])

  it('reconoce los ficheros, también con saltos de línea en las cabeceras', () => {
    expect(parsed.map((p) => [p.name, p.kind, p.rowCount])).toEqual([['ventas.xlsx', 'ventas', 20], ['stock.xlsx', 'stock', 2]])
  })

  it('calcula y exporta el pedido con las cantidades editadas', () => {
    const r = engine.compute({
      assignment: { ventas: 'ventas.xlsx', stock: 'stock.xlsx' }, horizonMonths: 2, horizonByMarca: {},
      today: '2026-11-28', overrides: {}, extraMarginAliases: [],
    }) as ComputeResult
    expect(r.ok).toBe(true)
    const a = r.compras.rows.find((x) => x.sku === 'A')!
    expect(a.pedido).toBe(15)
    const b = r.compras.rows.find((x) => x.sku === 'B')!
    expect(b.alerta).toBe('LIQUIDACION')
    // Vendió 50 uds en 12 meses y tiene 3: sale sola en menos de un mes.
    expect([b.liquidacion, b.unidadesLiquidar, b.mesesParaVender]).toEqual(['con-salida', 3, 3 / (50 / 12)])
    expect(r.compras.rows.find((x) => x.sku === 'A')!.liquidacion).toBeNull()
    expect(r.dashboard.liquidar['con-salida']).toEqual({ n: 1, uds: 3, valor: 15 })
    expect(b.valorLiquidar).toBe(15)
    expect(r.clientes?.rows.length).toBe(2)
    expect(r.zonas?.rows.map((z) => z.zona).sort()).toEqual(['ZONA 1', 'ZONA 2'])

    const out = readXlsx(engine.exportPedido({ skus: ['B', 'A'], pedidoFinal: { A: 12 }, notas: { A: 'Confirmar plazo' }, soloConPedido: true }))
    expect(out.rows).toHaveLength(1)
    const row = out.rows[0]
    expect([row['SKU'], row['Pedido propuesto'], row['Pedido final'], row['Nota']]).toEqual(['A', 15, 12, 'Confirmar plazo'])
    expect(row['Valor pedido final']).toBeCloseTo(120)
    // 12 uds × 20 €/ud de venta × 30% = 72 €
    expect(row['Margen pedido final']).toBeCloseTo(72)
  })

  it('exportación completa: pedido, clientes, zonas y representantes', () => {
    const bytes = engine.exportPedido({ skus: ['A', 'B'], pedidoFinal: {}, notas: {}, soloConPedido: false, completo: true })
    const files = Object.keys(unzipSync(bytes))
    expect(files.filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/.test(f))).toHaveLength(4)
    expect(strFromU8(unzipSync(bytes)['xl/workbook.xml'])).toMatch(/Pedido[\s\S]*Clientes[\s\S]*Zonas[\s\S]*Representantes/)
  })

  it('top 20 en Excel con dos hojas', () => {
    const z = unzipSync(engine.exportTop([]))
    expect(strFromU8(z['xl/workbook.xml'])).toMatch(/Top unidades[\s\S]*Top importe/)
    expect(readXlsx(engine.exportTop(['MARCA2'])).rows.map((r) => r['SKU'])).toEqual(['B'])
  })

  it('vista filtrada por marca: clientes, zonas y dashboard solo con esas ventas', () => {
    const v = engine.vista(['MARCA2'])
    expect(v.clientes?.rows.map((r) => r.cod)).toEqual(['2'])
    expect(v.zonas?.rows.map((r) => [r.zona, r.representantes])).toEqual([['ZONA 2', ['REP B']]])
    expect(v.representantes?.rows.map((r) => [r.representante, r.zonas])).toEqual([['REP B', ['ZONA 2']]])
    expect(engine.drivers({ tipo: 'representante', ids: ['REP A'], marcas: [] }).up.map((d) => d.articulo)).toEqual(['A'])
    expect(v.dashboard.mes.actual.importe).toBe(50)
    expect(engine.vista([]).clientes?.rows).toHaveLength(2)
    expect(engine.drivers({ tipo: 'cliente', ids: ['1'], marcas: ['MARCA2'] }).up).toEqual([])
  })

  it('marca como nuevos los que empezaron a vender hace 6 meses o menos', () => {
    const e = new Engine()
    const filas: unknown[][] = []
    for (let m = 1; m <= 10; m++) filas.push(['A', 'MARCA1', 'Viejo', 10, 'C1', 1, 2026, m, 200, 10, 30, 'ZONA 1'])
    for (let m = 8; m <= 10; m++) filas.push(['N', 'MARCA1', 'Nuevo', 10, 'C1', 1, 2026, m, 100, 5, 30, 'ZONA 1'])
    e.parse([
      { name: 'v.xlsx', data: xlsx(ventasCols, filas) },
      { name: 's.xlsx', data: xlsx(stockCols, [['A', null, 5, 0, 0, 0, 0, 0], ['N', null, 2, 0, 0, 0, 0, 0], ['S', null, 0, 0, 0, 4, 0, 0], ['P', null, 9, 0, 0, 0, 0, 0]]) },
    ])
    const r = e.compute({ assignment: { ventas: 'v.xlsx', stock: 's.xlsx' }, horizonMonths: 2, horizonByMarca: {}, today: '2026-11-28', overrides: {}, extraMarginAliases: [] }) as ComputeResult
    const by = Object.fromEntries(r.compras.rows.map((x) => [x.sku, x]))
    // S: sin ventas y con compra en camino (lanzamiento); P: stock sin ventas ni compras (stock parado).
    expect([by.A.nuevo, by.N.nuevo, by.S.nuevo, by.P.nuevo]).toEqual([null, 'nuevo', 'sin-ventas', null])
    // P no está descatalogado pero no vende: se propone liquidar como "activo sin ventas", sin cambiar su alerta.
    expect([by.P.liquidacion, by.P.alerta, by.P.unidadesLiquidar]).toEqual(['parado', '', 9])
    expect([by.A.liquidacion, by.N.liquidacion, by.S.liquidacion]).toEqual([null, null, null])
    expect(r.dashboard.liquidar.parado.n).toBe(1)
    expect(by.N.mesesVendiendo).toBe(3)
  })

  it('dashboard y artículos que suben o bajan por cliente', () => {
    expect(engine.dashboard(['MARCA1']).mes.actual.importe).toBe(200)
    const d = engine.drivers({ tipo: 'cliente', ids: ['1'] })
    expect(d.up.map((x) => x.articulo)).toEqual(['A'])
  })

  it('pide asignar columnas cuando faltan', () => {
    const e = new Engine()
    e.parse([
      { name: 'v.xlsx', data: xlsx(ventasCols.map((c) => (c === 'Importe Neto' ? 'Facturado' : c)), ventas) },
      { name: 's.xlsx', data: xlsx(stockCols, [['A', null, 5, 0, 0, 0, 0, 0]]) },
    ])
    const req = { assignment: { ventas: 'v.xlsx', stock: 's.xlsx' }, horizonMonths: 2, horizonByMarca: {}, today: '2026-11-28', extraMarginAliases: [] }
    const bad = e.compute({ ...req, overrides: {} })
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(bad.issues[0].missing).toEqual(['Importe Neto'])
    expect(e.compute({ ...req, overrides: { Ventas: { 'Importe Neto': 'Facturado' } } }).ok).toBe(true)
  })

  it('histórico + fichero reciente; un mes incompleto del fichero no sustituye al guardado', () => {
    const cols = [...ventasCols, 'Fecha Factura']
    const fila = (m: number, d: number, uds: number) =>
      ['A', 'MARCA1', 'Artículo A', 10, 'Cliente 1', 1, 2026, m, 20 * uds, uds, 30, 'ZONA 1', `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/2026`]
    const completo: unknown[][] = []
    for (let m = 1; m <= 10; m++) completo.push(fila(m, 2, 6), fila(m, 20, 4))
    const e = new Engine()
    e.parse([
      { name: 'todo.xlsx', data: xlsx(cols, completo) },
      { name: 'parcial.xlsx', data: xlsx(cols, [fila(10, 20, 4)]) },
      { name: 's.xlsx', data: xlsx(stockCols, [['A', null, 5, 0, 0, 0, 0, 0]]) },
    ])
    const meses = e.prepareHistory('todo.xlsx', {}, []) as { mes: string; datos: string }[]
    expect(meses).toHaveLength(10)
    e.setHistory(meses)
    const req = { horizonMonths: 2, horizonByMarca: {}, today: '2026-11-28', overrides: {}, extraMarginAliases: [] }
    const soloHistorico = e.compute({ ...req, assignment: { stock: 's.xlsx' } }) as ComputeResult
    const conParcial = e.compute({ ...req, assignment: { ventas: 'parcial.xlsx', stock: 's.xlsx' } }) as ComputeResult
    expect(soloHistorico.compras.rows[0].pedido).toBe(15)
    expect(conParcial.compras.rows[0].pedido).toBe(15)
    expect(conParcial.fuente.avisos).toHaveLength(1)
    expect(conParcial.fuente.fichero).toEqual([])
  })
})
