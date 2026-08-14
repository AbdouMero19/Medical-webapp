import { useEffect, useState, type FormEvent } from 'react'
import type {
  PatientDetail,
  PatientInput,
  Role
} from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { normalizePhoneInput } from '../../lib/phone'
import { isDoctorRole } from '../../lib/roles'

const emptyPatient: PatientInput = {
  firstName: '',
  lastName: '',
  phone: '',
  isComplete: true,
  email: '',
  dateOfBirth: null,
  gender: null,
  address: '',
  occupation: '',
  emergencyContact: '',
  allergies: '',
  chronicConditions: '',
  medications: '',
  medicalNotes: ''
}

export function PatientForm({
  open,
  onClose,
  onSaved,
  role,
  patient
}: {
  open: boolean
  onClose: () => void
  onSaved: (id: string) => void
  role: Role
  patient?: PatientDetail | null
}) {
  const notify = useToast()
  const [form, setForm] = useState<PatientInput>(emptyPatient)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setForm(patient
      ? {
          firstName: patient.firstName,
          lastName: patient.lastName,
          phone: patient.phone,
          isComplete: !patient.isIncomplete,
          email: patient.email,
          dateOfBirth: patient.dateOfBirth,
          gender: patient.gender,
          address: patient.address,
          occupation: patient.occupation,
          emergencyContact: patient.emergencyContact,
          allergies: patient.allergies,
          chronicConditions: patient.chronicConditions,
          medications: patient.medications,
          medicalNotes: patient.medicalNotes
        }
      : emptyPatient)
  }, [open, patient])

  const update = <K extends keyof PatientInput>(key: K, value: PatientInput[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setSaving(true)
      if (patient) {
        unwrap(await window.clinic.updatePatient({ ...form, id: patient.id }))
        notify('Dossier patient mis à jour.')
        onSaved(patient.id)
      } else {
        const result = unwrap(await window.clinic.createPatient(form))
        notify('Nouveau patient enregistré.')
        onSaved(result.id)
      }
      onClose()
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={patient ? 'Modifier le dossier' : 'Nouveau patient'}
      description="Les champs cliniques sont visibles uniquement par le docteur."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button type="submit" form="patient-form" loading={saving}>
            Enregistrer
          </Button>
        </>
      }
    >
      <form id="patient-form" className="stack-form" onSubmit={submit}>
        <button
          type="button"
          role="switch"
          aria-checked={form.isComplete !== false}
          aria-label="Dossier patient complet"
          className={`patient-completion-switch ${form.isComplete !== false ? 'is-active' : ''}`}
          onClick={() => update('isComplete', form.isComplete === false)}
        >
          <span className="patient-completion-switch__track"><i /></span>
          <span>
            <strong>{form.isComplete !== false ? 'Dossier complet' : 'Dossier à compléter'}</strong>
            <small>
              {form.isComplete !== false
                ? 'Les informations nécessaires ont été vérifiées.'
                : 'Le dossier restera signalé dans la liste et le calendrier.'}
            </small>
          </span>
        </button>
        <div className="form-section">
          <span className="form-section__title">Identité et contact</span>
          <div className="form-grid form-grid--2">
            <Field label="Nom" required>
              <Input
                value={form.lastName}
                onChange={(event) => update('lastName', event.target.value)}
                required
                autoFocus
              />
            </Field>
            <Field label="Prénom" required>
              <Input
                value={form.firstName}
                onChange={(event) => update('firstName', event.target.value)}
                required
              />
            </Field>
            <Field label="Téléphone">
              <Input
                value={form.phone}
                onChange={(event) => update('phone', normalizePhoneInput(event.target.value))}
                placeholder="0550 00 00 00"
              />
            </Field>
            <Field label="E-mail">
              <Input
                type="email"
                value={form.email}
                onChange={(event) => update('email', event.target.value)}
              />
            </Field>
            <Field label="Date de naissance">
              <Input
                type="date"
                value={form.dateOfBirth || ''}
                onChange={(event) => update('dateOfBirth', event.target.value || null)}
              />
            </Field>
            <Field label="Sexe">
              <Select
                value={form.gender || ''}
                onChange={(event) => update('gender', event.target.value || null)}
              >
                <option value="">Non renseigné</option>
                <option value="female">Femme</option>
                <option value="male">Homme</option>
                <option value="other">Autre</option>
              </Select>
            </Field>
            <Field label="Profession">
              <Input
                value={form.occupation}
                onChange={(event) => update('occupation', event.target.value)}
              />
            </Field>
            <Field label="Contact d’urgence">
              <Input
                value={form.emergencyContact}
                onChange={(event) => update('emergencyContact', event.target.value)}
                placeholder="Nom et téléphone"
              />
            </Field>
          </div>
          <Field label="Adresse">
            <Input
              value={form.address}
              onChange={(event) => update('address', event.target.value)}
            />
          </Field>
        </div>

        {isDoctorRole(role) && (
          <div className="form-section form-section--clinical">
            <span className="form-section__title">Informations médicales</span>
            <div className="form-grid form-grid--2">
              <Field label="Allergies">
                <Textarea
                  rows={2}
                  value={form.allergies}
                  onChange={(event) => update('allergies', event.target.value)}
                  placeholder="Aucune allergie connue"
                />
              </Field>
              <Field label="Maladies chroniques">
                <Textarea
                  rows={2}
                  value={form.chronicConditions}
                  onChange={(event) => update('chronicConditions', event.target.value)}
                />
              </Field>
              <Field label="Médicaments actuels">
                <Textarea
                  rows={2}
                  value={form.medications}
                  onChange={(event) => update('medications', event.target.value)}
                />
              </Field>
              <Field label="Note médicale">
                <Textarea
                  rows={2}
                  value={form.medicalNotes}
                  onChange={(event) => update('medicalNotes', event.target.value)}
                />
              </Field>
            </div>
          </div>
        )}
      </form>
    </Modal>
  )
}
