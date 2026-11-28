/**
 * Acceso a Firebase: login con email/contraseña y histórico de ventas en Firestore.
 * Se ejecuta en el hilo principal; el worker solo recibe los datos ya descargados.
 */
import { initializeApp, type FirebaseApp } from 'firebase/app'
import {
  connectAuthEmulator, getAuth, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword,
  signOut as fbSignOut, type Auth, type User,
} from 'firebase/auth'
import {
  connectFirestoreEmulator, deleteField, doc, getDoc, getDocFromCache, getDocFromServer, initializeFirestore,
  persistentLocalCache, persistentMultipleTabManager, serverTimestamp, writeBatch, type Firestore,
} from 'firebase/firestore'
import type { EncodedMonth, MonthSummary } from '../core/historico'
import { ALLOWED_DOMAIN, firebaseConfig, USE_EMULATOR } from './config'

let app: FirebaseApp | null = null
let auth: Auth | null = null
let db: Firestore | null = null

function init(): { auth: Auth; db: Firestore } {
  if (!app) {
    // Con emuladores se usa un proyecto demo: así nunca se toca el proyecto real.
    app = initializeApp(USE_EMULATOR ? { ...firebaseConfig, projectId: 'demo-seguimiento' } : firebaseConfig)
    auth = getAuth(app)
    // Caché persistente en IndexedDB: los meses ya descargados no se vuelven a pedir.
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
    if (USE_EMULATOR) {
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
      connectFirestoreEmulator(db, '127.0.0.1', 8080)
    }
  }
  return { auth: auth!, db: db! }
}

export const normalizeEmail = (e: string): string => e.trim().toLowerCase()
export const isCompanyEmail = (e: string): boolean => normalizeEmail(e).endsWith(`@${ALLOWED_DOMAIN}`)

export function onUser(cb: (u: User | null) => void): () => void {
  return onAuthStateChanged(init().auth, cb)
}

/** Traduce los errores de Firebase Auth a mensajes para el usuario. */
export function authMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found' || code === 'auth/invalid-email') {
    return 'Email o contraseña incorrectos.'
  }
  if (code === 'auth/too-many-requests') return 'Demasiados intentos. Espera unos minutos o restablece la contraseña.'
  if (code === 'auth/network-request-failed') return 'Sin conexión con Firebase. Revisa tu conexión a internet.'
  if (code === 'auth/user-disabled') return 'Esta cuenta está desactivada.'
  return 'No se pudo iniciar sesión. Inténtalo de nuevo.'
}

export async function signIn(email: string, password: string): Promise<void> {
  if (!isCompanyEmail(email)) throw Object.assign(new Error(`Usa tu email @${ALLOWED_DOMAIN}`), { code: 'domain' })
  await signInWithEmailAndPassword(init().auth, normalizeEmail(email), password)
}

export const signOut = (): Promise<void> => fbSignOut(init().auth)

export const resetPassword = (email: string): Promise<void> => sendPasswordResetEmail(init().auth, normalizeEmail(email))

/** ¿Está el usuario en /usuarios_autorizados? (las reglas solo le dejan leer su propio documento). */
/** Resultado de comprobar la lista blanca: si falla la lectura, se devuelve el motivo. */
export type AccessCheck = { ok: true } | { ok: false; reason: 'no-listado' } | { ok: false; reason: 'error'; code: string; message: string }

export async function isAuthorized(email: string): Promise<AccessCheck> {
  try {
    const snap = await getDocFromServer(doc(init().db, 'usuarios_autorizados', normalizeEmail(email)))
    return snap.exists() ? { ok: true } : { ok: false, reason: 'no-listado' }
  } catch (e) {
    const err = e as { code?: string; message?: string }
    console.error('Comprobación de acceso', e)
    return { ok: false, reason: 'error', code: err?.code ?? 'desconocido', message: err?.message ?? String(e) }
  }
}

export interface IndexEntry extends MonthSummary {
  subidoPor?: string
  subidoEn?: { toDate(): Date } | null
  fichero?: string
}

const indexRef = () => doc(init().db, 'ventas_meses_indice', 'actual')

export async function loadIndex(): Promise<Record<string, IndexEntry>> {
  const snap = await getDocFromServer(indexRef())
  return (snap.exists() ? (snap.data().meses as Record<string, IndexEntry>) : null) ?? {}
}

/**
 * Descarga los meses del índice. Usa la caché local cuando el hash coincide,
 * así que tras la primera vez solo baja lo que ha cambiado.
 */
export async function loadMonths(
  index: Record<string, IndexEntry>, onProgress?: (done: number, total: number) => void,
): Promise<{ months: { mes: string; datos: string }[]; fromCache: number; fromServer: number }> {
  const { db } = init()
  const meses = Object.keys(index).sort()
  let done = 0
  let fromCache = 0
  let fromServer = 0
  const months = await Promise.all(meses.map(async (mes) => {
    const ref = doc(db, 'ventas_meses', mes)
    let data: Record<string, unknown> | undefined
    try {
      const c = await getDocFromCache(ref)
      if (c.exists() && c.data().hash === index[mes].hash) {
        data = c.data()
        fromCache++
      }
    } catch {
      /* no está en caché */
    }
    if (!data) {
      const s = await getDoc(ref)
      data = s.data()
      fromServer++
    }
    onProgress?.(++done, meses.length)
    return data && typeof data.datos === 'string' ? { mes, datos: data.datos } : null
  }))
  return { months: months.filter((m): m is { mes: string; datos: string } => m !== null), fromCache, fromServer }
}

/** Guarda meses y actualiza el índice. Lotes pequeños: cada mes ocupa hasta ~200 KB. */
export async function saveMonths(months: EncodedMonth[], email: string, fichero: string): Promise<void> {
  const { db } = init()
  const who = normalizeEmail(email)
  const BATCH = 8
  for (let i = 0; i < months.length; i += BATCH) {
    const batch = writeBatch(db)
    const chunk = months.slice(i, i + BATCH)
    const indexUpdate: Record<string, unknown> = {}
    for (const m of chunk) {
      const { datos, ...summary } = m
      batch.set(doc(db, 'ventas_meses', m.mes), { ...summary, datos, subidoPor: who, subidoEn: serverTimestamp(), fichero })
      indexUpdate[m.mes] = { ...summary, subidoPor: who, subidoEn: serverTimestamp(), fichero }
    }
    batch.set(indexRef(), { meses: indexUpdate }, { merge: true })
    await batch.commit()
  }
}

export async function deleteMonths(meses: string[]): Promise<void> {
  if (!meses.length) return
  const { db } = init()
  const batch = writeBatch(db)
  const indexUpdate: Record<string, unknown> = {}
  for (const mes of meses) {
    batch.delete(doc(db, 'ventas_meses', mes))
    indexUpdate[mes] = deleteField()
  }
  batch.set(indexRef(), { meses: indexUpdate }, { merge: true })
  await batch.commit()
}
