import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Clock3,
  DatabaseBackup,
  Plus,
  UserRoundCheck,
  UsersRound,
  WalletCards
} from 'lucide-react'
import type { AppointmentStatus, DashboardData } from '../../../shared/types'
import type { PageId } from '../components/layout/AppShell'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { StatusBadge } from '../components/ui/StatusBadge'
import { useToast } from '../components/ui/Toast'
import { errorMessage, unwrap } from '../lib/api'
import {
  formatDateTime,
  formatMoney,
  formatTime,
  statusLabels
} from '../lib/format'

const quickStatuses: AppointmentStatus[] = [
  'confirmed',
  'arrived',
  'in_progress',
  'completed',
  'missed',
  'cancelled'
]

export function DashboardPage({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  const notify = useToast()
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)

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
    let reason = ''
    if (status === 'cancelled' || status === 'missed') {
      reason = window.prompt(
        status === 'cancelled' ? 'Motif de l’annulation :' : 'Note concernant l’absence :'
      ) || ''
      if (status === 'cancelled' && !reason) return
    }
    try {
      unwrap(await window.clinic.setAppointmentStatus({ id, status, reason }))
      notify(`Rendez-vous marqué « ${statusLabels[status]} ».`)
      await load()
    } catch (error) {
      notify(errorMessage(error), 'error')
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
          <div className="metric-card__icon metric-card__icon--sand"><UsersRound size={21} /></div>
          <span>Patients actifs</span>
          <strong>{data?.counts.patients ?? '—'}</strong>
          <small>Dossiers non archivés</small>
        </article>
        <article className="metric-card">
          <div className="metric-card__icon metric-card__icon--coral"><WalletCards size={21} /></div>
          <span>Reste à encaisser</span>
          <strong className="metric-card__money">
            {data ? formatMoney(data.outstandingMinor) : '—'}
          </strong>
          <small>Solde total des patients</small>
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
                <div className="schedule-row" key={appointment.id}>
                  <div className="schedule-row__time">
                    <strong>{formatTime(appointment.startAt)}</strong>
                    <span>{appointment.durationMinutes} min</span>
                  </div>
                  <div className="schedule-row__line">
                    <i />
                  </div>
                  <div className="schedule-row__patient">
                    <strong>{appointment.patientName}</strong>
                    <span>{appointment.reason || 'Consultation'}</span>
                  </div>
                  <StatusBadge status={appointment.status} />
                  {!['completed', 'cancelled', 'missed'].includes(appointment.status) && (
                    <select
                      className="row-select"
                      value=""
                      aria-label="Changer le statut"
                      onChange={(event) => {
                        if (event.target.value) {
                          void updateStatus(
                            appointment.id,
                            event.target.value as AppointmentStatus
                          )
                        }
                      }}
                    >
                      <option value="">Action…</option>
                      {quickStatuses.map((status) => (
                        <option key={status} value={status}>{statusLabels[status]}</option>
                      ))}
                    </select>
                  )}
                </div>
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
                : 'Choisissez un dossier externe et un mot de passe de récupération.'}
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
    </div>
  )
}
