# Graph Report - Seguimiento-2.0  (2026-11-28)

## Corpus Check
- 59 files · ~42,024 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 9 file(s) not represented in the graph (top: (none) 5, .original 1, .rules 1)

## Summary
- 701 nodes · 1559 edges · 35 communities (28 shown, 7 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 44 edges (avg confidence: 0.9)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `98568113`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- InventoryManager
- forecasting.py
- 2. Hallazgos de lógica (corregir antes de portar)
- parity.test.ts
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
- export_golden.py
- Configurar Firebase para Seguimiento 2.0
- _build_top_items_excel
- pages.yml
- _calculate_total_stock_value
- historico.ts
- columns.ts
- clientes.ts
- inventory_manager.py
- xlsx.ts
- xlsxWrite.ts
- json
- forecast_sku
- build_zonas_table
- test_calculate_compras.py
- ColumnMappingError
- load_sample_data
- _load_chunks_from_firestore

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
- `Causas actuales (Streamlit)` --references--> `build_clientes_table()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/clientes.py
- `Causas actuales (Streamlit)` --references--> `build_zonas_table()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/clientes.py
- ``src/core/`` --references--> `build_zonas_table()`  [INFERRED]
  web/README.md → reference/clientes.py
- `Causas actuales (Streamlit)` --references--> `list_upload_dates()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/dashboard_streamlit_original.py

## Import Cycles
- None detected.

## Communities (35 total, 7 thin omitted)

### Community 0 - "InventoryManager"
Cohesion: 0.12
Nodes (3): InventoryManager, main(), main()

### Community 1 - "forecasting.py"
Cohesion: 0.15
Nodes (7): 2.6 Los KPIs del dashboard usan la fecha de hoy, no la de los datos, run_backtest(), build_monthly_matrix(), closed_end(), _horizon_sum(), _restart_index(), tendencia_label()

### Community 2 - "2. Hallazgos de lógica (corregir antes de portar)"
Cohesion: 0.07
Nodes (29): 0. Resumen, 10. Estado de la fase 4 (acceso e histórico), 2026-11-28, 1. ¿Es Python el lenguaje ideal?, 2.10 Otros puntos menores, 2.1 Stock duplicado por artículo: se ignoran filas **[verificado]**, 2.2 La escala del margen se decide para todo el fichero **[verificado]**, 2.3 Stock de seguridad: código, README y tests se contradicen **[verificado]**, 2.4 "PEDIDO ACTUAL" no existe (+21 more)

### Community 3 - "parity.test.ts"
Cohesion: 0.11
Nodes (14): RFC-4180, MESES, CompraRow, parseCsv(), parseCsvCell(), close(), compare(), csv() (+6 more)

### Community 4 - "clientes.ts"
Cohesion: 0.10
Nodes (38): buildMonthly(), aggregateStock(), AggStock, Alerta, calculateCompras(), ComprasOptions, fillNaN(), Group (+30 more)

### Community 5 - "engine.ts"
Cohesion: 0.12
Nodes (23): ClienteRow, SeguimientoResult, SeguimientoRow, ZonaRow, ColumnIssue, ColumnOverrides, ComprasResult, FileKind (+15 more)

### Community 6 - "package.json"
Cohesion: 0.06
Nodes (39): @firebase/rules-unit-testing, oxlint, react-dom, @tanstack/react-virtual, @types/node, @types/react, @types/react-dom, typescript (+31 more)

### Community 7 - "dashboard_streamlit_original.py"
Cohesion: 0.11
Nodes (18): _decode_chunks(), _delete_expired_firestore_docs(), _deserialize_df(), _encode_chunks(), format_eur(), _format_exception_message(), _format_growth_badge(), _get_firebase_collection() (+10 more)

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
Nodes (71): firebase, react, App(), download(), Tab, TABS, useStored(), Workspace() (+63 more)

### Community 16 - "export_golden.py"
Cohesion: 0.15
Nodes (7): main(), _clean(), main(), _records(), main(), _mapper(), _norm()

### Community 17 - "Configurar Firebase para Seguimiento 2.0"
Cohesion: 0.20
Nodes (9): ✅ 1–2. Proyecto y app web, 3. Login con email y contraseña, 4. Crear los usuarios, 5. Base de datos, 6. Lista de usuarios autorizados, 7. Publicar las reglas de seguridad, 8. Recomendado: limitar la apiKey a tu dominio, Comprobación (+1 more)

### Community 19 - "pages.yml"
Cohesion: 0.06
Nodes (35): defaults, runs-on, steps, concurrency, cancel-in-progress, group, run, environment (+27 more)

### Community 20 - "_calculate_total_stock_value"
Cohesion: 0.33
Nodes (3): _calculate_total_stock_value(), _find_existing_column(), _normalize_column_name()

### Community 21 - "historico.ts"
Cohesion: 0.11
Nodes (22): MARGIN_COLUMN_ALIASES, REQUIRED_VENTAS_COLUMNS, Accion, CANON, decodeMonth(), encodeMonth(), FECHA_ALIASES, fromBase64() (+14 more)

### Community 22 - "columns.ts"
Cohesion: 0.15
Nodes (22): buildDatasets(), columnKey(), ColumnMappingError, detectZonaColumn(), findColumn(), headerMap(), idOf(), InventarioRow (+14 more)

### Community 23 - "clientes.ts"
Cohesion: 0.22
Nodes (20): at(), buildClientesTable(), buildZonasTable(), cleanZona(), computeCore(), Core, keyCompare(), Monthly (+12 more)

### Community 24 - "inventory_manager.py"
Cohesion: 0.12
Nodes (8): build_clientes_table(), build_motivo(), is_descatalogado_o_obsoleto(), aggregate_stock(), normalize_margin(), test_normalize_margin(), test_meses_sin_compra_uses_last_positive_purchase(), `src/core/`

### Community 25 - "xlsx.ts"
Cohesion: 0.19
Nodes (13): fflate, vitest, RawRow, TODAY, attr(), colIndex(), decodeXml(), ENTITY (+5 more)

### Community 26 - "xlsxWrite.ts"
Cohesion: 0.15
Nodes (15): Datasets, CellFormat, colLetter(), esc(), safeSheetName(), sheetXml(), STYLE, writeXlsx() (+7 more)

### Community 27 - "json"
Cohesion: 0.18
Nodes (6): _build_last_12_months_top_items(), _extract_firebase_config(), _load_margin_aliases(), render_column_mapping_form(), _save_margin_aliases(), _serialize_df()

### Community 28 - "forecast_sku"
Cohesion: 0.30
Nodes (11): calcular_pedido(), forecast_sku(), ForecastConfig, test_faltante_is_covered_and_do_never_orders(), test_fractional_horizon(), test_horizon_example_stock_1_sells_1_per_month(), test_new_product_covers_months_of_history(), test_new_product_never_exceeds_horizon() (+3 more)

### Community 30 - "build_zonas_table"
Cohesion: 0.22
Nodes (6): regression(), build_zonas_table(), client_sku_drivers(), get_zona_column(), _var(), zona_sku_drivers()

### Community 31 - "test_calculate_compras.py"
Cohesion: 0.37
Nodes (10): get_export_compras_columns(), _run(), _stock(), test_aggregate_stock_keeps_first_non_empty_situacion(), test_descatalogado_never_orders_and_flags_faltante(), test_duplicate_stock_rows_are_summed(), test_margin_fraction_file(), test_margin_percent_file_keeps_small_margins_and_drops_outliers() (+2 more)

## Knowledge Gaps
- **2 isolated node(s):** `RFC-4180`, `./tsconfig.app.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 260 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Causas actuales (Streamlit)` connect `2. Hallazgos de lógica (corregir antes de portar)` to `inventory_manager.py`, `clientes.ts`, `build_zonas_table`, `dashboard_streamlit_original.py`?**
  _High betweenness centrality (0.360) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `InventoryManager` (e.g. with `ForecastConfig` and `main()`) actually correct?**
  _`InventoryManager` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-4180`, `./tsconfig.app.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `InventoryManager` be split into smaller, more focused modules?**
  _Cohesion score 0.12413793103448276 - nodes in this community are weakly interconnected._
- **Why does `calculateCompras()` connect `clientes.ts` to `parity.test.ts`, `engine.ts`, `historico.ts`, `clientes.ts`, `xlsx.ts`?**
  _High betweenness centrality (0.265) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `calculateCompras()` (e.g. with `.add()` and `.get()`) actually correct?**
  _`calculateCompras()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `2. Hallazgos de lógica (corregir antes de portar)` be split into smaller, more focused modules?**
  _Cohesion score 0.06666666666666667 - nodes in this community are weakly interconnected._