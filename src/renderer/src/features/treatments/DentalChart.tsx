import { Check } from 'lucide-react'
import type { OdontogramEffectState } from '../../../../shared/types'
import { PERMANENT_TOOTH_CODES } from './constants'
import { ToothIcon } from './ToothIcon'

export function DentalChart({
  selectedCodes,
  onToggle,
  focusedCode = null,
  effectsByCode = new Map()
}: {
  selectedCodes: Set<string>
  onToggle: (code: string) => void
  focusedCode?: string | null
  effectsByCode?: Map<string, OdontogramEffectState[]>
}) {
  const upper = PERMANENT_TOOTH_CODES.slice(0, 16)
  const lower = PERMANENT_TOOTH_CODES.slice(16)

  return (
    <div className="dental-chart">
      <Arch label="Arcade supérieure" codes={upper} selectedCodes={selectedCodes} focusedCode={focusedCode} effectsByCode={effectsByCode} onToggle={onToggle} />
      <div className="dental-chart__midline"><span>Droite</span><i /><span>Gauche</span></div>
      <Arch label="Arcade inférieure" codes={lower} selectedCodes={selectedCodes} focusedCode={focusedCode} effectsByCode={effectsByCode} onToggle={onToggle} />
    </div>
  )
}

function Arch({
  label,
  codes,
  selectedCodes,
  focusedCode,
  effectsByCode,
  onToggle
}: {
  label: string
  codes: string[]
  selectedCodes: Set<string>
  focusedCode: string | null
  effectsByCode: Map<string, OdontogramEffectState[]>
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
              className={`dental-tooth ${selected ? 'is-selected' : ''} ${focusedCode === code ? 'is-focused' : ''}`}
              onClick={() => onToggle(code)}
              aria-pressed={selected}
              aria-label={`Dent ${code}${selected ? ', sélectionnée' : ''}`}
            >
              <ToothIcon code={code} selected={selected} effects={effectsByCode.get(code) || []} />
              <span>{code}</span>
              {selected && <i><Check size={10} /></i>}
            </button>
          )
        })}
      </div>
    </section>
  )
}
