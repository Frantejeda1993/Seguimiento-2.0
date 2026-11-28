/**
 * Lector CSV (RFC 4180) que convierte celdas como `pandas.read_csv`:
 * vacío → null, número → number, resto → string.
 */
import type { RawRow } from './columns'

const NUMERIC = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/

export function parseCsvCell(v: string): unknown {
  if (v === '') return null
  return NUMERIC.test(v) ? Number(v) : v
}

export function parseCsv(text: string, opts: { stringColumns?: string[] } = {}): RawRow[] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  const [header, ...body] = rows
  if (!header) return []
  const asString = new Set(opts.stringColumns ?? [])
  return body
    .filter((r) => r.length > 1 || r[0] !== '')
    .map((r) => {
      const o: RawRow = {}
      header.forEach((h, j) => {
        const raw = r[j] ?? ''
        o[h] = asString.has(h) ? (raw === '' ? null : raw) : parseCsvCell(raw)
      })
      return o
    })
}
