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


def test_referencias_sustituye_y_parecido():
    # VIEJO vende 10/mes; NUEVO1 lo sustituye (sin ventas propias); NUEVO2 se parece al 50 %.
    v = _ventas({'VIEJO': [0.3] * 10})
    stock = _stock([{'Artículo': k} for k in ('VIEJO', 'NUEVO1', 'NUEVO2')])
    im = InventoryManager(2, today=TODAY)
    im.ventas_df, im.stock_df = v, stock
    im.referencias = {'NUEVO1': {'tipo': 'sustituye', 'ref': 'VIEJO'},
                      'NUEVO2': {'tipo': 'parecido', 'ref': 'VIEJO', 'factor': 0.5},
                      'VIEJO': {'tipo': 'parecido', 'ref': 'VIEJO'}}          # a sí mismo: se ignora
    c = im.calculate_compras().set_index('SKU')
    assert c.loc['NUEVO1', 'PEDIDO'] == 20 and 'sustituye a VIEJO' in c.loc['NUEVO1', 'Referencia']
    assert c.loc['NUEVO2', 'PEDIDO'] == 10 and c.loc['NUEVO2', 'Alerta'] == 'REVISAR'
    assert c.loc['NUEVO2', 'Patrón demanda'] == 'Nuevo con referencia'
    assert c.loc['VIEJO', 'Referencia'] == '' and c.loc['VIEJO', 'PEDIDO'] == 20


def test_cobertura_desde_hoy():
    im = InventoryManager(2, today=date(2026, 11, 29))
    assert im._cobertura(pd.Period('2026-10', 'M')) == {'horizon_offset': 0, 'first_fraction': pytest.approx(2 / 30)}
    # Ventas solo hasta septiembre: octubre ya pasó y no cuenta.
    assert im._cobertura(pd.Period('2026-09', 'M'))['horizon_offset'] == 1
    im.prorratear_mes_en_curso = False
    assert im._cobertura(pd.Period('2026-10', 'M')) == {}


def test_descripcion_y_marca_de_respaldo_para_articulos_sin_ventas():
    # SOLO_STOCK no tiene ventas: descripción del stock; SOLO_INV: del inventario, con su marca.
    v = _ventas({'A': [0.3] * 10})
    stock = _stock([{'Artículo': 'A'}, {'Artículo': 'SOLO_STOCK', 'Stock': 3, 'Descripción': 'Desde stock'},
                    {'Artículo': 'SOLO_INV', 'Stock': 2, 'Descripción': ''}])
    im = InventoryManager(2, today=TODAY)
    im.ventas_df, im.stock_df = v, stock
    im.stock_value_df = pd.DataFrame([
        {'Código Artículo': 'SOLO_INV', 'Descripción Artículo': 'Desde inventario', 'Clave 1': 'MARCA INV', 'Unidades': 2, 'Importe': 10},
        {'Código Artículo': 'A', 'Descripción Artículo': 'No pisa la de ventas', 'Clave 1': 'OTRA', 'Unidades': 1, 'Importe': 1},
    ])
    c = im.calculate_compras().set_index('SKU')
    assert c.loc['SOLO_STOCK', 'Descripción'] == 'Desde stock'
    assert c.loc['SOLO_INV', 'Descripción'] == 'Desde inventario'
    assert c.loc['SOLO_INV', 'Marca'] == 'MARCA INV'
    assert (c.loc['A', 'Descripción'], c.loc['A', 'Marca']) == ('A', 'MARCA')
