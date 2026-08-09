import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Edit3,
  Plus,
  Stethoscope,
  Trash2
} from 'lucide-react'
import type { PatientDetail, SessionUser, Treatment, TreatmentStatus } from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Select } from '../../components/ui/FormField'
import { Pagination } from '../../components/ui/Pagination'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import {
  formatDate,
  formatMoney,
  treatmentStatusLabels,
  treatmentToothStatusLabels
} from '../../lib/format'
import { treatmentDisplayLabel } from '../../lib/treatments'
import { TreatmentForm } from './TreatmentForm'
import { TreatmentProgressForm } from './TreatmentProgressForm'
import { ToothIcon } from './ToothIcon'

type PaymentFilter = 'all' | 'unbilled' | 'unpaid' | 'partial' | 'paid'
const PAGE_SIZE = 6

export function TreatmentPanel({
  patient,
  user,
  onReload,
  focusedTreatmentId = null
}: {
  patient: PatientDetail
  user: SessionUser
  onReload: () => void
  focusedTreatmentId?: string | null
}) {
  const notify = useToast()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Treatment | null>(null)
  const [progressTreatment, setProgressTreatment] = useState<Treatment | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Treatment | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [statusFilter, setStatusFilter] = useState<'all' | TreatmentStatus>('all')
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all')
  const [page, setPage] = useState(1)
  const [expandedId, setExpandedId] = useState<string | null>(
    focusedTreatmentId
      || patient.treatments.find((treatment) => !['completed', 'cancelled'].includes(treatment.status))?.id
      || patient.treatments[0]?.id
      || null
  )
  const filteredTreatments = useMemo(() => patient.treatments
    .filter((treatment) => statusFilter === 'all' || treatment.status === statusFilter)
    .filter((treatment) => {
      if (paymentFilter === 'all') return true
      if (paymentFilter === 'unbilled') return treatment.chargedMinor === 0
      if (paymentFilter === 'unpaid') return treatment.chargedMinor > 0 && treatment.paidMinor === 0
      if (paymentFilter === 'partial') {
        return treatment.paidMinor > 0 && treatment.paidMinor < treatment.chargedMinor
      }
      return treatment.chargedMinor > 0 && treatment.paidMinor >= treatment.chargedMinor
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  [patient.treatments, paymentFilter, statusFilter])
  const visibleTreatments = filteredTreatments.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  useEffect(() => {
    setPage(1)
  }, [paymentFilter, statusFilter])

  useEffect(() => {
    if (!focusedTreatmentId) return
    const orderedTreatments = [...patient.treatments]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    const targetIndex = orderedTreatments.findIndex((treatment) => treatment.id === focusedTreatmentId)
    setStatusFilter('all')
    setPaymentFilter('all')
    setExpandedId(focusedTreatmentId)
    setPage(targetIndex >= 0 ? Math.floor(targetIndex / PAGE_SIZE) + 1 : 1)
  }, [focusedTreatmentId, patient.treatments])

  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(filteredTreatments.length / PAGE_SIZE))
    if (page > lastPage) setPage(lastPage)
  }, [filteredTreatments.length, page])

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      setDeleting(true)
      unwrap(await window.clinic.deleteTreatment(deleteTarget.id))
      notify('Traitement supprimé.')
      if (expandedId === deleteTarget.id) setExpandedId(null)
      setDeleteTarget(null)
      onReload()
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <section className="panel treatments-panel">
        <header className="panel__header">
          <div><h2>Traitements</h2><p>Plans cliniques et avancement au fil des rendez-vous</p></div>
          <Button
            size="sm"
            icon={<Plus size={15} />}
            onClick={() => { setEditing(null); setFormOpen(true) }}
          >
            Nouveau traitement
          </Button>
        </header>
        {patient.treatments.length ? (
          <>
            <div className="treatment-filters">
              <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as 'all' | TreatmentStatus)} aria-label="Filtrer par état clinique">
                <option value="all">Tous les états</option>
                {(Object.keys(treatmentStatusLabels) as TreatmentStatus[]).map((status) => (
                  <option key={status} value={status}>{treatmentStatusLabels[status]}</option>
                ))}
              </Select>
              <Select value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value as PaymentFilter)} aria-label="Filtrer par état de paiement">
                <option value="all">Tous les paiements</option>
                <option value="unbilled">Non facturé</option>
                <option value="unpaid">Facturé · non payé</option>
                <option value="partial">Paiement partiel</option>
                <option value="paid">Payé</option>
              </Select>
              <span className="result-count">{filteredTreatments.length} résultat(s)</span>
            </div>
            {visibleTreatments.length ? <div className="treatment-list">
            {visibleTreatments.map((treatment) => {
              const expanded = expandedId === treatment.id
              const progressCount = treatment.teeth.filter((tooth) => tooth.status === 'completed').length
              const primaryTooth = treatment.teeth[0]
              const progressPercent = treatment.scope === 'all'
                ? treatment.status === 'completed' ? 100 : treatment.status === 'planned' ? 0 : 50
                : treatment.teeth.length ? progressCount / treatment.teeth.length * 100 : 0
              return (
                <article
                  className={`treatment-card ${expanded ? 'is-expanded' : ''}`}
                  data-treatment-id={treatment.id}
                  key={treatment.id}
                >
                  <button className="treatment-card__summary" onClick={() => setExpandedId(expanded ? null : treatment.id)}>
                    <span className="treatment-card__icon"><Stethoscope size={18} /></span>
                    <div>
                      <span className="treatment-status" data-status={treatment.status}>{treatmentStatusLabels[treatment.status]}</span>
                      <h3>{treatmentDisplayLabel(treatment)}</h3>
                      <p>Dr. {treatment.doctorName} · début {formatDate(treatment.startedAt)}</p>
                    </div>
                    <div className="treatment-card__progress">
                      <span>{treatment.scope === 'all'
                        ? 'Traitement global'
                        : treatment.teeth.length === 1
                          ? `Dent ${primaryTooth.toothCode} · ${treatmentToothStatusLabels[primaryTooth.status]}`
                          : `${progressCount}/${treatment.teeth.length} dents terminées · historique`}</span>
                      <i><b style={{ width: `${progressPercent}%` }} /></i>
                    </div>
                    <div className="treatment-card__amount"><span>Reste à payer</span><strong>{formatMoney(treatment.balanceMinor)}</strong></div>
                    {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </button>
                  {expanded && (
                    <div className="treatment-card__details">
                      <div className="treatment-clinical-summary">
                        {treatment.diagnosis && <div><span>Diagnostic</span><p>{treatment.diagnosis}</p></div>}
                        {treatment.description && <div><span>Plan général</span><p>{treatment.description}</p></div>}
                        {treatment.scope === 'all' && (
                          <div><span>Acte global</span><p>{treatment.procedureName} · {formatMoney(treatment.plannedPriceMinor)}</p></div>
                        )}
                        <div className="treatment-finance-strip">
                          <span><small>Estimation</small><strong>{formatMoney(treatment.estimatedTotalMinor)}</strong></span>
                          <span><small>Facturé</small><strong>{formatMoney(treatment.chargedMinor)}</strong></span>
                          <span><small>Payé pour le traitement</small><strong>{formatMoney(treatment.paidMinor)}</strong></span>
                          <span><small>Reste à payer</small><strong>{formatMoney(treatment.balanceMinor)}</strong></span>
                        </div>
                      </div>
                      {treatment.scope === 'selected' && <div className="treatment-teeth-grid">
                        {treatment.teeth.map((tooth) => (
                          <div className={`treatment-tooth treatment-tooth--${tooth.status}`} key={tooth.id}>
                            <span className="treatment-tooth__visual"><ToothIcon code={tooth.toothCode} selected={tooth.status === 'completed'} /></span>
                            <div><span>{tooth.procedureName}</span><small>{treatmentToothStatusLabels[tooth.status]}</small></div>
                            <div className="treatment-tooth__money"><span>{formatMoney(tooth.plannedPriceMinor)}</span><small>prix prévu</small></div>
                          </div>
                        ))}
                      </div>}
                      <div className="treatment-timeline">
                        <h4><Activity size={15} /> Historique des avancements</h4>
                        {treatment.progress.length ? treatment.progress.map((entry) => (
                          <div className="treatment-progress-entry" key={entry.id}>
                            <span>{formatDate(entry.progressDate)}</span>
                            <div>
                              <strong>{treatmentStatusLabels[entry.statusAfter]} · Dr. {entry.doctorName}</strong>
                              {entry.generalNotes && <p>{entry.generalNotes}</p>}
                              {!!entry.teeth.length && <small>{entry.teeth.map((tooth) => `Dent ${tooth.toothCode}: ${tooth.notes || treatmentToothStatusLabels[tooth.statusAfter]}`).join(' · ')}</small>}
                            </div>
                          </div>
                        )) : <p className="muted-copy">Aucun avancement enregistré.</p>}
                      </div>
                      <footer className="treatment-card__actions">
                        <Button variant="danger" size="sm" icon={<Trash2 size={14} />} onClick={() => setDeleteTarget(treatment)}>Supprimer</Button>
                        <Button variant="secondary" size="sm" icon={<Edit3 size={14} />} onClick={() => { setEditing(treatment); setFormOpen(true) }}>Modifier le plan</Button>
                        {!['completed', 'cancelled'].includes(treatment.status) && (
                          <Button size="sm" icon={<CalendarPlus size={14} />} onClick={() => setProgressTreatment(treatment)}>Ajouter un avancement</Button>
                        )}
                      </footer>
                    </div>
                  )}
                </article>
              )
            })}
            </div> : (
              <EmptyState
                icon={<Stethoscope size={25} />}
                title="Aucun traitement correspondant"
                description="Modifiez les filtres d’état clinique ou de paiement."
              />
            )}
            <Pagination page={page} pageSize={PAGE_SIZE} totalItems={filteredTreatments.length} onPageChange={setPage} />
          </>
        ) : (
          <EmptyState
            icon={<Stethoscope size={25} />}
            title="Aucun traitement"
            description="Créez un traitement pour une dent précise ou pour l’ensemble de la dentition."
            action={<Button size="sm" onClick={() => setFormOpen(true)}>Créer un traitement</Button>}
          />
        )}
      </section>

      <TreatmentForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={onReload}
        patient={patient}
        treatment={editing}
        user={user}
      />
      <TreatmentProgressForm
        open={Boolean(progressTreatment)}
        onClose={() => setProgressTreatment(null)}
        onSaved={onReload}
        patient={patient}
        treatment={progressTreatment}
      />
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => { if (!deleting) setDeleteTarget(null) }}
        title="Supprimer le traitement"
        description={deleteTarget ? treatmentDisplayLabel(deleteTarget) : undefined}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)} disabled={deleting}>Annuler</Button>
            <Button variant="danger" icon={<Trash2 size={15} />} loading={deleting} onClick={() => void confirmDelete()}>Confirmer la suppression</Button>
          </>
        }
      >
        <div className="treatment-delete-warning">
          <Trash2 size={22} />
          <div>
            <strong>Cette action retirera le traitement du dossier actif.</strong>
            <p>Il sera masqué du dossier clinique actif. Ses avancements, sa facture et ses paiements resteront conservés dans le journal financier et le journal d’activité.</p>
          </div>
        </div>
      </Modal>
    </>
  )
}
