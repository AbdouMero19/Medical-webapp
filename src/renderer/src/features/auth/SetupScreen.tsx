import { useState, type FormEvent } from 'react'
import {
  ArrowRight,
  CalendarCheck,
  Check,
  DatabaseBackup,
  LockKeyhole,
  ShieldCheck
} from 'lucide-react'
import { DEFAULT_CLINIC_NAME } from '../../../../shared/branding'
import type { SessionUser, SetupInput } from '../../../../shared/types'
import { BrandingConfigurator, type BrandingValue } from '../../components/branding/BrandingConfigurator'
import { ClinicBrand } from '../../components/branding/ClinicBrand'
import { Button } from '../../components/ui/Button'
import { Field, Input } from '../../components/ui/FormField'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { normalizePhoneInput } from '../../lib/phone'

export function SetupScreen({
  onComplete,
  onRestored
}: {
  onComplete: (session: SessionUser) => void
  onRestored: () => void
}) {
  const notify = useToast()
  const [step, setStep] = useState(1)
  const [saving, setSaving] = useState(false)
  const [restorePassword, setRestorePassword] = useState('')
  const [restoreFilePath, setRestoreFilePath] = useState('')
  const [restoring, setRestoring] = useState(false)
  const [form, setForm] = useState<SetupInput>({
    clinicName: DEFAULT_CLINIC_NAME,
    doctorName: '',
    password: '',
    phone: '',
    address: ''
  })

  const branding: BrandingValue = {
    logoDataUrl: form.logoDataUrl || null,
    useLogoColors: Boolean(form.useLogoColors),
    brandTheme: form.brandTheme || null
  }

  const update = (key: keyof SetupInput, value: string) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (step === 1) {
      setStep(2)
      return
    }
    try {
      setSaving(true)
      const session = unwrap(await window.clinic.setup(form))
      notify('Votre cabinet est prêt.')
      onComplete(session)
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  const restore = async () => {
    if (!restoreFilePath) {
      notify('Choisissez d’abord le fichier de sauvegarde.', 'error')
      return
    }
    if (restorePassword.length < 4) {
      notify('Le mot de passe de la sauvegarde doit contenir au moins 4 caractères.', 'error')
      return
    }
    try {
      setRestoring(true)
      const result = unwrap(await window.clinic.restoreBackup({
        filePath: restoreFilePath,
        backupPassword: restorePassword
      }))
      if (result.restored) {
        notify('Cabinet restauré. Connectez-vous avec votre compte.')
        onRestored()
      }
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setRestoring(false)
    }
  }

  const chooseRestoreFile = async () => {
    try {
      const selected = unwrap(await window.clinic.chooseBackupFile())
      if (selected) setRestoreFilePath(selected)
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-visual">
        <ClinicBrand className="clinic-brand--auth" />
        <div className="auth-visual__content">
          <span className="auth-kicker">Gestion locale, sereine et fiable</span>
          <h1>Tout votre cabinet,<br />simplement organisé.</h1>
          <p>
            Une application pensée pour le quotidien du cabinet, avec vos données
            chiffrées et conservées sur votre ordinateur.
          </p>
          <div className="auth-benefits">
            <div><CalendarCheck /><span><strong>Planning clair</strong>Vos rendez-vous en un regard</span></div>
            <div><ShieldCheck /><span><strong>Accès maîtrisés</strong>Docteur et assistant bien séparés</span></div>
            <div><DatabaseBackup /><span><strong>Sauvegardes vérifiées</strong>Une restauration simple en cas de besoin</span></div>
          </div>
        </div>
        <span className="auth-visual__foot">Conçu pour les cabinets dentaires en Algérie</span>
      </section>

      <section className="auth-panel">
        <div className="auth-panel__inner">
          <div className="setup-progress">
            <span className={step >= 1 ? 'active' : ''}>{step > 1 ? <Check size={14} /> : '1'}</span>
            <i className={step > 1 ? 'active' : ''} />
            <span className={step >= 2 ? 'active' : ''}>2</span>
          </div>
          <div className="auth-heading">
            <span className="auth-heading__icon"><LockKeyhole size={20} /></span>
            <div>
              <span className="overline">Première utilisation</span>
              <h2>{step === 1 ? 'Configurons votre cabinet' : 'Créez le compte docteur'}</h2>
              <p>
                {step === 1
                  ? 'Ces informations apparaîtront dans l’application et les documents.'
                  : 'Ce compte aura la maîtrise des dossiers, utilisateurs et sauvegardes.'}
              </p>
            </div>
          </div>

          <form onSubmit={submit} className="auth-form">
            {step === 1 ? (
              <>
                <Field label="Nom du cabinet" required>
                  <Input
                    value={form.clinicName}
                    onChange={(event) => update('clinicName', event.target.value)}
                    placeholder="Cabinet dentaire El Amal"
                    autoFocus
                    required
                  />
                </Field>
                <Field label="Nom du docteur" required>
                  <Input
                    value={form.doctorName}
                    onChange={(event) => update('doctorName', event.target.value)}
                    placeholder="Dr. Nom Prénom"
                    required
                  />
                </Field>
                <div className="form-grid form-grid--2">
                  <Field label="Téléphone">
                    <Input
                      value={form.phone}
                      onChange={(event) => update('phone', normalizePhoneInput(event.target.value))}
                      placeholder="0550 00 00 00"
                    />
                  </Field>
                  <Field label="Wilaya / adresse">
                    <Input
                      value={form.address}
                      onChange={(event) => update('address', event.target.value)}
                      placeholder="Alger"
                    />
                  </Field>
                </div>
                <BrandingConfigurator
                  clinicName={form.clinicName}
                  value={branding}
                  onChange={(value) => setForm((current) => ({ ...current, ...value }))}
                />
              </>
            ) : (
              <>
                <Field label="Mot de passe" hint="Au moins 4 caractères" required>
                  <Input
                    value={form.password}
                    onChange={(event) => update('password', event.target.value)}
                    type="password"
                    autoComplete="new-password"
                    minLength={4}
                    autoFocus
                    required
                  />
                </Field>
                <div className="secure-note">
                  <ShieldCheck size={18} />
                  <span>La base de données sera chiffrée dès sa création.</span>
                </div>
              </>
            )}
            <div className="auth-form__actions">
              {step === 2 && (
                <Button type="button" variant="ghost" onClick={() => setStep(1)}>
                  Retour
                </Button>
              )}
              <Button
                type="submit"
                loading={saving}
                icon={!saving && <ArrowRight size={17} />}
              >
                {step === 1 ? 'Continuer' : 'Créer le cabinet'}
              </Button>
            </div>
          </form>

          <div className="restore-strip">
            <div>
              <strong>Vous changez d’ordinateur ?</strong>
              <span>Choisissez la copie, puis utilisez le mot de passe qui l’a chiffrée.</span>
            </div>
            <div className="restore-file-choice">
              <Button type="button" variant="secondary" size="sm" onClick={chooseRestoreFile}>
                Choisir une sauvegarde
              </Button>
              <span>{restoreFilePath ? restoreFilePath.split(/[\\/]/).pop() : 'Aucun fichier sélectionné'}</span>
            </div>
            <div className="restore-strip__controls">
              <Input
                type="password"
                placeholder="Mot de passe de cette sauvegarde"
                value={restorePassword}
                onChange={(event) => setRestorePassword(event.target.value)}
                minLength={4}
              />
              <Button
                variant="secondary"
                size="sm"
                loading={restoring}
                onClick={restore}
                disabled={!restoreFilePath}
              >
                Restaurer
              </Button>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
