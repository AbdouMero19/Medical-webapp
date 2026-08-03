import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Plus, Shield, UserRound, UserX } from 'lucide-react'
import type { Role, UserAccount } from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { formatDateTime } from '../../lib/format'
import { isDoctorRole, roleLabel } from '../../lib/roles'

export function UserSettings() {
  const notify = useToast()
  const [users, setUsers] = useState<UserAccount[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<Role>('assistant')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const result = await window.clinic.listUsers()
    if (result.ok) setUsers(result.data)
  }, [])
  useEffect(() => { void load() }, [load])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setSaving(true)
      unwrap(await window.clinic.createUser({ username, displayName, password, role }))
      notify('Compte utilisateur créé.')
      setModalOpen(false)
      setUsername('')
      setDisplayName('')
      setPassword('')
      await load()
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  const toggle = async (user: UserAccount) => {
    try {
      unwrap(await window.clinic.toggleUser({ id: user.id, isActive: !user.isActive }))
      notify(user.isActive ? 'Compte désactivé.' : 'Compte activé.')
      await load()
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  return (
    <>
      <div className="settings-section-heading">
        <div><h2>Comptes et permissions</h2><p>Chaque personne doit utiliser son propre accès.</p></div>
        <Button size="sm" icon={<Plus size={15} />} onClick={() => setModalOpen(true)}>
          Nouveau compte
        </Button>
      </div>
      <div className="settings-list">
        {users.map((user) => (
          <div className={!user.isActive ? 'settings-row settings-row--muted' : 'settings-row'} key={user.id}>
            <span className={`settings-user-icon ${isDoctorRole(user.role) ? 'settings-user-icon--doctor' : ''}`}>
              {isDoctorRole(user.role) ? <Shield size={17} /> : <UserRound size={17} />}
            </span>
            <div>
              <strong>{user.displayName}</strong>
              <span>@{user.username} · {roleLabel(user.role)}</span>
            </div>
            <span>{user.lastLoginAt ? `Vu ${formatDateTime(user.lastLoginAt)}` : 'Jamais connecté'}</span>
            <span className={user.isActive ? 'active-chip' : 'inactive-chip'}>
              {user.isActive ? 'Actif' : 'Désactivé'}
            </span>
            <button className="icon-button" onClick={() => toggle(user)} title="Activer / désactiver">
              <UserX size={16} />
            </button>
          </div>
        ))}
      </div>
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Nouveau compte"
        description="L’assistant peut gérer rendez-vous, traitements et paiements, sans accès aux antécédents médicaux ni aux exports."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Annuler</Button>
            <Button type="submit" form="user-form" loading={saving}>Créer le compte</Button>
          </>
        }
      >
        <form id="user-form" className="stack-form" onSubmit={submit}>
          <Field label="Nom affiché" required>
            <Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} required />
          </Field>
          <Field label="Nom d’utilisateur" required>
            <Input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              minLength={3}
              required
            />
          </Field>
          <Field label="Mot de passe" hint="Au moins 4 caractères" required>
            <Input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={4}
              required
            />
          </Field>
          <Field label="Rôle" required>
            <Select value={role} onChange={(event) => setRole(event.target.value as Role)}>
              <option value="assistant">Assistant(e)</option>
              <option value="doctor">Docteur</option>
              <option value="chief_doctor">Chef docteur</option>
            </Select>
          </Field>
        </form>
      </Modal>
    </>
  )
}
