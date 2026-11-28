# Graph Report - Seguimiento-2.0  (2026-11-28)

## Corpus Check
- 11 files · ~15,745 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 3, .original 1, .ini 1)

## Summary
- 221 nodes · 471 edges · 16 communities (14 shown, 2 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 20 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- InventoryManager
- inventory_manager.py
- 2. Hallazgos de lógica (corregir antes de portar)
- pandas
- build_clientes_table
- save_upload_snapshot
- dashboard_streamlit_original.py
- main
- DataFrame
- json
- Seguimiento 2.0
- _calculate_total_stock_value
- _load_local_history
- 2. Hallazgos de lógica (corregir antes de portar)
- load_sample_data
- CLAUDE.md

## God Nodes (most connected - your core abstractions)
1. `main()` - 30 edges
2. `InventoryManager` - 26 edges
3. `build_clientes_table()` - 15 edges
4. `forecast_sku()` - 15 edges
5. `save_upload_snapshot()` - 13 edges
6. `build_zonas_table()` - 12 edges
7. `main()` - 11 edges
8. `2. Hallazgos de lógica (corregir antes de portar)` - 11 edges
9. `render_column_mapping_form()` - 9 edges
10. `calcular_pedido()` - 9 edges

## Surprising Connections (you probably didn't know these)
- `Causas actuales (Streamlit)` --references--> `list_upload_dates()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/dashboard_streamlit_original.py
- `2.6 Los KPIs del dashboard usan la fecha de hoy, no la de los datos` --references--> `closed_end()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/forecasting.py
- `2.10 Otros puntos menores` --references--> `build_motivo()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/forecasting.py
- `Causas actuales (Streamlit)` --references--> `build_clientes_table()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/clientes.py
- `Causas actuales (Streamlit)` --references--> `build_zonas_table()`  [INFERRED]
  docs/ANALISIS_Y_PLAN_MIGRACION.md → reference/clientes.py

## Import Cycles
- None detected.

## Communities (16 total, 2 thin omitted)

### Community 0 - "InventoryManager"
Cohesion: 0.08
Nodes (4): ColumnMappingError, InventoryManager, MultiColumnMappingError, main()

### Community 1 - "inventory_manager.py"
Cohesion: 0.16
Nodes (13): run_backtest(), calcular_pedido(), forecast_sku(), ForecastConfig, _horizon_sum(), _restart_index(), tendencia_label(), test_faltante_is_covered_and_do_never_orders() (+5 more)

### Community 2 - "2. Hallazgos de lógica (corregir antes de portar)"
Cohesion: 0.14
Nodes (13): 0. Resumen, 1. ¿Es Python el lenguaje ideal?, 3. Rendimiento, 4. Experiencia de usuario, 5. Arquitectura propuesta (GitHub Pages), 6. Plan por fases, 7. Decisiones (actualizado 2026-11-28), Análisis y plan de migración — Seguimiento de inventario (+5 more)

### Community 3 - "pandas"
Cohesion: 0.15
Nodes (13): build_monthly_matrix(), aggregate_stock(), get_export_compras_columns(), normalize_margin(), _run(), _stock(), test_aggregate_stock_keeps_first_non_empty_situacion(), test_descatalogado_never_orders_and_flags_faltante() (+5 more)

### Community 4 - "build_clientes_table"
Cohesion: 0.19
Nodes (8): Causas actuales (Streamlit), build_clientes_table(), regression(), build_zonas_table(), client_sku_drivers(), get_zona_column(), _var(), zona_sku_drivers()

### Community 5 - "save_upload_snapshot"
Cohesion: 0.22
Nodes (8): _delete_expired_firestore_docs(), _get_firebase_collection(), list_upload_dates(), _persist_chunks_to_firestore(), _prune_expired_history_items(), _save_local_history(), save_upload_snapshot(), _set_firebase_status()

### Community 6 - "dashboard_streamlit_original.py"
Cohesion: 0.24
Nodes (3): _decode_chunks(), _encode_chunks(), require_auth()

### Community 7 - "main"
Cohesion: 0.20
Nodes (5): _deserialize_df(), format_eur(), _format_exception_message(), _format_growth_badge(), main()

### Community 8 - "DataFrame"
Cohesion: 0.25
Nodes (4): _build_last_12_months_top_items(), _build_top_items_excel(), dataframe_to_excel_bytes(), _serialize_df()

### Community 9 - "json"
Cohesion: 0.29
Nodes (4): _extract_firebase_config(), _load_margin_aliases(), render_column_mapping_form(), _save_margin_aliases()

### Community 10 - "Seguimiento 2.0"
Cohesion: 0.33
Nodes (5): Datos, Diferencias de lógica respecto a la app actual, Estructura, Seguimiento 2.0, Uso de la referencia Python

### Community 11 - "_calculate_total_stock_value"
Cohesion: 0.33
Nodes (3): _calculate_total_stock_value(), _find_existing_column(), _normalize_column_name()

### Community 12 - "_load_local_history"
Cohesion: 0.40
Nodes (4): get_upload_by_id(), _hydrate_firestore_doc(), _load_chunks_from_firestore(), _load_local_history()

### Community 13 - "2. Hallazgos de lógica (corregir antes de portar)"
Cohesion: 0.12
Nodes (14): 2.10 Otros puntos menores, 2.1 Stock duplicado por artículo: se ignoran filas **[verificado]**, 2.2 La escala del margen se decide para todo el fichero **[verificado]**, 2.3 Stock de seguridad: código, README y tests se contradicen **[verificado]**, 2.4 "PEDIDO ACTUAL" no existe, 2.5 Los productos NUEVO solo prevén 1 mes **[verificado]**, 2.6 Los KPIs del dashboard usan la fecha de hoy, no la de los datos, 2.7 El filtro de marca descarta artículos sin ventas (+6 more)

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `InventoryManager` connect `InventoryManager` to `pandas`, `inventory_manager.py`, `_calculate_total_stock_value`?**
  _High betweenness centrality (0.162) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `build_clientes_table()` (e.g. with `Causas actuales (Streamlit)` and `regression()`) actually correct?**
  _`build_clientes_table()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `InventoryManager` be split into smaller, more focused modules?**
  _Cohesion score 0.07632850241545894 - nodes in this community are weakly interconnected._
- **Why does `2. Hallazgos de lógica (corregir antes de portar)` connect `2. Hallazgos de lógica (corregir antes de portar)` to `2. Hallazgos de lógica (corregir antes de portar)`?**
  _High betweenness centrality (0.101) - this node is a cross-community bridge._
- **Should `2. Hallazgos de lógica (corregir antes de portar)` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
- **Why does `build_clientes_table()` connect `build_clientes_table` to `InventoryManager`, `inventory_manager.py`, `pandas`, `dashboard_streamlit_original.py`, `main`?**
  _High betweenness centrality (0.100) - this node is a cross-community bridge._
- **Should `2. Hallazgos de lógica (corregir antes de portar)` be split into smaller, more focused modules?**
  _Cohesion score 0.125 - nodes in this community are weakly interconnected._