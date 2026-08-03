import canineSvg from './odontogram-assets/canine.svg'
import incisorSvg from './odontogram-assets/incisor.svg'
import molarSvg from './odontogram-assets/molar.svg'
import premolarSvg from './odontogram-assets/premolar.svg'

type ToothFamily = 'incisor' | 'canine' | 'premolar' | 'molar'

const familyAssets: Record<ToothFamily, string> = {
  incisor: incisorSvg,
  canine: canineSvg,
  premolar: premolarSvg,
  molar: molarSvg
}

function familyFor(position: number): ToothFamily {
  if (position <= 2) return 'incisor'
  if (position === 3) return 'canine'
  if (position <= 5) return 'premolar'
  return 'molar'
}

export function ToothIcon({
  code,
  selected = false,
  className = ''
}: {
  code: string
  selected?: boolean
  className?: string
}) {
  const quadrant = Number(code[0])
  const position = Number(code[1])
  const lower = quadrant >= 3
  const mirrored = quadrant === 2 || quadrant === 4
  const family = familyFor(position)

  return (
    <img
      className={`tooth-icon tooth-icon--${family} tooth-icon--p${position} ${lower ? 'is-lower' : ''} ${mirrored ? 'is-mirrored' : ''} ${selected ? 'is-selected' : ''} ${className}`}
      src={familyAssets[family]}
      alt={`Dent ${code}`}
      draggable={false}
    />
  )
}
