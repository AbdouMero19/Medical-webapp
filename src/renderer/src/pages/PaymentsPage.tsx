import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Calculator,
  CircleDollarSign,
  LockKeyhole,
  Search,
  TrendingDown,
  WalletCards
} from 'lucide-react'
import type { PaymentsOverview, PublicUser, SessionUser } from '../../../shared/types'
import { EmptyState } from '../components/ui/EmptyState'
import { Select } from '../components/ui/FormField'
import { Pagination } from '../components/ui/Pagination'
import { useToast } from '../components/ui/Toast'
import { errorMessage, unwrap } from '../lib/api'
import { formatDate, formatMoney } from '../lib/format'
import { treatmentReferenceLabel } from '../lib/treatments'

const PAGE_SIZE = 15

export function PaymentsPage({
  user,
  onOpenPatient,
  initialQuery = ''
}: {
  user: SessionUser
  onOpenPatient: (patientId: string, treatmentId?: string | null) => void
  initialQuery?: string
}) {
  const notify = useToast()
  const [overview, setOverview] = useState<PaymentsOverview | null>(null)
  const [doctors, setDoctors] = useState<PublicUser[]>([])
  const [doctorId, setDoctorId] = useState(user.role === 'doctor' ? user.id : '')
  const [query, setQuery] = useState(initialQuery)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)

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
    if (user.role !== 'chief_doctor') return
    void window.clinic.listDoctors().then((result) => {
      if (result.ok) setDoctors(result.data)
    })
  }, [user.role])

  const payments = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('fr')
    if (!term) return overview?.payments || []
    return (overview?.payments || []).filter((payment) => [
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
    ].some((value) => value.toLocaleLowerCase('fr').includes(term)))
  }, [overview?.payments, query])
  const visiblePayments = payments.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  useEffect(() => {
    setPage(1)
  }, [doctorId, query])

  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(payments.length / PAGE_SIZE))
    if (page > lastPage) setPage(lastPage)
  }, [page, payments.length])

  return (
    <div className="page payments-page">
      <header className="page-header">
        <div>
          <span className="overline">Suivi financier</span>
          <h1>Paiements</h1>
          <p>Historique des encaissements et situation financière par docteur.</p>
        </div>
        <span className="payments-readonly-chip"><LockKeyhole size={15} /> Historique non modifiable</span>
      </header>

      <section className="payments-summary-grid">
        <article className="payments-summary-card payments-summary-card--paid">
          <span><CircleDollarSign size={20} /></span>
          <div><small>Total payé</small><strong>{formatMoney(overview?.paidTotalMinor || 0)}</strong></div>
        </article>
        <article className="payments-summary-card payments-summary-card--due">
          <span><TrendingDown size={20} /></span>
          <div><small>Reste à payer</small><strong>{formatMoney(overview?.remainingTotalMinor || 0)}</strong></div>
        </article>
        <article className="payments-summary-card payments-summary-card--estimated">
          <span><Calculator size={20} /></span>
          <div><small>Total estimé</small><strong>{formatMoney(overview?.estimatedTotalMinor || 0)}</strong></div>
        </article>
      </section>

      <section className="list-toolbar payments-toolbar">
        <label className="search-box">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Patient, reçu, traitement ou utilisateur…"
          />
        </label>
        {user.role === 'chief_doctor' && (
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
                  <span><strong>{formatDate(payment.paidAt)}</strong><small>{payment.receiptNumber}</small></span>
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
                            onClick={() => onOpenPatient(payment.patientId, allocation.treatmentId)}
                          >
                            {treatmentReferenceLabel(allocation.treatmentTitle, allocation.toothCode)}
                          </button>
                        ) : <strong>Traitement</strong>}
                        {allocation.treatmentBalanceMinor !== null && allocation.treatmentBalanceMinor > 0 && (
                          <em className="treatment-payment-indicator">
                            À solder · {formatMoney(allocation.treatmentBalanceMinor)}
                          </em>
                        )}
                      </span>
                    )) : <strong>Non affecté</strong>}
                    {payment.note && <small>{payment.note}</small>}
                  </span>
                  <span><strong>{payment.createdByName}</strong></span>
                  <span className="payment-history-row__amount">
                    <strong>{formatMoney(payment.amountMinor)}</strong>
                    {payment.voidedAt && <small>Ancienne annulation</small>}
                  </span>
                </article>
              ))}
            </div>
          </>
        ) : (
          <EmptyState
            icon={<WalletCards size={25} />}
            title={query ? 'Aucun paiement correspondant' : 'Aucun paiement enregistré'}
            description={query
              ? 'Modifiez votre recherche pour afficher d’autres encaissements.'
              : 'Les paiements apparaîtront ici après leur enregistrement dans un dossier patient.'}
          />
        )}
        {!loading && <Pagination page={page} pageSize={PAGE_SIZE} totalItems={payments.length} onPageChange={setPage} />}
      </section>
    </div>
  )
}
