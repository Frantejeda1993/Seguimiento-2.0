import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ColumnIssue, ColumnOverrides } from './core/columns'
import type { FileKind } from './core/detect'
import { getEngineClient } from './worker/client'
import type { ComputeResult, ParsedFile, Vista } from './worker/engine'
import { fmtDec, fmtInt, fmtPeriod, todayIso } from './ui/format'
import { Pedidos, type Edits } from './ui/Pedidos'
import { Upload } from './ui/Upload'
import type { User } from 'firebase/auth'
import { mesesCaducados, planUpload, type EncodedMonth, type PlanItem } from './core/historico'
import { periodOfDate } from './core/periods'
import {
  deleteMonths, downloadFile, isAuthorized, loadIndex, loadMonths, loadUltimaSubida, onUser, removeFromUltimaSubida,
  onAjustes, onFamilias, saveMonths, saveUltimaSubida, setFamilias, setModoTemporada, setReferencia, sha256, signOut,
  type AccessCheck, type Ajustes, type IndexEntry, type SavedFile,
} from './firebase/service'
import { Dashboard } from './ui/Dashboard'
import { MarcaFilter } from './ui/MarcaFilter'
import { FamiliaFilter } from './ui/FamiliaFilter'
import { marcasFiltro, type Familia } from './core/familias'
import { Historico } from './ui/Historico'
import { Seguimiento } from './ui/Seguimiento'
import { Login, NotAuthorized } from './ui/Login'
import { Icon, type IconName } from './ui/Icon'
import { useTheme } from './ui/theme'

type Tab = 'carga' | 'pedido' | 'dashboard' | 'clientes' | 'zonas' | 'representantes'

const TABS: { id: Tab; label: string; corto: string; icon: IconName }[] = [
  { id: 'carga', label: 'Carga de datos', corto: 'Carga', icon: 'upload' },
  { id: 'pedido', label: 'Pedido', corto: 'Pedido', icon: 'clipboard' },
  { id: 'dashboard', label: 'Dashboard', corto: 'Panel', icon: 'dashboard' },
  { id: 'clientes', label: 'Clientes', corto: 'Clientes', icon: 'users' },
  { id: 'zonas', label: 'Zonas', corto: 'Zonas', icon: 'mapPin' },
  { id: 'representantes', label: 'Representantes', corto: 'Repres.', icon: 'briefcase' },
]

const SIN_DATOS: Record<'clientes' | 'zonas' | 'representantes', string> = {
  clientes: 'Las ventas cargadas no traen clientes.',
  zonas: 'Las ventas cargadas no traen zonas (columna «Representante del cliente»).',
  representantes: 'Las ventas cargadas no traen la columna «Representante Comisión».',
}

/** Estado que se recuerda entre sesiones en este navegador. */
function useStored<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(`seguimiento.${key}`)
      return raw ? (JSON.parse(raw) as T) : initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(`seguimiento.${key}`, JSON.stringify(v))
    } catch {
      /* almacenamiento lleno o bloqueado: se ignora */
    }
  }, [key, v])
  return [v, setV]
}

function download(bytes: Uint8Array, name: string) {
  const blob = new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Puerta de acceso: login → comprobación de lista blanca → app. */
export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [access, setAccess] = useState<AccessCheck | 'checking'>('checking')
  const check = (u: User) => {
    setAccess('checking')
    void isAuthorized(u.email ?? '').then(setAccess)
  }
  useEffect(() => onUser((u) => {
    setUser(u)
    if (u) check(u)
  }), [])
  if (user === undefined || (user && access === 'checking')) {
    return <div className="login"><p className="muted">{user ? 'Comprobando acceso…' : 'Cargando…'}</p></div>
  }
  if (!user) return <Login />
  if (access !== 'checking' && !access.ok) {
    return <NotAuthorized email={user.email ?? ''} check={access} onRetry={() => check(user)} onSignOut={() => void signOut()} />
  }
  return <Workspace email={user.email ?? ''} onSignOut={() => void signOut()} />
}

function Workspace({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const client = getEngineClient()
  const [theme, toggleTheme] = useTheme()
  const [tab, setTab] = useState<Tab>('carga')
  const [files, setFiles] = useState<ParsedFile[]>([])
  const [assignment, setAssignment] = useState<Partial<Record<FileKind, string>>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [issues, setIssues] = useState<ColumnIssue[] | null>(null)
  const [result, setResult] = useState<ComputeResult | null>(null)
  const [exporting, setExporting] = useState(false)

  const [horizon, setHorizon] = useStored('horizonMonths', 2)
  const [horizonByMarca, setHorizonByMarca] = useStored<Record<string, number>>('horizonByMarca', {})
  const [seasonal, setSeasonal] = useStored('ajusteTemporada', true)
  // Filtro de marca común a toda la app (se recuerda entre sesiones).
  const [marcasSel, setMarcasSel] = useStored<string[]>('marcas', [])
  const [familiasSel, setFamiliasSel] = useStored<Familia[]>('familias', [])
  // Familia de cada marca, compartida y en tiempo real.
  // null hasta la primera lectura: mientras, no se aplica el filtro de familia (si no, se vería todo vacío).
  const [familias, setFamiliasMarca] = useState<Record<string, Familia> | null>(null)
  useEffect(() => onFamilias(setFamiliasMarca, (e) => setError(`No se pudieron leer las familias de marca: ${e.message}`)), [])
  // Ajustes por artículo compartidos (temporada y referencia), en tiempo real.
  const [ajustes, setAjustes] = useState<Ajustes>({ temporada: {}, referencias: {} })
  useEffect(() => onAjustes(setAjustes, (e) => setError(`No se pudieron leer los ajustes por artículo: ${e.message}`)), [])
  const [overrides, setOverrides] = useStored<ColumnOverrides>('columnOverrides', {})
  const [edits, setEdits] = useStored<Edits>('edits', { pedidoFinal: {}, notas: {} })
  const [today, setToday] = useState(todayIso())

  // Histórico de ventas en la nube
  const [index, setIndex] = useState<Record<string, IndexEntry>>({})
  const [histStatus, setHistStatus] = useState<string | null>('Cargando histórico…')
  const [plan, setPlan] = useState<PlanItem[] | null>(null)
  const [pending, setPending] = useState<EncodedMonth[]>([])
  const [saving, setSaving] = useState(false)

  // Última subida guardada en la nube: los ficheros originales, por tipo.
  const raw = useRef(new Map<string, { data: Uint8Array; hash: string }>())
  const [saved, setSaved] = useState<Record<string, SavedFile>>({})
  const [cloud, setCloud] = useState<string | null>(null)

  const refreshHistory = useCallback(async (): Promise<boolean> => {
    setHistStatus('Cargando histórico…')
    try {
      const idx = await loadIndex()
      const { months, fromCache, fromServer } = await loadMonths(idx, (d, t) => setHistStatus(`Descargando histórico… ${d}/${t} meses`))
      await client.setHistory(months)
      setIndex(idx)
      setHistStatus(months.length ? `Listo: ${fromServer} meses descargados y ${fromCache} desde la caché del navegador.` : null)
      return true
    } catch (e) {
      setHistStatus(`No se pudo cargar el histórico: ${e instanceof Error ? e.message : String(e)}`)
      return false
    }
  }, [client])

  useEffect(() => {
    void refreshHistory()
  }, [refreshHistory])

  const assignmentRef = useRef(assignment)
  assignmentRef.current = assignment

  /** Añade ficheros. Un fichero nuevo de un tipo ya cargado sustituye al anterior. */
  const addFiles = useCallback(async (list: File[], kinds: Record<string, FileKind> = {}) => {
    setError(null)
    setBusy(`Leyendo ${list.length === 1 ? list[0].name : `${list.length} ficheros`}…`)
    try {
      for (const f of list) {
        const data = new Uint8Array(await f.arrayBuffer())
        raw.current.set(f.name, { data, hash: await sha256(data) })
      }
      const parsed = await client.parse(list)
      const next = { ...assignmentRef.current }
      const replaced: string[] = []
      for (const p of parsed) {
        const kind = kinds[p.name] ?? p.kind
        if (!kind || p.error) continue
        const prev = next[kind]
        if (prev && prev !== p.name) replaced.push(prev)
        next[kind] = p.name
      }
      for (const name of replaced) {
        void client.remove(name)
        raw.current.delete(name)
      }
      setFiles((prev) => [...prev.filter((f) => !parsed.some((p) => p.name === f.name) && !replaced.includes(f.name)), ...parsed])
      setAssignment(next)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }, [client])

  // Al entrar, se recupera la última subida guardada por cualquier usuario.
  const restored = useRef(false)
  useEffect(() => {
    if (restored.current) return
    restored.current = true
    void (async () => {
      setCloud('Buscando la última subida…')
      try {
        const s = await loadUltimaSubida()
        setSaved(s)
        const entries = Object.entries(s)
        if (!entries.length) {
          setCloud(null)
          return
        }
        const total = entries.reduce((n, [, f]) => n + f.partes, 0)
        let done = 0
        setCloud(`Descargando la última subida… 0 de ${total} partes`)
        const got = await Promise.all(entries.map(async ([kind, f]) => {
          const data = await downloadFile(f, () => setCloud(`Descargando la última subida… ${++done} de ${total} partes`))
          return { kind: kind as FileKind, file: new File([data as Uint8Array<ArrayBuffer>], f.nombre) }
        }))
        await addFiles(got.map((g) => g.file), Object.fromEntries(got.map((g) => [g.file.name, g.kind])))
        setCloud(null)
      } catch (e) {
        setCloud(`No se pudo recuperar la última subida: ${e instanceof Error ? e.message : String(e)}`)
      }
    })()
  }, [addFiles])

  /** Guarda en la nube los ficheros usados en el último cálculo (solo los que cambiaron). */
  const syncCloud = useCallback(async (used: Partial<Record<FileKind, string>>) => {
    const files = Object.entries(used).flatMap(([kind, name]) => {
      const r = name ? raw.current.get(name) : undefined
      return r && name ? [{ kind, nombre: name, data: r.data, hash: r.hash }] : []
    })
    const removed = Object.keys(saved).filter((k) => !(k in used))
    if (!files.some((f) => saved[f.kind]?.hash !== f.hash) && !removed.length) return
    setCloud('Guardando la subida en la nube…')
    try {
      await saveUltimaSubida(files, email, saved, (d, t) => setCloud(`Guardando la subida en la nube… ${d} de ${t} partes`))
      for (const k of removed) await removeFromUltimaSubida(k, saved)
      setSaved(await loadUltimaSubida())
      setCloud(null)
    } catch (e) {
      setCloud(`No se pudo guardar la subida en la nube: ${e instanceof Error ? e.message : String(e)}`)
    }
  }, [saved, email])

  const removeFile = useCallback((name: string) => {
    raw.current.delete(name)
    void client.remove(name)
    setFiles((prev) => prev.filter((f) => f.name !== name))
    setAssignment((prev) => Object.fromEntries(Object.entries(prev).filter(([, v]) => v !== name)))
  }, [client])

  const compute = useCallback(async (extra: ColumnOverrides = {}, goToPedido = false) => {
    const merged: ColumnOverrides = {
      Ventas: { ...overrides.Ventas, ...extra.Ventas },
      Stock: { ...overrides.Stock, ...extra.Stock },
    }
    setError(null)
    setBusy('Calculando…')
    try {
      const r = await client.compute({
        assignment, horizonMonths: horizon, horizonByMarca, seasonal, today, overrides: merged, extraMarginAliases: [],
        modosTemporada: ajustes.temporada, referencias: ajustes.referencias,
      })
      if (!r.ok) {
        setIssues(r.issues)
        setTab('carga')
        return
      }
      if (extra.Ventas || extra.Stock) setOverrides(merged)
      setIssues(null)
      setResult(r)
      if (goToPedido) setTab('pedido')
      void syncCloud(assignment)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }, [client, assignment, horizon, horizonByMarca, seasonal, ajustes, today, overrides, setOverrides, syncCloud])

  // Recalcular automáticamente al cambiar parámetros, si ya hay un resultado.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (!result) return
    const t = setTimeout(() => void compute(), 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [horizon, horizonByMarca, seasonal, ajustes, today])

  const onEdit = useCallback((sku: string, v: number | null) => {
    setEdits((e) => {
      const pedidoFinal = { ...e.pedidoFinal }
      if (v === null) delete pedidoFinal[sku]
      else pedidoFinal[sku] = v
      return { ...e, pedidoFinal }
    })
  }, [setEdits])

  const onNota = useCallback((sku: string, nota: string) => {
    setEdits((e) => ({ ...e, notas: { ...e.notas, [sku]: nota } }))
  }, [setEdits])

  // Filtro combinado de familias y marcas; solo cuentan las marcas que existen en los datos cargados.
  const filtro = useMemo(
    () => marcasFiltro(result?.marcas ?? [], marcasSel, familias ? familiasSel : [], familias ?? {}),
    [result, marcasSel, familiasSel, familias])
  // Misma lista → mismo array: un cambio de familia que no afecta al filtro no recalcula la vista.
  const filtroKey = filtro.filtro.join('')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const marcasVigentes = useMemo(() => filtro.filtro, [filtroKey])
  const etiquetaFiltro = filtro.marcasSel.length
    ? (filtro.marcasSel.length === 1 ? filtro.marcasSel[0] : `${filtro.marcasSel.length} marcas`)
    : familiasSel.join(', ')
  const [vista, setVista] = useState<Vista | null>(null)
  useEffect(() => {
    if (!result) return
    if (!marcasVigentes.length) {
      setVista(null)
      return
    }
    let vivo = true
    client.vista(marcasVigentes).then((v) => vivo && setVista(v)).catch((e: Error) => setError(e.message))
    return () => { vivo = false }
  }, [client, result, marcasVigentes])

  const onExport = useCallback(async (skus: string[], soloConPedido: boolean, completo: boolean) => {
    setExporting(true)
    try {
      const bytes = await client.exportPedido({ skus, pedidoFinal: edits.pedidoFinal, notas: edits.notas, soloConPedido, completo, marcas: marcasVigentes })
      download(bytes, `${completo ? 'seguimiento' : 'pedido'}_${today.replace(/-/g, '')}.xlsx`)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setExporting(false)
    }
  }, [client, edits, today, marcasVigentes])

  /** Compara el fichero de ventas con el histórico y propone qué guardar. */
  const prepareHistory = useCallback(async () => {
    if (!assignment.ventas) return
    setError(null)
    setHistStatus('Preparando meses del fichero…')
    try {
      const r = await client.prepareHistory(assignment.ventas, overrides, [])
      if (!Array.isArray(r)) {
        setIssues(r.issues)
        setHistStatus(null)
        return
      }
      setPending(r)
      // Los meses "automáticos" se deciden con la fecha real, no con la fecha de cálculo.
      setPlan(planUpload(index, r, periodOfDate(new Date())))
      setHistStatus(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setHistStatus(null)
    }
  }, [client, assignment.ventas, overrides, index])

  const confirmHistory = useCallback(async (meses: string[]) => {
    setSaving(true)
    setError(null)
    try {
      const sel = pending.filter((m) => meses.includes(m.mes))
      await saveMonths(sel, email, assignment.ventas ?? '')
      // Retención: borrar meses más antiguos que la ventana.
      const caducados = mesesCaducados(await loadIndex(), periodOfDate(new Date()))
      await deleteMonths(caducados)
      setPlan(null)
      setPending([])
      if ((await refreshHistory()) && result) void compute()
      setHistStatus(`Guardados ${sel.length} meses${caducados.length ? ` y eliminados ${caducados.length} antiguos` : ''}.`)
    } catch (e) {
      setError(`No se pudo guardar en el histórico: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setSaving(false)
    }
  }, [pending, email, assignment.ventas, refreshHistory, result, compute])

  const hasHistory = Object.keys(index).length > 0

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={24} height={24} />
          <span>Seguimiento</span>
        </div>
        <nav className="nav" aria-label="Secciones">
          {TABS.map((t) => {
            const bloqueada = t.id !== 'carga' && !result
            return (
              <button key={t.id} type="button" aria-current={tab === t.id ? 'page' : undefined}
                disabled={bloqueada} title={bloqueada ? 'Primero carga los datos y calcula' : t.label}
                onClick={() => setTab(t.id)}>
                <Icon name={t.icon} size={20} />
                <span className="nav-largo">{t.label}</span>
                <span className="nav-corto">{t.corto}</span>
              </button>
            )
          })}
        </nav>
        <div className="sidebar-foot">
          <button type="button" onClick={toggleTheme} title={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} /><span>{theme === 'dark' ? 'Tema claro' : 'Tema oscuro'}</span>
          </button>
          <span className="user" title={email}>{email}</span>
          <button type="button" onClick={onSignOut}><Icon name="logOut" size={18} /><span>Salir</span></button>
        </div>
      </aside>
      <div className="content">
      <header className="topbar">
        <h1 className="page-title">{TABS.find((t) => t.id === tab)?.label}</h1>
        <div className="topbar-user">
          <button type="button" className="icon" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
          </button>
          <button type="button" className="icon" onClick={onSignOut} aria-label="Salir"><Icon name="logOut" size={18} /></button>
        </div>
        <div className="context">
          {result && (
            <FamiliaFilter marcas={result.marcas} familias={familias ?? {}} value={familiasSel} onChange={setFamiliasSel}
              onAsignar={(m, f) => void setFamilias({ [m]: f }, email).catch((e: Error) => setError(`No se pudo guardar la familia: ${e.message}`))} />
          )}
          {result && (
            <MarcaFilter marcas={filtro.marcasDeFamilia} value={filtro.marcasSel}
              // Las marcas elegidas fuera de la familia visible se conservan para cuando se quite el filtro.
              onChange={(v) => setMarcasSel((prev) => [...prev.filter((m) => !filtro.marcasDeFamilia.includes(m)), ...v])} />
          )}
          <label title="Fecha de cálculo: la previsión usa los meses cerrados anteriores a esta fecha">
            Fecha
            <input type="date" value={today} onChange={(e) => e.target.value && setToday(e.target.value)} />
          </label>
          <label title="Meses de compra: plazo de entrega + periodo hasta el siguiente pedido">
            Meses de compra
            <input type="number" min={0.5} max={12} step={0.5} value={horizon}
              onChange={(e) => {
                const n = Number(e.target.value)
                if (Number.isFinite(n) && n >= 0.5 && n <= 12) setHorizon(n)
              }} />
          </label>
          <label className="check" title="Ajusta la demanda según cómo se vendieron esos mismos meses el año anterior (perfil del artículo, de su marca o de la empresa)">
            <input type="checkbox" checked={seasonal} onChange={(e) => setSeasonal(e.target.checked)} />
            Temporada
          </label>
        </div>
      </header>

      {error && (
        <div className="banner error" role="alert">
          {error}
          <button type="button" className="icon" onClick={() => setError(null)} aria-label="Cerrar aviso"><Icon name="x" /></button>
        </div>
      )}
      {result && result.compras.invalidMarginRows > 0 && tab === 'pedido' && (
        <div className="banner warn">
          {fmtInt(result.compras.invalidMarginRows)} líneas de ventas tienen un margen imposible (fuera de ±100 %) y no se usan en el margen medio.
        </div>
      )}
      {result && result.fuente.avisos.length > 0 && (
        <div className="banner warn">Ventas incompletas en el fichero: {result.fuente.avisos.join(' ')}</div>
      )}
      {busy && tab === 'pedido' && <div className="banner info">{busy}</div>}

      <main>
        {tab === 'carga' && (
          <Upload files={files} assignment={assignment} busy={busy} issues={issues}
            onAdd={addFiles} onRemove={removeFile}
            onAssign={(k, name) => setAssignment((a) => {
              const next = { ...a }
              if (name) next[k] = name
              else delete next[k]
              return next
            })}
            onCalcular={(o) => void compute(o, true)}
            hasHistory={hasHistory}
            cloud={{ status: cloud, saved, hashOf: (name) => raw.current.get(name)?.hash ?? null }}
            historyPanel={
              <Historico index={index} status={histStatus} canSave={!!assignment.ventas} plan={plan} saving={saving}
                onPrepare={() => void prepareHistory()} onConfirm={(m) => void confirmHistory(m)}
                onCancel={() => {
                  setPlan(null)
                  setPending([])
                }} />
            } />
        )}
        {tab === 'pedido' && result && (
          <Pedidos compras={result.compras} marcas={result.marcas} marcasSel={marcasVigentes} edits={edits} onEdit={onEdit} onNota={onNota}
            onClearEdits={() => setEdits({ pedidoFinal: {}, notas: {} })}
            horizonByMarca={horizonByMarca} horizonMonths={horizon} onHorizonByMarca={setHorizonByMarca}
            onExport={onExport} exporting={exporting}
            modos={ajustes.temporada} referencias={ajustes.referencias}
            onModo={(sku, m) => void setModoTemporada(sku, m, email).catch((e: Error) => setError(`No se pudo guardar: ${e.message}`))}
            onReferencia={(sku, r) => void setReferencia(sku, r, email).catch((e: Error) => setError(`No se pudo guardar: ${e.message}`))} />
        )}
        {tab === 'dashboard' && result && (
          <Dashboard client={client} data={vista?.dashboard ?? result.dashboard} sel={marcasVigentes} etiqueta={etiquetaFiltro} rows={result.compras.rows} edits={edits} />
        )}
        {(tab === 'clientes' || tab === 'zonas' || tab === 'representantes') && result && (
          (vista ?? result)[tab]
            ? <Seguimiento key={tab} kind={tab} data={(vista ?? result)[tab]!} client={client} marcas={marcasVigentes} />
            : <div className="empty-state">{marcasVigentes.length && result[tab] ? 'No hay ventas de las marcas o familias filtradas.' : SIN_DATOS[tab]}</div>
        )}
      </main>

      <footer className="statusbar">
        {result ? (
          <span>
            Ventas: {result.fuente.historico.length} meses del histórico + {result.fuente.fichero.length} del fichero ·
            {' '}{fmtInt(result.compras.rows.length)} artículos ·
            meses cerrados hasta {fmtPeriod(result.compras.cutoff)} · cálculo en {fmtDec(result.ms / 1000)} s
          </span>
        ) : (
          <span>Sin datos cargados</span>
        )}
      </footer>
      </div>
    </div>
  )
}
