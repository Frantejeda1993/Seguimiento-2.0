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


# --- Estacionalidad -------------------------------------------------------
import numpy as np
from forecasting import (seasonal_profile, seasonal_profiles, build_motivo, blend_reference,
                         months_since_first_sale)
import pandas as pd

# Pico en las posiciones 10-11 (p. ej. noviembre-diciembre si la serie acaba en diciembre).
PERFIL = [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 30, 30]


def test_perfil_repetido_se_detecta():
    si, r = seasonal_profile(PERFIL * 3)
    assert r == pytest.approx(1)
    assert si.mean() == pytest.approx(1, abs=.02)
    assert si[10] > 2 and si[0] < .9


def test_sin_repeticion_poca_historia_o_plana_no_hay_perfil():
    otro = [30, 30] + [10] * 10
    assert seasonal_profile(otro * 2 + PERFIL)[0] is None or seasonal_profile(otro * 2 + PERFIL)[1] < .5
    assert seasonal_profile(PERFIL * 2)[0] is None          # 24 meses: menos de 18 ratios
    assert seasonal_profile([10] * 36)[0] is None


def test_crecimiento_no_es_temporada():
    # Artículo que arranca y crece sin parar: no debe leerse como "hace un año se vendía poco".
    serie = list(np.linspace(1, 100, 36))
    si, _ = seasonal_profile(serie)
    assert si is None or np.abs(si - 1).max() < .15


def test_prevision_estacional_anticipa_el_pico():
    serie = (PERFIL * 4)[:-2][-36:]     # acaba en la posición 9: lo siguiente es el pico
    si, _ = seasonal_profile(serie)
    plano = forecast_sku(serie, ForecastConfig(horizon_months=2))
    temporada = forecast_sku(serie, ForecastConfig(horizon_months=2), si)
    assert temporada['demanda_H'] > 2 * plano['demanda_H']
    assert temporada['demanda_H'] == pytest.approx(60, rel=.2)
    assert temporada['factor_estacional'] > 1.8


def test_prevision_estacional_fuera_de_temporada_pide_menos():
    serie = PERFIL * 3                  # acaba justo tras el pico: lo siguiente es flojo
    si, _ = seasonal_profile(serie)
    temporada = forecast_sku(serie, ForecastConfig(horizon_months=2), si)
    assert temporada['demanda_H'] < forecast_sku(serie, ForecastConfig(horizon_months=2))['demanda_H']
    assert temporada['demanda_H'] == pytest.approx(20, rel=.2)


def test_modos_por_articulo():
    m = pd.DataFrame([PERFIL * 3, [10] * 36, [0] * 34 + [1, 1]], index=['A', 'B', 'C'], dtype=float)
    marcas = {'A': 'M1', 'B': 'M1', 'C': 'M2'}
    auto = seasonal_profiles(m, marcas)
    assert auto['A'][1] == 'Artículo' and auto['B'][1] == 'Marca'
    forzado = seasonal_profiles(m, marcas, modos={'A': 'No', 'B': 'Empresa', 'C': 'Artículo'})
    assert 'A' not in forzado and forzado['B'][1] == 'Empresa' and 'C' not in forzado
    assert seasonal_profiles(m, marcas, ForecastConfig(seasonal=False)) == {}


def test_referencia_para_nuevos():
    assert months_since_first_sale([0, 0, 3, 0, 5]) == 3
    assert months_since_first_sale([0, 0]) == 0
    assert blend_reference(10, 100, .8, 0) == (pytest.approx(80), 1)       # sin historia: todo del parecido
    assert blend_reference(10, 100, .8, 3) == (pytest.approx(45), .5)      # a mitad
    assert blend_reference(10, 100, .8, 6)[1] == 0                          # 6 meses propios: solo el suyo


def test_sin_perfil_el_resultado_no_cambia():
    serie = [10, 11, 9, 10, 10, 11, 9, 10, 10]
    assert forecast_sku(serie) == forecast_sku(serie, ForecastConfig(), None)
    assert forecast_sku(serie)['factor_estacional'] == 1


def test_motivo_menciona_temporada_y_referencia():
    row = {'Estado': '', 'Disponible Teorico': 0, 'Stock': 0, 'Patrón demanda': 'Histórico continuo', 'PEDIDO': 50,
           'Demanda prevista meses de compra': 50, 'Meses de compra': 2, 'Tendencia': 'Estable',
           'Estacionalidad': 1.4, 'Perfil estacional': 'Marca'}
    assert 'un 40 % más que un mes medio (perfil de la marca)' in build_motivo(row)
    row['Estacionalidad'] = 1.02
    assert 'Temporada' not in build_motivo(row)
    row.update({'Patrón demanda': 'Nuevo con referencia', 'Referencia': 'parecido a X al 80 %, con un peso del 50 %'})
    m = build_motivo(row)
    assert 'Referencia: parecido a X al 80 %' in m and 'REVISAR' in m


# --- Cobertura desde hoy (mes en curso prorrateado) --------------------------
from forecasting import horizon_weights


def test_pesos_de_cobertura():
    assert horizon_weights(2) == [(1, 1.0), (2, 1.0)]
    assert horizon_weights(2.5) == [(1, 1.0), (2, 1.0), (3, .5)]
    # 29 de noviembre (quedan 2 de 30 días): un poco de noviembre, diciembre y casi todo enero.
    w = horizon_weights(2, 0, 2 / 30)
    assert [j for j, _ in w] == [1, 2, 3] and w[0][1] == pytest.approx(2 / 30) and w[2][1] == pytest.approx(28 / 30)
    assert sum(x for _, x in w) == pytest.approx(2)
    # Datos atrasados un mes: el mes ya pasado no cuenta.
    assert [j for j, _ in horizon_weights(1, 1, 1.0)] == [2]


def test_mes_en_curso_con_temporada():
    # Pico en noviembre-diciembre (posiciones 10-11 si la serie acaba en octubre... aquí acaba en
    # la posición 9): el 29 de noviembre casi no queda noviembre, así que cuenta enero en su lugar.
    serie = (PERFIL * 4)[:-2][-36:]
    si, _ = seasonal_profile(serie)
    entero = forecast_sku(serie, ForecastConfig(horizon_months=2), si)['demanda_H']
    prorrateado = forecast_sku(serie, ForecastConfig(horizon_months=2, first_fraction=2 / 30), si)['demanda_H']
    assert prorrateado < entero
    assert prorrateado == pytest.approx(entero / 2 + 10, rel=.25)
