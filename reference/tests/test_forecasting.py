import pytest
from forecasting import ForecastConfig, forecast_sku, calcular_pedido, PATRON_LABELS


# Pedido = demanda prevista en H - disponible teórico (sin stock de seguridad).
@pytest.mark.parametrize('series,stock,expected', [
    ([10, 11, 9, 10, 10, 11, 9, 10, 10], 12, 8),   # estable: ~19,9 previstos - 12
    ([10, 11, 12, 14, 16, 18, 20, 22, 24], 30, 18),  # creciente
    ([24, 22, 20, 18, 16, 14, 12, 10, 8], 10, 0),    # decreciente: prevé 10, hay 10
    ([10, 11, 10, 12, 11, 10, 11, 10, 50], 15, 10),  # pico final winsorizado
    ([8, 12, 16], 10, 17),                           # joven: WMA 13,3 x 2 - 10
])
def test_orders(series, stock, expected):
    fc = forecast_sku(series)
    assert calcular_pedido(fc, stock, 0, 0, 0, True)[0] == pytest.approx(expected, abs=1)


def test_no_safety_stock_in_forecast():
    fc = forecast_sku([10] * 12)
    assert 'ss' not in fc
    assert calcular_pedido(fc, 20, 0, 0, 0, True)[0] == 0


def test_special_patterns():
    assert forecast_sku([0] * 12)['patron'] == PATRON_LABELS['SIN_ROTACION']
    assert forecast_sku([0] * 11 + [5])['patron'] == PATRON_LABELS['ESPORADICO']
    assert forecast_sku([0] * 8 + [3, 5, 8, 12])['patron'] == PATRON_LABELS['REACTIVADO']


def test_fractional_horizon():
    assert forecast_sku([10] * 12, ForecastConfig(horizon_months=2.5))['demanda_H'] == 25


def test_horizon_example_stock_1_sells_1_per_month():
    # 2 meses de compra, vende 1/mes, stock 1 -> demanda 2 - disponible 1 = pedido 1.
    fc = forecast_sku([1] * 12, ForecastConfig(horizon_months=2))
    assert fc['demanda_H'] == pytest.approx(2)
    assert calcular_pedido(fc, 1, 0, 0, 0, True)[0] == 1
    # Con 1 unidad en cartera el disponible es 0 -> pedido 2.
    assert calcular_pedido(fc, 1, 0, 1, 0, True)[0] == 2


@pytest.mark.parametrize('series,expected', [
    ([10], 10),          # 1 mes de historia: cubre 1 mes
    ([10, 10], 20),      # 2 meses de historia: cubre 2 meses
    ([10, 10, 10], 30),  # 3+ meses: horizonte completo
])
def test_new_product_covers_months_of_history(series, expected):
    fc = forecast_sku(series, ForecastConfig(horizon_months=3))
    assert fc['patron'] == PATRON_LABELS['NUEVO']
    assert fc['demanda_H'] == pytest.approx(expected)


def test_new_product_never_exceeds_horizon():
    assert forecast_sku([10, 10], ForecastConfig(horizon_months=1.5))['demanda_H'] == pytest.approx(15)


def test_faltante_is_covered_and_do_never_orders():
    fc = forecast_sku([0] * 12)  # sin demanda prevista
    pedido, disponible, faltante, _ = calcular_pedido(fc, 0, 6, 3, 6, True)
    assert (disponible, faltante, pedido) == (-3, 3, 3)
    assert calcular_pedido(fc, 0, 6, 3, 6, False)[0] == 0


def test_meses_sin_compra_uses_last_positive_purchase():
    import pandas as pd
    from clientes import build_clientes_table
    # El último movimiento fue hace cuatro meses; los huecos previos no influyen.
    months = pd.period_range('2025-01', '2026-08', freq='M')
    ventas = pd.DataFrame({
        'Cliente': ['C1'] * len(months), 'Nombre Cliente': ['Cliente 1'] * len(months),
        'Artículo': ['A'] * len(months), 'Año Factura': months.year,
        'Mes Factura': months.month, 'Importe Neto': [100 if p <= pd.Period('2026-04', 'M') else 0 for p in months],
        'Unidades Venta': 1,
    })
    result = build_clientes_table(ventas, pd.Timestamp('2026-09-15'))
    assert result.loc[0, 'Meses_sin_compra'] == 4
