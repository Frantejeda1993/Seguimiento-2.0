import { describe, expect, it } from 'vitest'
import { buildDatasets, type RawRow } from './columns'
import { calculateCompras } from './compras'
import {
  canonicalizeVentas, CANON, decodeMonth, encodeMonth, mergeVentas, mesesCaducados, planUpload, splitByMonth,
  type MonthSummary,
} from './historico'
import { period } from './periods'

function venta(y: number, m: number, d: number, sku = 'A', unidades = 10): RawRow {
  return {
    '\nArtículo': sku, 'Clave 1': 'M1', 'Descripción Artículo': sku, 'Precio Coste': 10, 'Nombre Cliente': 'C',
    Cliente: 1, 'Año Factura': y, 'Mes Factura': m, 'Fecha Factura': `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`,
    'Importe Neto': 20 * unidades, 'Unidades Venta': unidades, 'CR5: % Margen s/Venta + Marketing': 30,
    'Representante del cliente': 'Z1', 'Stock Disponible': 4,
  }
}

const TODAY_P = period(2026, 11)

describe('canonicalizeVentas', () => {
  it('pasa a cabeceras estándar y conserva zona y fecha', () => {
    const [r] = canonicalizeVentas([venta(2026, 3, 5)])
    expect(r[CANON.articulo]).toBe('A')
    expect(r[CANON.margen]).toBe(30)
    expect(r[CANON.zona]).toBe('Z1')
    expect(r[CANON.fecha]).toBe('05/03/2026')
    expect('Stock Disponible' in r).toBe(false)
  })
})

describe('encode/decode', () => {
  it('ida y vuelta sin pérdidas, con resumen del mes', () => {
    const rows = canonicalizeVentas([venta(2026, 3, 5), venta(2026, 3, 28, 'B', 2)])
    const enc = encodeMonth('2026-03', rows)
    expect(decodeMonth(enc.datos)).toEqual(rows)
    expect([enc.filas, enc.importe, enc.unidades, enc.minDia, enc.maxDia]).toEqual([2, 240, 12, 5, 28])
    expect(encodeMonth('2026-03', rows).hash).toBe(enc.hash)
    expect(encodeMonth('2026-03', rows.slice(0, 1)).hash).not.toBe(enc.hash)
  })
})

describe('planUpload', () => {
  const base = (mes: string, hash: string, minDia = 1): MonthSummary =>
    ({ mes, filas: 10, importe: 100, unidades: 5, minDia, maxDia: 28, hash, version: 1 })
  const index = { '2026-08': base('2026-08', 'h8'), '2026-10': base('2026-10', 'h10') }

  it('clasifica cada mes', () => {
    const plan = planUpload(index, [
      base('2026-07', 'x'),           // no estaba → nuevo
      base('2026-08', 'h8'),          // igual
      base('2026-08', 'otro'),        // cerrado con cambios → conflicto
      base('2026-10', 'otro'),        // mes anterior → reemplazar sin preguntar
      base('2026-10', 'otro', 15),    // empieza el día 15 → parcial
      base('2026-11', 'x'),           // mes en curso y nuevo → nuevo
    ], TODAY_P)
    expect(plan.map((p) => [p.mes, p.accion, p.automatico])).toEqual([
      ['2026-07', 'nuevo', true], ['2026-08', 'igual', true], ['2026-08', 'conflicto', false],
      ['2026-10', 'reemplazar', true], ['2026-10', 'parcial', false], ['2026-11', 'nuevo', true],
    ])
    // Mismas cifras: el cambio está en otras columnas (p. ej. una columna nueva).
    expect(plan[2].motivo).toMatch(/Representante Comisión/)
    expect(planUpload(index, [{ ...base('2026-08', 'otro'), importe: 90 }], TODAY_P)[0].motivo).toMatch(/revisar/)
  })

  it('retención de 36 meses', () => {
    expect(mesesCaducados({ '2023-10': base('2023-10', 'a'), '2023-11': base('2023-11', 'b'), '2026-01': base('2026-01', 'c') }, TODAY_P))
      .toEqual(['2023-10'])
  })
})

describe('mergeVentas', () => {
  it('lo subido sustituye a lo guardado y el cálculo es el mismo que con el fichero completo', () => {
    const full: RawRow[] = []
    for (let m = 1; m <= 10; m++) full.push(venta(2026, m, 3, 'A', 10), venta(2026, m, 9, 'B', m))
    const canon = canonicalizeVentas(full)
    const meses = splitByMonth(canon)
    // Histórico: enero-septiembre con un valor antiguo distinto en septiembre; subida: septiembre-octubre.
    const historico = new Map([...meses].filter(([k]) => k <= '2026-09'))
    historico.set('2026-09', canonicalizeVentas([venta(2026, 9, 3, 'A', 999)]))
    const subido = new Map([...meses].filter(([k]) => k >= '2026-09'))
    const merged = mergeVentas(historico, subido)
    expect(merged).toHaveLength(full.length)

    const stock = [{ 'Artículo': 'A', 'Situación': null, Stock: 0, Cartera: 0, Reservas: 0, 'Pendiente Recibir Compra': 0, 'Pendiente Entrar Fabricación': 0, 'En Tránsito': 0 }]
    const today = new Date(2026, 10, 28)
    const a = calculateCompras(buildDatasets({ ventas: full, stock }), { horizonMonths: 2, today })
    const b = calculateCompras(buildDatasets({ ventas: merged, stock }), { horizonMonths: 2, today })
    expect(b.rows.map((r) => [r.sku, r.pedido, r.motivo])).toEqual(a.rows.map((r) => [r.sku, r.pedido, r.motivo]))
  })
})
