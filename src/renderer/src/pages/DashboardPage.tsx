import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CalendarCheck2,
  CheckCircle2,
  Clock3,
  DatabaseBackup,
  Plus,
  UserRoundCheck
} from 'lucide-react'
import type { Appointment, AppointmentStatus, DashboardData, SessionUser } from '../../../shared/types'
import type { PageId } from '../components/layout/AppShell'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { useToast } from '../components/ui/Toast'
import { AppointmentForm } from '../features/appointments/AppointmentForm'
import { DashboardAppointmentRow } from '../features/appointments/DashboardAppointmentRow'
import { errorMessage, unwrap } from '../lib/api'
import {
  formatDateTime,
  statusLabels
} from '../lib/format'

export function DashboardPage({
  onNavigate,
  onOpenPatient,
  user
}: {
  onNavigate: (page: PageId) => void
  onOpenPatient: (patientId: string) => void
  user: SessionUser
}) {
  const notify = useToast()
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Appointment | null>(null)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setData(unwrap(await window.clinic.dashboard()))
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    void load()
  }, [load])

  const updateStatus = async (id: string, status: AppointmentStatus) => {
    try {
      unwrap(await window.clinic.setAppointmentStatus({ id, status, reason: '' }))
      notify(`Rendez-vous marqué « ${statusLabels[status]} ».`)
      await load()
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  const openAppointmentPatient = (appointment: Appointment) => {
    if (appointment.patientId) {
      onOpenPatient(appointment.patientId)
      return
    }
    notify('Ce rendez-vous n’est pas lié à un dossier patient.')
  }

  const reschedule = async (
    appointment: Appointment,
    startAt: string,
    durationMinutes = appointment.durationMinutes
  ) => {
    if (appointment.startAt.slice(0, 16) === startAt && appointment.durationMinutes === durationMinutes) return
    try {
      unwrap(await window.clinic.saveAppointment({
        id: appointment.id,
        doctorId: appointment.doctorId,
        patientId: appointment.patientId,
        guestName: appointment.patientId ? '' : appointment.patientName,
        guestPhone: appointment.patientId ? '' : appointment.phone,
        startAt,
        durationMinutes,
        reason: appointment.reason,
        notes: appointment.notes
      }))
      notify(`Rendez-vous déplacé à ${startAt.slice(11, 16)}.`)
      await load()
    } catch (error) {
      notify(errorMessage(error), 'error')
      await load()
    }
  }

  const greeting = new Date().getHours() < 13 ? 'Bonjour' : 'Bon après-midi'

  return (
    <div className="page dashboard-page">
      <header className="page-header">
        <div>
          <span className="overline">Aujourd’hui</span>
          <h1>{greeting}, voici votre journée.</h1>
          <p>Suivez le planning et les points importants du cabinet.</p>
        </div>
        <Button icon={<Plus size={17} />} onClick={() => onNavigate('appointments')}>
          Nouveau rendez-vous
        </Button>
      </header>

      <section className="metric-grid">
        <article className="metric-card metric-card--mint">
          <div className="metric-card__icon"><CalendarCheck2 size={21} /></div>
          <span>Rendez-vous aujourd’hui</span>
          <strong>{data?.counts.today ?? '—'}</strong>
          <small><Clock3 size={14} /> Planning de la journée</small>
        </article>
        <article className="metric-card">
          <div className="metric-card__icon metric-card__icon--blue"><UserRoundCheck size={21} /></div>
          <span>Patients en attente</span>
          <strong>{data?.counts.waiting ?? '—'}</strong>
          <small>{data?.counts.completed ?? 0} rendez-vous terminé(s)</small>
        </article>
        <article className="metric-card">
          <div className="metric-card__icon metric-card__icon--sand"><BadgeCheck size={21} /></div>
          <span>Rendez-vous confirmés</span>
          <strong>{data?.counts.confirmed ?? '—'}</strong>
          <small><BadgeCheck size={14} /> Confirmés pour aujourd’hui</small>
        </article>
        <article className="metric-card">
          <div className="metric-card__icon metric-card__icon--coral"><Clock3 size={21} /></div>
          <span>Fin du dernier traitement</span>
          <strong>{data?.counts.lastAppointmentEndTime ?? '—'}</strong>
          <small>Selon le planning actuel</small>
        </article>
      </section>

      <section className="dashboard-grid">
        <article className="panel schedule-panel">
          <header className="panel__header">
            <div>
              <h2>Planning du jour</h2>
              <p>{data?.appointments.length || 0} rendez-vous planifié(s)</p>
            </div>
            <button className="text-action" onClick={() => onNavigate('appointments')}>
              Voir le calendrier <ArrowRight size={15} />
            </button>
          </header>
          <div className="schedule-list">
            {loading ? (
              <div className="loading-list">{[1, 2, 3].map((item) => <i key={item} />)}</div>
            ) : data?.appointments.length ? (
              data.appointments.map((appointment) => (
                <DashboardAppointmentRow
                  key={appointment.id}
                  appointment={appointment}
                  onOpenPatient={openAppointmentPatient}
                  onEdit={setEditing}
                  onStatusChange={(selected, status) => void updateStatus(selected.id, status)}
                  onReschedule={(selected, startAt, duration) => void reschedule(selected, startAt, duration)}
                />
              ))
            ) : (
              <EmptyState
                icon={<CalendarCheck2 size={24} />}
                title="Journée libre"
                description="Aucun rendez-vous n’est prévu aujourd’hui."
                action={
                  <Button size="sm" onClick={() => onNavigate('appointments')}>
                    Planifier un rendez-vous
                  </Button>
                }
              />
            )}
          </div>
        </article>

        <aside className="dashboard-aside">
          <article className={`backup-card ${data?.backup.configured ? 'backup-card--ok' : ''}`}>
            <div className="backup-card__top">
              <span className="backup-card__icon">
                {data?.backup.configured
                  ? <CheckCircle2 size={21} />
                  : <AlertTriangle size={21} />}
              </span>
              <span className="eyebrow">Protection des données</span>
            </div>
            <h3>{data?.backup.configured ? 'Sauvegarde configurée' : 'Sauvegarde à configurer'}</h3>
            <p>
              {data?.backup.configured
                ? data.backup.lastSuccessAt
                  ? `Dernière copie vérifiée le ${formatDateTime(data.backup.lastSuccessAt)}.`
                  : 'La destination est prête. La première copie sera créée automatiquement.'
                : 'Choisissez un dossier externe et confirmez votre mot de passe de connexion.'}
            </p>
            <button onClick={() => onNavigate('settings')}>
              <DatabaseBackup size={16} />
              {data?.backup.configured ? 'Gérer les sauvegardes' : 'Configurer maintenant'}
            </button>
          </article>

          <article className="mini-panel">
            <span className="eyebrow">Résumé du jour</span>
            <div className="mini-stat">
              <span><CheckCircle2 size={16} /> Rendez-vous terminés</span>
              <strong>{data?.counts.completed || 0}</strong>
            </div>
            <div className="mini-stat">
              <span><AlertTriangle size={16} /> Patients absents</span>
              <strong>{data?.counts.missed || 0}</strong>
            </div>
          </article>
        </aside>
      </section>
      <AppointmentForm
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        onSaved={load}
        appointment={editing}
        initialDate={data?.todayLabel}
        initialDoctorId={editing?.doctorId}
        user={user}
      />
    </div>
  )
}
