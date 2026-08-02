import { useCallback, useEffect, useState } from 'react'
import { Archive, RotateCcw, Search } from 'lucide-react'
import type { PatientSummary } from '../../../shared/types'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { useToast } from '../components/ui/Toast'
import { errorMessage, unwrap } from '../lib/api'
import { formatDate, formatMoney } from '../lib/format'

export function ArchivePage() {
  const notify = useToast()
  const [patients, setPatients] = useState<PatientSummary[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setPatients(unwrap(await window.clinic.listPatients({ query, archived: true })))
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

  const restore = async (id: string) => {
    try {
      unwrap(await window.clinic.archivePatient({ id, reason: '', restore: true }))
      notify('Dossier restauré dans les patients actifs.')
      await load()
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <span className="overline">Conservation</span>
          <h1>Archives</h1>
          <p>Les dossiers archivés restent conservés et traçables.</p>
        </div>
      </header>
      <section className="list-toolbar">
        <label className="search-box">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Rechercher dans les archives…"
          />
        </label>
        <span className="result-count">{patients.length} dossier(s)</span>
      </section>
      <section className="panel patient-list-panel">
        {loading ? (
          <div className="loading-list">{[1, 2, 3].map((item) => <i key={item} />)}</div>
        ) : patients.length ? (
          <div className="archive-list">
            {patients.map((patient) => (
              <div key={patient.id}>
                <span className="patient-cell__avatar">
                  {patient.firstName[0]}{patient.lastName[0]}
                </span>
                <div>
                  <strong>{patient.lastName} {patient.firstName}</strong>
                  <span>{patient.patientNumber} · Né(e) le {formatDate(patient.dateOfBirth)}</span>
                </div>
                <span className="amount">{formatMoney(patient.balanceMinor)}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<RotateCcw size={15} />}
                  onClick={() => restore(patient.id)}
                >
                  Restaurer
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Archive size={25} />}
            title="Archives vides"
            description="Les patients archivés apparaîtront ici sans être supprimés."
          />
        )}
      </section>
    </div>
  )
}
