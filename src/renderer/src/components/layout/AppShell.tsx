import {
  Archive,
  CalendarDays,
  Clock3,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  LockKeyhole,
  Settings,
  ShieldCheck,
  Stethoscope,
  UsersRound,
  WalletCards
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { ClinicSettings, SessionUser } from '../../../../shared/types'
import { roleLabel } from '../../lib/roles'

export type PageId = 'dashboard' | 'appointments' | 'patients' | 'payments' | 'archive' | 'audit' | 'settings'

interface AppShellProps {
  page: PageId
  onNavigate: (page: PageId) => void
  onLock: () => void
  user: SessionUser
  clinic: ClinicSettings
  children: ReactNode
}

const primaryNavigation: Array<{
  id: PageId
  label: string
  icon: typeof LayoutDashboard
  chiefOnly?: boolean
  clinicalOnly?: boolean
}> = [
  { id: 'dashboard', label: 'Vue d’ensemble', icon: LayoutDashboard },
  { id: 'appointments', label: 'Calendrier', icon: CalendarDays },
  { id: 'patients', label: 'Patients', icon: UsersRound },
  { id: 'payments', label: 'Paiements', icon: WalletCards, clinicalOnly: true },
  { id: 'archive', label: 'Archives', icon: Archive, chiefOnly: true },
  { id: 'audit', label: 'Journal d’activité', icon: ShieldCheck }
]

export function AppShell({
  page,
  onNavigate,
  onLock,
  user,
  clinic,
  children
}: AppShellProps) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const dateLabel = new Intl.DateTimeFormat('fr-DZ', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(now)
  const timeLabel = new Intl.DateTimeFormat('fr-DZ', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(now)

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand__mark"><Stethoscope size={22} /></div>
          <div>
            <strong>Dentia</strong>
            <span>Cabinet</span>
          </div>
        </div>

        <nav className="sidebar__nav">
          <span className="sidebar__label">Espace de travail</span>
          {primaryNavigation
            .filter((item) => {
              if (item.chiefOnly) return user.role === 'chief_doctor'
              if (item.clinicalOnly) return user.role !== 'assistant'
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
              <strong>{user.displayName}</strong>
              <span>{roleLabel(user.role)}</span>
            </div>
            <button className="icon-button icon-button--dark" onClick={onLock} title="Verrouiller">
              <LockKeyhole size={17} />
            </button>
          </div>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div>
            <span className="topbar__eyebrow">Cabinet actuel</span>
            <button className="clinic-switcher">
              {clinic.clinicName}
              <ChevronDown size={15} />
            </button>
          </div>
          <div className="topbar__meta">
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
    </div>
  )
}
