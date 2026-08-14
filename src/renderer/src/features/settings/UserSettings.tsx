import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { KeyRound, Plus, Shield, UserRound, UserX } from 'lucide-react'
import type { Role, UserAccount } from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { normalizePhoneInput } from '../../lib/phone'
import { formatDateTime } from '../../lib/format'
import { isDoctorRole, roleLabel } from '../../lib/roles'

export function UserSettings() {
  const notify = useToast()
  const [users, setUsers] = useState<UserAccount[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<Role>('assistant')
  const [saving, setSaving] = useState(false)
  const [passwordUser, setPasswordUser] = useState<UserAccount | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)

  const load = useCallback(async () => {
    const result = await window.clinic.listUsers()
    if (result.ok) setUsers(result.data)
  }, [])
  useEffect(() => { void load() }, [load])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setSaving(true)
      unwrap(await window.clinic.createUser({ displayName, phone, password, role }))
      notify('Compte utilisateur créé.')
      setModalOpen(false)
      setDisplayName('')
      setPhone('')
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

  const closePasswordModal = () => {
    setPasswordUser(null)
    setNewPassword('')
    setPasswordConfirmation('')
  }

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault()
    if (!passwordUser) return
    if (newPassword !== passwordConfirmation) {
      notify('Les deux nouveaux mots de passe ne correspondent pas.', 'error')
      return
    }
    try {
      setChangingPassword(true)
      unwrap(await window.clinic.changeUserPassword({
        id: passwordUser.id,
        newPassword
      }))
      notify(`Mot de passe de ${passwordUser.displayName} modifié.`)
      closePasswordModal()
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setChangingPassword(false)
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
              <span>{roleLabel(user.role)}{user.phone ? ` · ${user.phone}` : ''}</span>
            </div>
            <span>{user.lastLoginAt ? `Vu ${formatDateTime(user.lastLoginAt)}` : 'Jamais connecté'}</span>
            <span className={user.isActive ? 'active-chip' : 'inactive-chip'}>
              {user.isActive ? 'Actif' : 'Désactivé'}
            </span>
            <div className="settings-row__actions">
              <button className="icon-button" onClick={() => setPasswordUser(user)} title="Définir un nouveau mot de passe">
                <KeyRound size={16} />
              </button>
              <button className="icon-button" onClick={() => toggle(user)} title="Activer / désactiver">
                <UserX size={16} />
              </button>
            </div>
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
          <Field label="Nom" required>
            <Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} required />
          </Field>
          <Field label="Téléphone">
            <Input
              value={phone}
              onChange={(event) => setPhone(normalizePhoneInput(event.target.value))}
              maxLength={50}
              placeholder="0550 00 00 00"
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
      <Modal
        open={Boolean(passwordUser)}
        onClose={() => !changingPassword && closePasswordModal()}
        title="Changer le mot de passe"
        description={passwordUser
          ? `Définissez un nouveau mot de passe pour ${passwordUser.displayName}. Le mot de passe actuel n’est jamais affiché.`
          : ''}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={closePasswordModal} disabled={changingPassword}>Annuler</Button>
            <Button type="submit" form="change-password-form" loading={changingPassword}>Enregistrer</Button>
          </>
        }
      >
        <form id="change-password-form" className="stack-form" onSubmit={submitPassword}>
          <Field label="Nouveau mot de passe" hint="Au moins 4 caractères" required>
            <Input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              minLength={4}
              autoComplete="new-password"
              autoFocus
              required
            />
          </Field>
          <Field label="Confirmer le nouveau mot de passe" required>
            <Input
              type="password"
              value={passwordConfirmation}
              onChange={(event) => setPasswordConfirmation(event.target.value)}
              minLength={4}
              autoComplete="new-password"
              required
            />
          </Field>
        </form>
      </Modal>
    </>
  )
}
