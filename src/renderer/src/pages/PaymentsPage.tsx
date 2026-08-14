import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BarChart3,
  CalendarDays,
  Calculator,
  CircleDollarSign,
  LockKeyhole,
  Search,
  TrendingDown,
  WalletCards,
  X
} from 'lucide-react'
import type { PaymentsOverview, PublicUser, SessionUser } from '../../../shared/types'
import { EmptyState } from '../components/ui/EmptyState'
import { Select } from '../components/ui/FormField'
import { Pagination } from '../components/ui/Pagination'
import { useToast } from '../components/ui/Toast'
import { errorMessage, unwrap } from '../lib/api'
import { formatDate, formatMoney } from '../lib/format'
import { treatmentReferenceLabel } from '../lib/treatments'
import { PaymentStatsView } from '../features/payments/PaymentStatsView'

const PAGE_SIZE = 15

export function PaymentsPage({
  user,
  onOpenPatient,
  initialQuery = '',
  canGoBack,
  onGoBack
}: {
  user: SessionUser
  onOpenPatient: (patientId: string, treatmentId?: string | null) => void
  initialQuery?: string
  canGoBack?: boolean
  onGoBack?: () => void
}) {
  const notify = useToast()
  const [overview, setOverview] = useState<PaymentsOverview | null>(null)
  const [doctors, setDoctors] = useState<PublicUser[]>([])
  const [doctorId, setDoctorId] = useState(user.role === 'doctor' ? user.id : '')
  const [query, setQuery] = useState(initialQuery)
  const [dateFilter, setDateFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'pending'>('all')
  const [treatmentFilterId, setTreatmentFilterId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState<'list' | 'stats'>('list')
  const isChiefDoctor = user.role === 'chief_doctor'

  const clickTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleTreatmentClick = (treatmentId?: string | null) => {
    if (!treatmentId) return
    if (clickTimeoutRef.current) {
      clearTimeout(clickTimeoutRef.current)
      clickTimeoutRef.current = null
    }
    clickTimeoutRef.current = setTimeout(() => {
      setTreatmentFilterId(treatmentId)
      clickTimeoutRef.current = null
    }, 220)
  }

  const handleTreatmentDoubleClick = (patientId: string, treatmentId?: string | null) => {
    if (clickTimeoutRef.current) {
      clearTimeout(clickTimeoutRef.current)
      clickTimeoutRef.current = null
    }
    onOpenPatient(patientId, treatmentId)
  }

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const result = await window.clinic.getPaymentHistory({ doctorId: doctorId || null })
      setOverview(unwrap(result))
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [doctorId, notify])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (user.role === 'doctor') return
    void window.clinic.listDoctors().then((result) => {
      if (result.ok) setDoctors(result.data)
    })
  }, [user.role])

  const activeTreatmentLabel = useMemo(() => {
    if (!treatmentFilterId || !overview?.payments) return null
    for (const p of overview.payments) {
      for (const a of p.allocations) {
        if (a.treatmentId === treatmentFilterId) {
          return treatmentReferenceLabel(a.treatmentTitle, a.toothCode)
        }
      }
    }
    return 'Traitement sélectionné'
  }, [overview?.payments, treatmentFilterId])

  const payments = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('fr')
    return (overview?.payments || []).filter((payment) => {
      if (dateFilter && payment.paidAt.slice(0, 10) !== dateFilter) return false
      if (statusFilter !== 'all') {
        const isCompleted = !payment.allocations.some(
          (a) => a.treatmentBalanceMinor !== null && a.treatmentBalanceMinor > 0
        )
        if (statusFilter === 'completed' && !isCompleted) return false
        if (statusFilter === 'pending' && isCompleted) return false
      }
      if (treatmentFilterId) {
        const matches = payment.allocations.some((a) => a.treatmentId === treatmentFilterId)
        if (!matches) return false
      }
      if (!term) return true
      return [
        payment.patientName,
        payment.patientNumber,
        payment.receiptNumber,
        payment.doctorName,
        payment.createdByName,
        payment.note,
        ...payment.allocations.flatMap((allocation) => [
          allocation.treatmentTitle || '',
          allocation.toothCode || ''
        ])
      ].some((value) => value.toLocaleLowerCase('fr').includes(term))
    })
  }, [dateFilter, overview?.payments, query, statusFilter, treatmentFilterId])
  const visiblePayments = payments.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  useEffect(() => {
    setPage(1)
  }, [dateFilter, doctorId, query, statusFilter, treatmentFilterId])

  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(payments.length / PAGE_SIZE))
    if (page > lastPage) setPage(lastPage)
  }, [page, payments.length])

  const isDoctorOrChief = user.role === 'chief_doctor' || user.role === 'doctor'

  return (
    <div className="page payments-page">
      <header className="page-header">
        <div className="page-header__title-group">
          <div>
            <span className="overline">Suivi financier</span>
            <h1>Paiements</h1>
            <p>Historique des encaissements et situation financière par docteur.</p>
          </div>
        </div>
        <div className="page-header__actions">
          {isDoctorOrChief && (
            <div className="payments-view-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'list'}
                className={`payments-view-tab ${viewMode === 'list' ? 'is-active' : ''}`}
                onClick={() => setViewMode('list')}
              >
                <WalletCards size={16} /> Historique
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'stats'}
                className={`payments-view-tab ${viewMode === 'stats' ? 'is-active' : ''}`}
                onClick={() => setViewMode('stats')}
              >
                <BarChart3 size={16} /> Statistiques
              </button>
            </div>
          )}
          <span className="payments-readonly-chip"><LockKeyhole size={15} /> Historique non modifiable</span>
        </div>
      </header>

      {viewMode === 'stats' && isDoctorOrChief ? (
        <PaymentStatsView
          user={user}
          doctors={doctors}
          selectedDoctorId={doctorId}
          onDoctorChange={(id) => setDoctorId(id)}
        />
      ) : (
        <>

          <section className="list-toolbar payments-toolbar">
            <label className="search-box">
              <Search size={18} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Patient, reçu, traitement ou utilisateur…"
              />
            </label>
            <button
              type="button"
              className="payments-clear-search"
              onClick={() => {
                setQuery('')
                setDateFilter('')
                setStatusFilter('all')
                setTreatmentFilterId(null)
              }}
              disabled={!query && !dateFilter && statusFilter === 'all' && !treatmentFilterId}
              title="Effacer la recherche et les filtres"
            >
              <X size={16} /> Effacer
            </button>
            {treatmentFilterId && (
              <span className="payments-treatment-filter-chip">
                Filtre : {activeTreatmentLabel}
                <button
                  type="button"
                  onClick={() => setTreatmentFilterId(null)}
                  title="Retirer le filtre de ce traitement"
                >
                  <X size={14} />
                </button>
              </span>
            )}
            <label className="payments-date-filter">
              <CalendarDays size={17} />
              <input
                type="date"
                aria-label="Filtrer par date de paiement"
                value={dateFilter}
                onChange={(event) => setDateFilter(event.target.value)}
              />
              {dateFilter && (
                <button type="button" onClick={() => setDateFilter('')} title="Effacer la date" aria-label="Effacer la date">
                  <X size={15} />
                </button>
              )}
            </label>
            <Select
              aria-label="Filtrer par état de paiement"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as 'all' | 'completed' | 'pending')}
            >
              <option value="all">Tous les états de solde</option>
              <option value="completed">Paiements soldés (Complétés)</option>
              <option value="pending">Avec reste à payer (Non complétés)</option>
            </Select>
            {user.role !== 'doctor' && (
              <Select
                aria-label="Filtrer par docteur"
                value={doctorId}
                onChange={(event) => setDoctorId(event.target.value)}
              >
                <option value="">Tous les docteurs</option>
                {doctors.map((doctor) => (
                  <option key={doctor.id} value={doctor.id}>{doctor.displayName}</option>
                ))}
              </Select>
            )}
            <span className="result-count">{payments.length} paiement(s)</span>
          </section>

          <section className="panel payments-history-panel">
            <header className="payments-history-header">
              <div><h2>Historique des paiements</h2><p>Les encaissements enregistrés sont conservés en lecture seule.</p></div>
              <WalletCards size={20} />
            </header>
            {loading ? (
              <div className="loading-list">{[1, 2, 3, 4, 5].map((item) => <i key={item} />)}</div>
            ) : visiblePayments.length ? (
              <>
                <div className="payments-table-head">
                  <span>Date / reçu</span>
                  <span>Patient</span>
                  <span>Docteur</span>
                  <span>Traitement</span>
                  <span>Encaissé par</span>
                  <span>Montant</span>
                </div>
                <div className="payments-history-list">
                  {visiblePayments.map((payment) => (
                    <article className={payment.voidedAt ? 'payment-history-row is-legacy-void' : 'payment-history-row'} key={payment.id}>
                      <span>
                        <button
                          type="button"
                          className="payment-history-date"
                          title="Afficher uniquement les paiements de cette date"
                          onClick={() => setDateFilter(payment.paidAt.slice(0, 10))}
                        >
                          {formatDate(payment.paidAt)}
                        </button>
                        <small>{payment.receiptNumber}</small>
                      </span>
                      <span>
                        <button
                          type="button"
                          className="payment-history-link"
                          onClick={() => onOpenPatient(payment.patientId)}
                        >
                          {payment.patientName}
                        </button>
                        <button
                          type="button"
                          className="payment-history-patient-id"
                          title="Filtrer les paiements avec cet identifiant patient"
                          onClick={() => setQuery(payment.patientNumber)}
                        >
                          {payment.patientNumber}
                        </button>
                      </span>
                      <span><strong>{payment.doctorName}</strong></span>
                      <span className="payment-history-treatments">
                        {payment.allocations.length ? payment.allocations.map((allocation) => (
                          <span key={allocation.id}>
                            {allocation.treatmentId ? (
                              <button
                                type="button"
                                className="payment-history-link"
                                onClick={() => handleTreatmentClick(allocation.treatmentId)}
                                onDoubleClick={() => handleTreatmentDoubleClick(payment.patientId, allocation.treatmentId)}
                                title="1er clic: Filtrer l'historique sur ce traitement exact | Double-clic: Ouvrir le traitement du patient"
                              >
                                {treatmentReferenceLabel(allocation.treatmentTitle, allocation.toothCode)}
                              </button>
                            ) : <strong>Traitement</strong>}
                          </span>
                        )) : <strong>Non affecté</strong>}
                        {payment.note && <small>{payment.note}</small>}
                      </span>
                      <span><strong>{payment.createdByName}</strong></span>
                      <span className="payment-history-row__amount">
                        <strong>{formatMoney(payment.amountMinor)}</strong>
                        {payment.allocations.map((allocation) => {
                          if (allocation.treatmentPriceMinor === null || allocation.treatmentPriceMinor <= 0) return null
                          const ratioLabel = `${formatMoney(allocation.treatmentPaidTotalMinor || 0)} / ${formatMoney(allocation.treatmentPriceMinor)}`
                          return (
                            <span key={allocation.id} className="payment-history-balance-group">
                              {allocation.treatmentBalanceMinor !== null && allocation.treatmentBalanceMinor > 0 && (
                                <em className="treatment-payment-indicator">
                                  À solder · {formatMoney(allocation.treatmentBalanceMinor)}
                                </em>
                              )}
                              <small className="treatment-payment-ratio">{ratioLabel}</small>
                            </span>
                          )
                        })}
                        {payment.voidedAt && <small>Ancienne annulation</small>}
                      </span>
                    </article>
                  ))}
                </div>
              </>
            ) : (
              <EmptyState
                icon={<WalletCards size={25} />}
                title={query || dateFilter ? 'Aucun paiement correspondant' : 'Aucun paiement enregistré'}
                description={query || dateFilter
                  ? 'Modifiez votre recherche pour afficher d’autres encaissements.'
                  : 'Les paiements apparaîtront ici après leur enregistrement dans un dossier patient.'}
              />
            )}
            {!loading && <Pagination page={page} pageSize={PAGE_SIZE} totalItems={payments.length} onPageChange={setPage} />}
          </section>
        </>
      )}
    </div>
  )
}
