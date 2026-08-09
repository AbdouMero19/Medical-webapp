import { useMemo } from 'react'
import type {
  OdontogramEffect,
  OdontogramEffectState,
  TreatmentToothStatus
} from '../../../../shared/types'
import canineSvg from './odontogram-assets/canine.svg'
import canineRaw from './odontogram-assets/canine.svg?raw'
import incisorSvg from './odontogram-assets/incisor.svg'
import incisorRaw from './odontogram-assets/incisor.svg?raw'
import molarSvg from './odontogram-assets/molar.svg'
import molarRaw from './odontogram-assets/molar.svg?raw'
import premolarSvg from './odontogram-assets/premolar.svg'
import premolarRaw from './odontogram-assets/premolar.svg?raw'
import { odontogramEffectLabels } from './odontogramEffects'

type ToothFamily = 'incisor' | 'canine' | 'premolar' | 'molar'

const familyAssets: Record<ToothFamily, string> = {
  incisor: incisorSvg,
  canine: canineSvg,
  premolar: premolarSvg,
  molar: molarSvg
}

const familyRawAssets: Record<ToothFamily, string> = {
  incisor: incisorRaw,
  canine: canineRaw,
  premolar: premolarRaw,
  molar: molarRaw
}

const statusWeight: Record<TreatmentToothStatus, number> = {
  planned: 1,
  in_progress: 2,
  completed: 3
}

const generatedAssets = new Map<string, string>()

function familyFor(position: number): ToothFamily {
  if (position <= 2) return 'incisor'
  if (position === 3) return 'canine'
  if (position <= 5) return 'premolar'
  return 'molar'
}

function setElementDisplay(svg: string, id: string, visible: boolean): string {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = new RegExp(`(<[^>]+\\bid="${escapedId}"[^>]*)(>)`)
  return svg.replace(pattern, (match, opening: string, closing: string) => {
    if (/\sstyle="[^"]*"/.test(opening)) {
      return `${opening.replace(/\sstyle="([^"]*)"/, (_styleMatch, style: string) => {
        const cleaned = style.replace(/display\s*:\s*none\s*;?/gi, '').trim()
        const nextStyle = visible ? cleaned : `display: none; ${cleaned}`.trim()
        return ` style="${nextStyle}"`
      })}${closing}`
    }
    return `${opening} style="display: ${visible ? 'inline' : 'none'};"${closing}`
  })
}

function setElementStyles(svg: string, id: string, styles: Record<string, string>): string {
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = new RegExp(`(<[^>]+\\bid="${escapedId}"[^>]*)(>)`)
  return svg.replace(pattern, (_match, opening: string, closing: string) => {
    const applyStyles = (current: string) => Object.entries(styles).reduce((next, [property, value]) => {
      const propertyPattern = new RegExp(`${property}\\s*:\\s*[^;]+;?`, 'gi')
      return `${next.replace(propertyPattern, '').trim()} ${property}: ${value};`.trim()
    }, current)
    if (/\sstyle="[^"]*"/.test(opening)) {
      return `${opening.replace(/\sstyle="([^"]*)"/, (_styleMatch, current: string) => ` style="${applyStyles(current)}"`)}${closing}`
    }
    return `${opening} style="${applyStyles('')}"${closing}`
  })
}

function strongestEffects(effects: OdontogramEffectState[]) {
  const strongest = new Map<OdontogramEffect, TreatmentToothStatus>()
  for (const item of effects) {
    if (item.effect === 'none') continue
    const current = strongest.get(item.effect)
    if (!current || statusWeight[item.status] > statusWeight[current]) {
      strongest.set(item.effect, item.status)
    }
  }
  return strongest
}

function addSealant(svg: string, status: TreatmentToothStatus): string {
  const viewBox = svg.match(/viewBox="([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)"/)
  if (!viewBox) return svg
  const width = Number(viewBox[3])
  const height = Number(viewBox[4])
  const dash = status === 'completed' ? '' : ' stroke-dasharray="1.6 1.2"'
  const opacity = status === 'planned' ? '0.68' : '0.94'
  const path = `<path d="M ${width * 0.28} ${height * 0.84} Q ${width * 0.5} ${height * 0.77} ${width * 0.72} ${height * 0.84}" fill="none" stroke="#2879bd" stroke-width="1.8" stroke-linecap="round" opacity="${opacity}"${dash} />`
  return svg.replace('</svg>', `${path}</svg>`)
}

function graphicAsset(family: ToothFamily, effects: OdontogramEffectState[]): string {
  const strongest = strongestEffects(effects)
  if (!strongest.size) return familyAssets[family]

  const cacheKey = `${family}:${[...strongest.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([effect, status]) => `${effect}-${status}`)
    .join('|')}`
  const cached = generatedAssets.get(cacheKey)
  if (cached) return cached

  let svg = familyRawAssets[family]
  const implantStatus = strongest.get('implant')
  const extractionStatus = strongest.get('extraction')
  const rootCanalStatus = strongest.get('root_canal')
  const postStatus = strongest.get('post_core')
  const crownStatus = strongest.get('crown')
  const veneerStatus = strongest.get('veneer')
  const compositeStatus = strongest.get('composite_filling')
  const amalgamStatus = strongest.get('amalgam_filling')
  const inlayStatus = strongest.get('inlay_onlay')
  const orthodonticStatus = strongest.get('orthodontic')
  const bridgeStatus = strongest.get('bridge')
  const temporaryCrownStatus = strongest.get('temporary_crown')

  if (implantStatus) {
    svg = setElementDisplay(svg, 'tooth', false)
    svg = setElementDisplay(svg, 'implant', true)
    svg = setElementDisplay(svg, 'implant-locator-screw', false)
    svg = setElementDisplay(svg, 'implant-connector', false)
    svg = setElementDisplay(svg, 'implant-bar', false)
    svg = setElementDisplay(svg, 'implant-healing-abutment', !crownStatus)
  } else if (extractionStatus) {
    svg = setElementDisplay(svg, 'extraction-plan', true)
  }

  if (!implantStatus && (rootCanalStatus || postStatus)) {
    svg = setElementDisplay(svg, 'tooth-healthy-pulp', false)
  }
  if (!implantStatus && rootCanalStatus) {
    svg = setElementDisplay(
      svg,
      rootCanalStatus === 'completed' ? 'endo-filling' : 'endo-filling-incomplete',
      true
    )
  }
  if (!implantStatus && postStatus) {
    svg = setElementDisplay(svg, 'endo-metal-pin', true)
    svg = setElementStyles(svg, 'endo-metal-pin', {
      fill: '#aab5bd',
      stroke: '#42525d',
      'stroke-width': '.45px'
    })
  }

  if (crownStatus || bridgeStatus) {
    svg = setElementDisplay(
      svg,
      (crownStatus || bridgeStatus) === 'completed' ? 'zircon-crown' : 'crown-needed',
      true
    )
    if (bridgeStatus) svg = setElementDisplay(svg, 'zircon-bridge-connector', true)
  } else if (temporaryCrownStatus) {
    svg = setElementDisplay(svg, 'temporary-crown', true)
  } else if (veneerStatus && !implantStatus) {
    svg = setElementDisplay(svg, 'zircon-veneer', true)
    svg = setElementStyles(svg, 'zircon-veneer', {
      fill: '#d9f2fb',
      stroke: '#277da4',
      opacity: '.88',
      'stroke-width': '.65px'
    })
  }

  if (!implantStatus && !crownStatus && !bridgeStatus && !temporaryCrownStatus) {
    if (inlayStatus) svg = setElementDisplay(svg, 'zircon-inlay', true)
    if (compositeStatus) svg = setElementDisplay(svg, 'filling-composite-occlusal', true)
    if (amalgamStatus) svg = setElementDisplay(svg, 'filling-amalgam-occlusal', true)
  }

  if (orthodonticStatus && !implantStatus) {
    svg = setElementDisplay(svg, 'ortho-bracket', true)
  }

  const sealantStatus = strongest.get('sealant')
  if (sealantStatus && !implantStatus) {
    svg = family === 'molar' || family === 'premolar'
      ? setElementDisplay(svg, 'fissure-sealing', true)
      : addSealant(svg, sealantStatus)
  }

  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  generatedAssets.set(cacheKey, dataUrl)
  return dataUrl
}

export function ToothIcon({
  code,
  selected = false,
  className = '',
  effects = []
}: {
  code: string
  selected?: boolean
  className?: string
  effects?: OdontogramEffectState[]
}) {
  const quadrant = Number(code[0])
  const position = Number(code[1])
  const lower = quadrant >= 3
  const mirrored = quadrant === 2 || quadrant === 4
  const family = familyFor(position)
  const source = useMemo(() => graphicAsset(family, effects), [effects, family])
  const effectNames = [...new Set(effects
    .filter((effect) => effect.effect !== 'none')
    .map((effect) => odontogramEffectLabels[effect.effect]))]

  return (
    <img
      className={`tooth-icon tooth-icon--${family} tooth-icon--p${position} ${lower ? 'is-lower' : ''} ${mirrored ? 'is-mirrored' : ''} ${selected ? 'is-selected' : ''} ${effects.length ? 'has-odontogram-effect' : ''} ${className}`}
      src={source}
      alt={`Dent ${code}${effectNames.length ? ` — ${effectNames.join(', ')}` : ''}`}
      draggable={false}
    />
  )
}
