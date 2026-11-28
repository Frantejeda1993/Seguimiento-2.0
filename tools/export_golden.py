"""Calcula con la referencia Python los resultados esperados para el port TypeScript.

Uso: python tools/export_golden.py [--fixtures fixtures/anon] [--out fixtures/golden]

Genera un JSON por escenario con las columnas de COMPRAS, CLIENTES y ZONAS.
Los tests de web/ comparan su salida contra estos ficheros.
"""
import argparse
import json
import math
import sys
from datetime import date
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'reference'))
from clientes import build_clientes_table, build_zonas_table  # noqa: E402
from inventory_manager import InventoryManager  # noqa: E402

TODAY = date(2026, 11, 28)
# (meses de compra, ajuste estacional)
SCENARIOS = ((2.0, True), (3.5, True), (2.0, False))
# Escenario extra con ajustes por artículo (modo de temporada y referencias).
COMPRAS_COLS = [
    'SKU', 'Marca', 'Descripción', 'Estado', 'Stock', 'Cartera', 'Reservas', 'Pendiente Servir',
    'Pendiente Recibir', 'Disponible Teorico', 'Stock Valor', 'Precio Compra', 'Margen', 'Precio Venta medio',
    'Meses activos', 'Meses con venta 12M', 'Demanda 12M', 'Demanda prevista meses de compra',
    'Demanda mensual prevista', 'Estacionalidad', 'Perfil estacional', 'Referencia', 'Tendencia %/mes', 'Tendencia', 'Patrón demanda', 'PEDIDO', 'Necesidad',
    'Meses de Stock', 'VALOR PEDIDO', 'MARGEN PEDIDO', 'Alerta', 'Motivo',
    f'Ventas {TODAY.year - 2}', f'Ventas {TODAY.year - 1}', f'Ventas {TODAY.year}',
]


def _clean(v):
    if v is None:
        return None
    if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
        return None
    if hasattr(v, 'item'):
        return _clean(v.item())
    return v


def _records(df: pd.DataFrame) -> list[dict]:
    return [{k: _clean(v) for k, v in row.items()} for row in df.to_dict('records')]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--fixtures', default=str(ROOT / 'fixtures' / 'anon'))
    ap.add_argument('--out', default=str(ROOT / 'fixtures' / 'golden'))
    a = ap.parse_args()
    fx, out = Path(a.fixtures), Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    read = lambda n: pd.read_csv(fx / f'{n}.csv', dtype={'Artículo': str, 'Código Artículo': str, 'Cliente': str})

    for h, estacional in SCENARIOS:
        im = InventoryManager(h, today=TODAY, ajuste_estacional=estacional)
        im.ventas_df, im.stock_df = read('ventas'), read('stock')
        im.recepciones_df, im.stock_value_df = read('recepciones'), read('inventario')
        c = im.calculate_compras().sort_values('SKU')
        payload = {
            'today': TODAY.isoformat(), 'horizon_months': h, 'seasonal': estacional,
            'invalid_margin_rows': im.invalid_margin_rows,
            'compras': _records(c[[col for col in COMPRAS_COLS if col in c.columns]]),
        }
        name = f'compras_H{str(h).replace(".", "_")}{"" if estacional else "_sin_estacionalidad"}.json'
        if h == 2.0 and estacional:
            base = c
        (out / name).write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding='utf-8')
        print(f'{name}: {len(c)} SKUs, {int((c.PEDIDO > 0).sum())} con pedido, '
              f'{int((c["Perfil estacional"] != "").sum())} con ajuste estacional')

    # Ajustes por artículo elegidos de forma determinista a partir del cálculo base.
    b = base.sort_values('SKU')
    perfil = lambda f: b.SKU[b['Perfil estacional'] == f].tolist()
    modos = {**{k: 'No' for k in perfil('Artículo')[:3]}, **{k: 'Empresa' for k in perfil('Marca')[:3]},
             **{k: 'Artículo' for k in perfil('Marca')[3:5]}}
    vendedores = b[b['Demanda 12M'] > 0].sort_values(['Demanda 12M', 'SKU'], ascending=[False, True])
    sin_ventas = b.SKU[b['Demanda 12M'] == 0].tolist()
    referencias = {}
    for k, ref in zip(sin_ventas[:4], vendedores.SKU.tolist()[:4]):
        referencias[k] = {'tipo': 'parecido', 'ref': ref, 'factor': 0.8}
    for k, ref in zip(sin_ventas[4:6], vendedores.SKU.tolist()[4:6]):
        referencias[k] = {'tipo': 'sustituye', 'ref': ref}
    im = InventoryManager(2.0, today=TODAY)
    im.ventas_df, im.stock_df = read('ventas'), read('stock')
    im.recepciones_df, im.stock_value_df = read('recepciones'), read('inventario')
    im.modos_temporada, im.referencias = modos, referencias
    c = im.calculate_compras().sort_values('SKU')
    payload = {'today': TODAY.isoformat(), 'horizon_months': 2.0, 'seasonal': True,
               'modos_temporada': modos, 'referencias': referencias,
               'invalid_margin_rows': im.invalid_margin_rows,
               'compras': _records(c[[col for col in COMPRAS_COLS if col in c.columns]])}
    (out / 'compras_H2_0_ajustes.json').write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'compras_H2_0_ajustes.json: {len(modos)} modos, {len(referencias)} referencias, '
          f'{int((c.Referencia != "").sum())} con referencia aplicada')

    ventas = read('ventas')
    ventas['Zona'] = ventas['Representante del cliente']
    for name, fn in [('clientes', build_clientes_table), ('zonas', build_zonas_table)]:
        df = fn(read('ventas'), pd.Timestamp(TODAY))
        payload = {'today': TODAY.isoformat(), 'rows': _records(df)}
        (out / f'{name}.json').write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding='utf-8')
        print(f'{name}.json: {len(df)} filas, {len(df.columns)} columnas')


if __name__ == '__main__':
    main()
