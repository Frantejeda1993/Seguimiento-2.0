/** Inicio de sesión con email de empresa y contraseña (Firebase Auth). */
import { useState, type FormEvent } from 'react'
import { ALLOWED_DOMAIN } from '../firebase/config'
import { authMessage, isCompanyEmail, resetPassword, signIn, type AccessCheck } from '../firebase/service'

export function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    if (!isCompanyEmail(email)) {
      setError(`Usa tu email @${ALLOWED_DOMAIN}.`)
      return
    }
    setBusy(true)
    try {
      await signIn(email, password)
    } catch (err) {
      setError(authMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const reset = async () => {
    setError(null)
    setInfo(null)
    if (!isCompanyEmail(email)) {
      setError(`Escribe primero tu email @${ALLOWED_DOMAIN}.`)
      return
    }
    try {
      await resetPassword(email)
    } catch {
      /* Por seguridad no se indica si la cuenta existe. */
    }
    setInfo('Si la cuenta existe, recibirás un email para crear una contraseña nueva.')
  }

  return (
    <div className="login">
      <form className="login-card" onSubmit={submit}>
        <div className="brand">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={28} height={28} />
          <span>Seguimiento</span>
        </div>
        <p className="muted">Compras, stock y clientes</p>
        <label>
          <span>Email</span>
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder={`nombre@${ALLOWED_DOMAIN}`} autoFocus />
        </label>
        <label>
          <span>Contraseña</span>
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <div className="error-text" role="alert">{error}</div>}
        {info && <div className="info-text" role="status">{info}</div>}
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
        <button type="button" className="link" onClick={reset}>He olvidado mi contraseña</button>
      </form>
    </div>
  )
}

export function NotAuthorized({ email, check, onRetry, onSignOut }: {
  email: string; check: Exclude<AccessCheck, { ok: true }>; onRetry: () => void; onSignOut: () => void
}) {
  if (check.reason === 'error') {
    const denied = check.code === 'permission-denied'
    return (
      <div className="login">
        <div className="login-card">
          <h3>No se pudo comprobar el acceso</h3>
          <p>La cuenta <b>{email}</b> ha iniciado sesión, pero Firestore no ha permitido leer la lista de usuarios autorizados.</p>
          <p className="muted">
            {denied
              ? <>Las reglas de Firestore rechazan la lectura. Revisa que estén publicadas y que el documento de <code>usuarios_autorizados</code> se llame exactamente <code>{email.trim().toLowerCase()}</code>, sin espacios.</>
              : <>Puede ser la conexión o una extensión del navegador (bloqueador de anuncios) que bloquea Firestore.</>}
          </p>
          <p className="muted">Detalle técnico: <code>{check.code}</code> — {check.message}</p>
          <button type="button" className="primary" onClick={onRetry}>Reintentar</button>
          <button type="button" className="link" onClick={onSignOut}>Cerrar sesión</button>
        </div>
      </div>
    )
  }
  return (
    <div className="login">
      <div className="login-card">
        <h3>Cuenta sin acceso</h3>
        <p>La cuenta <b>{email}</b> ha iniciado sesión, pero no está en la lista de usuarios autorizados.</p>
        <p className="muted">Pide al administrador que la añada en Firebase (colección <code>usuarios_autorizados</code>, ID del documento: <code>{email.trim().toLowerCase()}</code>).</p>
        <button type="button" className="primary" onClick={onRetry}>Reintentar</button>
        <button type="button" className="link" onClick={onSignOut}>Cerrar sesión</button>
      </div>
    </div>
  )
}
