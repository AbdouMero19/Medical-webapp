import {
  Archive,
  ArrowLeft,
  CalendarDays,
  Clock3,
  ClipboardList,
  LayoutDashboard,
  LockKeyhole,
  Package,
  Settings,
  ShieldCheck,
  SquarePen,
  UsersRound,
  WalletCards
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { ClinicSettings, SessionUser } from '../../../../shared/types'
import { ClinicBrand } from '../branding/ClinicBrand'
import { roleLabel } from '../../lib/roles'
import { OwnProfileModal } from '../../features/users/OwnProfileModal'
import { useLanguage } from '../../i18n/LanguageProvider'

export type PageId = 'dashboard' | 'appointments' | 'patients' | 'payments' | 'inventory' | 'archive' | 'audit' | 'settings'

interface AppShellProps {
  page: PageId
  onNavigate: (page: PageId) => void
  canGoBack: boolean
  onGoBack: () => void
  onLock: () => void
  onUserUpdated: (user: SessionUser) => void
  user: SessionUser
  clinic: ClinicSettings
  children: ReactNode
}

const primaryNavigation: Array<{
  id: PageId
  label: string
  icon: typeof LayoutDashboard
  chiefOnly?: boolean
}> = [
  { id: 'dashboard', label: 'Vue d’ensemble', icon: LayoutDashboard },
  { id: 'appointments', label: 'Calendrier', icon: CalendarDays },
  { id: 'patients', label: 'Patients', icon: UsersRound },
  { id: 'payments', label: 'Paiements', icon: WalletCards },
  { id: 'inventory', label: 'Inventaire & Équipements', icon: Package },
  { id: 'archive', label: 'Archives', icon: Archive, chiefOnly: true },
  { id: 'audit', label: 'Journal d’activité', icon: ShieldCheck }
]

export function AppShell({
  page,
  onNavigate,
  canGoBack,
  onGoBack,
  onLock,
  onUserUpdated,
  user,
  clinic,
  children
}: AppShellProps) {
  const [now, setNow] = useState(() => new Date())
  const [profileOpen, setProfileOpen] = useState(false)
  const { language, setLanguage } = useLanguage()

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const locale = language === 'en' ? 'en-DZ' : 'fr-DZ'
  const dateLabel = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(now)
  const timeLabel = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(now)

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <ClinicBrand clinic={clinic} className="clinic-brand--sidebar" showName={false} />

        <nav className="sidebar__nav">
          <span className="sidebar__label">Espace de travail</span>
          {primaryNavigation
            .filter((item) => {
              if (item.chiefOnly) return user.role === 'chief_doctor'
              return true
            })
            .map((item) => (
              <button
                key={item.id}
                className={page === item.id ? 'nav-item nav-item--active' : 'nav-item'}
                onClick={() => onNavigate(item.id)}
              >
                <item.icon size={19} strokeWidth={1.8} />
                <span>{item.label}</span>
              </button>
            ))}
        </nav>

        <div className="sidebar__bottom">
          {user.role === 'chief_doctor' && (
            <button
              className={page === 'settings' ? 'nav-item nav-item--active' : 'nav-item'}
              onClick={() => onNavigate('settings')}
            >
              <Settings size={19} strokeWidth={1.8} />
              <span>Paramètres</span>
            </button>
          )}
          <div className="user-card">
            <div className="avatar">{user.displayName.slice(0, 2).toUpperCase()}</div>
            <div className="user-card__identity">
              <strong title={user.displayName}>{user.displayName}</strong>
              <span>{roleLabel(user.role)}</span>
              {user.phone && <small title={user.phone}>{user.phone}</small>}
            </div>
            <div className="user-card__actions">
              <button className="icon-button icon-button--dark" onClick={() => setProfileOpen(true)} title="Modifier mes informations">
                <SquarePen size={15} />
              </button>
              <button className="icon-button icon-button--dark" onClick={onLock} title="Verrouiller">
                <LockKeyhole size={16} />
              </button>
            </div>
          </div>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div className="topbar__context">
            {canGoBack && (
              <button type="button" className="topbar__return" onClick={onGoBack}>
                <ArrowLeft size={17} /> Retour
              </button>
            )}
            <div>
              <span className="topbar__eyebrow">Cabinet actuel</span>
              <div className="clinic-switcher clinic-switcher--fixed">{clinic.clinicName}</div>
            </div>
          </div>
          <div className="topbar__meta">
            <span className="topbar__app-badge" title="DentalVision">
              Dental<strong>Vision</strong>
            </span>
            <div className="language-switch" role="group" aria-label={language === 'fr' ? 'Choisir la langue' : 'Choose language'}>
              <button type="button" className={language === 'fr' ? 'is-active' : ''} onClick={() => setLanguage('fr')}>FR</button>
              <button type="button" className={language === 'en' ? 'is-active' : ''} onClick={() => setLanguage('en')}>EN</button>
            </div>
            <div className="topbar__datetime">
              <Clock3 size={17} />
              <span><strong>{timeLabel}</strong><small>{dateLabel}</small></span>
            </div>
            <div className="topbar__security">
              <ClipboardList size={16} />
              Données locales chiffrées
            </div>
          </div>
        </header>
        <div className="workspace__content">{children}</div>
      </main>
      <OwnProfileModal
        open={profileOpen}
        user={user}
        onClose={() => setProfileOpen(false)}
        onUpdated={onUserUpdated}
      />
    </div>
  )
}
