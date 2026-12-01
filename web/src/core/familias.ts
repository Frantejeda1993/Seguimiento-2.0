/** Familias de marca y filtro combinado de familias y marcas. */

export const FAMILIAS = ['2 wheels', 'Sportech', 'Outdoor'] as const
export type Familia = (typeof FAMILIAS)[number]

export const isFamilia = (v: unknown): v is Familia => (FAMILIAS as readonly unknown[]).includes(v)

/** Marca que no existe: filtra todo cuando las familias elegidas no tienen ninguna marca. */
export const NINGUNA_MARCA = '\u0000ninguna'

/**
 * Marcas con las que filtrar la app (vacío = sin filtro).
 * Es la intersección de las marcas elegidas y las de las familias elegidas.
 */
export function marcasFiltro(
  marcas: readonly string[], marcasSel: readonly string[], familiasSel: readonly Familia[], familias: Record<string, Familia>,
): { marcasDeFamilia: string[]; marcasSel: string[]; filtro: string[] } {
  const fam = new Set(familiasSel)
  const marcasDeFamilia = fam.size ? marcas.filter((m) => familias[m] !== undefined && fam.has(familias[m])) : [...marcas]
  const enFamilia = new Set(marcasDeFamilia)
  const sel = marcasSel.filter((m) => enFamilia.has(m))
  const filtro = sel.length ? sel : fam.size ? (marcasDeFamilia.length ? marcasDeFamilia : [NINGUNA_MARCA]) : []
  return { marcasDeFamilia, marcasSel: sel, filtro }
}
