// Crea usuarios de prueba en los EMULADORES locales (nunca en el proyecto real).
// Uso: con `npm run dev:emu` en marcha → `node scripts/seed-emulator.mjs`
//
// Credenciales solo para el emulador local (proyecto demo-seguimiento):
//   prueba@athenaiberica.es   / emulador-1234   → autorizado
//   sinacceso@athenaiberica.es / emulador-1234  → sin alta en usuarios_autorizados
const AUTH = 'http://127.0.0.1:9099'
const FS = 'http://127.0.0.1:8080'
const PROJECT = 'demo-seguimiento'
const PASSWORD = 'emulador-1234'

async function signUp(email) {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true }),
  })
  const j = await r.json()
  if (!r.ok && j?.error?.message !== 'EMAIL_EXISTS') throw new Error(JSON.stringify(j))
}

async function allow(email) {
  // "Bearer owner" salta las reglas en el emulador (equivale a la consola de Firebase).
  const r = await fetch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/usuarios_autorizados?documentId=${encodeURIComponent(email)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ fields: { alta: { stringValue: 'semilla emulador' } } }),
  })
  if (!r.ok && r.status !== 409) throw new Error(await r.text())
}

await signUp('prueba@athenaiberica.es')
await signUp('sinacceso@athenaiberica.es')
await allow('prueba@athenaiberica.es')
console.log('Emulador listo: prueba@athenaiberica.es (autorizado) y sinacceso@athenaiberica.es (sin alta).')
