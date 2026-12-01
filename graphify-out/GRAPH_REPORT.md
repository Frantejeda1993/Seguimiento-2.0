# Graph Report - Seguimiento-2.0  (2026-12-01)

## Corpus Check
- 73 files · ~62,742 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 9 file(s) not represented in the graph (top: (none) 5, .original 1, .rules 1)

## Summary
- 900 nodes · 2229 edges · 28 communities (21 shown, 7 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 51 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d248b981`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- InventoryManager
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
- save_upload_snapshot
- Configurar Firebase para Seguimiento 2.0
- Pedidos.tsx
- pages.yml
- _calculate_total_stock_value
- load_sample_data
- test_forecasting.py
- xlsx.ts
- columns.ts

## God Nodes (most connected - your core abstractions)
1. `Workspace()` - 36 edges
2. `InventoryManager` - 32 edges
3. `calculateCompras()` - 30 edges
4. `main()` - 30 edges
5. `forecast_sku()` - 23 edges
6. `fmtInt()` - 21 edges
7. `buildDatasets()` - 20 edges
8. `compilerOptions` - 20 edges
9. `build_clientes_table()` - 18 edges
10. `build_zonas_table()` - 18 edges

## Surprising Connections (you probably didn't know these)
- `2.10 Otros puntos menores` --references--> `build_motivo()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/forecasting.py
- `2.6 Los KPIs del dashboard usan la fecha de hoy, no la de los datos` --references--> `closed_end()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/forecasting.py
- `Causas actuales (Streamlit)` --references--> `build_clientes_table()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/clientes.py
- ``src/core/`` --references--> `build_clientes_table()`  [INFERRED]
  web/README.md → reference/clientes.py
- `Causas actuales (Streamlit)` --references--> `build_zonas_table()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/clientes.py

## Import Cycles
- None detected.

## Communities (28 total, 7 thin omitted)

### Community 0 - "InventoryManager"
Cohesion: 0.06
Nodes (10): ColumnMappingError, InventoryManager, MultiColumnMappingError, main(), _clean(), _records(), main(), main() (+2 more)

### Community 2 - "2. Hallazgos de lógica (corregir antes de portar)"
Cohesion: 0.06
Nodes (30): 0. Resumen, 10. Estado de la fase 4 (acceso e histórico), 2026-11-28, 11. Previsión mejorada e interfaz completa, 2026-11-29, 1. ¿Es Python el lenguaje ideal?, 2.10 Otros puntos menores, 2.1 Stock duplicado por artículo: se ignoran filas **[verificado]**, 2.2 La escala del margen se decide para todo el fichero **[verificado]**, 2.3 Stock de seguridad: código, README y tests se contradicen **[verificado]** (+22 more)

### Community 3 - "pandas"
Cohesion: 0.13
Nodes (20): build_clientes_table(), regression(), build_representantes_table(), build_zonas_table(), _clean(), client_sku_drivers(), get_rep_comision_column(), get_zona_column() (+12 more)

### Community 4 - "clientes.ts"
Cohesion: 0.07
Nodes (55): vitest, aggregateStock(), AggStock, Alerta, calculateCompras(), clasificarLiquidacion(), coberturaDe(), ComprasOptions (+47 more)

### Community 5 - "engine.ts"
Cohesion: 0.05
Nodes (72): at(), buildClientesTable(), buildGrupoTable(), buildMonthly(), buildRepresentantesTable(), buildZonasTable(), cleanRep(), cleanZona() (+64 more)

### Community 6 - "package.json"
Cohesion: 0.06
Nodes (41): @firebase/rules-unit-testing, @fontsource/fira-sans, oxlint, react-dom, @tanstack/react-virtual, @types/node, @types/react, @types/react-dom (+33 more)

### Community 7 - "dashboard_streamlit_original.py"
Cohesion: 0.12
Nodes (14): _decode_chunks(), _deserialize_df(), _encode_chunks(), format_eur(), _format_growth_badge(), get_upload_by_id(), _hydrate_firestore_doc(), _load_chunks_from_firestore() (+6 more)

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
Cohesion: 0.06
Nodes (71): firebase, App(), download(), SIN_DATOS, Tab, TABS, useStored(), Workspace() (+63 more)

### Community 16 - "save_upload_snapshot"
Cohesion: 0.14
Nodes (11): Causas actuales (Streamlit), _delete_expired_firestore_docs(), _extract_firebase_config(), _format_exception_message(), _get_firebase_collection(), list_upload_dates(), _persist_chunks_to_firestore(), _prune_expired_history_items() (+3 more)

### Community 17 - "Configurar Firebase para Seguimiento 2.0"
Cohesion: 0.20
Nodes (9): ✅ 1–2. Proyecto y app web, 3. Login con email y contraseña, 4. Crear los usuarios, 5. Base de datos, 6. Lista de usuarios autorizados, 7. Publicar las reglas de seguridad, 8. Recomendado: limitar la apiKey a tu dominio, Comprobación (+1 more)

### Community 18 - "Pedidos.tsx"
Cohesion: 0.07
Nodes (73): react, CompraRow, variacion(), CATEGORICAS, Delta(), Kpi(), LinesChart(), niceMax() (+65 more)

### Community 19 - "pages.yml"
Cohesion: 0.06
Nodes (35): defaults, runs-on, steps, concurrency, cancel-in-progress, group, run, environment (+27 more)

### Community 20 - "_calculate_total_stock_value"
Cohesion: 0.15
Nodes (7): _build_last_12_months_top_items(), _build_top_items_excel(), _calculate_total_stock_value(), dataframe_to_excel_bytes(), _find_existing_column(), _normalize_column_name(), _serialize_df()

### Community 22 - "test_forecasting.py"
Cohesion: 0.06
Nodes (54): run_backtest(), blend_reference(), build_monthly_matrix(), build_motivo(), calcular_pedido(), closed_end(), forecast_sku(), ForecastConfig (+46 more)

### Community 23 - "xlsx.ts"
Cohesion: 0.10
Nodes (28): fflate, RawRow, detectKind(), FILE_LABELS, REQUIRED_KINDS, SIGNATURES, attr(), colIndex() (+20 more)

### Community 24 - "columns.ts"
Cohesion: 0.05
Nodes (60): RFC-4180, MESES, buildDatasets(), columnKey(), ColumnMappingError, Datasets, detectZonaColumn(), diaDe() (+52 more)

## Knowledge Gaps
- **2 isolated node(s):** `./tsconfig.app.json`, `RFC-4180`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 302 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Causas actuales (Streamlit)` connect `save_upload_snapshot` to `2. Hallazgos de lógica (corregir antes de portar)`, `pandas`, `clientes.ts`?**
  _High betweenness centrality (0.369) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `InventoryManager` (e.g. with `main()` and `main()`) actually correct?**
  _`InventoryManager` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `./tsconfig.app.json`, `RFC-4180` to the rest of the system?**
  _2 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `InventoryManager` be split into smaller, more focused modules?**
  _Cohesion score 0.061952074810052604 - nodes in this community are weakly interconnected._
- **Why does `calculateCompras()` connect `clientes.ts` to `columns.ts`, `engine.ts`?**
  _High betweenness centrality (0.248) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `calculateCompras()` (e.g. with `.add()` and `.get()`) actually correct?**
  _`calculateCompras()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `2. Hallazgos de lógica (corregir antes de portar)` be split into smaller, more focused modules?**
  _Cohesion score 0.06451612903225806 - nodes in this community are weakly interconnected._