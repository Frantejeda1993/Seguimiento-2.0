import { describe, expect, it } from 'vitest'
import { buildDatasets, type RawRow } from './columns'
import { calculateCompras, clasificarLiquidacion } from './compras'

const TODAY = new Date(2026, 10, 28)

function ventas(sku: string, marca: string, perMonth: number): RawRow[] {
  const rows: RawRow[] = []
  for (let m = 1; m <= 10; m++) {
    rows.push({
      'Artículo': sku, 'Clave 1': marca, 'Descripción Artículo': sku, 'Precio Coste': 10,
      'Nombre Cliente': 'Cliente', Cliente: 1, 'Año Factura': 2026, 'Mes Factura': m,
      'Importe Neto': 20 * perMonth, 'Unidades Venta': perMonth, 'CR5: % Margen s/Venta + Marketing': 30,
    })
  }
  return rows
}

const stock = (sku: string, s: number): RawRow => ({
  'Artículo': sku, 'Situación': null, Stock: s, Cartera: 0, Reservas: 0,
  'Pendiente Recibir Compra': 0, 'Pendiente Entrar Fabricación': 0, 'En Tránsito': 0,
})

describe('calculateCompras', () => {
  const ds = buildDatasets({
    ventas: [...ventas('A', 'MARCA1', 10), ...ventas('B', 'MARCA2', 10)],
    stock: [stock('A', 5), stock('B', 5)],
  })

  it('aplica el horizonte global', () => {
    const res = calculateCompras(ds, { horizonMonths: 2, today: TODAY })
    expect(res.rows.map((r) => [r.sku, r.mesesCompra, r.pedido])).toEqual([['A', 2, 15], ['B', 2, 15]])
  })

  it('aplica un horizonte específico por marca', () => {
    const res = calculateCompras(ds, { horizonMonths: 2, today: TODAY, horizonByMarca: { MARCA2: 3 } })
    const b = res.rows.find((r) => r.sku === 'B')!
    expect([b.mesesCompra, b.pedido, b.demandaMensual]).toEqual([3, 25, 10])
    expect(b.motivo).toContain('en 3 meses')
    expect(res.rows.find((r) => r.sku === 'A')!.pedido).toBe(15)
  })
})

describe('clasificarLiquidacion', () => {
  it('separa sin demanda, lenta y con salida', () => {
    expect(clasificarLiquidacion(50, 0)).toEqual({ tipo: 'sin-demanda', meses: null })
    expect(clasificarLiquidacion(120, 60)).toEqual({ tipo: 'lenta', meses: 24 })      // 5/mes → 24 meses
    expect(clasificarLiquidacion(30, 60)).toEqual({ tipo: 'con-salida', meses: 6 })   // 5/mes → 6 meses
    expect(clasificarLiquidacion(60, 60).tipo).toBe('con-salida')                       // justo 12 meses
  })
})
