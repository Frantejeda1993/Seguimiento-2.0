import { describe, expect, it } from 'vitest'
import { marcasFiltro, NINGUNA_MARCA, type Familia } from './familias'

const marcas = ['A', 'B', 'C', 'D']
const familias: Record<string, Familia> = { A: 'Outdoor', B: 'Sportech', C: 'Outdoor' }

describe('marcasFiltro', () => {
  it('sin filtros no filtra', () => {
    expect(marcasFiltro(marcas, [], [], familias).filtro).toEqual([])
  })
  it('una familia filtra por sus marcas', () => {
    expect(marcasFiltro(marcas, [], ['Outdoor'], familias).filtro).toEqual(['A', 'C'])
    expect(marcasFiltro(marcas, [], ['Outdoor', 'Sportech'], familias).filtro).toEqual(['A', 'B', 'C'])
  })
  it('familia y marcas: la intersección', () => {
    const r = marcasFiltro(marcas, ['A', 'B'], ['Outdoor'], familias)
    expect(r.filtro).toEqual(['A'])
    expect(r.marcasSel).toEqual(['A'])
  })
  it('marcas elegidas fuera de la familia se ignoran', () => {
    expect(marcasFiltro(marcas, ['B'], ['Outdoor'], familias).filtro).toEqual(['A', 'C'])
  })
  it('familia sin marcas asignadas: no muestra nada', () => {
    expect(marcasFiltro(marcas, [], ['2 wheels'], familias).filtro).toEqual([NINGUNA_MARCA])
  })
  it('solo marcas: las que existen', () => {
    expect(marcasFiltro(marcas, ['D', 'Z'], [], familias).filtro).toEqual(['D'])
  })
})
