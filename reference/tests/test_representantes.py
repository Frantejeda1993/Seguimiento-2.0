import pandas as pd
from clientes import build_representantes_table, build_zonas_table, get_rep_comision_column, relacionados


def _ventas():
    rows = []
    for m in range(1, 11):
        rows.append(['A', 1, 2026, m, 100.0, 'ZONA 1', 'Ana'])
        rows.append(['B', 2, 2026, m, 50.0, 'ZONA 1', 'Luis'])
        rows.append(['C', 3, 2026, m, 30.0, 'ZONA 2', 'Ana'])
        rows.append(['D', 4, 2026, m, 10.0, 'ZONA 2', None])
    return pd.DataFrame(rows, columns=['Artículo', 'Cliente', 'Año Factura', 'Mes Factura', 'Importe Neto',
                                       'Representante del cliente', 'Representante Comisión'])


def test_detecta_columna_sin_confundirla_con_la_zona():
    v = _ventas()
    assert get_rep_comision_column(v) == 'Representante Comisión'
    assert get_rep_comision_column(v.rename(columns={'Representante Comisión': 'Representante Comision'})) == 'Representante Comision'
    assert get_rep_comision_column(v.drop(columns=['Representante Comisión'])) is None


def test_tabla_por_representante():
    t = build_representantes_table(_ventas(), pd.Timestamp('2026-11-15'))
    assert t['Representante'].tolist() == ['Ana', 'Luis', 'Sin Representante']
    ana = t.iloc[0]
    assert ana.YTD == 1300.0
    assert ana['Clientes Totales'] == 2
    assert ana['Clientes Activos'] == 2
    # La tabla de zonas no cambia por tener la columna nueva.
    z = build_zonas_table(_ventas(), pd.Timestamp('2026-11-15'))
    assert z['Zona'].tolist() == ['ZONA 1', 'ZONA 2']


def test_sin_columna_no_hay_tabla():
    assert build_representantes_table(_ventas().drop(columns=['Representante Comisión']), pd.Timestamp('2026-11-15')).empty


def test_representantes_de_cada_zona_y_zonas_de_cada_representante():
    v = _ventas()
    assert relacionados(v, 'zona', 'representante') == {'ZONA 1': ['Ana', 'Luis'], 'ZONA 2': ['Ana']}
    assert relacionados(v, 'representante', 'zona') == {'Ana': ['ZONA 1', 'ZONA 2'], 'Luis': ['ZONA 1'], 'Sin Representante': ['ZONA 2']}
