import { describe, expect, it } from 'vitest'
import type { Venta } from './columns'
import type { CompraRow } from './compras'
import { buildDashboard, variacion } from './dashboard'
import { period } from './periods'

const v = (anio: number, mes: number, importe: number, extra: Partial<Venta> = {}): Venta => ({
  articulo: 'A', marca: 'M1', descripcion: 'Artículo A', precioCoste: 1, nombreCliente: 'C', cliente: '1',
  anio, mes, importe, unidades: importe / 10, margenRaw: 30, zona: null, repComision: null, dia: null, ...extra,
})
const row = (extra: Partial<CompraRow>): CompraRow => ({
  sku: 'A', marca: 'M1', stock: 0, pendienteRecibir: 0, pendienteServir: 0, precioCompra: 0, precioVentaMedio: 0,
  stockValor: 0, mesesStock: null, alerta: '', ...extra,
} as CompraRow)

describe('buildDashboard', () => {
  const ventas = [
    v(2025, 9, 100), v(2025, 10, 200), v(2025, 11, 50, { dia: 5 }), v(2025, 11, 70, { dia: 20 }),
    v(2026, 1, 10), v(2026, 9, 300), v(2026, 10, 400),
    v(2026, 11, 90, { dia: 3 }), v(2026, 11, 30, { dia: 10 }),
    v(2026, 10, 1000, { marca: 'M2', articulo: 'B' }),
  ]
  const cutoff = period(2026, 10)

  it('usa el último mes cerrado y compara periodos iguales', () => {
    const d = buildDashboard(ventas, [], cutoff)
    expect(d.mes.actual.importe).toBe(1400)          // octubre 2026 (A + B)
    expect(d.mes.anterior.importe).toBe(300)         // septiembre 2026
    expect(d.mes.anioAnterior.importe).toBe(200)     // octubre 2025
    expect(d.ytd.actual.importe).toBe(1710)          // ene-oct 2026
    expect(d.ytd.anioAnterior.importe).toBe(300)     // ene-oct 2025
  })

  it('mes en curso: hasta el mismo día del año anterior', () => {
    const d = buildDashboard(ventas, [], cutoff)
    expect(d.enCurso.hastaDia).toBe(10)
    expect(d.enCurso.actual.importe).toBe(120)
    expect(d.enCurso.anioAnterior?.importe).toBe(50) // solo hasta el día 10 de noviembre de 2025
  })

  it('sin fecha no compara el mes en curso', () => {
    const d = buildDashboard(ventas.map((x) => ({ ...x, dia: null })), [], cutoff)
    expect(d.enCurso.hastaDia).toBeNull()
    expect(d.enCurso.anioAnterior).toBeNull()
  })

  it('filtra por marca y calcula serie, top, stock y cobertura', () => {
    const rows = [
      row({ stock: 2, pendienteServir: 5, precioVentaMedio: 10, pendienteRecibir: 3, precioCompra: 4, stockValor: 8, mesesStock: 0.5 }),
      row({ sku: 'B', marca: 'M2', mesesStock: 5 }),
    ]
    const d = buildDashboard(ventas, rows, cutoff, ['M1'])
    expect(d.mes.actual.importe).toBe(400)
    expect(d.serie.at(-1)).toEqual({ periodo: cutoff, importe: 400, unidades: 40 })
    expect(d.top.importe.map((t) => t.sku)).toEqual(['A'])
    expect(d.stock).toMatchObject({ valor: 8, recibirValor: 12, servirValor: 50, sinCubrirUds: 3, sinCubrirValor: 30 })
    expect(d.cobertura).toEqual({ critico: 1, bajo: 0, normal: 0, alto: 0 })
  })

  it('variación', () => {
    expect(variacion(120, 100)).toBeCloseTo(0.2)
    expect(variacion(5, 0)).toBeNull()
  })
})
