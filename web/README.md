# web/ — app Seguimiento 2.0

Vite + React + TypeScript. Se publica en GitHub Pages en `/Seguimiento-2.0/`.

```bash
npm install
npm test          # unitarios + paridad con Python (si hay fixtures) + escala real (si hay data/)
npm run typecheck
npm run dev       # http://localhost:5173/Seguimiento-2.0/ (proyecto Firebase real)
npm run dev:emu   # igual, pero con emuladores de Auth y Firestore (luego: node scripts/seed-emulator.mjs)
npm run test:rules # reglas de Firestore en el emulador (requiere Java y firebase-tools)
```

## Estructura

| Carpeta | Contenido |
|---|---|
| `src/core/` | Lógica pura (sin DOM): lectura de Excel, columnas, previsión, pedido, clientes y zonas, escritura de Excel. |
| `src/worker/` | Web Worker que lee los ficheros y calcula fuera del hilo de la interfaz (`engine.ts` + `client.ts`). |
| `src/ui/` | Pantallas: login, carga de ficheros con histórico, pedido; tabla virtualizada y formatos es-ES. |
| `src/firebase/` | Login (Firebase Auth) e histórico de ventas en Firestore, con caché local por hash. |

### `src/core/`

| Módulo | Qué hace / equivalente en Python |
|---|---|
| `xlsx.ts` | Lector .xlsx propio (fflate + recorrido del XML). Sin DOM, funciona en el worker. |
| `xlsxWrite.ts` | Escritor .xlsx: cabecera fija, filtros, formatos de €, unidades y %. |
| `detect.ts` | Reconoce ventas, stock, recepciones e inventario por sus columnas. |
| `num.ts` | numpy/pandas: mediana, `polyfit`, redondeo al par, sumas Kahan, formatos `:.0f` y `:g`. |
| `periods.ts` | `pd.Period` mensual y lectura de fechas. |
| `columns.ts` | Alias de columnas, `ColumnMappingError`, filas tipadas. |
| `forecast.ts` | `forecast_sku`, `calcular_pedido`, `build_motivo`. |
| `compras.ts` | `calculate_compras` (+ meses de compra por marca), `normalize_margin`, `aggregate_stock`. |
| `clientes.ts` | `build_clientes_table`, `build_zonas_table`, `*_sku_drivers`. |
| `csv.ts` | Lectura CSV como `pandas.read_csv`. |
| `historico.ts` | Ventas por meses: cabeceras estándar, compresión, plan de subida, fusión con el fichero y retención. |

## Tests

| Test | Datos | Si faltan |
|---|---|---|
| `*.test.ts` unitarios | sintéticos | — |
| `parity.test.ts` | `fixtures/anon` + `fixtures/golden` | se salta |
| `rules.emu.test.ts` | emulador de Firestore (`npm run test:rules`) | se salta |
| `real.local.test.ts` | `data/*.xlsx` + `data/_summary.json` (`python tools/export_real_summary.py`) | se salta |

Regla: cualquier cambio de lógica se hace primero en `reference/` (con su test), se regeneran los resultados esperados con `python tools/export_golden.py` y luego se porta aquí hasta que `npm test` vuelva a estar en verde.
