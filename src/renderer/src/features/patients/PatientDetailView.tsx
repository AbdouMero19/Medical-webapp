import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Edit3,
  FileClock,
  MapPin,
  Phone,
  Pill,
  Plus,
  Stethoscope,
  Trash2,
  UserRound,
  WalletCards
} from 'lucide-react'
import type {
  PatientDetail,
  Role,
  Visit
} from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import {
  formatDate,
  formatDateTime,
  formatMoney
} from '../../lib/format'
import { VisitForm } from '../visits/VisitForm'
import { PatientForm } from './PatientForm'
import { PaymentForm } from './PaymentForm'

type DetailTab = 'overview' | 'visits' | 'payments' | 'appointments'

export function PatientDetailView({
  patientId,
  role,
  onBack,
  onArchived
}: {
  patientId: string
  role: Role
  onBack: () => void
  onArchived: () => void
}) {
  const notify = useToast()
  const [patient, setPatient] = useState<PatientDetail | null>(null)
  const [tab, setTab] = useState<DetailTab>('overview')
  const [editOpen, setEditOpen] = useState(false)
  const [visitOpen, setVisitOpen] = useState(false)
  const [editingVisit, setEditingVisit] = useState<Visit | null>(null)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setPatient(unwrap(await window.clinic.getPatient(patientId)))
    } catch (error) {
      notify(errorMessage(error), 'error')
      onBack()
    } finally {
      setLoading(false)
    }
  }, [patientId, notify, onBack])

  useEffect(() => {
    void load()
  }, [load])

  const archive = async () => {
    if (!patient) return
    const reason = window.prompt('Motif de l’archivage du dossier :') || ''
    if (!reason) return
    try {
      unwrap(await window.clinic.archivePatient({ id: patient.id, reason }))
      notify('Dossier déplacé vers les archives.')
      onArchived()
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  const voidPayment = async (id: string) => {
    const reason = window.prompt('Motif de l’annulation de ce paiement :') || ''
    if (!reason) return
    try {
      unwrap(await window.clinic.voidPayment({ id, reason }))
      notify('Paiement annulé. La trace reste visible.')
      await load()
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  if (loading || !patient) {
    return <div className="detail-loader"><i /><i /><i /></div>
  }

  const displayName = `${patient.firstName} ${patient.lastName}`
  const activeCharges = patient.charges.filter((charge) => !charge.voidedAt)
  const activePayments = patient.payments.filter((payment) => !payment.voidedAt)
  const tabItems: Array<[DetailTab, string]> = [
    ['overview', 'Aperçu'],
    ...(role === 'doctor' ? [['visits', `Visites (${patient.visits.length})`] as [DetailTab, string]] : []),
    ['payments', 'Paiements'],
    ['appointments', 'Rendez-vous']
  ]

  return (
    <div className="page patient-detail">
      <button className="back-button" onClick={onBack}>
        <ArrowLeft size={17} /> Retour aux patients
      </button>
      <header className="patient-hero">
        <div className="patient-hero__identity">
          <span className="patient-avatar">
            {patient.firstName[0]}{patient.lastName[0]}
          </span>
          <div>
            <span className="patient-number">{patient.patientNumber}</span>
            <h1>{displayName}</h1>
            <p>
              {patient.phone && <span><Phone size={14} /> {patient.phone}</span>}
              {patient.address && <span><MapPin size={14} /> {patient.address}</span>}
            </p>
          </div>
        </div>
        <div className="patient-hero__actions">
          <Button variant="secondary" icon={<Edit3 size={16} />} onClick={() => setEditOpen(true)}>
            Modifier
          </Button>
          <Button icon={<WalletCards size={16} />} onClick={() => setPaymentOpen(true)}>
            Encaisser
          </Button>
          {role === 'doctor' && (
            <Button
              icon={<Plus size={16} />}
              onClick={() => {
                setEditingVisit(null)
                setVisitOpen(true)
              }}
            >
              Nouvelle visite
            </Button>
          )}
        </div>
      </header>

      {patient.hasMedicalAlert && role === 'doctor' && (
        <div className="medical-alert">
          <AlertCircle size={19} />
          <div>
            <strong>Alerte médicale</strong>
            <span>
              {[patient.allergies, patient.chronicConditions, patient.medications]
                .filter(Boolean).join(' · ')}
            </span>
          </div>
        </div>
      )}

      <nav className="detail-tabs">
        {tabItems.map(([id, label]) => (
          <button
            key={id}
            className={tab === id ? 'active' : ''}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === 'overview' && (
        <section className="detail-grid">
          <div className="detail-main">
            <article className="panel info-panel">
              <header className="panel__header">
                <div><h2>Informations patient</h2><p>Données administratives et de contact</p></div>
              </header>
              <div className="info-grid">
                <Info label="Date de naissance" value={formatDate(patient.dateOfBirth)} />
                <Info
                  label="Sexe"
                  value={patient.gender === 'female'
                    ? 'Femme'
                    : patient.gender === 'male' ? 'Homme' : '—'}
                />
                <Info label="Profession" value={patient.occupation || '—'} />
                <Info label="Contact d’urgence" value={patient.emergencyContact || '—'} />
                <Info label="E-mail" value={patient.email || '—'} />
                <Info label="Adresse" value={patient.address || '—'} />
              </div>
            </article>

            {role === 'doctor' && (
              <article className="panel clinical-panel">
                <header className="panel__header">
                  <div><h2>Antécédents médicaux</h2><p>Informations utiles avant toute intervention</p></div>
                  <Stethoscope size={20} />
                </header>
                <div className="clinical-grid">
                  <ClinicalItem
                    icon={<AlertCircle />}
                    label="Allergies"
                    value={patient.allergies}
                    empty="Aucune allergie connue"
                  />
                  <ClinicalItem
                    icon={<Activity />}
                    label="Maladies chroniques"
                    value={patient.chronicConditions}
                    empty="Aucune condition renseignée"
                  />
                  <ClinicalItem
                    icon={<Pill />}
                    label="Médicaments"
                    value={patient.medications}
                    empty="Aucun traitement renseigné"
                  />
                  <ClinicalItem
                    icon={<FileClock />}
                    label="Notes"
                    value={patient.medicalNotes}
                    empty="Aucune note médicale"
                  />
                </div>
              </article>
            )}
          </div>
          <aside className="detail-aside">
            <article className={`balance-card ${patient.balanceMinor > 0 ? 'balance-card--due' : ''}`}>
              <span>Solde du patient</span>
              <strong>{formatMoney(patient.balanceMinor)}</strong>
              <p>
                {patient.balanceMinor > 0
                  ? 'Montant restant à encaisser'
                  : patient.balanceMinor < 0
                    ? 'Crédit disponible'
                    : 'Compte à jour'}
              </p>
              <Button size="sm" onClick={() => setPaymentOpen(true)}>Ajouter un paiement</Button>
            </article>
            <article className="mini-panel">
              <span className="eyebrow">Prochaine visite</span>
              <strong className="next-appointment">
                {patient.nextAppointment ? formatDateTime(patient.nextAppointment) : 'Non planifiée'}
              </strong>
              <span>{patient.nextAppointment ? 'Rendez-vous à venir' : 'Aucun rendez-vous futur'}</span>
            </article>
            {role === 'doctor' && (
              <button className="archive-action" onClick={archive}>
                <Trash2 size={16} />
                Archiver ce dossier
              </button>
            )}
          </aside>
        </section>
      )}

      {tab === 'visits' && role === 'doctor' && (
        <section className="panel visits-panel">
          <header className="panel__header">
            <div><h2>Historique clinique</h2><p>Visites, diagnostics et soins réalisés</p></div>
            <Button
              size="sm"
              icon={<Plus size={15} />}
              onClick={() => {
                setEditingVisit(null)
                setVisitOpen(true)
              }}
            >
              Nouvelle visite
            </Button>
          </header>
          {patient.visits.length ? (
            <div className="visit-timeline">
              {patient.visits.map((visit) => (
                <article className="visit-entry" key={visit.id}>
                  <div className="visit-entry__date">
                    <strong>{formatDate(visit.visitDate)}</strong>
                    <span className={`draft-chip ${visit.status === 'completed' ? 'draft-chip--done' : ''}`}>
                      {visit.status === 'completed' ? 'Terminée' : 'Brouillon'}
                    </span>
                  </div>
                  <div className="visit-entry__content">
                    <div className="visit-entry__heading">
                      <div>
                        <span>Diagnostic</span>
                        <h3>{visit.diagnosis}</h3>
                      </div>
                      <button
                        className="icon-button"
                        onClick={() => {
                          setEditingVisit(visit)
                          setVisitOpen(true)
                        }}
                      >
                        <Edit3 size={16} />
                      </button>
                    </div>
                    {visit.symptoms && <p><strong>Symptômes :</strong> {visit.symptoms}</p>}
                    {visit.clinicalNotes && <p>{visit.clinicalNotes}</p>}
                    {!!visit.teeth.length && (
                      <div className="tooth-chips">
                        {visit.teeth.map((tooth) => (
                          <span key={tooth.id}>
                            Dent {tooth.toothCode}
                            {tooth.treatment && ` · ${tooth.treatment}`}
                          </span>
                        ))}
                      </div>
                    )}
                    {!!visit.procedures.length && (
                      <div className="visit-procedures">
                        {visit.procedures.map((procedure) => (
                          <span key={procedure.id}>
                            {procedure.description}
                            <strong>{formatMoney(procedure.quantity * procedure.unitPriceMinor)}</strong>
                          </span>
                        ))}
                      </div>
                    )}
                    {visit.followUpDate && (
                      <small>Contrôle recommandé le {formatDate(visit.followUpDate)}</small>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Stethoscope size={25} />}
              title="Aucune visite enregistrée"
              description="Créez la première fiche clinique de ce patient."
              action={<Button size="sm" onClick={() => setVisitOpen(true)}>Créer une visite</Button>}
            />
          )}
        </section>
      )}

      {tab === 'payments' && (
        <section className="detail-grid">
          <article className="panel ledger-panel">
            <header className="panel__header">
              <div><h2>Paiements reçus</h2><p>Les annulations restent visibles dans l’historique.</p></div>
              <Button size="sm" onClick={() => setPaymentOpen(true)}>Encaisser</Button>
            </header>
            {patient.payments.length ? (
              <div className="ledger-list">
                {patient.payments.map((payment) => (
                  <div className={`ledger-row ${payment.voidedAt ? 'ledger-row--void' : ''}`} key={payment.id}>
                    <div className="ledger-row__icon"><WalletCards size={17} /></div>
                    <div>
                      <strong>{payment.receiptNumber}</strong>
                      <span>{formatDate(payment.paidAt)} · {payment.createdByName}</span>
                      {payment.note && <small>{payment.note}</small>}
                      {payment.voidedAt && <small>Annulé : {payment.voidReason}</small>}
                    </div>
                    <strong>{formatMoney(payment.amountMinor)}</strong>
                    {!payment.voidedAt && role === 'doctor' && (
                      <button className="icon-button" onClick={() => voidPayment(payment.id)}>
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<WalletCards size={24} />}
                title="Aucun paiement"
                description="Les encaissements en espèces apparaîtront ici."
              />
            )}
          </article>
          <aside className="detail-aside">
            <article className="balance-breakdown">
              <h3>Résumé financier</h3>
              <div><span>Total des soins</span><strong>{formatMoney(activeCharges.reduce((s, c) => s + c.amountMinor, 0))}</strong></div>
              <div><span>Total encaissé</span><strong>{formatMoney(activePayments.reduce((s, p) => s + p.amountMinor, 0))}</strong></div>
              <div className="balance-breakdown__total">
                <span>Reste à payer</span>
                <strong>{formatMoney(patient.balanceMinor)}</strong>
              </div>
            </article>
          </aside>
        </section>
      )}

      {tab === 'appointments' && (
        <section className="panel visits-panel">
          <header className="panel__header">
            <div><h2>Rendez-vous du patient</h2><p>Historique complet du planning</p></div>
          </header>
          {patient.appointments.length ? (
            <div className="appointment-history">
              {patient.appointments.map((appointment) => (
                <div key={appointment.id}>
                  <span><CalendarDays size={17} /></span>
                  <div>
                    <strong>{formatDateTime(appointment.startAt)}</strong>
                    <p>{appointment.reason}</p>
                  </div>
                  <StatusBadge status={appointment.status} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<CalendarDays size={24} />}
              title="Aucun rendez-vous"
              description="Ce patient n’a pas encore de rendez-vous enregistré."
            />
          )}
        </section>
      )}

      <PatientForm
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSaved={load}
        role={role}
        patient={patient}
      />
      <PaymentForm
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        onSaved={load}
        patient={patient}
      />
      {role === 'doctor' && (
        <VisitForm
          open={visitOpen}
          onClose={() => setVisitOpen(false)}
          onSaved={load}
          patient={patient}
          visit={editingVisit}
        />
      )}
    </div>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="info-item"><span>{label}</span><strong>{value}</strong></div>
}

function ClinicalItem({
  icon,
  label,
  value,
  empty
}: {
  icon: React.ReactNode
  label: string
  value: string
  empty: string
}) {
  return (
    <div className={`clinical-item ${value ? 'clinical-item--filled' : ''}`}>
      <span>{icon}</span>
      <div><strong>{label}</strong><p>{value || empty}</p></div>
    </div>
  )
}
