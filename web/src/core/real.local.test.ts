/**
 * Validación a escala real: lee los Excel de data/ con el lector propio y compara
 * los totales con la referencia Python (data/_summary.json, generado por
 * tools/export_real_summary.py). data/ nunca está en el repo: si falta, se salta.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildClientesTable, buildZonasTable } from './clientes'
import { buildDatasets } from './columns'
import { calculateCompras } from './compras'
import { canonicalizeVentas, decodeMonth, encodeMonth, mergeVentas, splitByMonth } from './historico'
import { readXlsx } from './xlsx'

const DATA = resolve(dirname(fileURLToPath(import.meta.url)), '../../../data')
const FILES = {
  ventas: '1 - Estadistica de ventas.xlsx',
  stock: '2 - Consulta Stock.xlsx',
  recepciones: '3 - Estadistica de Compras (Recepciones).xlsx',
  inventario: '4 - Listado Inventario.xlsx',
} as const
const HAS = existsSync(resolve(DATA, '_summary.json')) && Object.values(FILES).every((f) => existsSync(resolve(DATA, f)))

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1e-6, 1e-9 * Math.abs(b))

describe.skipIf(!HAS)('ficheros reales (data/)', () => {
  it('lectura, cálculo y totales iguales a Python', () => {
    const summary = JSON.parse(readFileSync(resolve(DATA, '_summary.json'), 'utf8'))
    const timings: Record<string, number> = {}
    const t0 = performance.now()
    const sheets = Object.fromEntries(Object.entries(FILES).map(([k, f]) => {
      const t = performance.now()
      const s = readXlsx(readFileSync(resolve(DATA, f)))
      timings[`leer ${k}`] = Math.round(performance.now() - t)
      return [k, s]
    })) as Record<keyof typeof FILES, ReturnType<typeof readXlsx>>
    for (const k of Object.keys(FILES) as (keyof typeof FILES)[]) expect(sheets[k].rows.length, k).toBe(summary.rows[k])

    let t = performance.now()
    const ds = buildDatasets({
      ventas: sheets.ventas.rows, stock: sheets.stock.rows,
      recepciones: sheets.recepciones.rows, inventario: sheets.inventario.rows,
    })
    timings['preparar'] = Math.round(performance.now() - t)
    const today = new Date(summary.today + 'T00:00:00')

    for (const sc of summary.scenarios) {
      t = performance.now()
      const res = calculateCompras(ds, { horizonMonths: sc.horizon, today })
      timings[`compras H=${sc.horizon}`] = Math.round(performance.now() - t)
      const pedidos = res.rows.filter((r) => r.pedido > 0)
      expect(res.rows.length).toBe(sc.skus)
      expect(pedidos.length).toBe(sc.con_pedido)
      expect(pedidos.reduce((s, r) => s + r.pedido, 0)).toBe(sc.unidades)
      expect(near(res.rows.reduce((s, r) => s + r.valorPedido, 0), sc.valor)).toBe(true)
      expect(near(res.rows.reduce((s, r) => s + r.margenPedido, 0), sc.margen)).toBe(true)
      expect(near(res.rows.reduce((s, r) => s + r.stockValor, 0), sc.stock_valor)).toBe(true)
      expect(res.invalidMarginRows).toBe(sc.invalid_margin_rows)
      const count = (xs: string[]) => xs.reduce<Record<string, number>>((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {})
      expect(count(res.rows.map((r) => r.alerta))).toEqual(sc.alertas)
      expect(count(res.rows.map((r) => r.patron))).toEqual(sc.patrones)
    }

    t = performance.now()
    const cl = buildClientesTable(ds.ventas, today)!
    const z = buildZonasTable(ds.ventas, today)!
    timings['clientes+zonas'] = Math.round(performance.now() - t)
    expect(cl.rows.length).toBe(summary.clientes.n)
    expect(near(cl.rows.reduce((s, r) => s + r.ytd, 0), summary.clientes.ytd)).toBe(true)
    expect(z.rows.length).toBe(summary.zonas.n)
    timings['total'] = Math.round(performance.now() - t0)
    console.log('Tiempos (ms):', timings)
  }, 120_000)

  it('histórico por meses: cada mes cabe en un documento y guardar+recuperar no cambia el pedido', () => {
    const summary = JSON.parse(readFileSync(resolve(DATA, '_summary.json'), 'utf8'))
    const read = (k: keyof typeof FILES) => readXlsx(readFileSync(resolve(DATA, FILES[k]))).rows
    const ventas = read('ventas')
    const stock = read('stock')
    const t = performance.now()
    const meses = splitByMonth(canonicalizeVentas(ventas))
    const encoded = [...meses].map(([m, rows]) => encodeMonth(m, rows))
    const encodeMs = Math.round(performance.now() - t)
    const maxKb = Math.max(...encoded.map((e) => e.datos.length)) / 1024
    const totalKb = encoded.reduce((s, e) => s + e.datos.length, 0) / 1024
    console.log(`Histórico: ${encoded.length} meses, máx ${maxKb.toFixed(0)} KB, total ${totalKb.toFixed(0)} KB, codificar ${encodeMs} ms`)
    expect(maxKb).toBeLessThan(900)

    const t2 = performance.now()
    const recuperado = new Map(encoded.map((e) => [e.mes, decodeMonth(e.datos)]))
    console.log(`Decodificar ${Math.round(performance.now() - t2)} ms`)
    const ds = buildDatasets({ ventas: mergeVentas(recuperado, new Map()), stock, inventario: read('inventario'), recepciones: read('recepciones') })
    const res = calculateCompras(ds, { horizonMonths: 2, today: new Date(summary.today + 'T00:00:00') })
    const sc = summary.scenarios[0]
    expect(res.rows.filter((r) => r.pedido > 0).length).toBe(sc.con_pedido)
    expect(near(res.rows.reduce((s, r) => s + r.valorPedido, 0), sc.valor)).toBe(true)
  }, 120_000)
})
