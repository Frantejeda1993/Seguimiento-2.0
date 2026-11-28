# Seguimiento 2.0

Nueva versión de la app de seguimiento de inventario, compras y clientes. Pasa de Streamlit a una web estática en **GitHub Pages**: TypeScript en el navegador, con Firebase Auth y Firestore para el login y el histórico compartido.

La app actual sigue en producción y sin cambios en [Frantejeda1993/Seguimiento](https://github.com/Frantejeda1993/Seguimiento).

## Estructura

| Carpeta | Contenido |
|---|---|
| `reference/` | Lógica Python corregida. Es la **referencia** con la que se compara el port a TypeScript. Incluye la CLI y el backtest. `dashboard_streamlit_original.py` es solo para consulta. |
| `web/` | App nueva (Vite + React + TypeScript). Núcleo de cálculo portado y con paridad verificada; la interfaz está pendiente. Ver [web/README.md](web/README.md). |
| `fixtures/` | Datos de prueba **solo en local**, nunca en el repo (ver "Datos"). |
| `tools/` | Scripts de anonimización, verificación y exportación de resultados de referencia. |
| `docs/` | Análisis, decisiones y plan de migración. |

## Diferencias de lógica respecto a la app actual

1. **Stock por almacén:** las filas repetidas de un mismo artículo se **suman**. Antes solo se usaba la primera, lo que inflaba los pedidos.
2. **Margen:** la escala (0,30 frente a 30) se decide para toda la columna con la **mediana**, que no se deja arrastrar por valores extremos. Antes, un solo valor por encima de 1 bastaba para dividir todo entre 100. Los márgenes imposibles (fuera de ±100 %) se excluyen de las medias.
3. **Sin stock de seguridad:** `pedido = max(0, demanda prevista H − disponible teórico)`. `Disponible teórico = stock + pendiente recibir − (cartera + reservas)`.
   - Ejemplo: horizonte de 2 meses, vende 1 al mes y hay 1 en stock → demanda 2 − disponible 1 = **pedido 1**.
4. **Productos nuevos:** con 1–2 meses de historia se cubren tantos meses como se han observado (sin pasar del horizonte); con 3 o más, el horizonte completo. Antes siempre se cubría 1 mes.
5. **PEDIDO ACTUAL eliminado:** era código de la fórmula del Excel antiguo que ya no se calculaba.

## Uso de la referencia Python

```bash
cd reference
pip install -r requirements.txt -r requirements-dev.txt
pytest
python run_analysis.py ../data/SEGUIMIENTO.xlsx --months 2
```

## Datos

El repositorio es **público**. Ni los datos reales ni los de prueba se suben:

- `data/`: los Excel reales exportados del ERP.
- `fixtures/anon/`: muestra **anonimizada** de 415 artículos y 692 clientes, generada a partir de `data/`.
- `fixtures/golden/`: resultados esperados que calcula la referencia Python con esa muestra.

Las tres carpetas están en `.gitignore`. Para generar los datos de prueba en local (hace falta `data/`):

```bash
pip install pandas numpy openpyxl
python tools/make_fixtures.py      # crea fixtures/anon/
python tools/check_anon.py         # comprueba que no hay datos reales
python tools/export_golden.py      # crea fixtures/golden/
cd web && npm test                 # paridad TypeScript ↔ Python
```

Sin estos datos, `npm test` salta los tests de paridad en lugar de fallar.
