/**
 * Lector mínimo de .xlsx (Office Open XML) para la primera hoja de un libro.
 *
 * Un .xlsx es un zip con XML: `xl/workbook.xml` (hojas), `xl/_rels/workbook.xml.rels`
 * (rutas), `xl/sharedStrings.xml` (textos) y `xl/worksheets/sheetN.xml` (celdas).
 * Se descomprime con fflate y se recorre el XML con búsquedas de texto, sin DOM,
 * para que funcione en un Web Worker y sea rápido con >100.000 filas.
 *
 * Soporta: números, textos compartidos y en línea (incluido texto enriquecido),
 * booleanos, resultados de fórmulas y celdas vacías. Las fechas guardadas como
 * número de serie se devuelven como número (las convierte `parseDate`).
 */
import { unzipSync, strFromU8 } from 'fflate'
import type { RawRow } from './columns'

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

export function decodeXml(s: string): string {
  if (s.indexOf('&') < 0 && s.indexOf('_x') < 0) return s
  return s
    .replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e: string) =>
      e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITY[e],
    )
    // Escapes de Excel para caracteres de control: _x000D_ = \r, _x000A_ = \n
    .replace(/_x([0-9A-Fa-f]{4})_/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
}

/** Concatena el texto de todos los <t>…</t> de un fragmento (texto enriquecido). */
function textOf(xml: string): string {
  let out = ''
  let i = 0
  for (;;) {
    const a = xml.indexOf('<t', i)
    if (a < 0) break
    const close = xml.indexOf('>', a)
    const next = xml[a + 2]
    if (next !== '>' && next !== ' ') {
      i = close + 1
      continue
    }
    if (xml[close - 1] === '/') {
      i = close + 1
      continue
    }
    const b = xml.indexOf('</t>', close)
    out += xml.slice(close + 1, b)
    i = b + 4
  }
  return decodeXml(out)
}

function sharedStrings(xml: string | null): string[] {
  if (!xml) return []
  const out: string[] = []
  let i = 0
  for (;;) {
    const a = xml.indexOf('<si>', i)
    if (a < 0) break
    const b = xml.indexOf('</si>', a)
    out.push(textOf(xml.slice(a + 4, b)))
    i = b + 5
  }
  return out
}

const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag)
  return m ? m[1] : null
}

/** "BC12" → 54 (índice de columna base 0). */
function colIndex(ref: string): number {
  let n = 0
  for (let i = 0; i < ref.length; i++) {
    const c = ref.charCodeAt(i)
    if (c < 65 || c > 90) break
    n = n * 26 + (c - 64)
  }
  return n - 1
}

function firstSheetPath(files: Record<string, Uint8Array>): { path: string; name: string } {
  const wb = strFromU8(files['xl/workbook.xml'])
  const sheetTag = /<sheet\b[^>]*>/.exec(wb)?.[0]
  if (!sheetTag) throw new Error('El libro no tiene hojas')
  const name = decodeXml(attr(sheetTag, 'name') ?? 'Hoja1')
  const rid = attr(sheetTag, 'r:id')
  const relsRaw = files['xl/_rels/workbook.xml.rels']
  if (rid && relsRaw) {
    const rels = strFromU8(relsRaw)
    const rel = new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*>`).exec(rels)?.[0]
    const target = rel ? attr(rel, 'Target') : null
    if (target) {
      const path = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`
      if (files[path]) return { path, name }
    }
  }
  const fallback = Object.keys(files).filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/.test(f)).sort()[0]
  if (!fallback) throw new Error('No se encontró la hoja de cálculo')
  return { path: fallback, name }
}

export interface Sheet {
  name: string
  headers: string[]
  rows: RawRow[]
}

/** Lee la primera hoja: la primera fila son las cabeceras. */
export function readXlsx(data: Uint8Array): Sheet {
  const files = unzipSync(data, {
    filter: (f) => f.name === 'xl/workbook.xml' || f.name === 'xl/_rels/workbook.xml.rels' ||
      f.name === 'xl/sharedStrings.xml' || f.name.startsWith('xl/worksheets/sheet'),
  })
  if (!files['xl/workbook.xml']) throw new Error('No es un fichero .xlsx válido')
  const { path, name } = firstSheetPath(files)
  const ss = sharedStrings(files['xl/sharedStrings.xml'] ? strFromU8(files['xl/sharedStrings.xml']) : null)
  const xml = strFromU8(files[path])

  const grid: unknown[][] = []
  let pos = xml.indexOf('<sheetData')
  if (pos < 0) return { name, headers: [], rows: [] }
  const end = xml.indexOf('</sheetData>', pos)
  for (;;) {
    const rs = xml.indexOf('<row', pos)
    if (rs < 0 || rs > end) break
    const rTagEnd = xml.indexOf('>', rs)
    if (xml[rTagEnd - 1] === '/') {
      pos = rTagEnd + 1
      grid.push([])
      continue
    }
    const re = xml.indexOf('</row>', rTagEnd)
    const row: unknown[] = []
    let c = rTagEnd + 1
    let auto = 0
    for (;;) {
      const cs = xml.indexOf('<c', c)
      if (cs < 0 || cs > re) break
      const cTagEnd = xml.indexOf('>', cs)
      const tag = xml.slice(cs, cTagEnd + 1)
      const ref = attr(tag, 'r')
      const col = ref ? colIndex(ref) : auto
      auto = col + 1
      if (tag.endsWith('/>')) {
        c = cTagEnd + 1
        continue
      }
      const ce = xml.indexOf('</c>', cTagEnd)
      const body = xml.slice(cTagEnd + 1, ce)
      const t = attr(tag, 't')
      let value: unknown = null
      if (t === 'inlineStr') value = textOf(body)
      else {
        const vs = body.indexOf('<v>')
        const v = vs >= 0 ? body.slice(vs + 3, body.indexOf('</v>', vs)) : null
        if (v !== null) {
          if (t === 's') value = ss[Number(v)] ?? null
          else if (t === 'b') value = v === '1'
          else if (t === 'str' || t === 'e') value = decodeXml(v)
          else value = v === '' ? null : Number(v)
        }
      }
      if (value !== '' && value !== null) row[col] = value
      c = ce + 4
    }
    grid.push(row)
    pos = re + 6
  }

  const headerRow = grid[0] ?? []
  const headers: string[] = []
  for (let j = 0; j < headerRow.length; j++) headers[j] = headerRow[j] === undefined ? `Columna ${j + 1}` : String(headerRow[j])
  const rows: RawRow[] = []
  for (let i = 1; i < grid.length; i++) {
    const r = grid[i]
    if (!r.length) continue
    const o: RawRow = {}
    let any = false
    for (let j = 0; j < headers.length; j++) {
      const v = r[j]
      o[headers[j]] = v === undefined ? null : v
      if (v !== undefined) any = true
    }
    if (any) rows.push(o)
  }
  return { name, headers, rows }
}
