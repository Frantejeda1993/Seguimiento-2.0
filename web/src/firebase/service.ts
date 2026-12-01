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
  Bytes, connectFirestoreEmulator, deleteDoc, deleteField, doc, getDoc, getDocFromCache, getDocFromServer,
  initializeFirestore, onSnapshot, persistentLocalCache, persistentMultipleTabManager, serverTimestamp, setDoc, writeBatch,
  type Firestore,
} from 'firebase/firestore'
import type { Referencia } from '../core/compras'
import { isFamilia, type Familia } from '../core/familias'
import type { SeasonalMode } from '../core/forecast'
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

// ---------------------------------------------------------------------------
// Última subida: los ficheros originales, compartidos entre usuarios.
// `ultima_subida/actual` guarda qué fichero hay de cada tipo; el contenido va en
// `ficheros_partes/{hash}_{i}` (trozos < 1 MB). Al ir por hash, un trozo descargado
// una vez se lee después de la caché del navegador.
// ---------------------------------------------------------------------------

export interface SavedFile {
  nombre: string
  hash: string
  bytes: number
  partes: number
  subidoPor: string
  subidoEn?: { toDate(): Date } | null
}

const PART = 900_000
const subidaRef = () => doc(init().db, 'ultima_subida', 'actual')
const partRef = (hash: string, i: number) => doc(init().db, 'ficheros_partes', `${hash}_${i}`)

export async function sha256(data: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', data as Uint8Array<ArrayBuffer>)
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Ficheros de la última subida, por tipo (ventas, stock, recepciones, inventario). */
export async function loadUltimaSubida(): Promise<Record<string, SavedFile>> {
  const snap = await getDocFromServer(subidaRef())
  return (snap.exists() ? (snap.data().ficheros as Record<string, SavedFile>) : null) ?? {}
}

/** Descarga un fichero guardado; usa la caché del navegador si ya se bajó antes. */
export async function downloadFile(f: SavedFile, onPart?: () => void): Promise<Uint8Array> {
  const parts = await Promise.all(Array.from({ length: f.partes }, async (_, i) => {
    const ref = partRef(f.hash, i)
    let data: Record<string, unknown> | undefined
    try {
      const c = await getDocFromCache(ref)
      if (c.exists()) data = c.data()
    } catch {
      /* no está en caché */
    }
    if (!data) data = (await getDoc(ref)).data()
    onPart?.()
    if (!data || !(data.datos instanceof Bytes)) throw new Error(`Falta el trozo ${i + 1} de «${f.nombre}»`)
    return data.datos.toUint8Array()
  }))
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let off = 0
  for (const p of parts) {
    out.set(p, off)
    off += p.length
  }
  if (out.length !== f.bytes || (await sha256(out)) !== f.hash) throw new Error(`«${f.nombre}» llegó incompleto o dañado`)
  return out
}

/**
 * Guarda como última subida los ficheros indicados (por tipo). Solo sube los que han
 * cambiado; los tipos que no se pasan se conservan. Borra los trozos que dejan de usarse.
 */
export async function saveUltimaSubida(
  files: { kind: string; nombre: string; data: Uint8Array; hash: string }[], email: string,
  current: Record<string, SavedFile>, onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const who = normalizeEmail(email)
  const changed = files.filter((f) => current[f.kind]?.hash !== f.hash)
  if (!changed.length) return
  const jobs = changed.flatMap((f) =>
    Array.from({ length: Math.max(1, Math.ceil(f.data.length / PART)) }, (_, i) => ({ f, i })))
  let done = 0
  // De tres en tres: cada trozo ocupa hasta ~900 KB.
  for (let k = 0; k < jobs.length; k += 3) {
    await Promise.all(jobs.slice(k, k + 3).map(async ({ f, i }) => {
      await setDoc(partRef(f.hash, i), {
        hash: f.hash, i, datos: Bytes.fromUint8Array(f.data.subarray(i * PART, (i + 1) * PART)),
      })
      onProgress?.(++done, jobs.length)
    }))
  }
  const ficheros: Record<string, unknown> = {}
  for (const f of changed) {
    ficheros[f.kind] = {
      nombre: f.nombre, hash: f.hash, bytes: f.data.length, partes: Math.max(1, Math.ceil(f.data.length / PART)),
      subidoPor: who, subidoEn: serverTimestamp(),
    }
  }
  await setDoc(subidaRef(), { ficheros }, { merge: true })
  // Limpieza de trozos sustituidos (si otro usuario aún los usa, los volverá a subir).
  for (const f of changed) {
    const old = current[f.kind]
    if (!old || old.hash === f.hash) continue
    if (Object.entries(current).some(([k, c]) => k !== f.kind && c.hash === old.hash)) continue
    await Promise.all(Array.from({ length: old.partes }, (_, i) => deleteDoc(partRef(old.hash, i)).catch(() => undefined)))
  }
}

/** Quita un tipo de la última subida (p. ej. si ya no se quiere usar el inventario). */
export async function removeFromUltimaSubida(kind: string, current: Record<string, SavedFile>): Promise<void> {
  const old = current[kind]
  if (!old) return
  await setDoc(subidaRef(), { ficheros: { [kind]: deleteField() } }, { merge: true })
  if (!Object.entries(current).some(([k, c]) => k !== kind && c.hash === old.hash)) {
    await Promise.all(Array.from({ length: old.partes }, (_, i) => deleteDoc(partRef(old.hash, i)).catch(() => undefined)))
  }
}

// ---------------------------------------------------------------------------
// Ajustes por artículo, compartidos: modo de temporada y artículo de referencia.
// Un único documento `ajustes/articulos` con dos mapas indexados por SKU.
// ---------------------------------------------------------------------------

export interface Ajustes {
  temporada: Record<string, SeasonalMode>
  referencias: Record<string, Referencia>
}

const ajustesRef = () => doc(init().db, 'ajustes', 'articulos')

/** Escucha los ajustes en tiempo real (los cambios de otro usuario llegan solos). */
export function onAjustes(cb: (a: Ajustes) => void, onError?: (e: Error) => void): () => void {
  return onSnapshot(ajustesRef(), (snap) => {
    const d = snap.data() ?? {}
    cb({ temporada: (d.temporada ?? {}) as Ajustes['temporada'], referencias: (d.referencias ?? {}) as Ajustes['referencias'] })
  }, (e) => onError?.(e))
}

/** Fija el modo de temporada de un artículo; 'Auto' lo quita. */
export async function setModoTemporada(sku: string, modo: SeasonalMode, email: string): Promise<void> {
  await setDoc(ajustesRef(), {
    temporada: { [sku]: modo === 'Auto' ? deleteField() : modo },
    actualizadoPor: normalizeEmail(email), actualizadoEn: serverTimestamp(),
  }, { merge: true })
}

/** Fija o quita (null) el artículo de referencia de un artículo. */
export async function setReferencia(sku: string, ref: Referencia | null, email: string): Promise<void> {
  await setDoc(ajustesRef(), {
    referencias: { [sku]: ref ?? deleteField() },
    actualizadoPor: normalizeEmail(email), actualizadoEn: serverTimestamp(),
  }, { merge: true })
}

// ---------------------------------------------------------------------------
// Familia de cada marca (2 wheels, Sportech, Outdoor), compartida.
// Documento `ajustes/marcas` con el mapa `familias` indexado por marca.
// ---------------------------------------------------------------------------

const marcasRef = () => doc(init().db, 'ajustes', 'marcas')

/** Escucha las familias por marca en tiempo real. */
export function onFamilias(cb: (f: Record<string, Familia>) => void, onError?: (e: Error) => void): () => void {
  return onSnapshot(marcasRef(), (snap) => {
    const raw = ((snap.data() ?? {}).familias ?? {}) as Record<string, unknown>
    cb(Object.fromEntries(Object.entries(raw).filter((e): e is [string, Familia] => isFamilia(e[1]))))
  }, (e) => onError?.(e))
}

/** Asigna (o quita, con null) la familia de varias marcas a la vez. */
export async function setFamilias(cambios: Record<string, Familia | null>, email: string): Promise<void> {
  const familias = Object.fromEntries(Object.entries(cambios).map(([m, f]) => [m, f ?? deleteField()]))
  await setDoc(marcasRef(), {
    familias, actualizadoPor: normalizeEmail(email), actualizadoEn: serverTimestamp(),
  }, { merge: true })
}
