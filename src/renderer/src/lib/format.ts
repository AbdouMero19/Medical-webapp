import { format, parseISO } from 'date-fns'
import { fr } from 'date-fns/locale'
import type { AppointmentStatus } from '../../../shared/types'

export function formatMoney(amountMinor: number): string {
  return new Intl.NumberFormat('fr-DZ', {
    style: 'currency',
    currency: 'DZD',
    maximumFractionDigits: amountMinor % 100 ? 2 : 0
  }).format(amountMinor / 100)
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  try {
    return format(parseISO(value), 'dd MMM yyyy', { locale: fr })
  } catch {
    return value
  }
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  try {
    return format(parseISO(value), 'dd MMM yyyy · HH:mm', { locale: fr })
  } catch {
    return value
  }
}

export function formatTime(value: string): string {
  try {
    return format(parseISO(value), 'HH:mm')
  } catch {
    return value.slice(11, 16)
  }
}

export function dateInputValue(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function dateTimeInputValue(date = new Date()): string {
  return `${dateInputValue(date)}T${String(date.getHours()).padStart(2, '0')}:${String(
    Math.floor(date.getMinutes() / 5) * 5
  ).padStart(2, '0')}`
}

export const statusLabels: Record<AppointmentStatus, string> = {
  scheduled: 'Planifié',
  confirmed: 'Confirmé',
  arrived: 'Arrivé',
  in_progress: 'En consultation',
  completed: 'Terminé',
  cancelled: 'Annulé',
  missed: 'Absent'
}

export const auditLabels: Record<string, string> = {
  'auth.login': 'Connexion',
  'auth.logout': 'Déconnexion',
  'auth.lock': 'Verrouillage',
  'auth.login_failed': 'Échec de connexion',
  'cabinet.setup': 'Configuration du cabinet',
  'patient.create': 'Patient créé',
  'patient.update': 'Patient modifié',
  'patient.view': 'Dossier consulté',
  'patient.archive': 'Patient archivé',
  'patient.restore': 'Patient restauré',
  'appointment.create': 'Rendez-vous créé',
  'appointment.update': 'Rendez-vous modifié',
  'appointment.status': 'Statut du rendez-vous',
  'visit.create': 'Visite créée',
  'visit.update': 'Visite modifiée',
  'payment.create': 'Paiement encaissé',
  'payment.void': 'Paiement annulé',
  'procedure.create': 'Acte créé',
  'procedure.update': 'Acte modifié',
  'procedure.archive': 'Acte archivé',
  'procedure.restore': 'Acte restauré',
  'settings.update': 'Paramètres modifiés',
  'user.create': 'Compte créé',
  'user.enable': 'Compte activé',
  'user.disable': 'Compte désactivé',
  'backup.configure': 'Sauvegarde configurée',
  'backup.manual': 'Sauvegarde manuelle',
  'backup.automatic': 'Sauvegarde automatique',
  'backup.export': 'Export complet',
  'backup.restore': 'Sauvegarde restaurée'
}

export const auditEntityLabels: Record<string, string> = {
  clinic: 'Cabinet',
  user: 'Compte utilisateur',
  patient: 'Dossier patient',
  appointment: 'Rendez-vous',
  visit: 'Visite',
  payment: 'Paiement',
  procedure: 'Acte',
  backup: 'Sauvegarde'
}
