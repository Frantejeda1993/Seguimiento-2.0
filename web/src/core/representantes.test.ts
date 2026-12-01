/** Mismo caso que reference/tests/test_representantes.py. */
import { describe, expect, it } from 'vitest'
import { buildRepresentantesTable, buildZonasTable } from './clientes'
import { buildDatasets, type RawRow } from './columns'
import { canonicalizeVentas, CANON } from './historico'

const TODAY = new Date('2026-11-15T00:00:00')

function ventasRaw(repHeader = 'Representante Comisión', conRep = true): RawRow[] {
  const rows: RawRow[] = []
  const add = (art: string, cli: number, mes: number, imp: number, zona: string, rep: string | null) => {
    const r: RawRow = {
      'Artículo': art, 'Clave 1': 'M', 'Descripción Artículo': art, 'Precio Coste': 1, 'Nombre Cliente': `C${cli}`,
      'Cliente': cli, 'Año Factura': 2026, 'Mes Factura': mes, 'Importe Neto': imp, 'Unidades Venta': 1,
      'CR5: % Margen s/Venta + Marketing': 30, 'Representante del cliente': zona,
    }
    if (conRep) r[repHeader] = rep
    rows.push(r)
  }
  for (let m = 1; m <= 10; m++) {
    add('A', 1, m, 100, 'ZONA 1', 'Ana')
    add('B', 2, m, 50, 'ZONA 1', 'Luis')
    add('C', 3, m, 30, 'ZONA 2', 'Ana')
    add('D', 4, m, 10, 'ZONA 2', null)
  }
  return rows
}

const ventasDe = (raw: RawRow[]) => buildDatasets({ ventas: raw, stock: [{ 'Artículo': 'A', 'Situación': null, 'Stock': 0, 'Cartera': 0, 'Reservas': 0, 'Pendiente Recibir Compra': 0, 'Pendiente Entrar Fabricación': 0, 'En Tránsito': 0 }] }).ventas

describe('Representante Comisión', () => {
  it('se lee del fichero de ventas sin confundirlo con la zona', () => {
    const v = ventasDe(ventasRaw())
    expect([v[0].zona, v[0].repComision]).toEqual(['ZONA 1', 'Ana'])
    expect(v[3].repComision).toBeNull()
    expect(ventasDe(ventasRaw('Representante Comision'))[0].repComision).toBe('Ana')
  })

  it('se conserva al guardar en el histórico', () => {
    const c = canonicalizeVentas(ventasRaw('Representante  Comision'))
    expect([c[0][CANON.zona], c[0][CANON.repComision]]).toEqual(['ZONA 1', 'Ana'])
    expect(CANON.repComision in canonicalizeVentas(ventasRaw(undefined, false))[0]).toBe(false)
  })

  it('tabla por representante', () => {
    const t = buildRepresentantesTable(ventasDe(ventasRaw()), TODAY)!
    expect(t.rows.map((r) => r.representante)).toEqual(['Ana', 'Luis', 'Sin Representante'])
    const ana = t.rows[0]
    expect([ana.ytd, ana.clientesTotales, ana.clientesActivos]).toEqual([1300, 2, 2])
    expect(t.rows.map((r) => r.zonas)).toEqual([['ZONA 1', 'ZONA 2'], ['ZONA 1'], ['ZONA 2']])
  })

  it('sin la columna no hay tabla de representantes y las zonas no listan ninguno', () => {
    const v = ventasDe(ventasRaw(undefined, false))
    expect(buildRepresentantesTable(v, TODAY)).toBeNull()
    expect(buildZonasTable(v, TODAY)!.rows.map((r) => r.representantes)).toEqual([[], []])
  })

  it('representantes de cada zona, de más a menos ventas', () => {
    const z = buildZonasTable(ventasDe(ventasRaw()), TODAY)!
    expect(z.rows.map((r) => [r.zona, r.representantes])).toEqual([['ZONA 1', ['Ana', 'Luis']], ['ZONA 2', ['Ana']]])
  })
})
