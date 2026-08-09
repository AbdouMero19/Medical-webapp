import type { Treatment } from '../../../shared/types'

export function treatmentDisplayLabel(
  treatment: Pick<Treatment, 'title' | 'scope' | 'teeth'>
): string {
  if (treatment.scope === 'all') return `${treatment.title} · Toutes les dents`
  const toothCode = treatment.teeth[0]?.toothCode
  return toothCode ? `${treatment.title} · Dent ${toothCode}` : treatment.title
}

export function treatmentReferenceLabel(
  title: string | null | undefined,
  toothCode: string | null | undefined
): string {
  const name = title || 'Traitement'
  return toothCode ? `${name} · Dent ${toothCode}` : `${name} · Toutes les dents`
}
