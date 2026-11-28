/** Reconoce qué fichero es cada uno a partir de sus columnas. */
import { columnKey } from './columns'

export type FileKind = 'ventas' | 'stock' | 'recepciones' | 'inventario'

export const FILE_LABELS: Record<FileKind, string> = {
  ventas: '1 · Estadística de ventas',
  stock: '2 · Consulta de stock',
  recepciones: '3 · Recepciones de compras',
  inventario: '4 · Listado de inventario',
}

export const REQUIRED_KINDS: FileKind[] = ['ventas', 'stock']

const SIGNATURES: Record<FileKind, string[][]> = {
  // Cada grupo: basta con una de las columnas del grupo; hacen falta todos los grupos.
  ventas: [['Importe Neto', 'Importe_Neto'], ['Unidades Venta', 'Unidades_Venta'], ['Año Factura', 'Ano Factura']],
  stock: [['Cartera'], ['Reservas'], ['Stock']],
  recepciones: [['Fecha Recepción', 'Fecha Recepcion']],
  inventario: [['Código Artículo', 'Codigo Articulo', 'Artículo'], ['Unidades'], ['Importe']],
}

/** Devuelve el tipo de fichero o null si no se reconoce. Ventas y stock tienen prioridad. */
export function detectKind(headers: readonly string[]): FileKind | null {
  const keys = new Set(headers.map(columnKey))
  const order: FileKind[] = ['ventas', 'stock', 'recepciones', 'inventario']
  for (const kind of order) {
    if (SIGNATURES[kind].every((group) => group.some((c) => keys.has(columnKey(c))))) return kind
  }
  return null
}
