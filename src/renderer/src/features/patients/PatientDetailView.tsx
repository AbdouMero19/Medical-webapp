import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  AlertCircle,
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
  PublicUser,
  SessionUser
} from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Pagination } from '../../components/ui/Pagination'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { isDoctorRole } from '../../lib/roles'
import {
  formatDate,
  formatDateTime,
  formatMoney
} from '../../lib/format'
import { treatmentReferenceLabel } from '../../lib/treatments'
import { TreatmentPanel } from '../treatments/TreatmentPanel'
import { GeneralPlan } from '../treatments/GeneralPlan'
import { TreatmentAppointmentPicker } from '../treatments/TreatmentAppointmentPicker'
import { AppointmentForm } from '../appointments/AppointmentForm'
import { PatientForm } from './PatientForm'
import { PaymentForm } from './PaymentForm'

type DetailTab = 'overview' | 'plan' | 'treatments' | 'payments' | 'appointments'
const HISTORY_PAGE_SIZE = 10

export function PatientDetailView({
  patientId,
  initialTreatmentId = null,
  user,
  onOpenPayments,
  onOpenAppointments,
  onBack,
  onArchived
}: {
  patientId: string
  initialTreatmentId?: string | null
  user: SessionUser
  onOpenPayments: (patientNumber: string) => void
  onOpenAppointments: (patientId: string) => void
  onBack: () => void
  onArchived: () => void
}) {
  const role = user.role
  const notify = useToast()
  const [patient, setPatient] = useState<PatientDetail | null>(null)
  const [tab, setTab] = useState<DetailTab>(initialTreatmentId ? 'treatments' : 'overview')
  const [focusedTreatmentId, setFocusedTreatmentId] = useState<string | null>(initialTreatmentId)
  const [editOpen, setEditOpen] = useState(false)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [paymentPage, setPaymentPage] = useState(1)
  const [appointmentPage, setAppointmentPage] = useState(1)
  const [doctors, setDoctors] = useState<PublicUser[]>([])
  const [appointmentPickerOpen, setAppointmentPickerOpen] = useState(false)
  const [appointmentFormOpen, setAppointmentFormOpen] = useState(false)
  const [pickerStartAt, setPickerStartAt] = useState<string | undefined>()
  const [selectedDoctorId, setSelectedDoctorId] = useState('')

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

  useEffect(() => {
    void window.clinic.listDoctors().then((result) => {
      if (result.ok) {
        setDoctors(result.data)
        if (role === 'doctor' || role === 'chief_doctor') {
          setSelectedDoctorId(user.id)
        } else if (patient?.careTeam.length) {
          setSelectedDoctorId(patient.careTeam[0].id)
        } else if (result.data.length) {
          setSelectedDoctorId(result.data[0].id)
        }
      }
    })
  }, [role, user.id, patient?.careTeam])

  useEffect(() => {
    if (tab === 'payments') setPaymentPage(1)
    if (tab === 'appointments') setAppointmentPage(1)
  }, [tab])

  useEffect(() => {
    const paymentPages = Math.max(1, Math.ceil((patient?.payments.length || 0) / HISTORY_PAGE_SIZE))
    const appointmentPages = Math.max(1, Math.ceil((patient?.appointments.length || 0) / HISTORY_PAGE_SIZE))
    if (paymentPage > paymentPages) setPaymentPage(paymentPages)
    if (appointmentPage > appointmentPages) setAppointmentPage(appointmentPages)
  }, [appointmentPage, patient?.appointments.length, patient?.payments.length, paymentPage])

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

  if (loading || !patient) {
    return <div className="detail-loader"><i /><i /><i /></div>
  }

  const displayName = `${patient.firstName} ${patient.lastName}`
  const activeCharges = patient.charges.filter((charge) => !charge.voidedAt)
  const activePayments = patient.payments.filter((payment) => !payment.voidedAt)
  const visiblePayments = patient.payments.slice(
    (paymentPage - 1) * HISTORY_PAGE_SIZE,
    paymentPage * HISTORY_PAGE_SIZE
  )
  const visibleAppointments = patient.appointments.slice(
    (appointmentPage - 1) * HISTORY_PAGE_SIZE,
    appointmentPage * HISTORY_PAGE_SIZE
  )
  const tabItems: Array<[DetailTab, string]> = [
    ['overview', 'Aperçu'],
    ['plan', 'Plan général'],
    ['treatments', `Traitements (${patient.treatments.length})`],
    ['payments', 'Paiements'],
    ['appointments', 'Rendez-vous']
  ]

  return (
    <div className="page patient-detail">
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
          <Button
            icon={<Plus size={16} />}
            onClick={() => { setFocusedTreatmentId(null); setTab('treatments') }}
          >
            Traitements
          </Button>
        </div>
      </header>

      {patient.isIncomplete && (
        <div className="incomplete-record-alert">
          <AlertCircle size={19} />
          <div>
            <strong>Dossier patient à compléter</strong>
            <span>Seuls le prénom, le nom et le téléphone ont été renseignés lors de la prise de rendez-vous.</span>
          </div>
          <Button variant="secondary" size="sm" icon={<Edit3 size={14} />} onClick={() => setEditOpen(true)}>
            Compléter maintenant
          </Button>
        </div>
      )}

      {patient.hasMedicalAlert && isDoctorRole(role) && (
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
            onClick={() => {
              if (id === 'payments') {
                onOpenPayments(patient.patientNumber)
                return
              }
              if (id === 'treatments') setFocusedTreatmentId(null)
              setTab(id)
            }}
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

            {isDoctorRole(role) && (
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
            <article className="care-team-card">
              <header>
                <span><UserRound size={16} /></span>
                <div>
                  <h3>Docteurs du patient</h3>
                  <p>Suivi habituel et traitements enregistrés</p>
                </div>
              </header>
              {patient.careTeam.length ? (
                <div className="care-team-list">
                  {patient.careTeam.map((doctor) => (
                    <div key={doctor.id}>
                      <span className="care-team-avatar">
                        {doctor.displayName.split(' ').filter(Boolean).map((part) => part[0]).slice(0, 2).join('')}
                      </span>
                      <div>
                        <strong>{doctor.displayName}</strong>
                        <small>
                          {doctor.treatmentCount} traitement(s)
                          {doctor.activeTreatmentCount > 0 ? ` · ${doctor.activeTreatmentCount} en cours` : ''}
                        </small>
                        <small>Dernier suivi {formatDate(doctor.lastTreatmentAt)}</small>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="care-team-empty">Aucun docteur associé à un traitement.</p>
              )}
            </article>
            {role === 'chief_doctor' && (
              <button className="archive-action" onClick={archive}>
                <Trash2 size={16} />
                Archiver ce dossier
              </button>
            )}
          </aside>
        </section>
      )}

      {tab === 'plan' && (
        <GeneralPlan
          patient={patient}
          onOpenTreatment={(treatmentId) => {
            setFocusedTreatmentId(treatmentId)
            setTab('treatments')
          }}
        />
      )}

      {tab === 'treatments' && (
        <TreatmentPanel
          patient={patient}
          user={user}
          onReload={load}
          focusedTreatmentId={focusedTreatmentId}
        />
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
                {visiblePayments.map((payment) => (
                  <div className={`ledger-row ${payment.voidedAt ? 'ledger-row--void' : ''}`} key={payment.id}>
                    <div className="ledger-row__icon"><WalletCards size={17} /></div>
                    <div>
                      <strong>{payment.receiptNumber}</strong>
                      <span>
                        {formatDate(payment.paidAt)} · Dr. {payment.doctorName} · encaissé par {payment.createdByName}
                      </span>
                      {payment.note && <small>{payment.note}</small>}
                      {!!payment.allocations.length && (
                        <div className="payment-allocation-chips">
                          {payment.allocations.map((allocation) => (
                            <span key={allocation.id}>
                              {treatmentReferenceLabel(allocation.treatmentTitle, allocation.toothCode)} · {formatMoney(allocation.amountMinor)}
                            </span>
                          ))}
                        </div>
                      )}
                      {payment.voidedAt && <small>Annulé : {payment.voidReason}</small>}
                    </div>
                    <strong>{formatMoney(payment.amountMinor)}</strong>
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
            <Pagination page={paymentPage} pageSize={HISTORY_PAGE_SIZE} totalItems={patient.payments.length} onPageChange={setPaymentPage} />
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
            <Button
              icon={<Plus size={16} />}
              size="sm"
              onClick={() => {
                const defaultDoc = (role === 'doctor' || role === 'chief_doctor')
                  ? user.id
                  : (patient.careTeam[0]?.id || doctors[0]?.id || '')
                setSelectedDoctorId(defaultDoc)
                setAppointmentPickerOpen(true)
              }}
            >
              Ajouter un rendez-vous
            </Button>
          </header>
          {patient.appointments.length ? (
            <div className="appointment-history">
              {visibleAppointments.map((appointment) => (
                <div key={appointment.id}>
                  <span><CalendarDays size={17} /></span>
                  <div>
                    <strong>{formatDateTime(appointment.startAt)}</strong>
                    <p>{appointment.reason} · Dr. {appointment.doctorName}</p>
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
          <Pagination page={appointmentPage} pageSize={HISTORY_PAGE_SIZE} totalItems={patient.appointments.length} onPageChange={setAppointmentPage} />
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
        user={user}
      />
      {appointmentPickerOpen && (
        <TreatmentAppointmentPicker
          open={appointmentPickerOpen}
          doctorId={selectedDoctorId}
          doctorName={doctors.find((d) => d.id === selectedDoctorId)?.displayName || user.displayName}
          patientName={`${patient.firstName} ${patient.lastName}`}
          durationMinutes={30}
          doctors={doctors}
          onDoctorChange={(docId) => setSelectedDoctorId(docId)}
          onCancel={() => setAppointmentPickerOpen(false)}
          onSelect={(startAt) => {
            setAppointmentPickerOpen(false)
            setPickerStartAt(startAt)
            setAppointmentFormOpen(true)
          }}
        />
      )}
      {appointmentFormOpen && (
        <AppointmentForm
          open={appointmentFormOpen}
          onClose={() => setAppointmentFormOpen(false)}
          onSaved={() => {
            void load()
            setAppointmentFormOpen(false)
          }}
          initialStartAt={pickerStartAt}
          initialPatientId={patient.id}
          initialDoctorId={selectedDoctorId}
          user={user}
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
