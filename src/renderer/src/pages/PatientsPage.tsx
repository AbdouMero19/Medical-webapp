import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  ChevronRight,
  Phone,
  Plus,
  Search,
  UserRoundPlus,
  UsersRound
} from 'lucide-react'
import type { PatientSummary, SessionUser } from '../../../shared/types'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { Pagination } from '../components/ui/Pagination'
import { PatientDetailView } from '../features/patients/PatientDetailView'
import { PatientForm } from '../features/patients/PatientForm'
import { useToast } from '../components/ui/Toast'
import { errorMessage, unwrap } from '../lib/api'
import { formatDate, formatDateTime, formatMoney } from '../lib/format'

const PAGE_SIZE = 12

export function PatientsPage({
  user,
  initialPatientId = null,
  initialTreatmentId = null,
  onOpenPayments,
  onOpenAppointments,
  canGoBack,
  onGoBack
}: {
  user: SessionUser
  initialPatientId?: string | null
  initialTreatmentId?: string | null
  onOpenPayments: (patientNumber: string) => void
  onOpenAppointments: (patientId: string) => void
  canGoBack?: boolean
  onGoBack?: () => void
}) {
  const notify = useToast()
  const [patients, setPatients] = useState<PatientSummary[]>([])
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(initialPatientId)
  const [selectedTreatmentId, setSelectedTreatmentId] = useState<string | null>(initialTreatmentId)
  const [formOpen, setFormOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const visiblePatients = patients.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setPatients(unwrap(await window.clinic.listPatients({ query })))
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [query, notify])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 180)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    setPage(1)
  }, [query])

  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(patients.length / PAGE_SIZE))
    if (page > lastPage) setPage(lastPage)
  }, [page, patients.length])

  if (selectedId) {
    return (
      <PatientDetailView
        patientId={selectedId}
        initialTreatmentId={selectedTreatmentId}
        user={user}
        onOpenPayments={onOpenPayments}
        onOpenAppointments={onOpenAppointments}
        onBack={() => {
          if (canGoBack && onGoBack) {
            onGoBack()
          } else {
            setSelectedId(null)
            setSelectedTreatmentId(null)
            void load()
          }
        }}
        onArchived={() => {
          setSelectedId(null)
          setSelectedTreatmentId(null)
          void load()
        }}
      />
    )
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <span className="overline">Dossiers</span>
          <h1>Patients</h1>
          <p>Recherchez et retrouvez rapidement chaque dossier.</p>
        </div>
        <Button icon={<Plus size={17} />} onClick={() => setFormOpen(true)}>
          Nouveau patient
        </Button>
      </header>

      <section className="list-toolbar">
        <label className="search-box">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nom, téléphone ou numéro patient…"
          />
        </label>
        <span className="result-count">{patients.length} patient(s)</span>
      </section>

      <section className="panel patient-list-panel">
        <div className="data-table data-table--patients">
          <div className="data-table__head">
            <span>Patient</span>
            <span>Contact</span>
            <span>Prochain rendez-vous</span>
            <span>Dernier docteur</span>
            <span>Solde</span>
            <span />
          </div>
          {loading ? (
            <div className="loading-list">{[1, 2, 3, 4, 5].map((item) => <i key={item} />)}</div>
          ) : patients.length ? visiblePatients.map((patient) => (
            <button
              className="data-table__row"
              key={patient.id}
              onClick={() => {
                setSelectedTreatmentId(null)
                setSelectedId(patient.id)
              }}
            >
              <span className="patient-cell">
                <i className="patient-cell__avatar">
                  {patient.firstName[0]}{patient.lastName[0]}
                </i>
                <span>
                  <strong>{patient.lastName} {patient.firstName}</strong>
                  <small>
                    {patient.patientNumber}
                    {patient.isIncomplete && (
                      <em className="incomplete-patient-chip">À compléter</em>
                    )}
                    {patient.hasMedicalAlert && (
                      <em><AlertCircle size={12} /> Alerte</em>
                    )}
                  </small>
                </span>
              </span>
              <span className="contact-cell">
                <strong>{patient.phone || '—'}</strong>
                <small>{formatDate(patient.dateOfBirth)}</small>
              </span>
              <span>
                {patient.nextAppointment
                  ? <><strong>{formatDateTime(patient.nextAppointment)}</strong><small>Planifié</small></>
                  : <small>Aucun rendez-vous</small>}
              </span>
              <span><strong>{patient.lastDoctorName || '—'}</strong></span>
              <span className={patient.balanceMinor > 0 ? 'amount amount--due' : 'amount'}>
                {formatMoney(patient.balanceMinor)}
              </span>
              <span><ChevronRight size={18} /></span>
            </button>
          )) : (
            <EmptyState
              icon={query ? <Search size={24} /> : <UsersRound size={24} />}
              title={query ? 'Aucun résultat' : 'Aucun patient enregistré'}
              description={query
                ? 'Essayez une autre orthographe ou un numéro de téléphone.'
                : 'Commencez par créer le premier dossier patient.'}
              action={!query
                ? <Button
                    size="sm"
                    icon={<UserRoundPlus size={16} />}
                    onClick={() => setFormOpen(true)}
                  >
                    Créer un patient
                  </Button>
                : undefined}
            />
          )}
        </div>
        <Pagination page={page} pageSize={PAGE_SIZE} totalItems={patients.length} onPageChange={setPage} />
      </section>

      <PatientForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={(id) => {
          void load()
          setSelectedTreatmentId(null)
          setSelectedId(id)
        }}
        role={user.role}
      />
    </div>
  )
}
