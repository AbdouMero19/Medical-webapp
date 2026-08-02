import { useState } from 'react'
import {
  Building2,
  DatabaseBackup,
  ListPlus,
  UsersRound
} from 'lucide-react'
import { BackupSettings } from '../features/settings/BackupSettings'
import { GeneralSettings } from '../features/settings/GeneralSettings'
import { ProcedureSettings } from '../features/settings/ProcedureSettings'
import { UserSettings } from '../features/settings/UserSettings'

type SettingsTab = 'general' | 'procedures' | 'users' | 'backup'

const tabs: Array<{
  id: SettingsTab
  label: string
  description: string
  icon: typeof Building2
}> = [
  { id: 'general', label: 'Cabinet', description: 'Coordonnées et préférences', icon: Building2 },
  { id: 'procedures', label: 'Actes et prix', description: 'Catalogue de soins', icon: ListPlus },
  { id: 'users', label: 'Utilisateurs', description: 'Comptes et permissions', icon: UsersRound },
  { id: 'backup', label: 'Sauvegardes', description: 'Protection et restauration', icon: DatabaseBackup }
]

export function SettingsPage({ onClinicUpdated }: { onClinicUpdated: () => void }) {
  const [tab, setTab] = useState<SettingsTab>('general')

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <span className="overline">Administration</span>
          <h1>Paramètres</h1>
          <p>Configurez le fonctionnement de votre cabinet.</p>
        </div>
      </header>
      <section className="settings-layout">
        <nav className="settings-nav">
          {tabs.map((item) => (
            <button
              key={item.id}
              className={tab === item.id ? 'active' : ''}
              onClick={() => setTab(item.id)}
            >
              <span><item.icon size={18} /></span>
              <div><strong>{item.label}</strong><small>{item.description}</small></div>
            </button>
          ))}
        </nav>
        <article className="panel settings-content">
          {tab === 'general' && <GeneralSettings onUpdated={onClinicUpdated} />}
          {tab === 'procedures' && <ProcedureSettings />}
          {tab === 'users' && <UserSettings />}
          {tab === 'backup' && <BackupSettings />}
        </article>
      </section>
    </div>
  )
}
