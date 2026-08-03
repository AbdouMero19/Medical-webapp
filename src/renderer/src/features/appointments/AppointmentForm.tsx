import { useEffect, useState, type FormEvent } from 'react'
import type {
  Appointment,
  AppointmentInput,
  PatientSummary,
  PublicUser,
  SessionUser
} from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { dateTimeInputValue } from '../../lib/format'

type PatientMode = 'registered' | 'without_record'
type StartPart = 'date' | 'hour' | 'minute'

const APPOINTMENT_HOURS = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))
const APPOINTMENT_MINUTES = ['00', '15', '30', '45']

function quarterHourDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value.slice(0, 16)
  date.setMinutes(Math.round(date.getMinutes() / 15) * 15, 0, 0)
  return dateTimeInputValue(date)
}

function splitPatientName(value: string): { firstName: string; lastName: string } {
  const parts = value.trim().split(/\s+/).filter(Boolean)
  return {
    firstName: parts[0] || '',
    lastName: parts.slice(1).join(' ')
  }
}

export function AppointmentForm({
  open,
  onClose,
  onSaved,
  appointment,
  initialDate,
  initialStartAt,
  initialDoctorId,
  user
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
  appointment?: Appointment | null
  initialDate?: string
  initialStartAt?: string
  initialDoctorId?: string
  user: SessionUser
}) {
  const notify = useToast()
  const [patients, setPatients] = useState<PatientSummary[]>([])
  const [doctors, setDoctors] = useState<PublicUser[]>([])
  const [saving, setSaving] = useState(false)
  const [patientMode, setPatientMode] = useState<PatientMode>('registered')
  const defaultDoctorId = user.role === 'doctor'
    ? user.id
    : initialDoctorId || (user.role === 'chief_doctor' ? user.id : '')
  const [form, setForm] = useState<AppointmentInput>({
    patientId: null,
    doctorId: defaultDoctorId,
    guestFirstName: '',
    guestLastName: '',
    guestName: '',
    guestPhone: '',
    startAt: dateTimeInputValue(),
    durationMinutes: 30,
    reason: '',
    notes: ''
  })

  useEffect(() => {
    if (!open) return
    void window.clinic.listPatients().then((result) => {
      if (result.ok) setPatients(result.data)
    })
    void window.clinic.listDoctors().then((result) => {
      if (result.ok) setDoctors(result.data)
    })
    if (appointment) {
      const mode = appointment.patientId ? 'registered' : 'without_record'
      const legacyGuest = splitPatientName(appointment.patientName)
      setPatientMode(mode)
      setForm({
        id: appointment.id,
        doctorId: appointment.doctorId,
        patientId: appointment.patientId,
        guestFirstName: mode === 'without_record' ? legacyGuest.firstName : '',
        guestLastName: mode === 'without_record' ? legacyGuest.lastName : '',
        guestName: mode === 'without_record' ? appointment.patientName : '',
        guestPhone: mode === 'without_record' ? appointment.phone : '',
        startAt: quarterHourDateTime(appointment.startAt),
        durationMinutes: appointment.durationMinutes,
        reason: appointment.reason,
        notes: appointment.notes
      })
    } else {
      const now = new Date()
      const time = `${String(Math.max(8, now.getHours() + 1)).padStart(2, '0')}:00`
      setPatientMode('registered')
      setForm({
        patientId: null,
        doctorId: defaultDoctorId,
        guestFirstName: '',
        guestLastName: '',
        guestName: '',
        guestPhone: '',
        startAt: initialStartAt || `${initialDate || dateTimeInputValue().slice(0, 10)}T${time}`,
        durationMinutes: 30,
        reason: '',
        notes: ''
      })
    }
  }, [open, appointment, defaultDoctorId, initialDate, initialStartAt, user])

  const update = <K extends keyof AppointmentInput>(key: K, value: AppointmentInput[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const updateStartPart = (part: StartPart, value: string) => {
    setForm((current) => {
      const [date = dateTimeInputValue().slice(0, 10), time = '09:00'] = current.startAt.split('T')
      const [hour = '09', minute = '00'] = time.split(':')
      const nextDate = part === 'date' ? value : date
      const nextHour = part === 'hour' ? value : hour
      const nextMinute = part === 'minute' ? value : minute
      return { ...current, startAt: `${nextDate}T${nextHour}:${nextMinute}` }
    })
  }

  const changePatientMode = (mode: PatientMode) => {
    setPatientMode(mode)
    setForm((current) => ({
      ...current,
      patientId: null,
      guestFirstName: '',
      guestLastName: '',
      guestName: '',
      guestPhone: ''
    }))
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setSaving(true)
      unwrap(await window.clinic.saveAppointment(form))
      notify(appointment ? 'Rendez-vous modifié.' : 'Rendez-vous planifié.')
      onSaved()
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
      title={appointment ? 'Modifier le rendez-vous' : 'Nouveau rendez-vous'}
      description="Le planning vérifiera automatiquement les chevauchements."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button type="submit" form="appointment-form" loading={saving}>
            {appointment ? 'Enregistrer' : 'Planifier'}
          </Button>
        </>
      }
    >
      <form id="appointment-form" className="stack-form" onSubmit={submit}>
        {user.role !== 'doctor' && (
          <Field label="Docteur concerné" required>
            <Select
              value={form.doctorId || ''}
              onChange={(event) => update('doctorId', event.target.value)}
              required
            >
              <option value="">Sélectionner un docteur…</option>
              {doctors.map((doctor) => (
                <option key={doctor.id} value={doctor.id}>
                  {doctor.displayName}{doctor.role === 'chief_doctor' ? ' · Chef docteur' : ''}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <fieldset className="patient-mode">
          <legend>Type de patient</legend>
          <div className="patient-mode__options">
            <button
              type="button"
              className={patientMode === 'registered' ? 'is-active' : ''}
              onClick={() => changePatientMode('registered')}
            >
              Patient avec dossier
              <small>Lier le rendez-vous à une fiche existante</small>
            </button>
            <button
              type="button"
              className={patientMode === 'without_record' ? 'is-active' : ''}
              onClick={() => changePatientMode('without_record')}
            >
            Patient sans dossier
              <small>Créer un dossier provisoire à compléter</small>
            </button>
          </div>
        </fieldset>

        {patientMode === 'registered' ? (
          <Field label="Dossier patient" required>
            <Select
              value={form.patientId || ''}
              onChange={(event) => update('patientId', event.target.value || null)}
              required
            >
              <option value="">Sélectionner un patient…</option>
              {patients.map((patient) => (
                <option key={patient.id} value={patient.id}>
                  {patient.lastName} {patient.firstName} · {patient.patientNumber}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <div className="form-grid form-grid--2">
            <Field label="Prénom" required>
              <Input
                value={form.guestFirstName || ''}
                onChange={(event) => update('guestFirstName', event.target.value)}
                placeholder="Ex. Amine"
                required
              />
            </Field>
            <Field label="Nom" required>
              <Input
                value={form.guestLastName || ''}
                onChange={(event) => update('guestLastName', event.target.value)}
                placeholder="Ex. Benali"
                required
              />
            </Field>
            <Field label="Téléphone" required>
              <Input
                type="tel"
                value={form.guestPhone || ''}
                onChange={(event) => update('guestPhone', event.target.value)}
                placeholder="Ex. 0550 00 00 00"
                required
              />
            </Field>
          </div>
        )}
        <div className="appointment-schedule-grid">
          <Field label="Date" required>
            <Input type="date" value={form.startAt.slice(0, 10)} onChange={(event) => updateStartPart('date', event.target.value)} required />
          </Field>
          <Field label="Heure" required>
            <Select value={form.startAt.slice(11, 13)} onChange={(event) => updateStartPart('hour', event.target.value)} required>
              {APPOINTMENT_HOURS.map((hour) => <option key={hour} value={hour}>{hour} h</option>)}
            </Select>
          </Field>
          <Field label="Minutes" required>
            <Select value={form.startAt.slice(14, 16)} onChange={(event) => updateStartPart('minute', event.target.value)} required>
              {APPOINTMENT_MINUTES.map((minute) => <option key={minute} value={minute}>{minute}</option>)}
            </Select>
          </Field>
          <Field label="Durée" required>
            <Select
              value={form.durationMinutes}
              onChange={(event) => update('durationMinutes', Number(event.target.value))}
            >
              {[15, 20, 30, 45, 60, 90, 120].map((duration) => (
                <option key={duration} value={duration}>{duration} minutes</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Motif de la visite (optionnel)">
          <Input
            value={form.reason}
            onChange={(event) => update('reason', event.target.value)}
            placeholder="Consultation, contrôle, douleur…"
          />
        </Field>
        <Field label="Note interne">
          <Textarea
            rows={3}
            value={form.notes}
            onChange={(event) => update('notes', event.target.value)}
            placeholder="Informations utiles pour l’équipe…"
          />
        </Field>
      </form>
    </Modal>
  )
}
