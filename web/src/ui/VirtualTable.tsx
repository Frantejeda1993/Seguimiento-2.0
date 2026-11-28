/**
 * Tabla virtualizada: solo pinta las filas visibles, así que miles de filas
 * se desplazan con fluidez. Ordena por valor numérico real (no por texto).
 */
import { useVirtualizer } from '@tanstack/react-virtual'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

export interface Column<T> {
  key: string
  header: string
  width: number
  align?: 'left' | 'right' | 'center'
  /** Valor para ordenar. Si falta, la columna no es ordenable. */
  sort?: (row: T) => number | string | null
  render: (row: T) => ReactNode
  title?: string
}

interface Props<T> {
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  selectedKey?: string | null
  initialSort?: { key: string; desc: boolean }
  height?: number | string
  empty?: ReactNode
  onSortedChange?: (rows: T[]) => void
}

const ROW_H = 36

export function VirtualTable<T>({ rows, columns, rowKey, onRowClick, selectedKey, initialSort, height = '100%', empty, onSortedChange }: Props<T>) {
  const [sort, setSort] = useState(initialSort ?? null)
  const parentRef = useRef<HTMLDivElement>(null)

  const sorted = useMemo(() => {
    const col = sort && columns.find((c) => c.key === sort.key)
    if (!col?.sort) return rows
    const get = col.sort
    const dir = sort!.desc ? -1 : 1
    const out = [...rows].sort((a, b) => {
      const va = get(a)
      const vb = get(b)
      if (va === vb) return 0
      if (va === null) return 1
      if (vb === null) return -1
      return (va < vb ? -1 : 1) * dir
    })
    return out
  }, [rows, columns, sort])

  useEffect(() => onSortedChange?.(sorted), [sorted, onSortedChange])

  const virtualizer = useVirtualizer({
    count: sorted.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_H,
    overscan: 12,
  })
  const totalWidth = columns.reduce((s, c) => s + c.width, 0)

  const toggle = (c: Column<T>) => {
    if (!c.sort) return
    setSort((s) => (s?.key === c.key ? { key: c.key, desc: !s.desc } : { key: c.key, desc: true }))
  }

  return (
    <div className="vt" ref={parentRef} style={{ height }} role="table" aria-rowcount={sorted.length}>
      <div className="vt-head" style={{ width: totalWidth }} role="row">
        {columns.map((c) => (
          <button
            key={c.key}
            type="button"
            className={`vt-th ${c.align ?? 'left'} ${c.sort ? 'sortable' : ''}`}
            style={{ width: c.width }}
            onClick={() => toggle(c)}
            title={c.title ?? (c.sort ? `Ordenar por ${c.header}` : undefined)}
            role="columnheader"
            aria-sort={sort?.key === c.key ? (sort.desc ? 'descending' : 'ascending') : 'none'}
          >
            {c.header}
            {sort?.key === c.key && <span className="vt-arrow">{sort.desc ? '▼' : '▲'}</span>}
          </button>
        ))}
      </div>
      {sorted.length === 0 ? (
        <div className="vt-empty">{empty ?? 'Sin resultados'}</div>
      ) : (
        <div style={{ height: virtualizer.getTotalSize(), width: totalWidth, position: 'relative' }}>
          {virtualizer.getVirtualItems().map((vi) => {
            const row = sorted[vi.index]
            const key = rowKey(row)
            return (
              <div
                key={key}
                role="row"
                className={`vt-row ${vi.index % 2 ? 'odd' : ''} ${selectedKey === key ? 'selected' : ''} ${onRowClick ? 'clickable' : ''}`}
                style={{ transform: `translateY(${vi.start}px)`, height: ROW_H, width: totalWidth }}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                aria-selected={onRowClick ? selectedKey === key : undefined}
                onKeyDown={onRowClick ? (e) => {
                  if (e.target !== e.currentTarget) return
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onRowClick(row)
                  }
                } : undefined}
              >
                {columns.map((c) => (
                  <div key={c.key} role="cell" className={`vt-td ${c.align ?? 'left'}`} style={{ width: c.width }}>
                    {c.render(row)}
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
