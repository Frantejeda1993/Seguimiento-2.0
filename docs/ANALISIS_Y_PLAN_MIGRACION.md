# Análisis y plan de migración — Seguimiento de inventario

Fecha: 2026-11-28 · Base analizada: commit `2b23df8` (rama `main`)

Este documento responde a tres preguntas:

1. ¿Es Python el lenguaje adecuado?
2. ¿Qué hace falta para dejar Streamlit y publicar en GitHub Pages?
3. ¿Qué mejorar en rendimiento, experiencia de usuario y lógica?

Las afirmaciones marcadas **[verificado]** se comprobaron ejecutando el código. El resto sale de leer el código.

---

## 0. Resumen

- **Python/pandas no es el problema; Streamlit sí.** La lógica de cálculo es correcta en su planteamiento y pandas encaja bien. Los problemas de velocidad y de experiencia vienen sobre todo del modelo de Streamlit: cada clic vuelve a ejecutar el script entero.
- **GitHub Pages solo sirve archivos estáticos.** No ejecuta Python en un servidor, así que la app tiene que correr entera en el navegador. Para eso el lenguaje adecuado es **TypeScript**. Python se queda como implementación de referencia, para los tests de paridad y para el backtest.
- **Antes de portar hay que corregir la lógica.** Hay fallos y contradicciones entre el código, el README y los tests. Si se porta tal cual, se portan los fallos.
- **La seguridad cambia de modelo.** En un sitio estático no se puede ocultar nada: ni `APP_PASSWORD` ni la cuenta de servicio de Firebase. Hay que pasar a Firebase Auth con reglas de Firestore bien escritas. Las reglas actuales no cubren la colección que usa la app.

---

## 1. ¿Es Python el lenguaje ideal?

| Capa | Hoy | Valoración |
|---|---|---|
| Motor de cálculo (previsión, pedido, clientes) | Python + pandas/numpy | **Adecuado.** Es código vectorizado y fácil de auditar. Sirve de referencia. |
| Interfaz | Streamlit | **Es el cuello de botella.** Cada interacción vuelve a ejecutar todo el script. Personalizar la interfaz es difícil y hace falta un servidor siempre encendido. |
| Persistencia | firebase-admin (cuenta de servicio en el servidor) | Válido con servidor, **imposible en un sitio estático**. |
| CLI / backtest | Python | **Adecuado.** Conviene mantenerlo. |

### Opciones para GitHub Pages

| Opción | Ventajas | Inconvenientes | Recomendación |
|---|---|---|---|
| **A. TypeScript en el navegador** (Vite + React + Web Worker) | Carga rápida, sin runtime extra. Buenas librerías de tablas y gráficos. Los datos nunca salen del navegador. | Hay que reescribir unas 1.000 líneas de lógica. | ✅ **Recomendada** |
| B. Pyodide/PyScript (Python compilado a WebAssembly) | Se reutiliza el código Python casi tal cual. | La primera carga descarga decenas de MB (pandas + numpy en WASM): varios segundos de espera en cada sesión nueva. Depurar el puente Python↔JS es incómodo. | Solo como puente temporal |
| C. Frontend en Pages + API Python en otro sitio (Cloud Run, Functions) | Se mantiene Python en el servidor. | Vuelve a hacer falta un servidor, con su coste y su mantenimiento. Contradice el objetivo. | ❌ |

**Conclusión:** usar TypeScript para la app nueva y mantener Python como "oráculo". Un script en Python genera los resultados esperados (fixtures dorados) a partir de un dataset anonimizado. Los tests de TypeScript comprueban que el port da exactamente lo mismo.

---

## 2. Hallazgos de lógica (corregir antes de portar)

Ordenados por impacto.

### 2.1 Stock duplicado por artículo: se ignoran filas **[verificado]**
`inventory_manager.py:308` hace `stock.drop_duplicates('Artículo')`, y se queda con la **primera** fila para Stock, Cartera y Reservas. En cambio, `_calc_pending_receive` (`inventory_manager.py:411`) usa `set_index().to_dict()`, que se queda con la **última**. Si la consulta de stock trae una fila por almacén (los datos de ejemplo incluyen una columna `Almacén`), el stock se infravalora y se piden unidades de más.
Prueba: dos filas del artículo A con stock 5 y 50 → la app usa 5 y propone pedir 15, cuando el stock real es 55.
**Arreglo:** agregar por artículo con suma de las cantidades antes de cualquier cálculo. Confirmar con un fichero real si hay varias filas por artículo.

### 2.2 La escala del margen se decide para todo el fichero **[verificado]**
`inventory_manager.py:341`: `es_escala_100 = margen_raw.abs().max() > 1.0`. Basta **una** fila con el margen en escala 0–100 para que todos los márgenes se dividan entre 100.
Prueba: un solo valor 30 entre valores 0,3 hace que el MARGEN PEDIDO de otro artículo pase de 90 € a 0,90 €. Además, la media ponderada del artículo afectado queda mezclada (3,27).
**Arreglo:** normalizar fila a fila al cargar (si |m| > 1, dividir entre 100) y avisar si el fichero mezcla escalas.

### 2.3 Stock de seguridad: código, README y tests se contradicen **[verificado]**
- README: `necesidad = max(demanda H, comprometido) + stock de seguridad`.
- Código (`forecasting.py:65`): `pedido = max(0, demanda_H − disponible)`. El stock de seguridad es "informativo" y **no se suma**.
- Tests: esperan el pedido **con** stock de seguridad. **6 de 8 tests fallan** (por ejemplo, se espera 12 y sale 8).

**Decisión de negocio pendiente:** ¿el pedido incluye el stock de seguridad o no? Después, alinear el código, el README y los tests.

### 2.4 "PEDIDO ACTUAL" no existe
El README dice que se calculan en paralelo PEDIDO ACTUAL (método antiguo) y PEDIDO (propuesto). En realidad:
- `calculate_compras` nunca llama a `_calculate_pedido_legacy`.
- `_calculate_pedido_vectorized` usa la columna `COMPRAR`, que no existe, así que fallaría si alguien lo llamara.
- El parámetro `metodo_pedido` se valida pero se ignora.

**Decisión:** eliminar el método antiguo, o recuperarlo de verdad para comparar durante la migración.

### 2.5 Los productos NUEVO solo prevén 1 mes **[verificado]**
`forecasting.py:51`: `demanda_H = nivel × min(H, 1)`. Con un horizonte de 3 meses, un producto nuevo que vende 10 al mes recibe una previsión de 10, no de 30. Puede ser una decisión conservadora a propósito, pero no está documentada. **Confirmar.**

### 2.6 Los KPIs del dashboard usan la fecha de hoy, no la de los datos
Los indicadores de mes −1, mes −2, Month_YTD y ventas acumuladas (`dashboard.py:1095-1176`) parten de `date.today()`. Si se carga un fichero exportado hace semanas, salen ceros o comparaciones engañosas. Además:
- Sin columna de día, Month_YTD compara un mes **en curso (parcial)** con el mes **completo** del año anterior. El crecimiento sale artificialmente negativo.
- "Ventas acumuladas del año" incluye el mes en curso, que está incompleto.
- `_calculate_sales_metrics` anualiza con el mes de hoy (`current_month`), no con el último mes cerrado de los datos.

**Arreglo:** una única **fecha de corte**. Por defecto, el último mes cerrado presente en los datos (ya existe `closed_end`). Que se pueda cambiar desde la interfaz y que todos los cálculos la usen.

### 2.7 El filtro de marca descarta artículos sin ventas
`dashboard.py:1083`: al filtrar por marca, el stock se filtra por los artículos **que aparecen en ventas**. Los artículos con stock pero sin ventas desaparecen de "Pendiente de recibir" y "Pendiente de enviar". La marca debería tomarse del maestro de artículos (Stock / Stock_Value), no solo de ventas.

### 2.8 Precios inconsistentes entre pantallas
- El precio de compra del pedido es la media ponderada de los últimos 12 meses.
- "Pendiente de recibir" usa la media simple de toda la historia (`dashboard.py:1181`).
- "Pendiente de enviar" usa el precio medio de toda la historia.

Hay que unificar en un único "maestro de precios" calculado una vez.

### 2.9 Firestore: reglas que no cubren la colección usada
`firestore.rules` protege `inventory_uploads` y `recommendation_log`, pero la app escribe en `upload_history`. Hoy funciona porque firebase-admin se salta las reglas. Desde el navegador, todo quedaría bloqueado (o abierto, si alguien "lo arregla" mal).

### 2.10 Otros puntos menores
- `dashboard.py` repite `_normalize_column_name` y `_find_existing_column` con un comportamiento distinto (no quita acentos) al de `inventory_manager.py`.
- `build_motivo` y el estado de stock usan `apply(axis=1)`, que va fila a fila y es lento.
- Los alias de margen se guardan en un archivo local del servidor (`.margin_column_aliases.json`), que en Streamlit Cloud se pierde en cada reinicio.
- El fichero de recepciones solo se usa para añadir SKUs sin ventas. Se pide al usuario, pero apenas aporta.
- El repositorio no tiene tests de `calculate_compras` de principio a fin.

---

## 3. Rendimiento

### Causas actuales (Streamlit)
1. **Cada clic vuelve a ejecutar todo.** El forecast está cacheado, pero en **cada** interacción se repiten estas tareas:
   - copias completas de `ventas_df` y `stock_df`;
   - `build_clientes_table` y `build_zonas_table`, con una regresión `apply` por fila;
   - todos los KPIs;
   - **5 o 6 ficheros Excel generados en memoria** con openpyxl: la pestaña Export y el Top 20 se construyen aunque nadie pulse "Descargar".
2. **Llamadas a red en cada interacción.** `list_upload_dates()` se ejecuta en cada rerun. Consulta Firestore **y además borra los históricos caducados** cada vez.
3. **Carga de históricos lenta.** Los trozos se descargan uno a uno con `get()` secuenciales. Además, se guarda el DataFrame entero en JSON por registros (muy verboso) antes de comprimirlo.
4. **La clave de caché usa `id()` de los DataFrames.** Es frágil: puede recalcular sin necesidad o, en casos raros, reutilizar un resultado que no corresponde.

### Diseño de la app nueva
- **El cálculo va en un Web Worker**, para que la interfaz nunca se congele. La lectura del Excel (SheetJS) también ocurre en el worker.
- **Pipeline en tres niveles con memoización:**
  1. **Carga** (una vez por fichero): parseo, normalización de columnas, agregación por artículo y conversión a arrays tipados.
  2. **Cálculo** (cuando cambian el horizonte, la fecha de corte o el mapeo de columnas): forecast, pedido y tablas de clientes y zonas.
  3. **Vista** (cuando cambia un filtro u orden): filtrar y agregar sobre resultados ya calculados, en milisegundos.
- **Exportaciones bajo demanda:** el Excel se genera solo al pulsar el botón.
- **Tablas virtualizadas** (TanStack Table + virtualización): miles de filas con scroll fluido y ordenación numérica real.
- **Histórico:** IndexedDB local (Dexie) como caché inmediata. Firestore solo para compartir entre dispositivos y usuarios, con compresión nativa del navegador (`CompressionStream`) y lecturas en paralelo. La caducidad, mejor con una política TTL de Firestore que con borrados desde el cliente (verificar que tu plan de Firebase la incluye).

---

## 4. Experiencia de usuario

### Problemas actuales
- La interfaz mezcla inglés y español ("Purchase Orders", "Seguimiento clientes", "Items to Order"…).
- **En la tabla de pedidos, los números se convierten en texto** (`dashboard.py:1518-1524`): ordenar por PEDIDO o VALOR da un orden alfabético ("100" < "20").
- **El "Motivo" y la "Alerta" no se ven en pantalla.** Solo aparecen en el Excel exportado, así que el usuario no sabe *por qué* se propone un pedido.
- No se pueden ajustar cantidades antes de exportar.
- El horizonte es global. La ayuda sugiere "filtrar por marca para ajustarlo al proveedor", lo que es incómodo y propenso a errores.
- El mapeo de columnas solo aparece *después* de fallar el cálculo, y no se recuerda entre sesiones.
- En producción se ven el modo "Sample Data" y un bloque "About" con mensajes comerciales ("100x faster").
- Los cuatro uploaders van separados y cada fichero se asigna a mano a su hueco.

### Propuesta
1. **Asistente de carga:** una sola zona para soltar los 4 ficheros. Cada fichero se reconoce por sus columnas y se muestra una vista previa con el mapeo antes de calcular. El mapeo queda guardado (localStorage o Firestore).
2. **Barra de contexto fija:** fecha de corte, horizonte, marcas seleccionadas y origen de los datos (fichero o histórico, y su fecha).
3. **Pantalla de pedido pensada para decidir:**
   - etiquetas de alerta (FALTANTE_DO, LIQUIDACION, REVISAR) con filtro rápido;
   - fila expandible con el motivo, la serie de 12 meses (sparkline) y el desglose stock / recibir / servir;
   - columna **"Pedido final"** editable, con nota opcional; se exporta lo editado;
   - **horizonte o plazo de entrega por marca o proveedor**;
   - totales siempre visibles (valor, margen, número de líneas).
4. **Español en toda la interfaz**, con formato `es-ES` (`Intl.NumberFormat`) para € y para unidades.
5. **KPIs con explicación:** cada indicador indica la fórmula y el periodo exacto que usa ("Oct 26 vs Oct 25, meses cerrados").
6. **Clientes y zonas:** mantener la funcionalidad actual (ranking, ABC, tendencia, comparativa, qué SKUs suben o bajan) con tablas virtualizadas y filtros instantáneos.
7. **Diseño adaptable** para consultas rápidas desde el móvil.

---

## 5. Arquitectura propuesta (GitHub Pages)

```
Navegador (sitio estático en GitHub Pages)
├── UI (React + TypeScript)
│   ├── Carga / mapeo de columnas
│   ├── Dashboard · Pedido · Clientes · Zonas · Exportar
│   └── Estado: filtros, ediciones de pedido
├── Web Worker (núcleo de cálculo, TypeScript puro sin DOM)
│   ├── io/: lectura XLSX/CSV (SheetJS), escritura XLSX
│   ├── core/columns: alias + normalización (un solo módulo)
│   ├── core/forecast: forecast_sku, patrones, tendencia
│   ├── core/pedido: disponible, faltante, pedido, alertas, motivo
│   ├── core/clientes, core/zonas, core/kpis
│   └── core/fechas: fecha de corte única
├── Almacenamiento
│   ├── IndexedDB (Dexie): históricos y mapeos locales
│   └── Firebase JS SDK: Auth + Firestore (históricos compartidos)
└── Despliegue: GitHub Actions → actions/deploy-pages
```

**Stack:** Vite · React · TypeScript · TanStack Table (+ virtual) · Apache ECharts · SheetJS (instalar desde `cdn.sheetjs.com`; la versión de npm está desactualizada) · Comlink (worker) · Dexie · Firebase JS SDK v10+ · Vitest.

### Seguridad
- **GitHub Pages es público.** El sitio, y el repositorio si es gratuito, son visibles para cualquiera. Ningún dato debe vivir en el repo; los ficheros se procesan en el navegador del usuario.
- **Firebase Auth** (Google o enlace por email) sustituye a `APP_PASSWORD`.
- **Reglas de Firestore** con lista blanca de usuarios, por ejemplo una colección `allowed_users/{uid}` o `request.auth.token.email in [...]`. Deben cubrir las colecciones que se usen de verdad.
- La configuración web de Firebase (apiKey, etc.) es pública por diseño. La seguridad depende de las reglas, no de ocultarla.
- **Revocar la cuenta de servicio actual** cuando se retire Streamlit.
- `secrets.toml` está en `.gitignore` y el del repo está vacío. Revisar que no haya claves en el historial de git.

---

## 6. Plan por fases

| Fase | Objetivo | Entregable | Criterio de "hecho" |
|---|---|---|---|
| **0. Decisiones y corrección en Python** | Que la referencia sea correcta | Arreglos 2.1–2.7 en Python; tests verdes; README alineado | `pytest` en verde; nuevos tests de `calculate_compras` de principio a fin |
| **1. Fixtures dorados** | Contrato de paridad | Dataset anonimizado + script `tools/export_golden.py` que vuelca resultados JSON | Fixtures versionados en `fixtures/` |
| **2. Núcleo TypeScript** | Port de la lógica | `web/src/core/*` + tests Vitest contra los fixtures | Diferencia 0 en unidades de pedido; < 0,01 € en importes |
| **3. Interfaz** | App usable sin persistencia | Carga y mapeo, Dashboard, Pedido (editable), Clientes, Zonas, Exportar | Ciclo completo con ficheros reales en menos de 5 s |
| **4. Auth e histórico** | Persistencia segura | Firebase Auth, reglas nuevas, IndexedDB + Firestore | Reglas probadas con el emulador; un usuario no autorizado no puede leer nada |
| **5. Despliegue y transición** | Salida a producción | Workflow de Pages; 2–4 semanas en paralelo con Streamlit | Pedidos iguales o con diferencias explicadas; se retira Streamlit y se revoca la cuenta de servicio |

Estructura de repo propuesta:

```
/reference            ← Python de referencia (se mantiene: CLI, backtest, golden)
/web                  ← app nueva (Vite + TS)
/fixtures             ← datasets anonimizados + resultados esperados
/docs                 ← este documento
/.github/workflows/pages.yml
```

---

## 7. Decisiones (actualizado 2026-11-28)

| # | Tema | Decisión | Estado |
|---|---|---|---|
| — | Lenguaje | **TypeScript** en un repo nuevo (`Seguimiento-2.0`). La app actual no se toca. | ✅ |
| 1 | Stock de seguridad | **Eliminado.** El pedido es `max(0, demanda H − disponible teórico)`. | ✅ Hecho en `reference/` |
| 2 | Stock por almacén | Las filas repetidas de un artículo **se suman**. En los ejemplos, la Consulta de Stock tiene 1 almacén y ninguna fila repetida; el Listado de Inventario tiene 21 almacenes, que ya se sumaban. | ✅ Hecho en `reference/` |
| — | Escala del margen | La escala se decide para la columna entera con la mediana (el fichero real viene en %: mediana 25,56). Los márgenes fuera de ±100 % (797 filas, 17.430 € de 30,9 M€) se excluyen de las medias y se avisa. | ✅ Hecho en `reference/` |
| 3 | Productos nuevos | Con 1–2 meses de historia se prevé `min(H, meses de historia)`; con 3 o más, el horizonte completo. Siempre con alerta REVISAR. | ✅ Hecho en `reference/` |
| 4 | PEDIDO ACTUAL | **Eliminado** (código muerto). La comparación durante la transición se hará entre la app actual y la nueva. | ✅ Hecho en `reference/` |
| 5 | Volumen | Ventas: 135.577 filas (ene 2025 – nov 2026, ~5.900/mes), 15.424 SKUs vendidos, 1.619 clientes, 15 zonas. Stock: 53.169 artículos. En Python, leer los Excel tarda 27 s y el cálculo 4,4 s. | ✅ Medido |
| 6 | Acceso | Usuario y contraseña con email **@athenaiberica.es** (Firebase Auth email/contraseña). Alta de usuarios cerrada: solo el administrador crea cuentas. Reglas limitadas al dominio y a una lista blanca. | ✅ |
| 7 | Histórico | **Compartido** entre usuarios, en Firestore. | ✅ |
| 8 | Repositorio | **Público.** GitHub Pages en el plan gratuito. | ✅ |

---

## 8. Histórico de ventas por meses (carga incremental)

**Problema:** exportar "1 - Estadística de ventas" con 2 años desde el ERP tarda mucho, y leer ese Excel también (10 MB, 135.577 filas).

**Idea:** los meses cerrados ya no cambian, así que se guardan **una vez** en Firestore. En el día a día solo se exporta el periodo reciente.

### Datos medidos con el fichero real

- Cada mes ocupa entre 80 y 152 KB comprimido (gzip), y los 23 meses juntos 2,77 MB.
- Un mes cabe holgadamente en **un documento** de Firestore (límite de 1 MB).
- `Fecha Factura` está en todas las filas y coincide siempre con `Mes Factura`, así que sirve de clave fiable.

### Diseño

```
Firestore
├── ventas_meses/{AAAA-MM}         ← un documento por mes
│     rows:       columnas comprimidas (gzip + base64)
│     filas, importe_total, unidades_total   ← para validar y comparar
│     hash, subido_por, subido_en, fichero_origen
└── ventas_meses_indice/actual     ← lista de meses + hash (1 lectura)
```

1. **Primera carga (una sola vez):** se sube el fichero completo de 2 años. La app lo divide por meses y guarda los meses cerrados.
2. **Día a día** (confirmado: el ERP permite exportar por rango de fechas): se exporta solo **desde el día 1 del mes anterior hasta hoy**, unas 11.000 filas: rápido de exportar y de leer. La app:
   - sustituye el **mes en curso** y el **mes anterior**, para recoger facturas o abonos tardíos;
   - en cualquier mes más antiguo que venga en el fichero, compara importe y unidades con lo guardado y **pide confirmación** antes de reemplazar, mostrando la diferencia;
   - avisa si falta algún mes ("no hay datos de mayo 2025").
3. **Al abrir la app:** lee el índice (1 lectura) y descarga solo los meses que el navegador no tenga ya en IndexedDB o cuyo hash haya cambiado. Después de la primera vez se descargan 1 o 2 meses.
4. **Retención:** 36 meses. El forecast necesita 12, y las comparativas con el año anterior, 24.
5. **Coste:** unas 25 lecturas en la primera sesión y 2 o 3 después. Muy por debajo del plan gratuito de Firestore (50.000 lecturas/día y 1 GiB).

La misma idea puede aplicarse más adelante a Recepciones. Stock e Inventario son fotos del momento y se suben enteros (ya son rápidos: 1 a 5 MB).

---

## 9. Estado de la fase 3 (interfaz), 2026-11-28

**Hecho y verificado con los ficheros reales en el navegador:**

- **Lectura de Excel en el navegador** con un lector propio (`web/src/core/xlsx.ts`). npm bloquea la descarga de SheetJS desde su web, y la versión del registro de npm es antigua y tiene vulnerabilidades conocidas, así que se descartó.
- **Tiempos con los ficheros reales:**

  | Paso | Navegador | Python |
  |---|---|---|
  | Leer los 4 ficheros | ≈3,1 s | ≈27 s |
  | Calcular el pedido | ≈0,5 s | ≈4,4 s |
  | Total | ≈3,7 s | ≈31 s |

- **Resultados idénticos a Python:** el test `real.local.test.ts` compara artículos, pedidos, unidades, valor, margen, valor de stock, alertas, patrones, clientes y zonas.
- **Carga:** zona para soltar ficheros, reconocimiento automático de los 4 tipos, vista previa y formulario de columnas cuando falta alguna (se recuerda en el navegador).
- **Pedido:**
  - filtros por alerta, marca y texto;
  - por defecto solo los artículos con pedido, Revisar o Faltante D/O (los de liquidar, en su filtro);
  - "Pedido final" editable, con nota;
  - detalle con el motivo, 12 meses de ventas y el desglose del disponible;
  - meses de compra por marca;
  - totales en vivo;
  - exportación a Excel de lo editado.
- **Parámetros** (meses de compra, meses por marca, mapeo de columnas, ediciones) guardados en el navegador.

**Pendiente de la fase 3:** Dashboard (KPIs con fecha de corte basada en los datos), pantallas de Clientes y Zonas, y exportación completa (pedido + clientes + zonas).

---

## 10. Estado de la fase 4 (acceso e histórico), 2026-11-28

**Hecho y verificado contra los emuladores de Firebase** (proyecto `demo-seguimiento`; el proyecto real no se ha tocado):

- **Login** con email y contraseña (`@athenaiberica.es`). Incluye recuperación de contraseña y la pantalla "Cuenta sin acceso" para cuentas que no están en la lista blanca.
- **Reglas** (`firestore.rules`), con 5 pruebas en el emulador:
  - acceso solo para cuentas del dominio que estén en `usuarios_autorizados`;
  - la lista blanca no se puede leer entera ni modificar desde la app;
  - cada mes se valida (id = `AAAA-MM`, campos permitidos, autor = usuario que sube, fecha del servidor);
  - todo lo demás está cerrado.
- **Histórico de ventas por meses** (`web/src/core/historico.ts`):
  - un documento por mes (máximo 194 KB con los datos reales) y un índice con hashes;
  - el plan de subida distingue nuevo, sin cambios, actualizar (mes en curso y anterior), cambió (pide confirmar) e incompleto (pide confirmar);
  - al calcular, un mes incompleto del fichero no sustituye al guardado: se usa el del histórico y se avisa;
  - retención de 36 meses;
  - caché en el navegador (IndexedDB) por hash: tras la primera vez, 0 meses descargados si nada cambió.
- **Prueba de punta a punta con los datos reales en el emulador:**
  1. se guardaron 23 meses (1,4 s);
  2. al recargar se leyeron desde la caché;
  3. con las ventas de octubre y noviembre más el histórico, el pedido es idéntico al del fichero completo (675 líneas, 350.715,52 €);
  4. el fichero exportado desde el 15 de octubre se marcó como incompleto.

**Pendiente (lo hace el administrador en la consola, ver `docs/FIREBASE_SETUP.md`):** activar el login con email y contraseña, cerrar el registro libre, autorizar el dominio `frantejeda1993.github.io`, crear los usuarios y la colección `usuarios_autorizados`, y publicar las reglas.

---

## 11. Previsión mejorada e interfaz completa, 2026-11-29

**Temporada.** Cada mes se compara con su media móvil centrada de 12 meses (así el crecimiento o un lanzamiento no se confunden con temporada). El índice de cada mes es la mediana de sus ratios y se encoge hacia 1 según lo que se repite de un año a otro. Hacen falta unos 30 meses de historia. Perfil del artículo si vende al menos 3 uds/mes; si no, el de su marca; si no, el de la empresa. En la simulación 2025–2026 (a 2 meses) la falta de previsión total pasa de −14,6 % a −12,5 %; la primera versión (sin quitar la tendencia) la empeoraba a −28 % y se descartó.

**Ajustes por artículo** (compartidos en Firestore, `ajustes/articulos`): modo de temporada (Auto, Artículo, Marca, Empresa, No) y artículo de referencia para nuevos: *sustituye a* (hereda su historial) o *se comporta como* (su previsión × porcentaje, con un peso que baja a 0 a los 6 meses propios). Buscar el parecido solo por descripción se probó y se descartó (error > 100 %); la app sugiere candidatos y decide el comprador.

**Mes en curso.** Los meses de compra se cuentan desde hoy: del mes en curso solo los días que quedan, y los meses ya pasados sin cerrar no cuentan.

**Última subida.** Los ficheros usados en el último cálculo se guardan en Firestore (`ultima_subida/actual` + `ficheros_partes/{hash}_{n}`) y se recuperan al entrar.

**Interfaz.** Dashboard con fecha de corte única (último mes cerrado) y comparaciones entre periodos iguales (corrige 2.6) y precios unificados con el pedido (corrige 2.8); Clientes y Zonas con detalle y artículos que más suben o bajan; exportación completa (Pedido, Clientes, Zonas). También: comparativa de hasta 6 clientes o zonas (gráfico de líneas y tabla) y descarga del top 20 en Excel.
