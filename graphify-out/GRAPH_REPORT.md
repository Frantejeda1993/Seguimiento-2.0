# Graph Report - Seguimiento-2.0  (2026-11-28)

## Corpus Check
- 32 files · ~27,552 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 3, .css 2, .original 1)

## Summary
- 466 nodes · 933 edges · 15 communities (13 shown, 2 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 42 edges (avg confidence: 0.9)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `02eede9c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- InventoryManager
- inventory_manager.py
- 2. Hallazgos de lógica (corregir antes de portar)
- pandas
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
- CLAUDE.md

## God Nodes (most connected - your core abstractions)
1. `main()` - 30 edges
2. `InventoryManager` - 27 edges
3. `compilerOptions` - 20 edges
4. `forecast_sku()` - 19 edges
5. `calculateCompras()` - 19 edges
6. `build_clientes_table()` - 17 edges
7. `computeCore()` - 17 edges
8. `compilerOptions` - 15 edges
9. `build_zonas_table()` - 14 edges
10. `buildDatasets()` - 14 edges

## Surprising Connections (you probably didn't know these)
- `2.6 Los KPIs del dashboard usan la fecha de hoy, no la de los datos` --references--> `closed_end()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/forecasting.py
- `2.10 Otros puntos menores` --references--> `build_motivo()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/forecasting.py
- `Causas actuales (Streamlit)` --references--> `build_clientes_table()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/clientes.py
- `Causas actuales (Streamlit)` --references--> `build_zonas_table()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/clientes.py
- `Causas actuales (Streamlit)` --references--> `list_upload_dates()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/dashboard_streamlit_original.py

## Import Cycles
- None detected.

## Communities (15 total, 2 thin omitted)

### Community 0 - "InventoryManager"
Cohesion: 0.06
Nodes (11): ColumnMappingError, InventoryManager, MultiColumnMappingError, main(), main(), _clean(), main(), _records() (+3 more)

### Community 1 - "inventory_manager.py"
Cohesion: 0.08
Nodes (28): run_backtest(), build_clientes_table(), regression(), build_zonas_table(), get_zona_column(), _var(), build_monthly_matrix(), build_motivo() (+20 more)

### Community 2 - "2. Hallazgos de lógica (corregir antes de portar)"
Cohesion: 0.07
Nodes (28): 0. Resumen, 1. ¿Es Python el lenguaje ideal?, 2.10 Otros puntos menores, 2.1 Stock duplicado por artículo: se ignoran filas **[verificado]**, 2.2 La escala del margen se decide para todo el fichero **[verificado]**, 2.3 Stock de seguridad: código, README y tests se contradicen **[verificado]**, 2.4 "PEDIDO ACTUAL" no existe, 2.5 Los productos NUEVO solo prevén 1 mes **[verificado]** (+20 more)

### Community 3 - "pandas"
Cohesion: 0.30
Nodes (11): aggregate_stock(), get_export_compras_columns(), _run(), _stock(), test_aggregate_stock_keeps_first_non_empty_situacion(), test_descatalogado_never_orders_and_flags_faltante(), test_duplicate_stock_rows_are_summed(), test_margin_fraction_file() (+3 more)

### Community 4 - "clientes.ts"
Cohesion: 0.07
Nodes (63): at(), buildClientesTable(), buildMonthly(), buildZonasTable(), cleanZona(), ClienteRow, computeCore(), Core (+55 more)

### Community 5 - "columns.ts"
Cohesion: 0.06
Nodes (41): RFC-4180, MESES, buildDatasets(), ColumnIssue, columnKey(), ColumnMappingError, ColumnOverrides, Datasets (+33 more)

### Community 6 - "package.json"
Cohesion: 0.06
Nodes (34): oxlint, react, react-dom, @types/node, @types/react, @types/react-dom, typescript, vite (+26 more)

### Community 7 - "dashboard_streamlit_original.py"
Cohesion: 0.06
Nodes (34): client_sku_drivers(), zona_sku_drivers(), _build_last_12_months_top_items(), _build_top_items_excel(), _calculate_total_stock_value(), dataframe_to_excel_bytes(), _decode_chunks(), _delete_expired_firestore_docs() (+26 more)

### Community 8 - "compilerOptions"
Cohesion: 0.09
Nodes (22): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+14 more)

### Community 9 - "compilerOptions"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 10 - "Seguimiento 2.0"
Cohesion: 0.25
Nodes (6): Datos, Diferencias de lógica respecto a la app actual, Estructura, Seguimiento 2.0, Uso de la referencia Python, web/ — app Seguimiento 2.0

### Community 11 - "tsconfig.test.json"
Cohesion: 0.25
Nodes (7): ./tsconfig.app.json, compilerOptions, tsBuildInfoFile, types, exclude, extends, include

### Community 12 - ".oxlintrc.json"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

## Knowledge Gaps
- **2 isolated node(s):** `RFC-4180`, `./tsconfig.app.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 188 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Causas actuales (Streamlit)` connect `2. Hallazgos de lógica (corregir antes de portar)` to `inventory_manager.py`, `clientes.ts`, `dashboard_streamlit_original.py`?**
  _High betweenness centrality (0.392) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `InventoryManager` (e.g. with `ForecastConfig` and `main()`) actually correct?**
  _`InventoryManager` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-4180`, `./tsconfig.app.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `InventoryManager` be split into smaller, more focused modules?**
  _Cohesion score 0.06019871420222092 - nodes in this community are weakly interconnected._
- **Why does `calculateCompras()` connect `clientes.ts` to `columns.ts`?**
  _High betweenness centrality (0.294) - this node is a cross-community bridge._
- **Should `inventory_manager.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07656341320864991 - nodes in this community are weakly interconnected._
- **Why does `build_clientes_table()` connect `inventory_manager.py` to `InventoryManager`, `2. Hallazgos de lógica (corregir antes de portar)`, `dashboard_streamlit_original.py`?**
  _High betweenness centrality (0.211) - this node is a cross-community bridge._