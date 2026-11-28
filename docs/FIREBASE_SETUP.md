# Configurar Firebase para Seguimiento 2.0

Proyecto: **`seguimiento-a`**. Todo se hace en https://console.firebase.google.com con tu cuenta.

> **No envíes contraseñas ni claves privadas** (cuentas de servicio, ficheros JSON con `private_key`). La configuración web (`firebaseConfig`) es pública por diseño y ya está en `web/src/firebase/config.ts`.

## ✅ 1–2. Proyecto y app web

Hecho: app web registrada en `seguimiento-a`. La app nueva **no usa Analytics**.

## 3. Login con email y contraseña

1. **Authentication** → **Comenzar** → pestaña **Método de acceso** → **Correo electrónico/contraseña** → **Habilitar** → Guardar. (Deja desactivado "Vínculo de correo electrónico".)
2. **Authentication** → **Configuración** → **Acciones del usuario** → **desmarca "Habilitar la creación (registro)"** → Guardar. Así nadie puede darse de alta por su cuenta.
3. **Authentication** → **Configuración** → **Dominios autorizados** → **Agregar dominio** → `frantejeda1993.github.io`.

## 4. Crear los usuarios

**Authentication** → **Usuarios** → **Agregar usuario**: email `@athenaiberica.es` y una contraseña inicial. Repite por cada persona.

Cada usuario puede cambiar su contraseña desde la pantalla de login con "He olvidado mi contraseña", que le envía un email.

## 5. Base de datos

1. **Firestore Database** → **Crear base de datos** (si aún no existe).
2. Ubicación: `eur3 (europe-west)` o `europe-southwest1 (Madrid)`. No se puede cambiar después.
3. Modo: **producción**.

## 6. Lista de usuarios autorizados

Tener cuenta no basta: las reglas exigen además que el email esté en esta lista. Así puedes quitar el acceso a alguien sin borrar su cuenta.

1. **Firestore Database** → **Datos** → **Iniciar colección** → ID de colección: `usuarios_autorizados`.
2. **ID del documento: el email en minúsculas**, por ejemplo `nombre@athenaiberica.es`.
3. Añade un campo cualquiera, por ejemplo `alta` (string) = `2026-11-28`. Guardar.
4. Repite "Agregar documento" por cada usuario.

Para quitar el acceso a alguien, borra su documento.

## 7. Publicar las reglas de seguridad

Las reglas están en [`firestore.rules`](../firestore.rules) y probadas en el emulador (`npm run test:rules` en `web/`).

- **Opción A (consola):** **Firestore Database** → **Reglas** → sustituye todo el texto por el contenido de `firestore.rules` → **Publicar**.
- **Opción B (terminal):** desde la carpeta del repo, `firebase login` y después `firebase deploy --only firestore:rules`.

> Si este proyecto lo usa también la app de Streamlit: esa app accede con una cuenta de servicio (firebase-admin), que **no** pasa por estas reglas, así que seguirá funcionando. Las reglas antiguas (`inventory_uploads`, `recommendation_log`) quedan sustituidas y cerradas para el acceso desde navegador.

## 8. Recomendado: limitar la apiKey a tu dominio

**Google Cloud Console** (https://console.cloud.google.com/apis/credentials?project=seguimiento-a) → **Credenciales** → la clave "Browser key (auto created by Firebase)" → **Restricciones de aplicaciones: Sitios web** → añade:

- `https://frantejeda1993.github.io/*`
- `http://localhost:5173/*` (para desarrollo)

No es imprescindible (la seguridad la dan las reglas y el login), pero evita que otros sitios usen la clave.

## Comprobación

1. Abre la app y entra con un usuario del paso 4 que esté en la lista del paso 6 → verás "Carga de datos".
2. Un usuario que no está en la lista verá "Cuenta sin acceso".
3. En "Carga de datos", sube el fichero de ventas completo y pulsa **Guardar ventas en el histórico** (una sola vez).
