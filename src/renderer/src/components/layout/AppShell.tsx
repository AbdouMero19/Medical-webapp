import {
  Archive,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  LockKeyhole,
  Settings,
  ShieldCheck,
  Stethoscope,
  UsersRound
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { ClinicSettings, SessionUser } from '../../../../shared/types'
import { roleLabel } from '../../lib/roles'

export type PageId = 'dashboard' | 'appointments' | 'patients' | 'archive' | 'audit' | 'settings'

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
  auditViewerOnly?: boolean
}> = [
  { id: 'dashboard', label: 'Vue d’ensemble', icon: LayoutDashboard },
  { id: 'appointments', label: 'Rendez-vous', icon: CalendarDays },
  { id: 'patients', label: 'Patients', icon: UsersRound },
  { id: 'archive', label: 'Archives', icon: Archive, chiefOnly: true },
  { id: 'audit', label: 'Journal d’activité', icon: ShieldCheck, auditViewerOnly: true }
]

export function AppShell({
  page,
  onNavigate,
  onLock,
  user,
  clinic,
  children
}: AppShellProps) {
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
              if (item.auditViewerOnly) return ['chief_doctor', 'assistant'].includes(user.role)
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
          <div className="topbar__security">
            <ClipboardList size={16} />
            Données locales chiffrées
          </div>
        </header>
        <div className="workspace__content">{children}</div>
      </main>
    </div>
  )
}
