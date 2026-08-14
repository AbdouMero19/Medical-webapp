import { useCallback, useEffect, useState } from 'react'
import {
  BarChart3,
  Calendar,
  Calculator,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Receipt,
  TrendingUp,
  UserCheck
} from 'lucide-react'
import type {
  PaymentPeriodStats,
  PaymentStatsOverview,
  PublicUser,
  SessionUser
} from '../../../../shared/types'
import { Select } from '../../components/ui/FormField'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { formatDate, formatMoney } from '../../lib/format'

type PeriodKey = 'day' | 'week' | 'month' | 'year' | 'all'

const MONTH_NAMES_FR = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
]

const MONTH_ABBR_FR = [
  'Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin',
  'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'
]

export function PaymentStatsView({
  user,
  doctors,
  selectedDoctorId,
  onDoctorChange
}: {
  user: SessionUser
  doctors: PublicUser[]
  selectedDoctorId: string
  onDoctorChange: (doctorId: string) => void
}) {
  const notify = useToast()
  const [stats, setStats] = useState<PaymentStatsOverview | null>(null)
  const [activePeriod, setActivePeriod] = useState<PeriodKey>('week')
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null)
  const [fetching, setFetching] = useState(false)

  const loadStats = useCallback(async () => {
    try {
      setFetching(true)
      const res = await window.clinic.getPaymentStats({
        doctorId: selectedDoctorId || null,
        date: selectedDate
      })
      setStats(unwrap(res))
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setFetching(false)
    }
  }, [notify, selectedDate, selectedDoctorId])

  useEffect(() => {
    void loadStats()
  }, [loadStats])

  // Reset highlight when active period changes
  useEffect(() => {
    setHighlightedKey(null)
  }, [activePeriod])

  const periodData: PaymentPeriodStats | null = stats ? stats[activePeriod] : null

  // Date manipulation helpers
  const currentDateObj = new Date(`${selectedDate.slice(0, 10)}T12:00:00`)
  const currentYear = currentDateObj.getFullYear()
  const currentMonth = currentDateObj.getMonth()

  const setDateFromObj = (d: Date) => {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    setSelectedDate(`${y}-${m}-${day}`)
  }

  const handlePrev = () => {
    const d = new Date(currentDateObj)
    if (activePeriod === 'day') {
      d.setDate(d.getDate() - 1)
    } else if (activePeriod === 'week') {
      d.setDate(d.getDate() - 7)
    } else if (activePeriod === 'month') {
      d.setMonth(d.getMonth() - 1)
    } else if (activePeriod === 'year') {
      d.setFullYear(d.getFullYear() - 1)
    }
    setDateFromObj(d)
  }

  const handleNext = () => {
    const d = new Date(currentDateObj)
    if (activePeriod === 'day') {
      d.setDate(d.getDate() + 1)
    } else if (activePeriod === 'week') {
      d.setDate(d.getDate() + 7)
    } else if (activePeriod === 'month') {
      d.setMonth(d.getMonth() + 1)
    } else if (activePeriod === 'year') {
      d.setFullYear(d.getFullYear() + 1)
    }
    setDateFromObj(d)
  }

  const handleToday = () => {
    setDateFromObj(new Date())
  }

  // Two-step interaction:
  // 1st click = Highlight item
  // 2nd click on highlighted item = Drill down to finer period (including Day)
  const handleItemPress = (dateKey: string) => {
    if (highlightedKey === dateKey) {
      // 2nd press on already highlighted item -> Drill down!
      if (activePeriod === 'all') {
        setSelectedDate(dateKey)
        setActivePeriod('year')
        setHighlightedKey(null)
      } else if (activePeriod === 'year') {
        setSelectedDate(dateKey)
        setActivePeriod('month')
        setHighlightedKey(null)
      } else if (activePeriod === 'month') {
        setSelectedDate(dateKey)
        setActivePeriod('week')
        setHighlightedKey(null)
      } else if (activePeriod === 'week') {
        setSelectedDate(dateKey)
        setActivePeriod('day')
        setHighlightedKey(null)
      }
    } else {
      // 1st press -> Highlight
      setHighlightedKey(dateKey)
      if (activePeriod === 'week' || activePeriod === 'day') {
        setSelectedDate(dateKey)
      }
    }
  }

  const periodTitles: Record<PeriodKey, { title: string; subtitle: string }> = {
    day: { title: 'Journée', subtitle: 'Statistiques de la journée sélectionnée' },
    week: { title: 'Semaine', subtitle: 'Semaine (du Dimanche au Samedi)' },
    month: { title: 'Mois', subtitle: `Mois de ${MONTH_NAMES_FR[currentMonth]} ${currentYear}` },
    year: { title: 'Année', subtitle: `Année ${currentYear}` },
    all: { title: 'Tout l’historique', subtitle: 'Statistiques globales du cabinet' }
  }

  const maxTrend = Math.max(...(periodData?.trend.map((t) => t.totalPaidMinor) || [1]), 1)

  // Year options for selects
  const yearOptions: number[] = []
  const thisYear = new Date().getFullYear()
  for (let y = thisYear - 5; y <= thisYear + 2; y++) {
    yearOptions.push(y)
  }

  return (
    <div className="payment-stats-view">
      <div className="payment-stats-toolbar">
        <div className="payment-stats-periods" role="tablist" aria-label="Sélection de période">
          {(['day', 'week', 'month', 'year', 'all'] as PeriodKey[]).map((period) => (
            <button
              key={period}
              type="button"
              role="tab"
              aria-selected={activePeriod === period}
              className={`payment-period-tab ${activePeriod === period ? 'is-active' : ''}`}
              onClick={() => setActivePeriod(period)}
            >
              {period === 'day' ? 'Journée' : period === 'week' ? 'Semaine' : period === 'month' ? 'Mois' : period === 'year' ? 'Année' : 'Tout l’historique'}
            </button>
          ))}
        </div>

        {/* Dynamic date picker & navigation bar */}
        <div className="payment-stats-nav-bar">
          {activePeriod !== 'all' && (
            <div className="payment-stats-date-controls">
              <button
                type="button"
                className="payment-stats-nav-arrow"
                onClick={handlePrev}
                title={
                  activePeriod === 'day' ? 'Jour précédent' :
                  activePeriod === 'week' ? 'Semaine précédente' :
                  activePeriod === 'month' ? 'Mois précédent' : 'Année précédente'
                }
              >
                <ChevronLeft size={16} />
              </button>

              {activePeriod === 'day' && (
                <input
                  type="date"
                  className="payment-stats-date-input"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  title="Sélectionner un jour"
                />
              )}

              {activePeriod === 'week' && (
                <label className="payment-stats-week-picker">
                  <Calendar size={15} />
                  <input
                    type="date"
                    className="payment-stats-date-input"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    title="Sélectionner une date pour afficher sa semaine"
                  />
                </label>
              )}

              {activePeriod === 'month' && (
                <div className="payment-stats-month-picker">
                  {/* Month select wrapper: displays short abbreviation (Jan, Fév...) when closed, full name in options */}
                  <div className="payment-stats-month-select-wrapper">
                    <span className="payment-stats-month-abbr">{MONTH_ABBR_FR[currentMonth]}</span>
                    <select
                      value={String(currentMonth)}
                      onChange={(e) => {
                        const m = parseInt(e.target.value, 10)
                        const d = new Date(currentYear, m, 1)
                        setDateFromObj(d)
                      }}
                      aria-label="Sélectionner le mois"
                    >
                      {MONTH_NAMES_FR.map((name, idx) => (
                        <option key={name} value={String(idx)}>{name}</option>
                      ))}
                    </select>
                    <ChevronDown size={14} className="payment-stats-select-arrow" />
                  </div>

                  <Select
                    value={String(currentYear)}
                    onChange={(e) => {
                      const y = parseInt(e.target.value, 10)
                      const d = new Date(y, currentMonth, 1)
                      setDateFromObj(d)
                    }}
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={String(y)}>{y}</option>
                    ))}
                  </Select>
                </div>
              )}

              {activePeriod === 'year' && (
                <div className="payment-stats-year-picker">
                  <Select
                    value={String(currentYear)}
                    onChange={(e) => {
                      const y = parseInt(e.target.value, 10)
                      const d = new Date(y, 0, 1)
                      setDateFromObj(d)
                    }}
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={String(y)}>{y}</option>
                    ))}
                  </Select>
                </div>
              )}

              <button
                type="button"
                className="payment-stats-nav-arrow"
                onClick={handleNext}
                title={
                  activePeriod === 'day' ? 'Jour suivant' :
                  activePeriod === 'week' ? 'Semaine suivante' :
                  activePeriod === 'month' ? 'Mois suivant' : 'Année suivante'
                }
              >
                <ChevronRight size={16} />
              </button>

              <button
                type="button"
                className="payment-stats-today-btn"
                onClick={handleToday}
              >
                {activePeriod === 'month' ? 'Ce mois-ci' : activePeriod === 'year' ? 'Cette année' : 'Aujourd’hui'}
              </button>
            </div>
          )}

          {user.role === 'chief_doctor' && doctors.length > 0 ? (
            <label className="payment-stats-doctor-filter">
              <UserCheck size={16} />
              <Select value={selectedDoctorId} onChange={(e) => onDoctorChange(e.target.value)}>
                <option value="">Tous les docteurs</option>
                {doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>{doc.displayName}</option>
                ))}
              </Select>
            </label>
          ) : user.role === 'doctor' ? (
            <span className="payment-stats-doctor-chip">
              <UserCheck size={15} /> Mes statistiques ({user.displayName})
            </span>
          ) : null}
        </div>
      </div>

      {!stats && fetching ? (
        <div className="payment-stats-loading">Chargement des statistiques financières…</div>
      ) : !periodData ? (
        <div className="payment-stats-empty">Aucune donnée statistique disponible.</div>
      ) : (
        <div className={`payment-stats-content ${fetching ? 'is-fetching' : ''}`}>
          <div className="payment-stats-header-banner">
            <div className="payment-stats-header-banner__text">
              <div>
                <h3>{periodTitles[activePeriod].title}</h3>
                <p>{periodTitles[activePeriod].subtitle}</p>
              </div>
            </div>
            {periodData.startDate && periodData.endDate && (
              <span className="payment-stats-date-range">
                <Calendar size={15} />
                {activePeriod === 'day'
                  ? formatDate(periodData.startDate)
                  : `Du ${formatDate(periodData.startDate)} au ${formatDate(periodData.endDate)}`}
              </span>
            )}
          </div>

          <div className="payment-stats-kpi-grid">
            <div className="payment-kpi-card payment-kpi-card--primary">
              <div className="payment-kpi-card__head">
                <span className="payment-kpi-card__icon"><CircleDollarSign size={20} /></span>
                <span className="payment-kpi-card__badge">Encaissé total</span>
              </div>
              <strong className="payment-kpi-card__value">{formatMoney(periodData.totalPaidMinor)}</strong>
              <span className="payment-kpi-card__sub">{periodData.paymentCount} reçu(s) émis</span>
            </div>

            <div className="payment-kpi-card payment-kpi-card--blue">
              <div className="payment-kpi-card__head">
                <span className="payment-kpi-card__icon"><Receipt size={20} /></span>
                <span className="payment-kpi-card__badge">Transactions</span>
              </div>
              <strong className="payment-kpi-card__value">{periodData.paymentCount}</strong>
              <span className="payment-kpi-card__sub">{periodData.distinctPatientCount} patient(s) distinct(s)</span>
            </div>

            <div className="payment-kpi-card payment-kpi-card--purple">
              <div className="payment-kpi-card__head">
                <span className="payment-kpi-card__icon"><Calculator size={20} /></span>
                <span className="payment-kpi-card__badge">Paiement moyen</span>
              </div>
              <strong className="payment-kpi-card__value">{formatMoney(periodData.averagePaymentMinor)}</strong>
              <span className="payment-kpi-card__sub">Par reçu d’encaissement</span>
            </div>

            <div className="payment-kpi-card payment-kpi-card--amber">
              <div className="payment-kpi-card__head">
                <span className="payment-kpi-card__icon"><TrendingUp size={20} /></span>
                <span className="payment-kpi-card__badge">Plus gros paiement</span>
              </div>
              <strong className="payment-kpi-card__value">{formatMoney(periodData.maxPaymentMinor)}</strong>
              <span className="payment-kpi-card__sub">Transaction la plus élevée</span>
            </div>
          </div>

          <div className="payment-stats-sections-grid">
            <div className="payment-stats-box payment-stats-box--chart">
              <div className="payment-stats-box__head">
                <h4><BarChart3 size={18} /> Évolution des encaissements</h4>
                <small className="payment-stats-box__hint">
                  1er clic : Sélectionner | 2ème clic : Passer au détail
                </small>
              </div>
              <div className="payment-trend-chart">
                {periodData.trend.map((pt) => {
                  const percent = Math.max(5, Math.round((pt.totalPaidMinor / maxTrend) * 100))
                  const isHighlighted = highlightedKey === pt.dateKey || ((activePeriod === 'week' || activePeriod === 'day') && selectedDate === pt.dateKey)
                  return (
                    <div key={pt.dateKey} className="payment-trend-bar-col">
                      <div
                        className={`payment-trend-bar-wrapper ${isHighlighted ? 'is-highlighted' : ''}`}
                        onClick={() => handleItemPress(pt.dateKey)}
                        title={`${pt.label}: ${formatMoney(pt.totalPaidMinor)} (${pt.paymentCount} reçus) - Clic 1: Sélectionner / Clic 2: Explorer`}
                      >
                        <span className="payment-trend-bar-val">{pt.totalPaidMinor > 0 ? formatMoney(pt.totalPaidMinor) : '0 DA'}</span>
                        <div
                          className={`payment-trend-bar ${pt.totalPaidMinor > 0 ? 'is-active' : ''} ${isHighlighted ? 'is-selected-bar' : ''}`}
                          style={{ height: `${percent}%` }}
                        />
                      </div>

                      {/* Clean pressable text label (no button styling!) */}
                      <span
                        className={`payment-trend-bar-label ${isHighlighted ? 'is-selected' : ''}`}
                        onClick={() => handleItemPress(pt.dateKey)}
                        title={`${pt.label}: Clic 1 Sélectionner / Clic 2 Explorer`}
                      >
                        {pt.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="payment-stats-box payment-stats-box--doctors">
              <div className="payment-stats-box__head">
                <h4><UserCheck size={18} /> Répartition par docteur</h4>
                <span>Part des recettes</span>
              </div>
              <div className="payment-doctor-breakdown-list">
                {periodData.doctorBreakdown.map((doc) => (
                  <div
                    key={doc.doctorId}
                    className="payment-doctor-row"
                    onClick={() => {
                      if (user.role === 'chief_doctor') {
                        onDoctorChange(doc.doctorId === selectedDoctorId ? '' : doc.doctorId)
                      }
                    }}
                    title={user.role === 'chief_doctor' ? `Filtrer sur ${doc.doctorName}` : undefined}
                    style={user.role === 'chief_doctor' ? { cursor: 'pointer' } : undefined}
                  >
                    <div className="payment-doctor-row__info">
                      <div className="avatar avatar--sm">
                        {doc.doctorName.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <strong>{doc.doctorName}</strong>
                        <small>{doc.paymentCount} paiement(s)</small>
                      </div>
                    </div>
                    <div className="payment-doctor-row__stats">
                      <div className="payment-doctor-row__amounts">
                        <strong>{formatMoney(doc.totalPaidMinor)}</strong>
                        <span>{doc.percentage}%</span>
                      </div>
                      <div className="payment-doctor-row__bar-bg">
                        <div
                          className="payment-doctor-row__bar-fill"
                          style={{ width: `${doc.percentage}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
