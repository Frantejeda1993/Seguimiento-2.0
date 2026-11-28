"""Pruebas de principio a fin de InventoryManager.calculate_compras."""
from datetime import date

import pandas as pd
import pytest

from inventory_manager import (InventoryManager, MARGIN_COLUMN, aggregate_stock,
                               get_export_compras_columns, normalize_margin)

TODAY = date(2026, 11, 15)  # último mes cerrado: octubre 2026


def _ventas(margins_by_sku):
    rows = []
    for sku, margins in margins_by_sku.items():
        for month, margin in zip(range(1, 11), margins):
            rows.append({
                'Artículo': sku, 'Clave 1': 'MARCA', 'Descripción Artículo': sku,
                'Precio Coste': 10, 'Nombre Cliente': 'Cliente', 'Cliente': 1,
                'Año Factura': 2026, 'Mes Factura': month, 'Importe Neto': 200,
                'Unidades Venta': 10, MARGIN_COLUMN: margin,
            })
    return pd.DataFrame(rows)


def _stock(rows):
    base = {'Situación': '', 'Stock': 0, 'Cartera': 0, 'Reservas': 0,
            'Pendiente Recibir Compra': 0, 'Pendiente Entrar Fabricación': 0, 'En Tránsito': 0}
    return pd.DataFrame([{**base, **r} for r in rows])


def _run(ventas, stock, months=2):
    im = InventoryManager(months, today=TODAY)
    im.ventas_df, im.stock_df = ventas, stock
    return im, im.calculate_compras().set_index('SKU')


def test_duplicate_stock_rows_are_summed():
    # Mismo artículo en dos almacenes: 5 + 50 = 55 unidades; demanda 2 meses = 20.
    _, c = _run(_ventas({'A': [0.3] * 10}),
                _stock([{'Artículo': 'A', 'Stock': 5, 'Cartera': 1},
                        {'Artículo': 'A', 'Stock': 50, 'Cartera': 2, 'En Tránsito': 4}]))
    assert c.loc['A', 'Stock'] == 55
    assert c.loc['A', 'Pendiente Servir'] == 3
    assert c.loc['A', 'Pendiente Recibir'] == 4
    assert c.loc['A', 'PEDIDO'] == 0


def test_aggregate_stock_keeps_first_non_empty_situacion():
    out = aggregate_stock(_stock([{'Artículo': 'A', 'Situación': ''},
                                  {'Artículo': 'A', 'Situación': 'D - DESCATALOGADO'}]))
    assert len(out) == 1 and out.loc[0, 'Situación'] == 'D - DESCATALOGADO'


def test_margin_percent_file_keeps_small_margins_and_drops_outliers():
    # Como el fichero real: margen en % (30 = 30%), con márgenes reales < 1%
    # y un valor imposible por un importe casi nulo.
    im, c = _run(_ventas({'A': [30] * 10, 'B': [0.8] * 9 + [-10_290_000]}),
                 _stock([{'Artículo': 'A'}, {'Artículo': 'B'}]))
    assert c.loc['A', 'Margen'] == pytest.approx(0.30)
    assert c.loc['B', 'Margen'] == pytest.approx(0.008)  # 0,8%, no 80%
    assert im.invalid_margin_rows == 1
    # 20 uds pedidas x 20 €/ud de venta x 30% = 120 €
    assert c.loc['A', 'MARGEN PEDIDO'] == pytest.approx(120)


def test_margin_fraction_file():
    _, c = _run(_ventas({'A': [0.3] * 10}), _stock([{'Artículo': 'A'}]))
    assert c.loc['A', 'Margen'] == pytest.approx(0.3)


def test_normalize_margin():
    m, invalid = normalize_margin(pd.Series([25, -10, 0, 0.4, 37433, None]))
    assert list(m[:4]) == pytest.approx([0.25, -0.10, 0.0, 0.004])
    assert m[4:].isna().all() and invalid == 1
    m, invalid = normalize_margin(pd.Series([0.25, 0.3, -0.1]))
    assert list(m) == pytest.approx([0.25, 0.3, -0.1]) and invalid == 0


def test_descatalogado_never_orders_and_flags_faltante():
    _, c = _run(_ventas({'A': [0.3] * 10}),
                _stock([{'Artículo': 'A', 'Situación': 'D', 'Cartera': 5}]))
    assert c.loc['A', 'PEDIDO'] == 0
    assert c.loc['A', 'Alerta'] == 'FALTANTE_DO'


def test_no_safety_stock_column_anywhere():
    _, c = _run(_ventas({'A': [0.3] * 10}), _stock([{'Artículo': 'A'}]))
    assert 'Stock Seguridad' not in c.columns
    assert 'Stock Seguridad' not in get_export_compras_columns(2026)
    assert 'seguridad' not in c.loc['A', 'Motivo'].lower()
