/**
 * Configuración web de Firebase. Es pública por diseño (viaja en el JavaScript
 * que descarga cualquier visitante): la seguridad está en firestore.rules y en
 * que el alta de usuarios está cerrada. Recomendado: restringir esta apiKey por
 * dominio (HTTP referrer) en Google Cloud Console → APIs y servicios → Credenciales.
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyB311xZPYHf71MV2NQVdYFCJFxki3kdhxA',
  authDomain: 'seguimiento-a.firebaseapp.com',
  projectId: 'seguimiento-a',
  storageBucket: 'seguimiento-a.firebasestorage.app',
  messagingSenderId: '102903922703',
  appId: '1:102903922703:web:4399827b1d12246c36e37a',
}

/** Dominio de correo con acceso (las reglas de Firestore lo exigen igualmente). */
export const ALLOWED_DOMAIN = 'athenaiberica.es'

/**
 * `VITE_FIREBASE_EMULATOR=1 npm run dev` usa los emuladores locales
 * (`firebase emulators:start`) en lugar del proyecto real.
 */
export const USE_EMULATOR = import.meta.env.VITE_FIREBASE_EMULATOR === '1'
