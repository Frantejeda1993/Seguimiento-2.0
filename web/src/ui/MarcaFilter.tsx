/** Filtro de marcas con buscador (mismo comportamiento que en la pantalla de pedido). */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './Icon'

const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function MarcaFilter({ marcas, value, onChange }: { marcas: string[]; value: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const fuera = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', fuera)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  const visibles = useMemo(() => (q.trim() ? marcas.filter((m) => norm(m).includes(norm(q.trim()))) : marcas), [marcas, q])
  const toggle = (m: string) => onChange(value.includes(m) ? value.filter((x) => x !== m) : [...value, m])
  return (
    <div className="pop" ref={ref}>
      <button type="button" className={value.length ? 'filtro-activo' : ''} onClick={() => setOpen((o) => !o)} aria-expanded={open}
        title={value.length ? `Filtrando por: ${value.join(', ')}` : 'Filtrar toda la app por marca'}>
        Marcas{value.length ? ` (${value.length})` : ': todas'} <Icon name="chevronDown" size={14} />
      </button>
      {open && (
        <div className="pop-panel" role="dialog" aria-label="Filtrar por marca">
          <input type="search" placeholder="Escribe la marca…" value={q} autoFocus aria-label="Buscar marca"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && visibles.length === 1) {
                toggle(visibles[0])
                setQ('')
              }
              if (e.key === 'Escape') setOpen(false)
            }} />
          <div className="pop-actions">
            <button type="button" className="link" onClick={() => onChange([])}>Todas</button>
            <button type="button" className="link" onClick={() => setOpen(false)}>Cerrar</button>
          </div>
          <div className="pop-list">
            {visibles.map((m) => (
              <label key={m} className="check">
                <input type="checkbox" checked={value.includes(m)} onChange={() => toggle(m)} />
                {m}
              </label>
            ))}
            {!visibles.length && <div className="muted small">Ninguna marca contiene «{q}».</div>}
          </div>
        </div>
      )}
    </div>
  )
}
