/**
 * Reglas de Firestore contra el emulador. Se ejecuta con `npm run test:rules`
 * (arranca el emulador con un proyecto demo: nunca toca el proyecto real).
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { Bytes, deleteDoc, doc, getDoc, getDocs, collection, serverTimestamp, setDoc } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

const RUN = !!process.env.FIRESTORE_EMULATOR_HOST
const RULES = resolve(dirname(fileURLToPath(import.meta.url)), '../../../firestore.rules')

const OK = 'ana@athenaiberica.es'
const NO_LISTA = 'luis@athenaiberica.es'
const OTRO_DOMINIO = 'eva@gmail.com'

const mes = (who: string, extra: Record<string, unknown> = {}) => ({
  mes: '2026-10', filas: 10, importe: 123.45, unidades: 7, minDia: 1, maxDia: 31, hash: 'abc', version: 1,
  datos: 'H4sI', subidoPor: who, subidoEn: serverTimestamp(), fichero: 'ventas.xlsx', ...extra,
})

describe.skipIf(!RUN)('firestore.rules', () => {
  let env: RulesTestEnvironment

  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-seguimiento', firestore: { rules: readFileSync(RULES, 'utf8') } })
  })
  afterAll(async () => env?.cleanup())
  beforeEach(async () => {
    await env.clearFirestore()
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'usuarios_autorizados', OK), { nota: 'alta manual' })
      await setDoc(doc(ctx.firestore(), 'usuarios_autorizados', OTRO_DOMINIO), { nota: 'por error' })
      await setDoc(doc(ctx.firestore(), 'ventas_meses', '2026-09'), mes(OK, { mes: '2026-09', subidoEn: new Date() }))
      await setDoc(doc(ctx.firestore(), 'ventas_meses_indice', 'actual'), { meses: {} })
    })
  })

  const as = (email: string | null) =>
    (email ? env.authenticatedContext(email.split('@')[0], { email }) : env.unauthenticatedContext()).firestore()

  it('usuario autorizado: lee y escribe meses e índice', async () => {
    const db = as(OK)
    await assertSucceeds(getDoc(doc(db, 'ventas_meses', '2026-09')))
    await assertSucceeds(getDocs(collection(db, 'ventas_meses')))
    await assertSucceeds(setDoc(doc(db, 'ventas_meses', '2026-10'), mes(OK)))
    await assertSucceeds(setDoc(doc(db, 'ventas_meses_indice', 'actual'), { meses: { '2026-10': { filas: 10 } } }, { merge: true }))
    await assertSucceeds(deleteDoc(doc(db, 'ventas_meses', '2026-09')))
  })

  it('el email del token no distingue mayúsculas', async () => {
    const db = env.authenticatedContext('ana2', { email: 'Ana@AthenaIberica.es' }).firestore()
    await assertSucceeds(getDoc(doc(db, 'ventas_meses', '2026-09')))
  })

  it('sin sesión, fuera de la lista o de otro dominio: nada', async () => {
    for (const who of [null, NO_LISTA, OTRO_DOMINIO]) {
      const db = as(who)
      await assertFails(getDoc(doc(db, 'ventas_meses', '2026-09')))
      await assertFails(getDoc(doc(db, 'ventas_meses_indice', 'actual')))
      await assertFails(setDoc(doc(db, 'ventas_meses', '2026-10'), mes(who ?? 'x')))
    }
  })

  it('la lista blanca no se puede leer entera ni modificar desde la app', async () => {
    const db = as(OK)
    await assertSucceeds(getDoc(doc(db, 'usuarios_autorizados', OK)))
    await assertFails(getDoc(doc(db, 'usuarios_autorizados', OTRO_DOMINIO)))
    await assertFails(getDocs(collection(db, 'usuarios_autorizados')))
    await assertFails(setDoc(doc(db, 'usuarios_autorizados', NO_LISTA), {}))
    await assertFails(setDoc(doc(as(NO_LISTA), 'usuarios_autorizados', NO_LISTA), {}))
  })

  it('valida la forma de cada mes', async () => {
    const db = as(OK)
    await assertFails(setDoc(doc(db, 'ventas_meses', '2026-13'), mes(OK, { mes: '2026-13' })))      // mes imposible
    await assertFails(setDoc(doc(db, 'ventas_meses', '2026-10'), mes(OK, { mes: '2026-11' })))      // id ≠ campo
    await assertFails(setDoc(doc(db, 'ventas_meses', '2026-10'), mes('otro@athenaiberica.es')))     // suplantar autor
    await assertFails(setDoc(doc(db, 'ventas_meses', '2026-10'), mes(OK, { subidoEn: new Date(0) }))) // fecha falsa
    await assertFails(setDoc(doc(db, 'ventas_meses', '2026-10'), mes(OK, { extra: true })))         // campos de más
    await assertFails(setDoc(doc(db, 'ventas_meses', '2026-10'), mes(OK, { filas: 1.5 })))          // filas no entero
    await assertFails(setDoc(doc(db, 'otra_coleccion', 'x'), { a: 1 }))                             // resto cerrado
    await assertFails(setDoc(doc(db, 'ventas_meses_indice', 'otro'), { a: 1 }))                     // solo 'actual'
  })

  it('última subida: solo usuarios autorizados y trozos válidos', async () => {
    const H = 'a'.repeat(64)
    const parte = (extra: Record<string, unknown> = {}) => ({ hash: H, i: 0, datos: Bytes.fromUint8Array(new Uint8Array([1, 2, 3])), ...extra })
    const db = as(OK)
    await assertSucceeds(setDoc(doc(db, 'ficheros_partes', `${H}_0`), parte()))
    await assertSucceeds(getDoc(doc(db, 'ficheros_partes', `${H}_0`)))
    await assertSucceeds(setDoc(doc(db, 'ultima_subida', 'actual'), { ficheros: { stock: { nombre: 's.xlsx', hash: H } } }))
    await assertSucceeds(getDoc(doc(db, 'ultima_subida', 'actual')))
    // id que no corresponde al hash, campos de más, datos que no son bytes, otro documento.
    await assertFails(setDoc(doc(db, 'ficheros_partes', `${H}_1`), parte()))
    await assertFails(setDoc(doc(db, 'ficheros_partes', `${H}_0`), parte({ extra: 1 })))
    await assertFails(setDoc(doc(db, 'ficheros_partes', `${H}_0`), parte({ datos: 'texto' })))
    await assertFails(setDoc(doc(db, 'ultima_subida', 'otra'), { ficheros: {} }))
    await assertSucceeds(deleteDoc(doc(db, 'ficheros_partes', `${H}_0`)))
    for (const who of [NO_LISTA, OTRO_DOMINIO, null]) {
      const d = as(who)
      await assertFails(getDoc(doc(d, 'ultima_subida', 'actual')))
      await assertFails(setDoc(doc(d, 'ficheros_partes', `${H}_0`), parte()))
    }
  })

  it('ajustes por artículo: solo autorizados, solo ese documento y firmados por quien escribe', async () => {
    const db = as(OK)
    const ok = { temporada: { A: 'No' }, referencias: { B: { tipo: 'parecido', ref: 'A', factor: 0.8 } }, actualizadoPor: OK, actualizadoEn: serverTimestamp() }
    await assertSucceeds(setDoc(doc(db, 'ajustes', 'articulos'), ok))
    await assertSucceeds(getDoc(doc(db, 'ajustes', 'articulos')))
    await assertFails(setDoc(doc(db, 'ajustes', 'articulos'), { ...ok, actualizadoPor: 'otro@athenaiberica.es' }))
    await assertFails(setDoc(doc(db, 'ajustes', 'articulos'), { ...ok, extra: 1 }))
    await assertFails(setDoc(doc(db, 'ajustes', 'otro'), ok))
    for (const who of [NO_LISTA, OTRO_DOMINIO, null]) {
      await assertFails(getDoc(doc(as(who), 'ajustes', 'articulos')))
    }
  })

  it('familias por marca: solo el mapa de familias, firmado por quien escribe', async () => {
    const db = as(OK)
    const ok = { familias: { MARCA1: 'Outdoor' }, actualizadoPor: OK, actualizadoEn: serverTimestamp() }
    await assertSucceeds(setDoc(doc(db, 'ajustes', 'marcas'), ok))
    await assertSucceeds(getDoc(doc(db, 'ajustes', 'marcas')))
    await assertFails(setDoc(doc(db, 'ajustes', 'marcas'), { ...ok, actualizadoPor: 'otro@athenaiberica.es' }))
    await assertFails(setDoc(doc(db, 'ajustes', 'marcas'), { ...ok, temporada: {} }))
    await assertFails(setDoc(doc(db, 'ajustes', 'marcas'), { ...ok, familias: 'Outdoor' }))
    for (const who of [NO_LISTA, OTRO_DOMINIO, null]) {
      await assertFails(getDoc(doc(as(who), 'ajustes', 'marcas')))
    }
  })
})
