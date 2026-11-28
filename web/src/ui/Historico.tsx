/** Panel del histórico de ventas en la nube: qué meses hay y guardar los del fichero subido. */
import { useState } from 'react'
import type { PlanItem } from '../core/historico'
import type { IndexEntry } from '../firebase/service'
import { fmtEur, fmtInt } from './format'

const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const fmtMes = (mes: string): string => `${MES_CORTO[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`

const ACCION: Record<PlanItem['accion'], string> = {
  nuevo: 'Nuevo', reemplazar: 'Actualizar', igual: 'Sin cambios', conflicto: 'Cambió', parcial: 'Incompleto',
}

interface Props {
  index: Record<string, IndexEntry>
  status: string | null
  canSave: boolean
  plan: PlanItem[] | null
  saving: boolean
  onPrepare: () => void
  onConfirm: (meses: string[]) => void
  onCancel: () => void
}

export function Historico({ index, status, canSave, plan, saving, onPrepare, onConfirm, onCancel }: Props) {
  const meses = Object.keys(index).sort()
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const last = meses.map((m) => index[m]).filter((e) => e.subidoEn)
    .sort((a, b) => (b.subidoEn!.toDate().getTime() - a.subidoEn!.toDate().getTime()))[0]

  // Huecos: meses sin datos entre el primero y el último guardados.
  const huecos: string[] = []
  if (meses.length > 1) {
    let [y, m] = meses[0].split('-').map(Number)
    const fin = meses[meses.length - 1]
    for (;;) {
      const k = `${y}-${String(m).padStart(2, '0')}`
      if (k > fin) break
      if (!index[k]) huecos.push(k)
      if (++m > 12) {
        m = 1
        y++
      }
    }
  }

  const aGuardar = plan?.filter((p) => p.accion !== 'igual' && (p.automatico || checked[p.mes])) ?? []

  return (
    <div className="historico">
      <div className="historico-head">
        <div>
          <h3>Histórico de ventas en la nube</h3>
          {meses.length ? (
            <p className="muted small">
              {meses.length} meses guardados, de {fmtMes(meses[0])} a {fmtMes(meses[meses.length - 1])} ·
              {' '}{fmtInt(meses.reduce((s, m) => s + index[m].filas, 0))} líneas
              {last && <> · última subida {last.subidoEn!.toDate().toLocaleDateString('es-ES')} por {last.subidoPor}</>}
            </p>
          ) : (
            <p className="muted small">Todavía vacío. Sube una vez el fichero de ventas completo y guárdalo: después bastará con exportar desde el día 1 del mes anterior.</p>
          )}
          {huecos.length > 0 && <p className="warn-text small">Faltan meses en el histórico: {huecos.map(fmtMes).join(', ')}</p>}
          {status && <p className="muted small">{status}</p>}
        </div>
        {!plan && (
          <button type="button" onClick={onPrepare} disabled={!canSave || saving}
            title={canSave ? 'Comparar el fichero de ventas con el histórico' : 'Primero sube el fichero de ventas'}>
            Guardar ventas en el histórico
          </button>
        )}
      </div>

      {plan && (
        <div className="plan">
          <table>
            <thead>
              <tr><th>Mes</th><th>Qué pasará</th><th className="right">Líneas</th><th className="right">Importe</th><th className="right">Antes</th><th /></tr>
            </thead>
            <tbody>
              {plan.map((p) => (
                <tr key={p.mes} className={p.automatico ? '' : 'needs-confirm'}>
                  <td>{fmtMes(p.mes)}</td>
                  <td><span className={`accion accion-${p.accion}`}>{ACCION[p.accion]}</span> <span className="muted small">{p.motivo}</span></td>
                  <td className="right">{fmtInt(p.despues.filas)}</td>
                  <td className="right">{fmtEur(p.despues.importe)}</td>
                  <td className="right muted">{p.antes ? `${fmtInt(p.antes.filas)} · ${fmtEur(p.antes.importe)}` : '—'}</td>
                  <td>
                    {!p.automatico && (
                      <label className="check small">
                        <input type="checkbox" checked={!!checked[p.mes]} onChange={(e) => setChecked((c) => ({ ...c, [p.mes]: e.target.checked }))} />
                        Reemplazar
                      </label>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="actions">
            <button type="button" className="link" onClick={onCancel} disabled={saving}>Cancelar</button>
            <button type="button" className="primary" disabled={saving || aGuardar.length === 0} onClick={() => onConfirm(aGuardar.map((p) => p.mes))}>
              {saving ? 'Guardando…' : aGuardar.length ? `Guardar ${aGuardar.length} ${aGuardar.length === 1 ? 'mes' : 'meses'}` : 'Nada que guardar'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
