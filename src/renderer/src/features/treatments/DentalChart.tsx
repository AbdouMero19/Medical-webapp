import { Check } from 'lucide-react'
import { PERMANENT_TOOTH_CODES } from './constants'
import { ToothIcon } from './ToothIcon'

export function DentalChart({
  selectedCodes,
  onToggle
}: {
  selectedCodes: Set<string>
  onToggle: (code: string) => void
}) {
  const upper = PERMANENT_TOOTH_CODES.slice(0, 16)
  const lower = PERMANENT_TOOTH_CODES.slice(16)

  return (
    <div className="dental-chart">
      <Arch label="Arcade supérieure" codes={upper} selectedCodes={selectedCodes} onToggle={onToggle} />
      <div className="dental-chart__midline"><span>Droite</span><i /><span>Gauche</span></div>
      <Arch label="Arcade inférieure" codes={lower} selectedCodes={selectedCodes} onToggle={onToggle} />
    </div>
  )
}

function Arch({
  label,
  codes,
  selectedCodes,
  onToggle
}: {
  label: string
  codes: string[]
  selectedCodes: Set<string>
  onToggle: (code: string) => void
}) {
  return (
    <section className="dental-arch" aria-label={label}>
      <span className="dental-arch__label">{label}</span>
      <div className="dental-arch__teeth">
        {codes.map((code) => {
          const selected = selectedCodes.has(code)
          return (
            <button
              type="button"
              key={code}
              className={`dental-tooth ${selected ? 'is-selected' : ''}`}
              onClick={() => onToggle(code)}
              aria-pressed={selected}
              aria-label={`Dent ${code}${selected ? ', sélectionnée' : ''}`}
            >
              <ToothIcon code={code} selected={selected} />
              <span>{code}</span>
              {selected && <i><Check size={10} /></i>}
            </button>
          )
        })}
      </div>
    </section>
  )
}
