import { useState, type FormEvent } from 'react'
import { KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react'
import { ClinicBrand } from '../../components/branding/ClinicBrand'
import { Button } from '../../components/ui/Button'
import { Field, Input } from '../../components/ui/FormField'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'

export function DeveloperAccessScreen({ onActivated }: { onActivated: () => void }) {
  const notify = useToast()
  const [code, setCode] = useState('')
  const [working, setWorking] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setWorking(true)
      unwrap(await window.clinic.activateDeveloperAccess(code))
      notify('Accès autorisé. Vous pouvez configurer le cabinet.')
      onActivated()
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setWorking(false)
    }
  }

  return (
    <main className="auth-layout developer-access">
      <section className="auth-visual">
        <ClinicBrand className="clinic-brand--auth" />
        <div className="auth-visual__content">
          <span className="auth-kicker">Activation de la première installation</span>
          <h1>Une installation autorisée,<br />avant toute configuration.</h1>
          <p>
            Le code n’est demandé qu’une seule fois sur cet ordinateur, avant la création
            ou la restauration du cabinet.
          </p>
          <div className="auth-benefits">
            <div><ShieldCheck /><span><strong>Accès contrôlé</strong>L’installation doit être remise par le développeur</span></div>
            <div><LockKeyhole /><span><strong>Données intactes</strong>Aucune donnée patient n’existe encore à cette étape</span></div>
          </div>
        </div>
        <span className="auth-visual__foot">Code fourni par le développeur de l’application</span>
      </section>

      <section className="auth-panel">
        <div className="auth-panel__inner developer-access__panel">
          <div className="auth-heading">
            <span className="auth-heading__icon"><KeyRound size={20} /></span>
            <div>
              <span className="overline">Accès développeur</span>
              <h2>Autoriser cette installation</h2>
              <p>Demandez le code à 5 chiffres au développeur avant de continuer.</p>
            </div>
          </div>
          <form className="auth-form" onSubmit={submit}>
            <Field label="Code d’accès" hint="5 chiffres" required>
              <Input
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 5))}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{5}"
                maxLength={5}
                placeholder="•••••"
                className="developer-access__input"
                autoFocus
                required
              />
            </Field>
            <Button type="submit" loading={working} icon={!working && <KeyRound size={17} />}>
              Autoriser et continuer
            </Button>
          </form>
        </div>
      </section>
    </main>
  )
}
