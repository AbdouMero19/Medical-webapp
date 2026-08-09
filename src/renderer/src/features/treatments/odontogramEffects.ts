import type { OdontogramEffect } from '../../../../shared/types'

export const odontogramEffectOptions: Array<{
  value: OdontogramEffect
  label: string
  description: string
}> = [
  { value: 'none', label: 'Aucun changement visuel', description: 'La dent conserve son apparence normale.' },
  { value: 'root_canal', label: 'Traitement canalaire', description: 'Canaux nettoyés et obturés.' },
  { value: 'extraction', label: 'Extraction', description: 'Croix si prévue, dent absente une fois terminée.' },
  { value: 'implant', label: 'Implant', description: 'Racine remplacée par une vis et un pilier.' },
  { value: 'crown', label: 'Couronne', description: 'Coiffe la partie visible de la dent.' },
  { value: 'post_core', label: 'Tenon et faux-moignon', description: 'Ajoute un tenon dans le canal et un faux-moignon.' },
  { value: 'veneer', label: 'Facette', description: 'Recouvre la face visible de la couronne.' },
  { value: 'sealant', label: 'Scellement de sillons', description: 'Marque les sillons occlusaux scellés.' },
  { value: 'composite_filling', label: 'Obturation composite', description: 'Affiche une restauration composite sur la surface occlusale.' },
  { value: 'amalgam_filling', label: 'Obturation amalgame', description: 'Affiche une restauration métallique sur la surface occlusale.' },
  { value: 'inlay_onlay', label: 'Inlay / Onlay', description: 'Affiche une restauration partielle en céramique.' },
  { value: 'orthodontic', label: 'Appareil orthodontique', description: 'Ajoute une bague orthodontique sur la dent.' },
  { value: 'bridge', label: 'Bridge', description: 'Affiche une couronne avec son connecteur de bridge.' },
  { value: 'temporary_crown', label: 'Couronne provisoire', description: 'Affiche une couronne temporaire distincte.' }
]

export const odontogramEffectLabels = Object.fromEntries(
  odontogramEffectOptions.map((option) => [option.value, option.label])
) as Record<OdontogramEffect, string>
