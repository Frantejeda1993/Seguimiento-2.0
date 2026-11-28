# Graph Report - Seguimiento-2.0  (2026-11-29)

## Corpus Check
- 66 files · ~55,590 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 9 file(s) not represented in the graph (top: (none) 5, .original 1, .rules 1)

## Summary
- 818 nodes · 1973 edges · 21 communities (18 shown, 3 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 47 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b75f8139`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- InventoryManager
- 2. Hallazgos de lógica (corregir antes de portar)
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
- Configurar Firebase para Seguimiento 2.0
- Pedidos.tsx
- pages.yml
- historico.ts
- test_forecasting.py
- xlsx.ts

## God Nodes (most connected - your core abstractions)
1. `InventoryManager` - 31 edges
2. `main()` - 30 edges
3. `Workspace()` - 29 edges
4. `calculateCompras()` - 29 edges
5. `forecast_sku()` - 23 edges
6. `compilerOptions` - 20 edges
7. `fmtInt()` - 19 edges
8. `build_clientes_table()` - 18 edges
9. `buildDatasets()` - 18 edges
10. `computeCore()` - 17 edges

## Surprising Connections (you probably didn't know these)
- `2.6 Los KPIs del dashboard usan la fecha de hoy, no la de los datos` --references--> `closed_end()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/forecasting.py
- `2.10 Otros puntos menores` --references--> `build_motivo()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/forecasting.py
- ``src/core/`` --references--> `build_clientes_table()`  [INFERRED]
  web/README.md → reference/clientes.py
- ``src/core/`` --references--> `build_zonas_table()`  [INFERRED]
  web/README.md → reference/clientes.py
- `Causas actuales (Streamlit)` --references--> `build_clientes_table()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/clientes.py

## Import Cycles
- None detected.

## Communities (21 total, 3 thin omitted)

### Community 0 - "InventoryManager"
Cohesion: 0.06
Nodes (9): ColumnMappingError, InventoryManager, MultiColumnMappingError, main(), _clean(), _records(), main(), _mapper() (+1 more)

### Community 2 - "2. Hallazgos de lógica (corregir antes de portar)"
Cohesion: 0.06
Nodes (30): 0. Resumen, 10. Estado de la fase 4 (acceso e histórico), 2026-11-28, 11. Previsión mejorada e interfaz completa, 2026-11-29, 1. ¿Es Python el lenguaje ideal?, 2.10 Otros puntos menores, 2.1 Stock duplicado por artículo: se ignoran filas **[verificado]**, 2.2 La escala del margen se decide para todo el fichero **[verificado]**, 2.3 Stock de seguridad: código, README y tests se contradicen **[verificado]** (+22 more)

### Community 4 - "clientes.ts"
Cohesion: 0.07
Nodes (54): buildMonthly(), aggregateStock(), AggStock, Alerta, calculateCompras(), coberturaDe(), CompraRow, ComprasOptions (+46 more)

### Community 5 - "engine.ts"
Cohesion: 0.05
Nodes (63): RFC-4180, at(), buildClientesTable(), buildZonasTable(), cleanZona(), ClienteRow, computeCore(), Core (+55 more)

### Community 6 - "package.json"
Cohesion: 0.05
Nodes (41): @firebase/rules-unit-testing, oxlint, react-dom, @tanstack/react-virtual, @types/node, @types/react, @types/react-dom, typescript (+33 more)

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
Nodes (69): firebase, react, App(), download(), Tab, TABS, useStored(), Workspace() (+61 more)

### Community 17 - "Configurar Firebase para Seguimiento 2.0"
Cohesion: 0.20
Nodes (9): ✅ 1–2. Proyecto y app web, 3. Login con email y contraseña, 4. Crear los usuarios, 5. Base de datos, 6. Lista de usuarios autorizados, 7. Publicar las reglas de seguridad, 8. Recomendado: limitar la apiKey a tu dominio, Comprobación (+1 more)

### Community 18 - "Pedidos.tsx"
Cohesion: 0.08
Nodes (57): variacion(), Delta(), Kpi(), niceMax(), PairedBars(), RankBars(), SERIE_ACTUAL, SERIE_ANTERIOR (+49 more)

### Community 19 - "pages.yml"
Cohesion: 0.06
Nodes (35): defaults, runs-on, steps, concurrency, cancel-in-progress, group, run, environment (+27 more)

### Community 21 - "historico.ts"
Cohesion: 0.07
Nodes (46): buildDatasets(), columnKey(), ColumnMappingError, detectZonaColumn(), diaDe(), FECHA_ALIASES, findColumn(), headerMap() (+38 more)

### Community 22 - "test_forecasting.py"
Cohesion: 0.06
Nodes (54): run_backtest(), blend_reference(), build_monthly_matrix(), build_motivo(), calcular_pedido(), closed_end(), forecast_sku(), ForecastConfig (+46 more)

### Community 23 - "xlsx.ts"
Cohesion: 0.15
Nodes (22): fflate, attr(), colIndex(), decodeXml(), ENTITY, firstSheetPath(), readXlsx(), sharedStrings() (+14 more)

## Knowledge Gaps
- **2 isolated node(s):** `RFC-4180`, `./tsconfig.app.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 280 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Causas actuales (Streamlit)` connect `dashboard_streamlit_original.py` to `2. Hallazgos de lógica (corregir antes de portar)`, `clientes.ts`?**
  _High betweenness centrality (0.368) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `InventoryManager` (e.g. with `ForecastConfig` and `main()`) actually correct?**
  _`InventoryManager` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-4180`, `./tsconfig.app.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `InventoryManager` be split into smaller, more focused modules?**
  _Cohesion score 0.0632996632996633 - nodes in this community are weakly interconnected._
- **Why does `calculateCompras()` connect `clientes.ts` to `historico.ts`, `engine.ts`?**
  _High betweenness centrality (0.248) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `calculateCompras()` (e.g. with `.add()` and `.get()`) actually correct?**
  _`calculateCompras()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `2. Hallazgos de lógica (corregir antes de portar)` be split into smaller, more focused modules?**
  _Cohesion score 0.06451612903225806 - nodes in this community are weakly interconnected._