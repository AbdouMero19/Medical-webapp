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
import { InventoryPage } from './pages/InventoryPage'
import { ArchivePage } from './pages/ArchivePage'
import { AuditPage } from './pages/AuditPage'
import { SettingsPage } from './pages/SettingsPage'
import { errorMessage, unwrap } from './lib/api'
import { applyBranding } from './lib/branding'
import { useLanguage } from './i18n/LanguageProvider'

interface NavigationLocation {
  page: PageId
  patientTargetId: string | null
  patientTreatmentTargetId: string | null
  paymentTargetQuery: string
  appointmentPatientTargetId: string | null
}

export default function App() {
  const { language } = useLanguage()
  const notify = useToast()
  const [boot, setBoot] = useState<BootstrapState | null>(null)
  const [page, setPage] = useState<PageId>('dashboard')
  const [navigationRevision, setNavigationRevision] = useState(0)
  const [patientTargetId, setPatientTargetId] = useState<string | null>(null)
  const [patientTreatmentTargetId, setPatientTreatmentTargetId] = useState<string | null>(null)
  const [paymentTargetQuery, setPaymentTargetQuery] = useState('')
  const [appointmentPatientTargetId, setAppointmentPatientTargetId] = useState<string | null>(null)
  const [navigationHistory, setNavigationHistory] = useState<NavigationLocation[]>([])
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
    setNavigationHistory([])
  }

  const refreshClinic = async () => {
    await bootstrap()
  }

  const currentLocation = (): NavigationLocation => ({
    page,
    patientTargetId,
    patientTreatmentTargetId,
    paymentTargetQuery,
    appointmentPatientTargetId
  })

  const applyLocation = (location: NavigationLocation) => {
    setPage(location.page)
    setPatientTargetId(location.patientTargetId)
    setPatientTreatmentTargetId(location.patientTreatmentTargetId)
    setPaymentTargetQuery(location.paymentTargetQuery)
    setAppointmentPatientTargetId(location.appointmentPatientTargetId)
    setNavigationRevision((current) => current + 1)
  }

  const openLocation = (location: NavigationLocation) => {
    const current = currentLocation()
    const isSame = Object.keys(current).every((key) => (
      current[key as keyof NavigationLocation] === location[key as keyof NavigationLocation]
    ))
    if (!isSame) setNavigationHistory((history) => [...history.slice(-29), current])
    applyLocation(location)
  }

  const navigate = (destination: PageId) => {
    openLocation({
      page: destination,
      patientTargetId: null,
      patientTreatmentTargetId: null,
      paymentTargetQuery: '',
      appointmentPatientTargetId: null
    })
  }

  const openPatient = (patientId: string, treatmentId: string | null = null) => {
    openLocation({
      page: 'patients',
      patientTargetId: patientId,
      patientTreatmentTargetId: treatmentId,
      paymentTargetQuery: '',
      appointmentPatientTargetId: null
    })
  }

  const openPatientPayments = (patientNumber: string) => {
    openLocation({
      page: 'payments',
      patientTargetId: null,
      patientTreatmentTargetId: null,
      paymentTargetQuery: patientNumber,
      appointmentPatientTargetId: null
    })
  }

  const openPatientAppointments = (patientId: string) => {
    openLocation({
      page: 'appointments',
      patientTargetId: null,
      patientTreatmentTargetId: null,
      paymentTargetQuery: '',
      appointmentPatientTargetId: patientId
    })
  }

  const goBack = () => {
    const previous = navigationHistory.at(-1)
    if (!previous) return
    setNavigationHistory((history) => history.slice(0, -1))
    applyLocation(previous)
  }

  const pageContent = {
    dashboard: <DashboardPage key={`dashboard-${navigationRevision}`} onNavigate={navigate} onOpenPatient={openPatient} user={boot.session} />,
    appointments: <AppointmentsPage key={`appointments-${navigationRevision}`} user={boot.session} onOpenPatient={openPatient} initialPatientId={appointmentPatientTargetId} onContextAppointmentSaved={appointmentPatientTargetId ? goBack : undefined} />,
    patients: <PatientsPage key={`patients-${navigationRevision}`} user={boot.session} initialPatientId={patientTargetId} initialTreatmentId={patientTreatmentTargetId} onOpenPayments={openPatientPayments} onOpenAppointments={openPatientAppointments} canGoBack={navigationHistory.length > 0} onGoBack={goBack} />,
    payments: <PaymentsPage key={`payments-${navigationRevision}`} user={boot.session} onOpenPatient={openPatient} initialQuery={paymentTargetQuery} canGoBack={navigationHistory.length > 0} onGoBack={goBack} />,
    inventory: <InventoryPage key={`inventory-${navigationRevision}`} user={boot.session} />,
    archive: <ArchivePage key={`archive-${navigationRevision}`} />,
    audit: <AuditPage key={`audit-${navigationRevision}`} />,
    settings: <SettingsPage key={`settings-${navigationRevision}`} onClinicUpdated={refreshClinic} />
  }[page]

  void language

  return (
    <AppShell
      page={page}
      onNavigate={navigate}
      canGoBack={navigationHistory.length > 0}
      onGoBack={goBack}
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
