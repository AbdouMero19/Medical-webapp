import { format, parseISO } from 'date-fns'
import { enUS, fr } from 'date-fns/locale'
import type {
  AppointmentStatus,
  TreatmentStatus,
  TreatmentToothStatus
} from '../../../shared/types'
import { storedLanguage } from '../i18n/LanguageProvider'

export function getDateLocale() {
  return storedLanguage() === 'en' ? enUS : fr
}

export function formatMoney(amountMinor: number): string {
  return new Intl.NumberFormat(storedLanguage() === 'en' ? 'en-DZ' : 'fr-DZ', {
    style: 'currency',
    currency: 'DZD',
    maximumFractionDigits: amountMinor % 100 ? 2 : 0
  }).format(amountMinor / 100)
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  try {
    return format(parseISO(value), 'dd MMM yyyy', { locale: getDateLocale() })
  } catch {
    return value
  }
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  try {
    return format(parseISO(value), 'dd MMM yyyy · HH:mm', { locale: getDateLocale() })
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
    Math.floor(date.getMinutes() / 15) * 15
  ).padStart(2, '0')}`
}

export const statusLabels: Record<AppointmentStatus, string> = {
  scheduled: 'En attente',
  confirmed: 'Confirmé',
  completed: 'Terminé',
  cancelled: 'Annulé',
  missed: 'Absent'
}

export const treatmentStatusLabels: Record<TreatmentStatus, string> = {
  planned: 'Planifié',
  in_progress: 'En cours',
  paused: 'En pause',
  monitoring: 'Sous surveillance',
  completed: 'Terminé',
  cancelled: 'Annulé'
}

export const treatmentToothStatusLabels: Record<TreatmentToothStatus, string> = {
  planned: 'À faire',
  in_progress: 'En cours',
  completed: 'Terminée'
}

export const auditLabels: Record<string, string> = {
  'auth.login': 'Connexion',
  'auth.logout': 'Déconnexion',
  'auth.lock': 'Verrouillage',
  'auth.login_failed': 'Échec de connexion',
  'appointment.create': 'Rendez-vous créé',
  'appointment.update': 'Rendez-vous modifié',
  'appointment.reorder': 'Ordre des rendez-vous modifié',
  'appointment.status': 'Statut du rendez-vous',
  'treatment.create': 'Traitement créé',
  'treatment.update': 'Traitement modifié',
  'treatment.delete': 'Traitement supprimé',
  'treatment.progress': 'Avancement ajouté',
  'treatment.complete': 'Traitement terminé',
  'payment.create': 'Paiement encaissé',
  'payment.void': 'Paiement annulé'
}

export const auditEntityLabels: Record<string, string> = {
  clinic: 'Cabinet',
  user: 'Compte utilisateur',
  patient: 'Dossier patient',
  appointment: 'Rendez-vous',
  treatment: 'Traitement',
  payment: 'Paiement',
  procedure: 'Acte',
  backup: 'Sauvegarde'
}
