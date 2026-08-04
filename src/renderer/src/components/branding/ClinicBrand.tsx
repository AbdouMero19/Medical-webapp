import { FIXED_CLINIC_NAME } from '../../../../shared/branding'
import logoUrl from '../../assets/meridja-logo.png'

export function ClinicBrand({ className = '' }: { className?: string }) {
  return (
    <div className={`clinic-brand ${className}`.trim()}>
      <img src={logoUrl} alt={`${FIXED_CLINIC_NAME} logo`} />
    </div>
  )
}
