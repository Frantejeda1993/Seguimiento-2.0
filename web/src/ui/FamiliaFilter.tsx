/**
 * Filtro por familia de marca (2 wheels, Sportech, Outdoor) y asignación de cada marca a su
 * familia. La asignación es compartida (Firestore); el filtro se recuerda en este navegador.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { FAMILIAS, isFamilia, type Familia } from '../core/familias'
import { Icon } from './Icon'

const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function FamiliaFilter({ marcas, familias, value, onChange, onAsignar }: {
  marcas: string[]
  familias: Record<string, Familia>
  value: Familia[]
  onChange: (v: Familia[]) => void
  onAsignar: (marca: string, familia: Familia | null) => void
}) {
  const [open, setOpen] = useState(false)
  const [asignar, setAsignar] = useState(false)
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
  const cuenta = useMemo(() => {
    const c: Record<string, number> = {}
    for (const m of marcas) if (familias[m]) c[familias[m]] = (c[familias[m]] ?? 0) + 1
    return c
  }, [marcas, familias])
  const sinFamilia = marcas.length - Object.values(cuenta).reduce((a, b) => a + b, 0)
  const visibles = useMemo(() => (q.trim() ? marcas.filter((m) => norm(m).includes(norm(q.trim()))) : marcas), [marcas, q])
  const toggle = (f: Familia) => onChange(value.includes(f) ? value.filter((x) => x !== f) : [...value, f])

  return (
    <div className="pop" ref={ref}>
      <button type="button" className={value.length ? 'filtro-activo' : ''} onClick={() => setOpen((o) => !o)} aria-expanded={open}
        title={value.length ? `Filtrando por: ${value.join(', ')}` : 'Filtrar toda la app por familia de marca'}>
        Familias{value.length ? `: ${value.length === 1 ? value[0] : value.length}` : ': todas'} <Icon name="chevronDown" size={14} />
      </button>
      {open && (
        <div className={`pop-panel${asignar ? ' wide' : ''}`} role="dialog" aria-label="Filtrar por familia">
          <div className="pop-list">
            {FAMILIAS.map((f) => (
              <label key={f} className="check">
                <input type="checkbox" checked={value.includes(f)} onChange={() => toggle(f)} />
                {f} <span className="count">{cuenta[f] ?? 0} marcas</span>
              </label>
            ))}
          </div>
          {sinFamilia > 0 && <div className="muted small">{sinFamilia} marcas sin familia asignada.</div>}
          <div className="pop-actions">
            <button type="button" className="link" onClick={() => onChange([])}>Todas</button>
            <button type="button" className="link" onClick={() => setAsignar((a) => !a)} aria-expanded={asignar}>
              {asignar ? 'Ocultar marcas' : 'Asignar marcas…'}
            </button>
          </div>
          {asignar && (
            <>
              <p className="muted small">La familia de cada marca se comparte con todos los usuarios.</p>
              <input type="search" placeholder="Buscar marca" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar marca" />
              <div className="pop-list">
                {visibles.map((m) => (
                  <label key={m} className="map-row">
                    <span>{m}</span>
                    <select value={familias[m] ?? ''} aria-label={`Familia de ${m}`}
                      onChange={(e) => onAsignar(m, isFamilia(e.target.value) ? e.target.value : null)}>
                      <option value="">Sin familia</option>
                      {FAMILIAS.map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                  </label>
                ))}
                {!visibles.length && <div className="muted small">Ninguna marca contiene «{q}».</div>}
              </div>
            </>
          )}
          <div className="pop-actions">
            <span />
            <button type="button" className="link" onClick={() => setOpen(false)}>Cerrar</button>
          </div>
        </div>
      )}
    </div>
  )
}
