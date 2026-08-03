import { useCallback, useEffect, useState } from 'react'
import {
  CalendarClock,
  FileSearch,
  Search,
  ShieldCheck
} from 'lucide-react'
import type { AuditEvent } from '../../../shared/types'
import { EmptyState } from '../components/ui/EmptyState'
import { Pagination } from '../components/ui/Pagination'
import { useToast } from '../components/ui/Toast'
import { errorMessage, unwrap } from '../lib/api'
import { auditEntityLabels, auditLabels, formatDateTime } from '../lib/format'
import { roleLabel } from '../lib/roles'

const PAGE_SIZE = 20

export function AuditPage() {
  const notify = useToast()
  const [events, setEvents] = useState<AuditEvent[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const visibleEvents = events.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setEvents(unwrap(await window.clinic.listAudit({ query, limit: 500 })))
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [query, notify])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 200)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    setPage(1)
  }, [query])

  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(events.length / PAGE_SIZE))
    if (page > lastPage) setPage(lastPage)
  }, [events.length, page])

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <span className="overline">Traçabilité</span>
          <h1>Journal d’activité</h1>
          <p>Connexions, rendez-vous, traitements et paiements du cabinet.</p>
        </div>
        <span className="compliance-chip"><ShieldCheck size={16} /> Journal non modifiable</span>
      </header>
      <section className="list-toolbar">
        <label className="search-box">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Utilisateur, action ou type de dossier…"
          />
        </label>
        <span className="result-count">{events.length} opération(s)</span>
      </section>
      <section className="panel audit-panel">
        {loading ? (
          <div className="loading-list">{[1, 2, 3, 4].map((item) => <i key={item} />)}</div>
        ) : events.length ? (
          <>
            <div className="audit-table-header">
              <span aria-hidden="true" />
              <span>Activité</span>
              <span>Utilisateur</span>
              <span>Élément concerné</span>
              <span>Date et heure</span>
            </div>
            <div className="audit-list">
              {visibleEvents.map((event) => (
                <div className="audit-row" key={event.id}>
                  <span className="audit-row__icon"><FileSearch size={17} /></span>
                  <div className="audit-row__main">
                    <strong>{auditLabels[event.action] || event.action}</strong>
                    <span>{event.action}</span>
                  </div>
                  <span className="audit-row__actor">
                    <strong>{event.actorName}</strong>
                    <small>
                      {event.actorRole ? roleLabel(event.actorRole) : 'Système'}
                    </small>
                  </span>
                  <span className="audit-row__entity">
                    {auditEntityLabels[event.entityType] || event.entityType}
                    {event.entityId && <small>Réf. {event.entityId.slice(0, 8)}</small>}
                  </span>
                  <span className="audit-row__date">
                    <CalendarClock size={14} />
                    {formatDateTime(event.occurredAt)}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <EmptyState
            icon={<ShieldCheck size={25} />}
            title="Aucune opération trouvée"
            description="Le journal se remplira automatiquement à mesure que le cabinet est utilisé."
          />
        )}
        {!loading && <Pagination page={page} pageSize={PAGE_SIZE} totalItems={events.length} onPageChange={setPage} />}
      </section>
    </div>
  )
}
