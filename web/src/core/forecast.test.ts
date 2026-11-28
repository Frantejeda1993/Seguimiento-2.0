import { describe, expect, it } from 'vitest'
import {
  blendReference, buildMotivo, defaultForecastConfig, forecastSku, horizonWeights, monthsSinceFirstSale, PATRON_LABELS,
  seasonalProfile, seasonalProfiles,
} from './forecast'

// Mismos casos que reference/tests/test_forecasting.py (estacionalidad y referencias).
const cfg = defaultForecastConfig(2)
const PERFIL = [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 30, 30]
const rep = (xs: number[], n: number) => Array.from({ length: n }, () => xs).flat()

describe('estacionalidad', () => {
  it('detecta un perfil que se repite', () => {
    const { si, r } = seasonalProfile(rep(PERFIL, 3), cfg)
    expect(r).toBeCloseTo(1)
    expect(si![10]).toBeGreaterThan(2)
    expect(si![0]).toBeLessThan(0.9)
  })

  it('con poca historia o serie plana no hay perfil', () => {
    expect(seasonalProfile(rep(PERFIL, 2), cfg).si).toBeNull()
    expect(seasonalProfile(Array(36).fill(10), cfg).si).toBeNull()
  })

  it('el crecimiento no se confunde con temporada', () => {
    const serie = Array.from({ length: 36 }, (_, i) => 1 + (99 * i) / 35)
    const { si } = seasonalProfile(serie, cfg)
    expect(si === null || Math.max(...si.map((v) => Math.abs(v - 1))) < 0.15).toBe(true)
  })

  it('anticipa el pico y pide menos fuera de temporada', () => {
    const antes = rep(PERFIL, 4).slice(0, -2).slice(-36)
    const t1 = forecastSku(antes, cfg, seasonalProfile(antes, cfg).si)
    expect(t1.demandaH).toBeGreaterThan(2 * forecastSku(antes, cfg).demandaH)
    expect(Math.abs(t1.demandaH - 60) / 60).toBeLessThan(0.2)
    const despues = rep(PERFIL, 3)
    const t2 = forecastSku(despues, cfg, seasonalProfile(despues, cfg).si)
    expect(t2.demandaH).toBeLessThan(forecastSku(despues, cfg).demandaH)
  })

  it('modos por artículo', () => {
    const m = new Map([['A', rep(PERFIL, 3)], ['B', Array(36).fill(10)], ['C', [...Array(34).fill(0), 1, 1]]])
    const marca = (s: string) => (s === 'C' ? 'M2' : 'M1')
    const auto = seasonalProfiles(m, marca, cfg)
    expect(auto.get('A')?.fuente).toBe('Artículo')
    expect(auto.get('B')?.fuente).toBe('Marca')
    const f = seasonalProfiles(m, marca, cfg, { A: 'No', B: 'Empresa', C: 'Artículo' })
    expect(f.has('A')).toBe(false)
    expect(f.get('B')?.fuente).toBe('Empresa')
    expect(f.has('C')).toBe(false)
  })

  it('referencia para nuevos', () => {
    expect(monthsSinceFirstSale([0, 0, 3, 0, 5])).toBe(3)
    expect(monthsSinceFirstSale([0, 0])).toBe(0)
    expect(blendReference(10, 100, 0.8, 0)).toEqual([80, 1])
    expect(blendReference(10, 100, 0.8, 3)[0]).toBeCloseTo(45)
    expect(blendReference(10, 100, 0.8, 6)[1]).toBe(0)
  })

  it('el motivo menciona temporada y referencia', () => {
    const base = {
      estado: '', disponible: 0, stock: 0, patron: PATRON_LABELS.MADURO, mesesActivos: 12, pedido: 50, demandaH: 50,
      pendienteServir: 0, pendienteRecibir: 0, mesesCompra: 2, tendencia: 'Estable',
    }
    expect(buildMotivo({ ...base, factorEstacional: 1.4, fuenteEstacional: 'Marca' }))
      .toContain('un 40 % más que un mes medio (perfil de la marca)')
    expect(buildMotivo({ ...base, factorEstacional: 1.02, fuenteEstacional: 'Marca' })).not.toContain('Temporada')
    const m = buildMotivo({ ...base, patron: PATRON_LABELS.REFERENCIA, referencia: 'parecido a X al 80 %, con un peso del 50 %' })
    expect(m).toContain('Referencia: parecido a X al 80 %')
    expect(m).toContain('REVISAR')
  })
})

describe('cobertura desde hoy', () => {
  it('pesos: mes en curso prorrateado y meses ya pasados fuera', () => {
    expect(horizonWeights(2)).toEqual([[1, 1], [2, 1]])
    expect(horizonWeights(2.5)).toEqual([[1, 1], [2, 1], [3, 0.5]])
    const w = horizonWeights(2, 0, 2 / 30)
    expect(w.map(([j]) => j)).toEqual([1, 2, 3])
    expect(w[2][1]).toBeCloseTo(28 / 30)
    expect(horizonWeights(1, 1, 1).map(([j]) => j)).toEqual([2])
  })

  it('con temporada, a final de mes el pico del mes en curso casi no cuenta', () => {
    const serie = rep(PERFIL, 4).slice(0, -2).slice(-36)
    const si = seasonalProfile(serie, cfg).si
    const entero = forecastSku(serie, cfg, si).demandaH
    const prorrateado = forecastSku(serie, { ...cfg, firstFraction: 2 / 30 }, si).demandaH
    expect(prorrateado).toBeLessThan(entero)
  })
})
