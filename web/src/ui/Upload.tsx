/** Carga de ficheros: soltar los Excel, reconocer cada uno y revisar antes de calcular. */
import { useRef, useState, type ReactNode } from 'react'
import type { ColumnIssue } from '../core/columns'
import { FILE_LABELS, REQUIRED_KINDS, type FileKind } from '../core/detect'
import type { SavedFile } from '../firebase/service'
import type { ParsedFile } from '../worker/engine'
import { fmtDec, fmtInt } from './format'
import { Icon } from './Icon'

const KINDS = Object.keys(FILE_LABELS) as FileKind[]

interface Props {
  files: ParsedFile[]
  assignment: Partial<Record<FileKind, string>>
  busy: string | null
  issues: ColumnIssue[] | null
  onAdd: (files: File[]) => void
  onRemove: (name: string) => void
  onAssign: (kind: FileKind, name: string | null) => void
  onCalcular: (overrides: Record<string, Record<string, string>>) => void
  /** Hay ventas guardadas en el histórico: el fichero de ventas pasa a ser opcional. */
  hasHistory: boolean
  /** Panel del histórico en la nube. */
  historyPanel?: ReactNode
  /** Última subida guardada en la nube. */
  cloud?: { status: string | null; saved: Record<string, SavedFile>; hashOf: (name: string) => string | null }
}

const fmtWhen = (d: Date | undefined): string =>
  d ? d.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''
const who = (email: string) => email.split('@')[0]

export function Upload({ files, assignment, busy, issues, onAdd, onRemove, onAssign, onCalcular, hasHistory, historyPanel, cloud }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const missing = REQUIRED_KINDS.filter((k) => !assignment[k] && !(k === 'ventas' && hasHistory))
  const kindOf = (name: string) => KINDS.find((k) => assignment[k] === name) ?? null

  const accept = (list: FileList | null) => {
    const ok = [...(list ?? [])].filter((f) => /\.(xlsx|csv)$/i.test(f.name))
    if (ok.length) onAdd(ok)
  }

  const shown = files.find((f) => f.name === preview) ?? null
  const savedList = Object.values(cloud?.saved ?? {})
  const last = savedList.map((f) => f.subidoEn?.toDate()).filter((d): d is Date => !!d).sort((a, b) => +b - +a)[0]
  const lastBy = savedList.find((f) => f.subidoEn?.toDate().getTime() === last?.getTime())?.subidoPor
  const savedFor = (name: string): SavedFile | null => {
    const h = cloud?.hashOf(name)
    return h ? savedList.find((f) => f.hash === h) ?? null : null
  }

  return (
    <section className="upload">
      {(cloud?.status || last) && (
        <div className="cloud-banner">
          {cloud?.status ?? (
            <>
              <b>Usando la última subida</b>, guardada el {fmtWhen(last)}{lastBy ? ` por ${who(lastBy)}` : ''}.
              {' '}Para actualizar, suelta aquí los ficheros nuevos: cada uno sustituye al del mismo tipo.
            </>
          )}
        </div>
      )}
      <div
        className={`dropzone ${drag ? 'drag' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          accept(e.dataTransfer.files)
        }}
        onClick={() => input.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
      >
        <input ref={input} type="file" accept=".xlsx,.csv" multiple hidden onChange={(e) => accept(e.target.files)} />
        <strong>Suelta aquí los Excel exportados del ERP</strong>
        <span>o haz clic para elegirlos · {hasHistory
          ? 'stock obligatorio; ventas solo desde el día 1 del mes anterior (el resto está en el histórico)'
          : 'ventas y stock son obligatorios; recepciones e inventario, opcionales'}</span>
        <span className="muted">Se procesan en tu navegador. Al calcular, se guardan en la nube de la empresa (Firebase) para que cualquier usuario autorizado pueda reutilizarlos.</span>
      </div>

      {files.length > 0 && (
        <table className="files">
          <thead>
            <tr><th>Fichero</th><th>Reconocido como</th><th className="right">Filas</th><th>En la nube</th><th /></tr>
          </thead>
          <tbody>
            {files.map((f) => (
              <tr key={f.name} className={f.error ? 'error' : ''}>
                <td>
                  <button type="button" className="link" onClick={() => setPreview(preview === f.name ? null : f.name)} disabled={!!f.error}>
                    {f.name}
                  </button>
                  {f.error && <div className="error-text">No se pudo leer: {f.error}</div>}
                </td>
                <td>
                  <select
                    value={kindOf(f.name) ?? ''}
                    onChange={(e) => {
                      const prev = kindOf(f.name)
                      if (prev) onAssign(prev, null)
                      if (e.target.value) onAssign(e.target.value as FileKind, f.name)
                    }}
                    disabled={!!f.error}
                    aria-label={`Tipo de ${f.name}`}
                  >
                    <option value="">— sin usar —</option>
                    {KINDS.map((k) => <option key={k} value={k}>{FILE_LABELS[k]}</option>)}
                  </select>
                  {!f.error && f.kind === null && <div className="muted small">No se reconoció: elige el tipo a mano</div>}
                </td>
                <td className="right">{fmtInt(f.rowCount)}</td>
                <td className="muted small">
                  {(() => {
                    const sv = savedFor(f.name)
                    return sv
                      ? <span title={`Leído en ${fmtDec(f.ms / 1000)} s`}>Guardado el {fmtWhen(sv.subidoEn?.toDate())} · {who(sv.subidoPor)}</span>
                      : kindOf(f.name) ? 'Nuevo: se guarda al calcular' : '—'
                  })()}
                </td>
                <td className="right">
                  <button type="button" className="icon" onClick={() => onRemove(f.name)} title="Quitar fichero" aria-label={`Quitar ${f.name}`}><Icon name="x" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {shown && (
        <div className="preview">
          <div className="muted small">Primeras filas de «{shown.name}» · hoja «{shown.sheet}» · {shown.headers.length} columnas</div>
          <div className="preview-scroll">
            <table>
              <thead><tr>{shown.headers.map((h) => <th key={h}>{h.replace(/\s+/g, ' ').trim()}</th>)}</tr></thead>
              <tbody>
                {shown.preview.map((r, i) => (
                  <tr key={i}>{shown.headers.map((h) => <td key={h}>{r[h] === null || r[h] === undefined ? '' : String(r[h])}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {historyPanel}

      {issues ? (
        <MappingForm issues={issues} busy={!!busy} onSubmit={onCalcular} />
      ) : (
        <div className="actions">
          {missing.length > 0 && files.length > 0 && (
            <span className="muted">Falta: {missing.map((k) => FILE_LABELS[k]).join(' y ')}</span>
          )}
          <button type="button" className="primary" disabled={missing.length > 0 || !!busy} onClick={() => onCalcular({})}>
            {busy ?? 'Calcular pedido'}
          </button>
        </div>
      )}
    </section>
  )
}

function MappingForm({ issues, busy, onSubmit }: { issues: ColumnIssue[]; busy: boolean; onSubmit: (o: Record<string, Record<string, string>>) => void }) {
  const [sel, setSel] = useState<Record<string, Record<string, string>>>({})
  const complete = issues.every((i) => i.missing.every((m) => sel[i.input]?.[m]))
  return (
    <div className="mapping">
      <h3>Hay columnas que no se reconocieron</h3>
      <p className="muted">Elige qué columna de tu fichero corresponde a cada dato. La elección se recuerda para la próxima vez.</p>
      {issues.map((i) => (
        <fieldset key={i.input}>
          <legend>{i.input === 'Ventas' ? FILE_LABELS.ventas : FILE_LABELS.stock}</legend>
          {i.missing.map((m) => (
            <label key={m} className="map-row">
              <span>{m}</span>
              <select
                value={sel[i.input]?.[m] ?? ''}
                onChange={(e) => setSel((s) => ({ ...s, [i.input]: { ...s[i.input], [m]: e.target.value } }))}
              >
                <option value="">— elegir columna —</option>
                {i.available.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          ))}
          {Object.keys(i.resolved).length > 0 && (
            <div className="muted small">Reconocidas: {Object.keys(i.resolved).join(', ')}</div>
          )}
        </fieldset>
      ))}
      <button type="button" className="primary" disabled={!complete || busy} onClick={() => onSubmit(sel)}>
        Guardar y calcular
      </button>
    </div>
  )
}
