"""Previsión mensual pura para recomendaciones de compra."""
from dataclasses import dataclass
import numpy as np
import pandas as pd

@dataclass(frozen=True)
class ForecastConfig:
    horizon_months: float = 2.0
    phi_up: float = 0.5
    phi_down: float = 1.0
    winsor_k: float = 2.0
    window: int = 12
    wma_months: int = 6
    trend_r2_min: float = 0.5
    min_sales_months: int = 3
    gap_reset_months: int = 6
    young_months: int = 6
    # Estacionalidad: cada mes frente a la media móvil centrada de 12 meses (sin tendencia),
    # confirmada comparando el último año de ratios con el anterior.
    seasonal: bool = True
    seasonal_min_ratios: int = 18        # meses con ratio necesarios (unos 30 meses de historia)
    seasonal_clip: tuple = (0.3, 3.0)    # límites del índice de un mes
    seasonal_min_amplitude: float = 0.10 # por debajo de ±10 % no se considera estacional
    seasonal_sku_min_mean: float = 3.0   # uds/mes mínimas para usar el perfil propio del artículo
    # Cobertura desde hoy: meses ya pasados tras el último cerrado y fracción que queda del mes en curso.
    horizon_offset: int = 0
    first_fraction: float = 1.0

def _horizon_sum(f_of_k, H):
    full = int(np.floor(H)); frac = H-full
    total = sum(f_of_k(k) for k in range(1, full+1))
    return total + (frac * f_of_k(full+1) if frac > 1e-9 else 0)

def horizon_weights(H, offset=0, first=1.0):
    """Pesos de los meses j (= último mes cerrado + j) para cubrir H meses desde hoy.

    Los `offset` meses ya pasados no cuentan, del mes en curso solo la fracción que queda
    (`first`) y el último mes lo que falte para completar H. Sin offset y con first=1
    equivale a sumar H meses completos.
    """
    out=[]; left=float(H); j=offset+1
    w=min(first,left); out.append((j,w)); left-=w; j+=1
    while left>1e-9:
        w=min(1.0,left); out.append((j,w)); left-=w; j+=1
    return out

def _restart_index(s, gap):
    for i in range(len(s)-1, gap-1, -1):
        if s[i] > 0 and not s[i-gap:i].any(): return i
    return 0

PATRON_LABELS = {
    'MADURO': 'Histórico continuo',
    'REACTIVADO': 'Reactivado tras inactividad',
    'NUEVO': 'Nuevo (<6 meses)',
    'ESPORADICO': 'Esporádico',
    'SIN_ROTACION': 'Sin rotación',
    'REFERENCIA': 'Nuevo con referencia',
}

def months_since_first_sale(row):
    """Meses desde la primera venta (incluido el de la venta); 0 si nunca ha vendido."""
    nz=np.flatnonzero(np.asarray(row,float)>0)
    return int(len(row)-nz[0]) if len(nz) else 0

def blend_reference(own, ref, factor, n_own, full_months=6):
    """Demanda de un artículo nuevo apoyada en otro parecido: el peso del parecido baja
    linealmente hasta desaparecer cuando el nuevo tiene `full_months` meses propios."""
    w=min(n_own,full_months)/full_months
    return w*own+(1-w)*factor*ref, 1-w

SEASONAL_MODES = ('Auto', 'Artículo', 'Marca', 'Empresa', 'No')

def seasonal_profile(monthly, cfg=ForecastConfig()):
    """Índices estacionales por posición de los últimos 12 meses (0 = hace 12 meses) o None.

    Ratio de cada mes a su media móvil centrada de 12 meses: así una subida o bajada de
    fondo (lanzamientos, crecimiento) no se confunde con temporada. El índice de cada
    posición es la mediana de sus ratios. La correlación r entre el último año de ratios y
    el anterior mide si el patrón se repite; el índice se encoge hacia 1 en proporción a r
    (r<=0: sin ajuste). Devuelve (índices, r).
    """
    s=np.asarray(monthly,float); n=len(s)
    if n<12+cfg.seasonal_min_ratios: return None, 0.
    ratio=np.full(n,np.nan)
    for t in range(6,n-6):
        c=(0.5*s[t-6]+sum(s[t-5:t+6])+0.5*s[t+6])/12
        if c>0: ratio[t]=s[t]/c
    pos=(np.arange(n)-(n-12))%12
    last=n-7
    y1=np.full(12,np.nan); y2=np.full(12,np.nan)
    for t in range(n):
        if np.isnan(ratio[t]): continue
        if t>last-12: y1[pos[t]]=ratio[t]
        elif t>last-24: y2[pos[t]]=ratio[t]
    both=~np.isnan(y1)&~np.isnan(y2)
    if both.sum()<6: return None, 0.
    x, y = y1[both], y2[both]
    if x.std()==0 or y.std()==0: return None, 0.
    r=float(np.corrcoef(x,y)[0,1])
    if not r>0: return None, r
    raw=np.ones(12)
    for p in range(12):
        vals=ratio[(pos==p)&~np.isnan(ratio)]
        if len(vals): raw[p]=float(np.median(vals))
    lo,hi=cfg.seasonal_clip
    si=np.clip(1+r*(raw-1),lo,hi); si=np.clip(si/si.mean(),lo,hi)
    if np.abs(si-1).max()<cfg.seasonal_min_amplitude: return None, r
    return si, r

def seasonal_profiles(matrix, marca_of, cfg=ForecastConfig(), modos=None, filas=None):
    """Perfil estacional por SKU. En modo 'Auto': el propio si vende lo bastante, si no el
    de su marca y si no el de la empresa. Los modos 'Artículo', 'Marca' y 'Empresa' fuerzan
    ese perfil (si existe) y 'No' lo desactiva. Todas las series terminan en el mismo mes
    cerrado, así que los índices por posición son comparables. `filas` sustituye la serie
    propia de algunos SKU (historial heredado de otro artículo) sin tocar los perfiles de
    marca y empresa. Devuelve {sku: (índices, fuente)}."""
    if not cfg.seasonal or matrix.empty: return {}
    modos=modos or {}
    brand_of=pd.Series({sku:marca_of.get(sku) for sku in matrix.index})
    brands={b:seasonal_profile(row.to_numpy(),cfg)[0] for b,row in matrix.groupby(brand_of.values).sum().iterrows()}
    glob=seasonal_profile(matrix.sum().to_numpy(),cfg)[0]
    out={}
    rows={sku:row for sku,row in zip(matrix.index,matrix.to_numpy())}
    rows.update(filas or {})
    for sku,row in rows.items():
        modo=modos.get(sku,'Auto')
        if modo=='No': continue
        if modo=='Artículo' or (modo=='Auto' and row[-12:].mean()>=cfg.seasonal_sku_min_mean):
            own=seasonal_profile(row,cfg)[0]
            if own is not None: out[sku]=(own,'Artículo'); continue
            if modo=='Artículo': continue
        b=brands.get(marca_of.get(sku))
        if modo in ('Auto','Marca') and b is not None: out[sku]=(b,'Marca'); continue
        if modo in ('Auto','Empresa') and glob is not None: out[sku]=(glob,'Empresa')
    return out

def forecast_sku(monthly, cfg=ForecastConfig(), seasonal=None):
    """Predice unidades en H con WMA y tendencia amortiguada.

    La demanda es la suma de los niveles mensuales previstos en el horizonte. Con
    `seasonal` (índices por posición de los últimos 12 meses) la serie se desestacionaliza,
    se prevé el nivel de un mes medio y cada mes del horizonte se multiplica por el índice
    del mismo mes del año anterior.
    """
    raw=np.asarray(monthly,float)
    full=raw
    if seasonal is not None and len(raw):
        full=raw/seasonal[(np.arange(len(raw))-(len(raw)-12))%12]
    s=full[-cfg.window:]; H=cfg.horizon_months
    out=dict(patron=PATRON_LABELS['SIN_ROTACION'],n_meses=len(s),meses_con_venta=int((s>0).sum()),nivel=0.,tendencia_abs=0.,tendencia_pct=0.,demanda_H=0.,factor_estacional=1.)
    if len(s)==0 or s.sum()<=0:return out
    r=_restart_index(s,cfg.gap_reset_months); reactivado=r>0; s=s[r:]; n=len(s); ms=int((s>0).sum()); out.update(n_meses=n,meses_con_venta=ms)
    young=n<cfg.young_months
    if reactivado and (n<3 or ms<3): out['patron']=PATRON_LABELS['ESPORADICO']; return out
    if young and n<=2:
        # Con 1-2 meses de historia sólo se cubren tantos meses como se han observado,
        # para no comprar de más por un pico de lanzamiento. Con 3+ meses se usa H completo.
        # Sin ajuste estacional: dos meses no bastan para separar temporada y lanzamiento.
        lvl=raw[-n:].mean(); out.update(patron=PATRON_LABELS['NUEVO'],nivel=lvl,demanda_H=lvl*min(H,float(n))); return out
    if ms<cfg.min_sales_months: out['patron']=PATRON_LABELS['ESPORADICO']; return out
    if n>=cfg.young_months:
        med=np.median(s); mad=1.4826*np.median(np.abs(s-med)); cap=med+cfg.winsor_k*max(mad,np.sqrt(max(med,0.)))  # med<0 si hay devoluciones
        if (s[-3:]>cap).sum()<2:s=np.minimum(s,cap)
    l=s[-cfg.wma_months:]; k=len(l); w=np.arange(1,k+1); wma=(l*w).sum()/w.sum(); lag=(w*(k-1-np.arange(k))).sum()/w.sum(); b=0.
    if k>=cfg.wma_months and l.var()>0:
        x=np.arange(k); sl,ic=np.polyfit(x,l,1); r2=1-((l-(sl*x+ic))**2).sum()/((l-l.mean())**2).sum()
        if r2>=cfg.trend_r2_min:b=sl*(cfg.phi_down if sl<0 else cfg.phi_up)
    si=(lambda j:seasonal[(j-1)%12]) if seasonal is not None else (lambda j:1.)
    pesos=horizon_weights(H,cfg.horizon_offset,cfg.first_fraction)
    dem=sum(w*max(0.,wma+b*(lag+j))*si(j) for j,w in pesos)
    patron_key = 'REACTIVADO' if reactivado else ('NUEVO' if young else 'MADURO')
    out.update(patron=PATRON_LABELS[patron_key],nivel=wma,tendencia_abs=b,tendencia_pct=b/wma if wma>0 else 0.,demanda_H=dem,
               factor_estacional=sum(w*si(j) for j,w in pesos)/H)
    return out

def calcular_pedido(fc, stock, recibir, cartera, reservas, comprable):
    """Pedido = max(demanda_H - disponible_teorico, 0), redondeado. Sin stock de seguridad."""
    comprometido = cartera + reservas
    disponible = stock + recibir - comprometido
    faltante = max(0, -disponible)
    raw = max(0.0, fc['demanda_H'] - disponible)
    necesidad = fc['demanda_H'] + comprometido
    pedido = 0 if not comprable else int(max(0, np.floor(raw + .5)))
    return pedido, disponible, faltante, necesidad

def closed_end(ventas, today):
    """Devuelve el último mes cerrado presente en ventas, nunca el mes en curso."""
    periods=pd.to_datetime(dict(year=ventas['Año Factura'].astype(int), month=ventas['Mes Factura'].astype(int), day=1)).dt.to_period('M')
    return min(periods.max(),pd.Period(today,freq='M')-1)

def build_monthly_matrix(ventas, recepciones, closed_end):
    """Matriz SKU × meses cerrados construida con operaciones vectorizadas."""
    sales = ventas.copy()
    sales['_p'] = pd.to_datetime(dict(year=sales['Año Factura'].astype(int), month=sales['Mes Factura'].astype(int), day=1)).dt.to_period('M')
    sales = sales[sales['_p'] <= closed_end]
    matrix = sales.groupby(['Artículo', '_p'])['Unidades Venta'].sum().unstack(fill_value=0)
    if recepciones is not None and not recepciones.empty and {'Fecha Recepción', 'Artículo'}.issubset(recepciones.columns):
        rec = recepciones.copy(); rec['_p'] = pd.to_datetime(rec['Fecha Recepción']).dt.to_period('M'); rec = rec[rec['_p'] <= closed_end]
        rec_skus = set(rec['Artículo'].dropna()) - set(matrix.index)
        if rec_skus: matrix = pd.concat([matrix, pd.DataFrame(0, index=list(rec_skus), columns=matrix.columns)])
    if matrix.empty: return matrix
    return matrix.reindex(columns=pd.period_range(matrix.columns.min(), closed_end, freq='M'), fill_value=0)

def is_descatalogado_o_obsoleto(estado) -> bool:
    """Comprueba si el estado corresponde a descatalogado u obsoleto."""
    s = str(estado).strip().upper()
    if s in ('', 'NAN', 'NONE'):
        return False
    return s.startswith(('D', 'O')) or 'DESCATALOG' in s or 'OBSOLET' in s

def tendencia_label(value): return 'Creciente' if value>.02 else ('Decreciente' if value<-.02 else 'Estable')

def _referencia_msg(row):
    ref = str(row.get('Referencia', '') or '')
    return f" Referencia: {ref}." if ref else ''

def _temporada_msg(row):
    """Frase sobre el ajuste estacional si cambia la demanda al menos un 5 %."""
    fuente = str(row.get('Perfil estacional', '') or '')
    factor = row.get('Estacionalidad', 1.0)
    if not fuente or factor is None or abs(factor - 1) < .05:
        return ''
    que = 'más' if factor > 1 else 'menos'
    origen = {'Artículo': 'del artículo', 'Marca': 'de la marca', 'Empresa': 'de toda la empresa'}.get(fuente, fuente)
    return f" Temporada: estos meses suelen vender un {abs(factor - 1) * 100:.0f} % {que} que un mes medio (perfil {origen})."

def build_motivo(row):
    estado = str(row.get('Estado', '')).strip()
    disp = row.get('Disponible Teorico', 0)
    stock = row.get('Stock', 0)
    f = max(0, -disp)
    
    # 1. Artículos descatalogados u obsoletos
    if is_descatalogado_o_obsoleto(estado):
        if f > 0:
            return f"Situación {estado}: no se compra. Faltante vendido sin cubrir: {f:.0f} uds (Alerta FALTANTE_DO: requiere gestionar con proveedor o cancelar con cliente)."
        if stock > 0 or disp > 0:
            disp_liq = max(stock, disp)
            return f"Situación {estado}: no se compra. Stock disponible para liquidar: {disp_liq:.0f} uds (Alerta LIQUIDACION)."
        return f"Situación {estado}: no se compra."

    # 2. Artículos sin rotación
    p = str(row.get('Patrón demanda', ''))
    suffix_f = f" Faltante vendido sin cubrir: {f:.0f} uds." if f > 0 else ""
    if p in ('Sin rotación', 'SIN_ROTACION'):
        return f"Sin ventas en los últimos 12 meses: no se compra.{suffix_f}"

    # 3. Explicación de revisión para la alerta REVISAR
    revisar_motivo = ""
    if p in ('Nuevo (<6 meses)', 'NUEVO'):
        meses_act = row.get('Meses activos', row.get('n_meses', 0))
        revisar_motivo = f" [REVISAR: Producto nuevo con solo {meses_act} meses de datos; verificar si la demanda inicial se mantendrá antes de pedir]."
    elif p in ('Reactivado tras inactividad', 'REACTIVADO'):
        revisar_motivo = " [REVISAR: Reactivado tras +6 meses sin compras; validar si la venta reciente fue puntual o recurrente antes de cursar pedido]."
    elif p in ('Esporádico', 'ESPORADICO'):
        revisar_motivo = " [REVISAR: Demanda esporádica (<3 meses con venta en el último año); confirmar necesidad con cliente antes de comprar]."
    elif p in ('Nuevo con referencia', 'REFERENCIA'):
        revisar_motivo = " [REVISAR: Previsión apoyada en un artículo de referencia; confirmar que se comportará igual antes de pedir]."

    pedido = row.get('PEDIDO', 0)
    temporada = _temporada_msg(row) + _referencia_msg(row)
    demanda_col = row.get('Demanda prevista meses de compra', row.get('Demanda prevista H', 0))
    pend_servir = row.get('Pendiente Servir', row.get('Comprometido', 0))

    if pedido > 0:
        base_msg = (
            f"Comprar {pedido:.0f}: demanda prevista {demanda_col:.0f} uds en {row.get('Meses de compra',0):g} meses ({row.get('Tendencia','Estable')}), "
            f"pendiente servir {pend_servir:.0f}, disponible teórico {disp:.0f} (stock {stock:.0f} + recibir {row.get('Pendiente Recibir',0):.0f} - servir {pend_servir:.0f})."
        )
        return base_msg + temporada + suffix_f + revisar_motivo

    # Pedido 0
    if p in ('Esporádico', 'ESPORADICO'):
        return f"Ventas esporádicas (<3 meses con venta en 12): sin compra automática.{suffix_f}{revisar_motivo if f > 0 else ''}"

    return f"No comprar: disponible teórico {disp:.0f} cubre la demanda prevista de {demanda_col:.0f} uds.{temporada}{suffix_f}{revisar_motivo if f > 0 else ''}"
