"""Genera un dataset ANONIMIZADO en fixtures/ a partir de los ficheros reales de data/.

Uso:  python tools/make_fixtures.py [--data data] [--out fixtures/anon] [--today 2026-11-28]

- Elige una muestra estratificada de artículos (con pedido, alertas, patrones…).
- Sustituye códigos de artículo, clientes, nombres, descripciones, marcas, zonas,
  almacenes y referencias por identificadores ficticios.
- Multiplica precios e importes de cada artículo por un factor aleatorio (0,6–1,4),
  igual en todas sus filas, de modo que el margen % y las tendencias se mantienen.
- Escribe CSV UTF-8 con cabeceras normalizadas.

Los ficheros de data/ nunca se suben al repo; revisar la salida antes de commitear.
"""
from __future__ import annotations

import argparse
import sys
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'reference'))
from inventory_manager import InventoryManager  # noqa: E402

FILES = {
    'ventas': '1 - Estadistica de ventas.xlsx',
    'stock': '2 - Consulta Stock.xlsx',
    'recepciones': '3 - Estadistica de Compras (Recepciones).xlsx',
    'inventario': '4 - Listado Inventario.xlsx',
}

# Cuántos artículos coger de cada grupo (los grupos pueden solaparse).
STRATA = {
    'pedido': 120, 'LIQUIDACION': 40, 'FALTANTE_DO': 10, 'REVISAR': 40,
    'Esporádico': 50, 'Sin rotación': 30, 'Histórico continuo': 80,
    'Reactivado tras inactividad': 20, 'solo_stock': 30,
}


def _norm(df: pd.DataFrame) -> pd.DataFrame:
    df.columns = [InventoryManager._normalize_column_name(c) for c in df.columns]
    return df


def _mapper(values, prefix: str, width: int, rng) -> dict:
    uniq = pd.Series(pd.unique(pd.Series(values).dropna())).sample(frac=1, random_state=rng).tolist()
    return {v: f'{prefix}{i + 1:0{width}d}' for i, v in enumerate(uniq)}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--data', default=str(ROOT / 'data'))
    ap.add_argument('--out', default=str(ROOT / 'fixtures' / 'anon'))
    ap.add_argument('--today', default='2026-11-28')
    ap.add_argument('--seed', type=int, default=20261128)
    a = ap.parse_args()
    rng = np.random.RandomState(a.seed)
    data, out = Path(a.data), Path(a.out)
    out.mkdir(parents=True, exist_ok=True)

    raw = {k: _norm(pd.read_excel(data / f)) for k, f in FILES.items()}
    # Historial antiguo opcional ("1 - Estadistica de ventas 2.xlsx", ...): se añade a las ventas.
    extra = sorted(p for p in data.glob('1 - Estadistica de ventas*.xlsx') if p.name != FILES['ventas'])
    if extra:
        raw['ventas'] = pd.concat([*(_norm(pd.read_excel(p)) for p in extra), raw['ventas']], ignore_index=True)
        print('historial añadido:', ', '.join(p.name for p in extra))
    ventas, stock, rec, inv = raw['ventas'], raw['stock'], raw['recepciones'], raw['inventario']

    # 1) Muestra estratificada usando el cálculo de referencia.
    im = InventoryManager(2, today=date.fromisoformat(a.today))
    im.ventas_df, im.stock_df, im.recepciones_df, im.stock_value_df = ventas, stock, rec, inv
    c = im.calculate_compras()
    groups = {
        'pedido': c.SKU[c.PEDIDO > 0],
        'solo_stock': c.SKU[~c.SKU.isin(ventas['Artículo']) & (c.Stock > 0)],
    }
    for alert in ('LIQUIDACION', 'FALTANTE_DO', 'REVISAR'):
        groups[alert] = c.SKU[c.Alerta == alert]
    for patron in ('Esporádico', 'Sin rotación', 'Histórico continuo', 'Reactivado tras inactividad'):
        groups[patron] = c.SKU[(c['Patrón demanda'] == patron) & c.SKU.isin(ventas['Artículo'])]
    chosen: list = []
    for name, n in STRATA.items():
        pool = groups[name][~groups[name].isin(chosen)]
        chosen += pool.sample(min(n, len(pool)), random_state=rng).tolist()
    chosen_set = set(chosen)

    v = ventas[ventas['Artículo'].isin(chosen_set)].copy()
    s = stock[stock['Artículo'].isin(chosen_set)].copy()
    r = rec[rec['Artículo'].isin(chosen_set)].copy()
    inv_art = 'Código Artículo'
    i = inv[inv[inv_art].isin(chosen_set)].copy()

    # 2) Diccionarios de anonimización.
    sku_map = _mapper(chosen, 'SKU', 5, rng)
    cli_map = _mapper(v['Cliente'], 'C', 4, rng)
    marca_map = _mapper(pd.concat([v['Clave 1'], i['Clave 1']]), 'MARCA', 2, rng)
    zona_map = _mapper(v['Representante del cliente'], 'ZONA', 2, rng)
    rep_col = 'Representante Comisión' if 'Representante Comisión' in v.columns else None
    rep_map = _mapper(v[rep_col], 'REP', 2, rng) if rep_col else {}
    alm_map = _mapper(i['Almacén'], 'ALM', 2, rng)
    factor = {sku: float(rng.uniform(0.6, 1.4)) for sku in chosen}

    # 3) Ventas.
    f = v['Artículo'].map(factor)
    v['Cliente'] = v['Cliente'].map(cli_map)
    v['Nombre Cliente'] = 'Cliente ' + v['Cliente'].str[1:]
    v['Clave 1'] = v['Clave 1'].map(marca_map)
    v['Representante del cliente'] = v['Representante del cliente'].map(zona_map)
    if rep_col:
        v[rep_col] = v[rep_col].map(rep_map)
    for col in ('Precio Coste', 'Precio Medio Venta', 'Importe Neto'):
        v[col] = (v[col] * f).round(4)
    v['Descripción Artículo'] = 'Artículo ' + v['Artículo'].map(sku_map).str[3:]
    v['Artículo'] = v['Artículo'].map(sku_map)

    # 4) Stock: sólo columnas que usa la app, con nombres normalizados.
    keep = ['Artículo', 'Descripción', 'Almacén', 'Stock', 'Cartera', 'Reservas', 'Total Pendiente Recibir',
            'Pendiente Recibir Compra', 'Pendiente Entrar Fabricación', 'En Tránsito', 'Situación']
    s = s[[k for k in keep if k in s.columns]]
    s['Descripción'] = 'Artículo ' + s['Artículo'].map(sku_map).str[3:]
    s['Almacén'] = 'ALM01'
    s['Artículo'] = s['Artículo'].map(sku_map)

    # 5) Recepciones e inventario valorado.
    r['Precio'] = (r['Precio'] * r['Artículo'].map(factor)).round(4)
    r['Artículo'] = r['Artículo'].map(sku_map)
    fi = i[inv_art].map(factor)
    i['Coste Calculado'] = (i['Coste Calculado'] * fi).round(4)
    i['Importe'] = (i['Importe'] * fi).round(4)
    i['Empresa'] = 'EMPRESA'
    i['Almacén'] = i['Almacén'].map(alm_map)
    i['Clave 1'] = i['Clave 1'].map(marca_map)
    i['Descripción Artículo'] = 'Artículo ' + i[inv_art].map(sku_map).str[3:]
    i['Referencia'] = np.nan
    i[inv_art] = i[inv_art].map(sku_map)

    for name, df in [('ventas', v), ('stock', s), ('recepciones', r), ('inventario', i)]:
        df.to_csv(out / f'{name}.csv', index=False, encoding='utf-8')
        print(f'{name}: {len(df):,} filas')
    print(f'artículos: {len(chosen)} | clientes: {len(cli_map)} | marcas: {len(marca_map)} | zonas: {len(zona_map)}')


if __name__ == '__main__':
    main()
