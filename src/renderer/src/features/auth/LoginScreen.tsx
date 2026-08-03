import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, LockKeyhole, ShieldCheck, Stethoscope } from 'lucide-react'
import type { ClinicSettings, PublicUser, SessionUser } from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select } from '../../components/ui/FormField'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { roleLabel } from '../../lib/roles'

export function LoginScreen({
  clinic,
  onLogin
}: {
  clinic: ClinicSettings
  onLogin: (session: SessionUser) => void
}) {
  const notify = useToast()
  const [users, setUsers] = useState<PublicUser[]>([])
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const loadUsers = async () => {
      try {
        const list = unwrap(await window.clinic.listPublicUsers())
        setUsers(list)
        if (list.length > 0) {
          setUsername(list[0].username)
        }
      } catch (error) {
        notify(errorMessage(error), 'error')
      }
    }
    void loadUsers()
  }, [notify])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setLoading(true)
      const session = unwrap(await window.clinic.login({ username, password }))
      onLogin(session)
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-layout">
      <section className="login-card">
        <div className="brand brand--center">
          <div className="brand__mark"><Stethoscope size={23} /></div>
          <div><strong>Dentia</strong><span>Cabinet</span></div>
        </div>
        <div className="login-card__clinic">
          <span className="login-card__avatar">{clinic.clinicName.slice(0, 2).toUpperCase()}</span>
          <div>
            <span>Bienvenue au</span>
            <h1>{clinic.clinicName}</h1>
          </div>
        </div>
        <form className="auth-form" onSubmit={submit}>
          <Field label="Nom d’utilisateur" required>
            <Select
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoFocus
              required
            >
              {users.length === 0 && <option value="">Chargement des utilisateurs…</option>}
              {users.map((user) => (
                <option key={user.id} value={user.username}>
                  {user.displayName
                    ? `${user.displayName} · ${roleLabel(user.role)} (${user.username})`
                    : user.username}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Mot de passe" required>
            <Input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          <Button
            type="submit"
            className="button--full"
            loading={loading}
            icon={!loading && <ArrowRight size={17} />}
          >
            Ouvrir la session
          </Button>
        </form>
        <div className="login-security">
          <ShieldCheck size={18} />
          <span>
            <strong>Stockage local chiffré</strong>
            Aucune donnée patient n’est envoyée sur internet.
          </span>
        </div>
      </section>
      <footer className="login-footer">
        <LockKeyhole size={14} />
        Accès réservé au personnel autorisé
      </footer>
    </main>
  )
}
