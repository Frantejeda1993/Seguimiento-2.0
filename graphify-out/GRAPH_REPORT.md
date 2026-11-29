# Graph Report - Seguimiento-2.0  (2026-11-29)

## Corpus Check
- 68 files · ~59,739 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 9 file(s) not represented in the graph (top: (none) 5, .original 1, .rules 1)

## Summary
- 849 nodes · 2077 edges · 25 communities (21 shown, 4 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 49 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1a0a100c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- InventoryManager
- inventory_manager.py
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
- test_calculate_compras.py
- Configurar Firebase para Seguimiento 2.0
- Pedidos.tsx
- pages.yml
- test_forecasting.py
- xlsx.ts
- columns.ts
- .calculate_compras

## God Nodes (most connected - your core abstractions)
1. `InventoryManager` - 33 edges
2. `Workspace()` - 32 edges
3. `main()` - 30 edges
4. `calculateCompras()` - 30 edges
5. `forecast_sku()` - 23 edges
6. `fmtInt()` - 21 edges
7. `compilerOptions` - 20 edges
8. `build_clientes_table()` - 18 edges
9. `buildDatasets()` - 18 edges
10. `computeCore()` - 17 edges

## Surprising Connections (you probably didn't know these)
- ``src/core/`` --references--> `build_clientes_table()`  [INFERRED]
  web/README.md → reference/clientes.py
- ``src/core/`` --references--> `build_zonas_table()`  [INFERRED]
  web/README.md → reference/clientes.py
- `2.6 Los KPIs del dashboard usan la fecha de hoy, no la de los datos` --references--> `closed_end()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/forecasting.py
- `2.10 Otros puntos menores` --references--> `build_motivo()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/forecasting.py
- ``src/core/`` --references--> `normalize_margin()`  [INFERRED]
  web/README.md → reference/inventory_manager.py

## Import Cycles
- None detected.

## Communities (25 total, 4 thin omitted)

### Community 1 - "inventory_manager.py"
Cohesion: 0.14
Nodes (4): 2.6 Los KPIs del dashboard usan la fecha de hoy, no la de los datos, closed_end(), ColumnMappingError, MultiColumnMappingError

### Community 2 - "2. Hallazgos de lógica (corregir antes de portar)"
Cohesion: 0.07
Nodes (28): 0. Resumen, 10. Estado de la fase 4 (acceso e histórico), 2026-11-28, 11. Previsión mejorada e interfaz completa, 2026-11-29, 1. ¿Es Python el lenguaje ideal?, 2.1 Stock duplicado por artículo: se ignoran filas **[verificado]**, 2.2 La escala del margen se decide para todo el fichero **[verificado]**, 2.3 Stock de seguridad: código, README y tests se contradicen **[verificado]**, 2.4 "PEDIDO ACTUAL" no existe (+20 more)

### Community 3 - "pandas"
Cohesion: 0.18
Nodes (5): _clean(), _records(), main(), _mapper(), _norm()

### Community 4 - "clientes.ts"
Cohesion: 0.08
Nodes (51): StockRow, aggregateStock(), AggStock, Alerta, calculateCompras(), clasificarLiquidacion(), coberturaDe(), CompraRow (+43 more)

### Community 5 - "engine.ts"
Cohesion: 0.06
Nodes (59): at(), buildClientesTable(), buildMonthly(), buildZonasTable(), cleanZona(), ClienteRow, computeCore(), Core (+51 more)

### Community 6 - "package.json"
Cohesion: 0.06
Nodes (41): @firebase/rules-unit-testing, @fontsource/fira-sans, oxlint, react-dom, @tanstack/react-virtual, @types/node, @types/react, @types/react-dom (+33 more)

### Community 7 - "dashboard_streamlit_original.py"
Cohesion: 0.05
Nodes (43): Causas actuales (Streamlit), build_clientes_table(), regression(), build_zonas_table(), client_sku_drivers(), get_zona_column(), _var(), zona_sku_drivers() (+35 more)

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
Nodes (71): firebase, react, App(), download(), Tab, TABS, useStored(), Workspace() (+63 more)

### Community 16 - "test_calculate_compras.py"
Cohesion: 0.28
Nodes (13): aggregate_stock(), get_export_compras_columns(), _run(), _stock(), test_aggregate_stock_keeps_first_non_empty_situacion(), test_descatalogado_never_orders_and_flags_faltante(), test_descripcion_y_marca_de_respaldo_para_articulos_sin_ventas(), test_duplicate_stock_rows_are_summed() (+5 more)

### Community 17 - "Configurar Firebase para Seguimiento 2.0"
Cohesion: 0.20
Nodes (9): ✅ 1–2. Proyecto y app web, 3. Login con email y contraseña, 4. Crear los usuarios, 5. Base de datos, 6. Lista de usuarios autorizados, 7. Publicar las reglas de seguridad, 8. Recomendado: limitar la apiKey a tu dominio, Comprobación (+1 more)

### Community 18 - "Pedidos.tsx"
Cohesion: 0.08
Nodes (64): variacion(), CATEGORICAS, Delta(), Kpi(), LinesChart(), niceMax(), PairedBars(), RankBars() (+56 more)

### Community 19 - "pages.yml"
Cohesion: 0.06
Nodes (35): defaults, runs-on, steps, concurrency, cancel-in-progress, group, run, environment (+27 more)

### Community 22 - "test_forecasting.py"
Cohesion: 0.09
Nodes (37): 2.10 Otros puntos menores, run_backtest(), blend_reference(), build_motivo(), calcular_pedido(), forecast_sku(), ForecastConfig, _horizon_sum() (+29 more)

### Community 23 - "xlsx.ts"
Cohesion: 0.12
Nodes (24): fflate, detectKind(), attr(), colIndex(), decodeXml(), ENTITY, firstSheetPath(), readXlsx() (+16 more)

### Community 24 - "columns.ts"
Cohesion: 0.05
Nodes (62): RFC-4180, vitest, buildDatasets(), columnKey(), ColumnMappingError, detectZonaColumn(), diaDe(), FECHA_ALIASES (+54 more)

### Community 33 - ".calculate_compras"
Cohesion: 0.11
Nodes (5): build_monthly_matrix(), is_descatalogado_o_obsoleto(), normalize_margin(), test_cobertura_desde_hoy(), test_normalize_margin()

## Knowledge Gaps
- **2 isolated node(s):** `RFC-4180`, `./tsconfig.app.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 287 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Causas actuales (Streamlit)` connect `dashboard_streamlit_original.py` to `2. Hallazgos de lógica (corregir antes de portar)`, `clientes.ts`?**
  _High betweenness centrality (0.368) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `InventoryManager` (e.g. with `ForecastConfig` and `main()`) actually correct?**
  _`InventoryManager` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-4180`, `./tsconfig.app.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `InventoryManager` be split into smaller, more focused modules?**
  _Cohesion score 0.14333333333333334 - nodes in this community are weakly interconnected._
- **Why does `calculateCompras()` connect `clientes.ts` to `columns.ts`, `engine.ts`?**
  _High betweenness centrality (0.250) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `calculateCompras()` (e.g. with `.add()` and `.get()`) actually correct?**
  _`calculateCompras()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `inventory_manager.py` be split into smaller, more focused modules?**
  _Cohesion score 0.13725490196078433 - nodes in this community are weakly interconnected._