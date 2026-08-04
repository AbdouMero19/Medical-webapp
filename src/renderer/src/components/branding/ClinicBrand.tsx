import { Stethoscope } from 'lucide-react'
import type { ClinicSettings } from '../../../../shared/types'

export function ClinicBrand({
  clinic,
  className = '',
  showName = true
}: {
  clinic?: Pick<ClinicSettings, 'clinicName' | 'logoDataUrl'> | null
  className?: string
  showName?: boolean
}) {
  if (clinic?.logoDataUrl) {
    return (
      <div className={`clinic-brand clinic-brand--custom ${showName ? '' : 'clinic-brand--logo-only'} ${className}`.trim()}>
        <img src={clinic.logoDataUrl} alt={`Logo ${clinic.clinicName}`} />
        {showName && <strong>{clinic.clinicName}</strong>}
      </div>
    )
  }

  return (
    <div className={`clinic-brand clinic-brand--default ${className}`.trim()}>
      <span className="clinic-brand__mark"><Stethoscope size={22} /></span>
      <span className="clinic-brand__name"><strong>Dentia</strong><small>Cabinet</small></span>
    </div>
  )
}
