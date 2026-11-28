# Graph Report - Seguimiento-2.0  (2026-11-29)

## Corpus Check
- 68 files · ~57,454 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 9 file(s) not represented in the graph (top: (none) 5, .original 1, .rules 1)

## Summary
- 834 nodes · 2033 edges · 27 communities (24 shown, 3 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 48 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f10c981a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- InventoryManager
- xlsx.ts
- 2. Hallazgos de lógica (corregir antes de portar)
- pandas
- clientes.ts
- engine.ts
- package.json
- dashboard_streamlit_original.py
- compilerOptions
- compilerOptions
- Seguimiento 2.0
- tsconfig.test.json
- .oxlintrc.json
- tsconfig.json
- App.tsx
- CLAUDE.md
- dependencies
- Configurar Firebase para Seguimiento 2.0
- Pedidos.tsx
- pages.yml
- scripts
- columns.ts
- test_forecasting.py
- xlsx.ts
- main
- build_clientes_table

## God Nodes (most connected - your core abstractions)
1. `InventoryManager` - 31 edges
2. `Workspace()` - 31 edges
3. `main()` - 30 edges
4. `calculateCompras()` - 29 edges
5. `forecast_sku()` - 23 edges
6. `fmtInt()` - 20 edges
7. `compilerOptions` - 20 edges
8. `build_clientes_table()` - 18 edges
9. `buildDatasets()` - 18 edges
10. `computeCore()` - 17 edges

## Surprising Connections (you probably didn't know these)
- ``src/core/`` --references--> `build_clientes_table()`  [INFERRED]
  web/README.md → reference/clientes.py
- ``src/core/`` --references--> `build_zonas_table()`  [INFERRED]
  web/README.md → reference/clientes.py
- `Causas actuales (Streamlit)` --references--> `list_upload_dates()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/dashboard_streamlit_original.py
- `2.6 Los KPIs del dashboard usan la fecha de hoy, no la de los datos` --references--> `closed_end()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/forecasting.py
- `2.10 Otros puntos menores` --references--> `build_motivo()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/forecasting.py

## Import Cycles
- None detected.

## Communities (27 total, 3 thin omitted)

### Community 0 - "InventoryManager"
Cohesion: 0.07
Nodes (19): aggregate_stock(), ColumnMappingError, get_export_compras_columns(), InventoryManager, MultiColumnMappingError, normalize_margin(), main(), _run() (+11 more)

### Community 1 - "xlsx.ts"
Cohesion: 0.29
Nodes (10): detectKind(), attr(), colIndex(), decodeXml(), ENTITY, firstSheetPath(), readXlsx(), sharedStrings() (+2 more)

### Community 2 - "2. Hallazgos de lógica (corregir antes de portar)"
Cohesion: 0.06
Nodes (30): 0. Resumen, 10. Estado de la fase 4 (acceso e histórico), 2026-11-28, 11. Previsión mejorada e interfaz completa, 2026-11-29, 1. ¿Es Python el lenguaje ideal?, 2.1 Stock duplicado por artículo: se ignoran filas **[verificado]**, 2.2 La escala del margen se decide para todo el fichero **[verificado]**, 2.3 Stock de seguridad: código, README y tests se contradicen **[verificado]**, 2.4 "PEDIDO ACTUAL" no existe (+22 more)

### Community 3 - "pandas"
Cohesion: 0.11
Nodes (7): main(), _clean(), main(), _records(), main(), _mapper(), _norm()

### Community 4 - "clientes.ts"
Cohesion: 0.10
Nodes (42): StockRow, aggregateStock(), AggStock, calculateCompras(), coberturaDe(), CompraRow, fillNaN(), Group (+34 more)

### Community 5 - "engine.ts"
Cohesion: 0.06
Nodes (60): at(), buildClientesTable(), buildMonthly(), buildZonasTable(), cleanZona(), ClienteRow, computeCore(), Core (+52 more)

### Community 6 - "package.json"
Cohesion: 0.11
Nodes (22): @firebase/rules-unit-testing, oxlint, @types/node, @types/react, @types/react-dom, typescript, vite, @vitejs/plugin-react (+14 more)

### Community 7 - "dashboard_streamlit_original.py"
Cohesion: 0.10
Nodes (20): _decode_chunks(), _delete_expired_firestore_docs(), _encode_chunks(), _extract_firebase_config(), _format_exception_message(), _get_firebase_collection(), get_upload_by_id(), _hydrate_firestore_doc() (+12 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+14 more)

### Community 9 - "compilerOptions"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 10 - "Seguimiento 2.0"
Cohesion: 0.20
Nodes (8): Datos, Diferencias de lógica respecto a la app actual, Estructura, Seguimiento 2.0, Uso de la referencia Python, Estructura, Tests, web/ — app Seguimiento 2.0

### Community 11 - "tsconfig.test.json"
Cohesion: 0.25
Nodes (7): ./tsconfig.app.json, compilerOptions, tsBuildInfoFile, types, exclude, extends, include

### Community 12 - ".oxlintrc.json"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 14 - "App.tsx"
Cohesion: 0.07
Nodes (68): firebase, react, App(), download(), Tab, TABS, useStored(), Workspace() (+60 more)

### Community 16 - "dependencies"
Cohesion: 0.22
Nodes (9): @fontsource/fira-sans, react-dom, @tanstack/react-virtual, dependencies, firebase@^13.4.0, @fontsource/fira-sans@^5.3.0, react@^19.3.1, react-dom@^19.3.1 (+1 more)

### Community 17 - "Configurar Firebase para Seguimiento 2.0"
Cohesion: 0.20
Nodes (9): ✅ 1–2. Proyecto y app web, 3. Login con email y contraseña, 4. Crear los usuarios, 5. Base de datos, 6. Lista de usuarios autorizados, 7. Publicar las reglas de seguridad, 8. Recomendado: limitar la apiKey a tu dominio, Comprobación (+1 more)

### Community 18 - "Pedidos.tsx"
Cohesion: 0.07
Nodes (68): Alerta, ComprasOptions, Referencia, variacion(), SeasonalMode, Ajustes, CATEGORICAS, Delta() (+60 more)

### Community 19 - "pages.yml"
Cohesion: 0.06
Nodes (35): defaults, runs-on, steps, concurrency, cancel-in-progress, group, run, environment (+27 more)

### Community 20 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, dev, dev:emu, lint, preview, test, test:rules (+1 more)

### Community 21 - "columns.ts"
Cohesion: 0.05
Nodes (61): RFC-4180, vitest, buildDatasets(), columnKey(), ColumnMappingError, detectZonaColumn(), diaDe(), FECHA_ALIASES (+53 more)

### Community 22 - "test_forecasting.py"
Cohesion: 0.08
Nodes (38): 2.10 Otros puntos menores, run_backtest(), blend_reference(), build_motivo(), calcular_pedido(), forecast_sku(), ForecastConfig, _horizon_sum() (+30 more)

### Community 23 - "xlsx.ts"
Cohesion: 0.18
Nodes (15): fflate, fflate@^0.8.3, CellFormat, colLetter(), esc(), safeSheetName(), sheetXml(), STYLE (+7 more)

### Community 25 - "main"
Cohesion: 0.10
Nodes (12): _build_last_12_months_top_items(), _build_top_items_excel(), _calculate_total_stock_value(), dataframe_to_excel_bytes(), _deserialize_df(), _find_existing_column(), format_eur(), _format_growth_badge() (+4 more)

### Community 26 - "build_clientes_table"
Cohesion: 0.18
Nodes (10): Causas actuales (Streamlit), build_clientes_table(), regression(), build_zonas_table(), client_sku_drivers(), get_zona_column(), _var(), zona_sku_drivers() (+2 more)

## Knowledge Gaps
- **2 isolated node(s):** `RFC-4180`, `./tsconfig.app.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 282 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Causas actuales (Streamlit)` connect `build_clientes_table` to `2. Hallazgos de lógica (corregir antes de portar)`, `clientes.ts`, `dashboard_streamlit_original.py`?**
  _High betweenness centrality (0.367) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `InventoryManager` (e.g. with `ForecastConfig` and `main()`) actually correct?**
  _`InventoryManager` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-4180`, `./tsconfig.app.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `InventoryManager` be split into smaller, more focused modules?**
  _Cohesion score 0.06666666666666667 - nodes in this community are weakly interconnected._
- **Why does `calculateCompras()` connect `clientes.ts` to `engine.ts`, `columns.ts`?**
  _High betweenness centrality (0.250) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `calculateCompras()` (e.g. with `.add()` and `.get()`) actually correct?**
  _`calculateCompras()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `2. Hallazgos de lógica (corregir antes de portar)` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._