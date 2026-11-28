# web/ — app Seguimiento 2.0

Vite + React + TypeScript. Se publica en GitHub Pages en `/Seguimiento-2.0/`.

```bash
npm install
npm test          # paridad con la referencia Python (fixtures/golden)
npm run typecheck
npm run dev
```

## `src/core/` — núcleo de cálculo (sin DOM, apto para Web Worker)

| Módulo | Equivale en Python |
|---|---|
| `num.ts` | numpy/pandas: mediana, `polyfit`, redondeo al par, sumas Kahan, formatos `:.0f` y `:g` |
| `periods.ts` | `pd.Period` mensual y lectura de fechas |
| `columns.ts` | alias de columnas, `ColumnMappingError`, filas tipadas |
| `forecast.ts` | `forecast_sku`, `calcular_pedido`, `build_motivo` |
| `compras.ts` | `InventoryManager.calculate_compras`, `normalize_margin`, `aggregate_stock` |
| `clientes.ts` | `build_clientes_table`, `build_zonas_table`, `*_sku_drivers` |
| `csv.ts` | lectura CSV como `pandas.read_csv` |

Regla: cualquier cambio de lógica se hace primero en `reference/` (con su test), se regeneran los resultados esperados con `python tools/export_golden.py` y luego se porta aquí hasta que `npm test` vuelva a estar en verde.
