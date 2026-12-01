"""Verifica que fixtures/anon no contiene identificadores de los ficheros reales.

Uso: python tools/check_anon.py [--data data] [--fixtures fixtures/anon]
Sale con código 1 si encuentra alguna coincidencia.
"""
import argparse
import re
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
SENSITIVE = {
    '1 - Estadistica de ventas.xlsx': ['Artículo', 'Cliente', 'Nombre Cliente', 'Clave 1',
                                       'Descripción Artículo', 'Representante del cliente', 'Representante Comisión'],
    '2 - Consulta Stock.xlsx': ['Artículo', 'Descripción', 'Referencia', 'Almacén', 'EAN13', 'Referencia Etiquetas'],
    '4 - Listado Inventario.xlsx': ['Empresa', 'Almacén', 'Clave 1', 'Código Artículo',
                                    'Descripción Artículo', 'Referencia'],
}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--data', default=str(ROOT / 'data'))
    ap.add_argument('--fixtures', default=str(ROOT / 'fixtures' / 'anon'))
    a = ap.parse_args()
    text = '\n'.join(p.read_text(encoding='utf-8') for p in Path(a.fixtures).glob('*.csv'))
    tokens = set(re.findall(r'[^,"\n]+', text))
    hits = 0
    for fname, cols in SENSITIVE.items():
        df = pd.read_excel(Path(a.data) / fname)
        df.columns = [re.sub(r'\s+', ' ', str(c)).strip() for c in df.columns]
        for col in cols:
            if col not in df.columns:
                continue
            vals = {str(x).strip() for x in df[col].dropna().unique()}
            vals = {x for x in vals if len(x) >= 4 and not x.replace('.', '').isdigit() or (x.isdigit() and len(x) >= 5)}
            found = vals & tokens
            if found:
                hits += len(found)
                print(f'[FUGA] {fname} · {col}: {len(found)} valores (p. ej. {sorted(found)[:3]})')
    print('OK: sin coincidencias' if not hits else f'{hits} coincidencias')
    return 1 if hits else 0


if __name__ == '__main__':
    sys.exit(main())
