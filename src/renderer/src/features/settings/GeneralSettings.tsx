import { useEffect, useState, type FormEvent } from 'react'
import type { ClinicSettings } from '../../../../shared/types'
import { BrandingConfigurator } from '../../components/branding/BrandingConfigurator'
import { Button } from '../../components/ui/Button'
import { Field, Input } from '../../components/ui/FormField'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { normalizePhoneInput } from '../../lib/phone'

export function GeneralSettings({ onUpdated }: { onUpdated: () => void }) {
  const notify = useToast()
  const [form, setForm] = useState<ClinicSettings | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void window.clinic.getSettings().then((result) => {
      if (result.ok) setForm(result.data)
    })
  }, [])

  if (!form) return <div className="loading-list"><i /><i /><i /></div>

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setSaving(true)
      unwrap(await window.clinic.updateSettings({
        clinicName: form.clinicName,
        doctorName: form.doctorName,
        phone: form.phone,
        address: form.address,
        logoDataUrl: form.logoDataUrl,
        useLogoColors: form.useLogoColors,
        brandTheme: form.brandTheme
      }))
      notify('Informations du cabinet enregistrées.')
      onUpdated()
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="settings-form" onSubmit={submit}>
      <div className="settings-section-heading">
        <div><h2>Informations du cabinet</h2><p>Coordonnées, logo et couleurs utilisés dans toute l’application.</p></div>
      </div>
      <div className="form-grid form-grid--2">
        <Field label="Nom du cabinet" required>
          <Input
            value={form.clinicName}
            onChange={(event) => setForm({ ...form, clinicName: event.target.value })}
            required
          />
        </Field>
        <Field label="Nom du docteur" required>
          <Input
            value={form.doctorName}
            onChange={(event) => setForm({ ...form, doctorName: event.target.value })}
            required
          />
        </Field>
        <Field label="Téléphone">
          <Input
            value={form.phone}
            onChange={(event) => setForm({ ...form, phone: normalizePhoneInput(event.target.value) })}
          />
        </Field>
        <Field label="Devise">
          <Input value="Dinar algérien (DZD)" disabled />
        </Field>
      </div>
      <Field label="Adresse">
        <Input
          value={form.address}
          onChange={(event) => setForm({ ...form, address: event.target.value })}
        />
      </Field>
      <BrandingConfigurator
        clinicName={form.clinicName}
        value={{
          logoDataUrl: form.logoDataUrl,
          useLogoColors: form.useLogoColors,
          brandTheme: form.brandTheme
        }}
        onChange={(value) => setForm({ ...form, ...value })}
      />
      <div className="settings-form__actions">
        <Button type="submit" loading={saving}>Enregistrer les modifications</Button>
      </div>
    </form>
  )
}
