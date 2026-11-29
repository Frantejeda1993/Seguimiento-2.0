/**
 * Indicadores del Dashboard. Todo parte de una única fecha de corte: el último mes cerrado
 * de los datos (no la fecha de hoy), y las comparaciones son siempre entre periodos iguales.
 * Corrige el punto 2.6 del análisis: en Streamlit los KPIs partían de `date.today()` y
 * comparaban un mes en curso parcial con el mes completo del año anterior.
 */
import type { Venta } from './columns'
import type { CompraRow } from './compras'
import { period, type Period } from './periods'

export interface Importes {
  importe: number
  unidades: number
}

export interface TopSku extends Importes {
  sku: string
  descripcion: string | null
  marca: string | null
}

export interface Dashboard {
  /** Último mes cerrado. */
  cutoff: Period
  /** Ventas del último mes cerrado, del mes anterior y del mismo mes del año anterior. */
  mes: { actual: Importes; anterior: Importes; anioAnterior: Importes }
  /** De enero al último mes cerrado, frente al mismo periodo del año anterior. */
  ytd: { desde: Period; hasta: Period; actual: Importes; anioAnterior: Importes }
  /**
   * Mes en curso (el siguiente al último cerrado) hasta el último día con ventas, frente a
   * los mismos días del año anterior y del mes anterior. `hastaDia` es null si el fichero no
   * trae fecha: entonces no se compara (sería comparar un mes parcial con uno completo).
   */
  enCurso: { periodo: Period; hastaDia: number | null; actual: Importes; anioAnterior: Importes | null; mesAnterior: Importes | null }
  /** Ventas por mes cerrado, como mucho los últimos 36. */
  serie: ({ periodo: Period } & Importes)[]
  /** Los 20 artículos con más unidades y con más importe en los últimos 12 meses cerrados. */
  top: { unidades: TopSku[]; importe: TopSku[] }
  /** Stock y pendientes valorados con el mismo precio de compra que el pedido (12 meses). */
  stock: {
    valor: number
    recibirUds: number
    recibirValor: number
    servirUds: number
    servirValor: number
    /** Parte de lo pendiente de servir que el stock actual no cubre. */
    sinCubrirUds: number
    sinCubrirValor: number
  }
  /** Stock a liquidar (descatalogado u obsoleto) por salida, valorado a precio de compra. */
  liquidar: Record<'sin-demanda' | 'lenta' | 'con-salida' | 'parado', { n: number; uds: number; valor: number }>
  /** Artículos comprables con demanda prevista, por meses de stock disponible. */
  cobertura: { critico: number; bajo: number; normal: number; alto: number }
}

const zero = (): Importes => ({ importe: 0, unidades: 0 })
const add = (a: Importes, v: Venta) => {
  a.importe += v.importe
  a.unidades += v.unidades
}

/** Calcula el Dashboard; si se pasan marcas, solo cuenta ventas y artículos de esas marcas. */
export function buildDashboard(ventasAll: readonly Venta[], rowsAll: readonly CompraRow[], cutoff: Period, marcas: readonly string[] = []): Dashboard {
  const set = new Set(marcas)
  const ventas = set.size ? ventasAll.filter((v) => v.marca !== null && set.has(v.marca)) : ventasAll
  const rows = set.size ? rowsAll.filter((r) => r.marca !== null && set.has(r.marca)) : rowsAll

  const anio = Math.floor(cutoff / 12)
  const enero = anio * 12
  const curso = cutoff + 1
  const mes = { actual: zero(), anterior: zero(), anioAnterior: zero() }
  const ytd = { desde: enero, hasta: cutoff, actual: zero(), anioAnterior: zero() }
  const porMes = new Map<Period, Importes>()
  const ult12 = new Map<string, TopSku>()

  // Mes en curso: hasta el último día con ventas, si hay fecha.
  let hastaDia: number | null = null
  let conDia = true
  for (const v of ventas) {
    if (period(v.anio, v.mes) !== curso) continue
    if (v.dia === null) conDia = false
    else hastaDia = Math.max(hastaDia ?? 0, v.dia)
  }
  if (!conDia) hastaDia = null
  const enCurso = {
    periodo: curso, hastaDia, actual: zero(),
    anioAnterior: hastaDia === null ? null : zero(), mesAnterior: hastaDia === null ? null : zero(),
  }

  for (const v of ventas) {
    const p = period(v.anio, v.mes)
    if (p === cutoff) add(mes.actual, v)
    if (p === cutoff - 1) add(mes.anterior, v)
    if (p === cutoff - 12) add(mes.anioAnterior, v)
    if (p >= enero && p <= cutoff) add(ytd.actual, v)
    if (p >= enero - 12 && p <= cutoff - 12) add(ytd.anioAnterior, v)
    if (p === curso) add(enCurso.actual, v)
    if (hastaDia !== null && v.dia !== null && v.dia <= hastaDia) {
      if (p === curso - 12) add(enCurso.anioAnterior!, v)
      if (p === curso - 1) add(enCurso.mesAnterior!, v)
    }
    if (p <= cutoff && p > cutoff - 36) {
      const m = porMes.get(p) ?? zero()
      add(m, v)
      porMes.set(p, m)
    }
    if (p <= cutoff && p > cutoff - 12) {
      const t = ult12.get(v.articulo) ?? { sku: v.articulo, descripcion: v.descripcion, marca: v.marca, ...zero() }
      add(t, v)
      ult12.set(v.articulo, t)
    }
  }

  const desde = Math.min(...porMes.keys(), cutoff)
  const serie: Dashboard['serie'] = []
  for (let p = desde; p <= cutoff; p++) serie.push({ periodo: p, ...(porMes.get(p) ?? zero()) })

  const lista = [...ult12.values()]
  const top = {
    unidades: [...lista].sort((a, b) => b.unidades - a.unidades || a.sku.localeCompare(b.sku)).slice(0, 20),
    importe: [...lista].sort((a, b) => b.importe - a.importe || a.sku.localeCompare(b.sku)).slice(0, 20),
  }

  const stock = { valor: 0, recibirUds: 0, recibirValor: 0, servirUds: 0, servirValor: 0, sinCubrirUds: 0, sinCubrirValor: 0 }
  const cobertura = { critico: 0, bajo: 0, normal: 0, alto: 0 }
  const liquidar = { 'sin-demanda': { n: 0, uds: 0, valor: 0 }, lenta: { n: 0, uds: 0, valor: 0 }, 'con-salida': { n: 0, uds: 0, valor: 0 }, parado: { n: 0, uds: 0, valor: 0 } }
  for (const r of rows) {
    stock.valor += r.stockValor
    stock.recibirUds += r.pendienteRecibir
    stock.recibirValor += r.pendienteRecibir * r.precioCompra
    stock.servirUds += r.pendienteServir
    stock.servirValor += r.pendienteServir * r.precioVentaMedio
    const sinCubrir = Math.max(0, r.pendienteServir - Math.max(0, r.stock))
    stock.sinCubrirUds += sinCubrir
    stock.sinCubrirValor += sinCubrir * r.precioVentaMedio
    if (r.liquidacion) {
      const x = liquidar[r.liquidacion]
      x.n++
      x.uds += r.unidadesLiquidar
      x.valor += r.valorLiquidar
    }
    if (r.mesesStock === null || r.alerta === 'LIQUIDACION' || r.alerta === 'FALTANTE_DO') continue
    if (r.mesesStock < 1) cobertura.critico++
    else if (r.mesesStock < 2) cobertura.bajo++
    else if (r.mesesStock < 4) cobertura.normal++
    else cobertura.alto++
  }

  return { cutoff, mes, ytd, enCurso, serie, top, stock, cobertura, liquidar }
}

/** Variación relativa; null si no hay base con la que comparar. */
export const variacion = (a: number, b: number): number | null => (b > 0 ? (a - b) / b : null)
