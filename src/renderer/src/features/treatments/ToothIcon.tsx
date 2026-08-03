type ToothFamily = 'incisor' | 'canine' | 'premolar' | 'molar'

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
  const left = quadrant === 2 || quadrant === 3
  const family = familyFor(position)

  return (
    <svg
      className={`tooth-icon tooth-icon--${family} tooth-icon--p${position} ${selected ? 'is-selected' : ''} ${className}`}
      viewBox="0 0 64 96"
      role="img"
      aria-label={`Dent ${code}`}
    >
      <g transform={lower ? 'translate(0 96) scale(1 -1)' : undefined}>
        <g transform={left ? 'translate(64 0) scale(-1 1)' : undefined}>
          {family === 'molar' && (lower
            ? <LowerMolar position={position} />
            : <UpperMolar position={position} />)}
          {family === 'premolar' && (lower
            ? <LowerPremolar position={position} />
            : <UpperPremolar position={position} />)}
          {family === 'canine' && <Canine lower={lower} />}
          {family === 'incisor' && <Incisor position={position} lower={lower} />}
        </g>
      </g>
    </svg>
  )
}

function UpperMolar({ position }: { position: number }) {
  const third = position === 8
  const first = position === 6
  return (
    <g transform={third ? 'translate(4 5) rotate(-2 30 52) scale(.9 .92)' : undefined}>
      <path className="tooth-icon__root" d="M10 59 C12 49 11 40 8 31 C6 23 7 14 11 7 C14 20 19 36 23 55 L23 61 Z" />
      <path className="tooth-icon__root" d={first
        ? 'M22 59 C24 44 26 23 31 3 C35 21 37 43 39 60 Z'
        : 'M22 59 C24 44 27 25 31 7 C35 24 37 44 39 60 Z'} />
      <path className="tooth-icon__root" d="M38 59 C42 44 47 28 53 13 C55 27 53 43 53 60 Z" />
      <path className="tooth-icon__crown" d="M7 57 C8 51 13 49 18 51 C23 53 26 49 31 50 C36 50 39 53 44 51 C50 49 56 53 56 59 L54 78 C53 87 46 91 33 91 C20 91 11 88 10 79 Z" />
      <path className="tooth-icon__detail" d="M12 61 C18 65 24 62 31 64 C38 62 45 65 52 61 M18 66 C20 73 20 82 18 86 M31 65 C29 73 30 82 31 88 M44 66 C42 74 43 82 45 86" />
      <path className="tooth-icon__pulp" d="M18 58 C17 46 13 27 11 15 M31 58 C31 40 31 23 31 10 M45 58 C47 43 51 29 52 19 M18 58 C24 55 38 55 45 58" />
    </g>
  )
}

function LowerMolar({ position }: { position: number }) {
  const third = position === 8
  return (
    <g transform={third ? 'translate(4 5) rotate(-3 30 53) scale(.91 .93)' : undefined}>
      <path className="tooth-icon__root" d="M11 59 C13 47 10 32 11 18 C12 12 14 8 17 5 C18 21 23 41 27 59 Z" />
      <path className="tooth-icon__root" d="M35 59 C39 42 44 23 50 8 C52 24 50 43 51 60 Z" />
      <path className="tooth-icon__crown" d="M7 57 C8 51 13 49 18 51 C23 53 27 49 32 50 C37 49 42 53 47 51 C52 50 57 53 57 59 L55 78 C54 87 47 91 33 91 C19 91 10 88 9 79 Z" />
      <path className="tooth-icon__detail" d="M12 61 C19 65 25 62 32 64 C39 62 46 65 53 61 M19 66 C21 73 21 82 19 87 M32 65 C30 73 31 82 32 88 M46 66 C44 74 45 82 47 86" />
      <path className="tooth-icon__pulp" d="M22 58 C20 44 17 27 17 13 M42 58 C45 42 48 27 49 15 M22 58 C28 55 36 55 42 58" />
    </g>
  )
}

function UpperPremolar({ position }: { position: number }) {
  const first = position === 4
  return (
    <>
      {first ? (
        <>
          <path className="tooth-icon__root" d="M19 61 C20 46 18 27 23 8 C27 25 29 44 29 61 Z" />
          <path className="tooth-icon__root" d="M30 61 C33 44 38 26 43 11 C44 28 41 46 42 62 Z" />
          <path className="tooth-icon__pulp" d="M26 60 C25 43 24 26 24 15 M36 60 C38 42 41 28 42 18" />
        </>
      ) : (
        <>
          <path className="tooth-icon__root" d="M22 61 C24 44 24 25 31 6 C35 25 38 44 39 62 Z" />
          <path className="tooth-icon__pulp" d="M31 60 C31 42 31 25 31 13" />
        </>
      )}
      <path className="tooth-icon__crown" d="M16 58 C17 52 22 50 27 52 C30 53 32 49 35 51 C41 51 46 54 46 60 L44 79 C43 87 38 91 31 91 C23 91 18 87 17 79 Z" />
      <path className="tooth-icon__detail" d="M20 62 C25 65 37 65 42 62 M31 65 C29 73 30 82 31 87" />
      <path className="tooth-icon__pulp" d="M27 60 C30 57 34 57 37 60" />
    </>
  )
}

function LowerPremolar({ position }: { position: number }) {
  const second = position === 5
  return (
    <g transform={second ? 'translate(-1 0) scale(1.04 1)' : undefined}>
      <path className="tooth-icon__root" d="M22 62 C24 46 24 26 31 6 C35 25 38 45 39 63 Z" />
      <path className="tooth-icon__crown" d="M16 59 C17 53 22 50 27 53 C30 54 33 50 36 52 C42 52 46 55 46 61 L44 79 C43 87 38 91 31 91 C23 91 18 87 17 79 Z" />
      <path className="tooth-icon__detail" d="M20 63 C26 66 37 66 42 63 M31 66 L31 87" />
      <path className="tooth-icon__pulp" d="M31 61 C31 43 31 26 31 13" />
    </g>
  )
}

function Canine({ lower }: { lower: boolean }) {
  return (
    <>
      <path className="tooth-icon__root" d={lower
        ? 'M22 62 C24 44 23 22 32 2 C36 22 39 45 39 63 Z'
        : 'M21 62 C23 44 22 22 32 2 C37 22 40 45 40 63 Z'} />
      <path className="tooth-icon__crown" d="M18 60 C20 54 26 52 32 47 C38 52 44 54 45 61 L43 79 C42 88 38 92 32 92 C24 92 20 88 19 79 Z" />
      <path className="tooth-icon__detail" d="M22 64 C27 67 37 67 42 64 M32 66 C29 73 30 83 32 88" />
      <path className="tooth-icon__pulp" d="M32 61 C31 44 32 24 32 10" />
    </>
  )
}

function Incisor({ position, lower }: { position: number; lower: boolean }) {
  const lateral = position === 2
  const narrow = lower ? 4 : lateral ? 2 : 0
  const rootTop = lower ? 5 : lateral ? 7 : 5
  return (
    <>
      <path className="tooth-icon__root" d={`M${21 + narrow} 62 C${23 + narrow} 44 ${24 + narrow / 2} 25 32 ${rootTop} C${37 - narrow / 2} 25 ${40 - narrow} 45 ${41 - narrow} 63 Z`} />
      <path className="tooth-icon__crown" d={`M${16 + narrow} 60 C${18 + narrow} 54 ${23 + narrow} 52 32 52 C${41 - narrow} 52 ${46 - narrow} 54 ${48 - narrow} 60 L${46 - narrow} 81 C${45 - narrow} 88 ${40 - narrow} 91 32 91 C${24 + narrow} 91 ${19 + narrow} 88 ${18 + narrow} 81 Z`} />
      <path className="tooth-icon__detail" d={`M${21 + narrow} 64 C${26 + narrow / 2} 67 ${38 - narrow / 2} 67 ${43 - narrow} 64 M32 67 L32 87`} />
      <path className="tooth-icon__pulp" d={`M32 62 C32 44 32 26 32 ${rootTop + 7}`} />
    </>
  )
}
