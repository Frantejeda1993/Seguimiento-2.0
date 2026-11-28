# Seguimiento 2.0

Nueva versión de la app de seguimiento de inventario, compras y clientes. Pasa de Streamlit a una web estática en **GitHub Pages**: TypeScript en el navegador, con Firebase Auth y Firestore para el login y el histórico compartido.

La app actual sigue en producción y sin cambios en [Frantejeda1993/Seguimiento](https://github.com/Frantejeda1993/Seguimiento).

## Estructura

| Carpeta | Contenido |
|---|---|
| `reference/` | Lógica Python corregida. Es la **referencia** con la que se compara el port a TypeScript. Incluye la CLI y el backtest. `dashboard_streamlit_original.py` es solo para consulta. |
| `web/` | App nueva (Vite + React + TypeScript). Pendiente. |
| `fixtures/` | Datasets **anonimizados** y resultados esperados para los tests de paridad. |
| `docs/` | Análisis, decisiones y plan de migración. |

## Diferencias de lógica respecto a la app actual

1. **Stock por almacén:** las filas repetidas de un mismo artículo se **suman**. Antes solo se usaba la primera, lo que inflaba los pedidos.
2. **Margen:** la escala (0,30 frente a 30) se decide **fila a fila**. Antes, una sola fila en porcentaje dividía entre 100 todos los márgenes del fichero.
3. **Sin stock de seguridad:** `pedido = max(0, demanda prevista H − disponible teórico)`. `Disponible teórico = stock + pendiente recibir − (cartera + reservas)`.

## Uso de la referencia Python

```bash
cd reference
pip install -r requirements.txt -r requirements-dev.txt
pytest
python run_analysis.py ../data/SEGUIMIENTO.xlsx --months 2
```

## Datos

El repositorio es **público**. Los ficheros reales van en `data/`, que está en `.gitignore` y nunca se sube. En `fixtures/` solo puede haber datos anonimizados.
