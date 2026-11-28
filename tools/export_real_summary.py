"""Totales de la referencia Python con los ficheros reales, para validar la app web.

Uso: python tools/export_real_summary.py [--today 2026-11-28]
Escribe data/_summary.json (data/ no se sube nunca). Lo lee web/src/core/real.local.test.ts.
"""
import argparse
import json
import sys
from datetime import date
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'reference'))
from clientes import build_clientes_table, build_zonas_table  # noqa: E402
from inventory_manager import InventoryManager  # noqa: E402

FILES = {
    'ventas': '1 - Estadistica de ventas.xlsx',
    'stock': '2 - Consulta Stock.xlsx',
    'recepciones': '3 - Estadistica de Compras (Recepciones).xlsx',
    'inventario': '4 - Listado Inventario.xlsx',
}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--today', default='2026-11-28')
    a = ap.parse_args()
    today = date.fromisoformat(a.today)
    data = ROOT / 'data'
    raw = {}
    for k, f in FILES.items():
        df = pd.read_excel(data / f)
        df.columns = [InventoryManager._normalize_column_name(c) for c in df.columns]
        raw[k] = df
    out = {'today': a.today, 'rows': {k: len(v) for k, v in raw.items()}, 'scenarios': []}
    for h in (2.0, 3.5):
        im = InventoryManager(h, today=today)
        im.ventas_df, im.stock_df = raw['ventas'], raw['stock']
        im.recepciones_df, im.stock_value_df = raw['recepciones'], raw['inventario']
        c = im.calculate_compras()
        out['scenarios'].append({
            'horizon': h, 'skus': len(c), 'con_pedido': int((c.PEDIDO > 0).sum()),
            'unidades': int(c.PEDIDO.sum()), 'valor': float(c['VALOR PEDIDO'].sum()),
            'margen': float(c['MARGEN PEDIDO'].sum()), 'stock_valor': float(c['Stock Valor'].sum()),
            'invalid_margin_rows': im.invalid_margin_rows,
            'alertas': {k: int(v) for k, v in c.Alerta.value_counts().items()},
            'patrones': {k: int(v) for k, v in c['Patrón demanda'].value_counts().items()},
        })
    cl = build_clientes_table(raw['ventas'], pd.Timestamp(today))
    z = build_zonas_table(raw['ventas'], pd.Timestamp(today))
    out['clientes'] = {'n': len(cl), 'ytd': float(cl.YTD.sum()), 'abc': {k: int(v) for k, v in cl.ABC.value_counts().items()}}
    out['zonas'] = {'n': len(z), 'ytd': float(z.YTD.sum())}
    (data / '_summary.json').write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
    print(json.dumps(out['scenarios'][0], ensure_ascii=False))


if __name__ == '__main__':
    main()
