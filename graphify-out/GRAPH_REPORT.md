# Graph Report - Seguimiento-2.0  (2026-11-28)

## Corpus Check
- 59 files · ~41,806 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 9 file(s) not represented in the graph (top: (none) 5, .original 1, .rules 1)

## Summary
- 700 nodes · 1556 edges · 24 communities (20 shown, 4 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 44 edges (avg confidence: 0.9)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0d725427`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- InventoryManager
- inventory_manager.py
- 2. Hallazgos de lógica (corregir antes de portar)
- parity.test.ts
- clientes.ts
- columns.ts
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
- export_golden.py
- Configurar Firebase para Seguimiento 2.0
- main
- pages.yml
- _calculate_total_stock_value
- require_auth
- json

## God Nodes (most connected - your core abstractions)
1. `main()` - 30 edges
2. `InventoryManager` - 28 edges
3. `calculateCompras()` - 24 edges
4. `compilerOptions` - 20 edges
5. `forecast_sku()` - 19 edges
6. `Workspace()` - 19 edges
7. `build_clientes_table()` - 18 edges
8. `computeCore()` - 17 edges
9. `buildDatasets()` - 17 edges
10. `build_zonas_table()` - 15 edges

## Surprising Connections (you probably didn't know these)
- `2.10 Otros puntos menores` --references--> `build_motivo()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/forecasting.py
- `Causas actuales (Streamlit)` --references--> `list_upload_dates()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/dashboard_streamlit_original.py
- `2.6 Los KPIs del dashboard usan la fecha de hoy, no la de los datos` --references--> `closed_end()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/forecasting.py
- ``src/core/`` --references--> `normalize_margin()`  [INFERRED]
  web/README.md → reference/inventory_manager.py
- ``src/core/`` --references--> `aggregate_stock()`  [INFERRED]
  web/README.md → reference/inventory_manager.py

## Import Cycles
- None detected.

## Communities (24 total, 4 thin omitted)

### Community 0 - "InventoryManager"
Cohesion: 0.07
Nodes (18): aggregate_stock(), ColumnMappingError, get_export_compras_columns(), InventoryManager, MultiColumnMappingError, normalize_margin(), main(), _run() (+10 more)

### Community 1 - "inventory_manager.py"
Cohesion: 0.07
Nodes (31): 2.6 Los KPIs del dashboard usan la fecha de hoy, no la de los datos, 3. Rendimiento, Causas actuales (Streamlit), Diseño de la app nueva, run_backtest(), build_clientes_table(), regression(), build_zonas_table() (+23 more)

### Community 2 - "2. Hallazgos de lógica (corregir antes de portar)"
Cohesion: 0.07
Nodes (26): 0. Resumen, 10. Estado de la fase 4 (acceso e histórico), 2026-11-28, 1. ¿Es Python el lenguaje ideal?, 2.10 Otros puntos menores, 2.1 Stock duplicado por artículo: se ignoran filas **[verificado]**, 2.2 La escala del margen se decide para todo el fichero **[verificado]**, 2.3 Stock de seguridad: código, README y tests se contradicen **[verificado]**, 2.4 "PEDIDO ACTUAL" no existe (+18 more)

### Community 3 - "parity.test.ts"
Cohesion: 0.05
Nodes (42): RFC-4180, fflate, vitest, MESES, RawRow, CompraRow, TODAY, parseCsv() (+34 more)

### Community 4 - "clientes.ts"
Cohesion: 0.08
Nodes (58): at(), buildClientesTable(), buildMonthly(), buildZonasTable(), cleanZona(), computeCore(), Core, keyCompare() (+50 more)

### Community 5 - "columns.ts"
Cohesion: 0.05
Nodes (69): ClienteRow, SeguimientoRow, ZonaRow, buildDatasets(), ColumnIssue, columnKey(), ColumnMappingError, ColumnOverrides (+61 more)

### Community 6 - "package.json"
Cohesion: 0.06
Nodes (39): @firebase/rules-unit-testing, oxlint, react-dom, @tanstack/react-virtual, @types/node, @types/react, @types/react-dom, typescript (+31 more)

### Community 7 - "dashboard_streamlit_original.py"
Cohesion: 0.14
Nodes (14): _delete_expired_firestore_docs(), _extract_firebase_config(), _format_exception_message(), _get_firebase_collection(), get_upload_by_id(), _hydrate_firestore_doc(), list_upload_dates(), _load_chunks_from_firestore() (+6 more)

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

### Community 16 - "export_golden.py"
Cohesion: 0.15
Nodes (7): main(), _clean(), main(), _records(), main(), _mapper(), _norm()

### Community 17 - "Configurar Firebase para Seguimiento 2.0"
Cohesion: 0.20
Nodes (9): ✅ 1–2. Proyecto y app web, 3. Login con email y contraseña, 4. Crear los usuarios, 5. Base de datos, 6. Lista de usuarios autorizados, 7. Publicar las reglas de seguridad, 8. Recomendado: limitar la apiKey a tu dominio, Comprobación (+1 more)

### Community 18 - "main"
Cohesion: 0.12
Nodes (8): client_sku_drivers(), _build_top_items_excel(), dataframe_to_excel_bytes(), _deserialize_df(), format_eur(), _format_growth_badge(), load_sample_data(), main()

### Community 19 - "pages.yml"
Cohesion: 0.06
Nodes (35): defaults, runs-on, steps, concurrency, cancel-in-progress, group, run, environment (+27 more)

### Community 20 - "_calculate_total_stock_value"
Cohesion: 0.33
Nodes (3): _calculate_total_stock_value(), _find_existing_column(), _normalize_column_name()

### Community 27 - "json"
Cohesion: 0.17
Nodes (7): _build_last_12_months_top_items(), _decode_chunks(), _encode_chunks(), _load_margin_aliases(), render_column_mapping_form(), _save_margin_aliases(), _serialize_df()

## Knowledge Gaps
- **2 isolated node(s):** `RFC-4180`, `./tsconfig.app.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 260 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Causas actuales (Streamlit)` connect `inventory_manager.py` to `clientes.ts`, `dashboard_streamlit_original.py`?**
  _High betweenness centrality (0.360) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `InventoryManager` (e.g. with `ForecastConfig` and `main()`) actually correct?**
  _`InventoryManager` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-4180`, `./tsconfig.app.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `InventoryManager` be split into smaller, more focused modules?**
  _Cohesion score 0.06836055656382335 - nodes in this community are weakly interconnected._
- **Why does `calculateCompras()` connect `clientes.ts` to `parity.test.ts`, `columns.ts`?**
  _High betweenness centrality (0.265) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `calculateCompras()` (e.g. with `.add()` and `.get()`) actually correct?**
  _`calculateCompras()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `inventory_manager.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07305669199298656 - nodes in this community are weakly interconnected._