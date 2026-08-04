import { useCallback, useEffect, useState } from 'react'
import type {
  BootstrapState,
  ClinicSettings,
  SessionUser
} from '../../shared/types'
import { AppShell, type PageId } from './components/layout/AppShell'
import { useToast } from './components/ui/Toast'
import { LoginScreen } from './features/auth/LoginScreen'
import { SetupScreen } from './features/auth/SetupScreen'
import { DashboardPage } from './pages/DashboardPage'
import { AppointmentsPage } from './pages/AppointmentsPage'
import { PatientsPage } from './pages/PatientsPage'
import { PaymentsPage } from './pages/PaymentsPage'
import { ArchivePage } from './pages/ArchivePage'
import { AuditPage } from './pages/AuditPage'
import { SettingsPage } from './pages/SettingsPage'
import { errorMessage, unwrap } from './lib/api'

export default function App() {
  const notify = useToast()
  const [boot, setBoot] = useState<BootstrapState | null>(null)
  const [page, setPage] = useState<PageId>('dashboard')
  const [navigationRevision, setNavigationRevision] = useState(0)
  const [patientTargetId, setPatientTargetId] = useState<string | null>(null)
  const [patientTreatmentTargetId, setPatientTreatmentTargetId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const bootstrap = useCallback(async () => {
    try {
      setLoading(true)
      setBoot(unwrap(await window.clinic.bootstrap()))
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    void bootstrap()
  }, [bootstrap])

  if (loading || !boot) {
    return (
      <div className="splash">
        <span className="splash__logo">D</span>
        <div className="splash__bar"><i /></div>
        <span>Ouverture sécurisée du cabinet…</span>
      </div>
    )
  }

  if (boot.needsSetup) {
    return (
      <SetupScreen
        onComplete={() => { void bootstrap() }}
        onRestored={bootstrap}
      />
    )
  }

  if (!boot.session) {
    return (
      <LoginScreen
        clinic={boot.clinic as ClinicSettings}
        onLogin={(session: SessionUser) =>
          setBoot((current) => current ? { ...current, session } : current)}
      />
    )
  }

  const lock = async () => {
    await window.clinic.lock()
    setBoot((current) => current ? { ...current, session: null } : current)
    setPage('dashboard')
  }

  const refreshClinic = async () => {
    await bootstrap()
  }

  const navigate = (destination: PageId) => {
    setPatientTargetId(null)
    setPatientTreatmentTargetId(null)
    setPage(destination)
    setNavigationRevision((current) => current + 1)
  }

  const openPatient = (patientId: string, treatmentId: string | null = null) => {
    setPatientTargetId(patientId)
    setPatientTreatmentTargetId(treatmentId)
    setPage('patients')
    setNavigationRevision((current) => current + 1)
  }

  const pageContent = {
    dashboard: <DashboardPage key={`dashboard-${navigationRevision}`} onNavigate={navigate} onOpenPatient={openPatient} user={boot.session} />,
    appointments: <AppointmentsPage key={`appointments-${navigationRevision}`} user={boot.session} onOpenPatient={openPatient} />,
    patients: <PatientsPage key={`patients-${navigationRevision}`} user={boot.session} initialPatientId={patientTargetId} initialTreatmentId={patientTreatmentTargetId} />,
    payments: <PaymentsPage key={`payments-${navigationRevision}`} user={boot.session} onOpenPatient={openPatient} />,
    archive: <ArchivePage key={`archive-${navigationRevision}`} />,
    audit: <AuditPage key={`audit-${navigationRevision}`} />,
    settings: <SettingsPage key={`settings-${navigationRevision}`} onClinicUpdated={refreshClinic} />
  }[page]

  return (
    <AppShell
      page={page}
      onNavigate={navigate}
      onLock={lock}
      user={boot.session}
      clinic={boot.clinic as ClinicSettings}
    >
      {pageContent}
    </AppShell>
  )
}
