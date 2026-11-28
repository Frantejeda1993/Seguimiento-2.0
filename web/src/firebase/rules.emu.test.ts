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
import { deleteDoc, doc, getDoc, getDocs, collection, serverTimestamp, setDoc } from 'firebase/firestore'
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
})
