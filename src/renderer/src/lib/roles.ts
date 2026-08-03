import type { Role } from '../../../shared/types'

export function isDoctorRole(role: Role): boolean {
  return role === 'chief_doctor' || role === 'doctor'
}

export function roleLabel(role: Role): string {
  if (role === 'chief_doctor') return 'Chef docteur'
  if (role === 'doctor') return 'Docteur'
  return 'Assistant(e)'
}
