import { useCallback, useEffect, useState } from 'react'
import type {
  BootstrapState,
  ClinicSettings,
  SessionUser
} from '../../shared/types'
import { ClinicBrand } from './components/branding/ClinicBrand'
import { AppShell, type PageId } from './components/layout/AppShell'
import { useToast } from './components/ui/Toast'
import { LoginScreen } from './features/auth/LoginScreen'
import { DeveloperAccessScreen } from './features/auth/DeveloperAccessScreen'
import { SetupScreen } from './features/auth/SetupScreen'
import { DashboardPage } from './pages/DashboardPage'
import { AppointmentsPage } from './pages/AppointmentsPage'
import { PatientsPage } from './pages/PatientsPage'
import { PaymentsPage } from './pages/PaymentsPage'
import { ArchivePage } from './pages/ArchivePage'
import { AuditPage } from './pages/AuditPage'
import { SettingsPage } from './pages/SettingsPage'
import { errorMessage, unwrap } from './lib/api'
import { applyBranding } from './lib/branding'
import { useLanguage } from './i18n/LanguageProvider'

export default function App() {
  const { language } = useLanguage()
  const notify = useToast()
  const [boot, setBoot] = useState<BootstrapState | null>(null)
  const [page, setPage] = useState<PageId>('dashboard')
  const [navigationRevision, setNavigationRevision] = useState(0)
  const [patientTargetId, setPatientTargetId] = useState<string | null>(null)
  const [patientTreatmentTargetId, setPatientTreatmentTargetId] = useState<string | null>(null)
  const [paymentTargetQuery, setPaymentTargetQuery] = useState('')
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

  useEffect(() => {
    applyBranding(boot?.clinic)
  }, [boot?.clinic])

  if (loading || !boot) {
    return (
      <div className="splash">
        <ClinicBrand className="clinic-brand--splash" />
        <div className="splash__bar"><i /></div>
        <span>Ouverture sécurisée du cabinet…</span>
      </div>
    )
  }

  if (boot.needsSetup) {
    if (boot.needsDeveloperAccess) {
      return <DeveloperAccessScreen onActivated={() => { void bootstrap() }} />
    }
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
    setPaymentTargetQuery('')
    setPage(destination)
    setNavigationRevision((current) => current + 1)
  }

  const openPatient = (patientId: string, treatmentId: string | null = null) => {
    setPatientTargetId(patientId)
    setPatientTreatmentTargetId(treatmentId)
    setPage('patients')
    setNavigationRevision((current) => current + 1)
  }

  const openPatientPayments = (patientNumber: string) => {
    setPatientTargetId(null)
    setPatientTreatmentTargetId(null)
    setPaymentTargetQuery(patientNumber)
    setPage('payments')
    setNavigationRevision((current) => current + 1)
  }

  const pageContent = {
    dashboard: <DashboardPage key={`dashboard-${navigationRevision}`} onNavigate={navigate} onOpenPatient={openPatient} user={boot.session} />,
    appointments: <AppointmentsPage key={`appointments-${navigationRevision}`} user={boot.session} onOpenPatient={openPatient} />,
    patients: <PatientsPage key={`patients-${navigationRevision}`} user={boot.session} initialPatientId={patientTargetId} initialTreatmentId={patientTreatmentTargetId} onOpenPayments={openPatientPayments} />,
    payments: <PaymentsPage key={`payments-${navigationRevision}`} user={boot.session} onOpenPatient={openPatient} initialQuery={paymentTargetQuery} />,
    archive: <ArchivePage key={`archive-${navigationRevision}`} />,
    audit: <AuditPage key={`audit-${navigationRevision}`} />,
    settings: <SettingsPage key={`settings-${navigationRevision}`} onClinicUpdated={refreshClinic} />
  }[page]

  void language

  return (
    <AppShell
      page={page}
      onNavigate={navigate}
      onLock={lock}
      onUserUpdated={(session) => {
        setBoot((current) => current ? { ...current, session } : current)
        setNavigationRevision((current) => current + 1)
      }}
      user={boot.session}
      clinic={boot.clinic as ClinicSettings}
    >
      {pageContent}
    </AppShell>
  )
}
