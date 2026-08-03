import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CalendarPlus, Check } from 'lucide-react'
import type {
  PatientDetail,
  Treatment,
  TreatmentProgressInput,
  TreatmentStatus,
  TreatmentToothStatus
} from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import {
  dateInputValue,
  formatDateTime,
  treatmentStatusLabels,
  treatmentToothStatusLabels
} from '../../lib/format'
import { ToothIcon } from './ToothIcon'
import { TreatmentAppointmentPicker } from './TreatmentAppointmentPicker'

type ToothUpdate = TreatmentProgressInput['teeth'][number]

export function TreatmentProgressForm({
  open,
  onClose,
  onSaved,
  patient,
  treatment
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
  patient: PatientDetail
  treatment: Treatment | null
}) {
  const notify = useToast()
  const [saving, setSaving] = useState(false)
  const [progressDate, setProgressDate] = useState(dateInputValue())
  const [appointmentId, setAppointmentId] = useState('')
  const [generalNotes, setGeneralNotes] = useState('')
  const [statusAfter, setStatusAfter] = useState<TreatmentStatus>('in_progress')
  const [updates, setUpdates] = useState<ToothUpdate[]>([])
  const [scheduleNext, setScheduleNext] = useState(false)
  const [nextDate, setNextDate] = useState('')
  const [nextTime, setNextTime] = useState('09:00')
  const [nextDuration, setNextDuration] = useState(30)
  const [nextReason, setNextReason] = useState('Suite du traitement')
  const [pickerOpen, setPickerOpen] = useState(false)

  useEffect(() => {
    if (!open || !treatment) return
    setProgressDate(dateInputValue())
    setAppointmentId('')
    setGeneralNotes('')
    setStatusAfter(treatment.status === 'planned' ? 'in_progress' : treatment.status)
    setUpdates([])
    setScheduleNext(false)
    setNextDate('')
    setNextTime('09:00')
    setNextDuration(30)
    setNextReason(`Suite · ${treatment.title}`)
    setPickerOpen(false)
  }, [open, treatment])

  const appointments = useMemo(() => treatment
    ? patient.appointments.filter((appointment) =>
        appointment.doctorId === treatment.doctorId
        && !['cancelled', 'missed', 'completed'].includes(appointment.status)
      )
    : [], [patient.appointments, treatment])

  if (!treatment) return null

  const allTeethWillBeCompleted = treatment.scope === 'selected'
    && treatment.teeth.length > 0
    && treatment.teeth.every((tooth) => {
      const update = updates.find((item) => item.treatmentToothId === tooth.id)
      return update ? update.statusAfter === 'completed' : tooth.status === 'completed'
    })
  const effectiveStatusAfter: TreatmentStatus = allTeethWillBeCompleted
    ? 'completed'
    : statusAfter

  const toggleTooth = (toothId: string) => {
    const tooth = treatment.teeth.find((item) => item.id === toothId)
    if (!tooth) return
    setUpdates((current) => current.some((item) => item.treatmentToothId === toothId)
      ? current.filter((item) => item.treatmentToothId !== toothId)
      : [...current, {
          treatmentToothId: tooth.id,
          toothCode: tooth.toothCode,
          notes: '',
          statusAfter: tooth.status === 'completed' ? 'completed' : 'in_progress'
        }])
  }

  const updateTooth = (
    toothId: string,
    field: 'notes' | 'statusAfter',
    value: string
  ) => {
    setUpdates((current) => current.map((item) => item.treatmentToothId === toothId
      ? { ...item, [field]: value }
      : item))
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setSaving(true)
      unwrap(await window.clinic.addTreatmentProgress({
        treatmentId: treatment.id,
        appointmentId: appointmentId || null,
        progressDate,
        generalNotes,
        statusAfter: effectiveStatusAfter,
        teeth: updates,
        nextAppointment: scheduleNext && nextDate ? {
          startAt: `${nextDate}T${nextTime}`,
          durationMinutes: nextDuration,
          reason: nextReason,
          notes: `Planifié depuis le traitement ${treatment.title}`
        } : undefined
      }))
      notify(effectiveStatusAfter === 'completed'
        ? 'Traitement terminé et avancement enregistré.'
        : scheduleNext
          ? 'Avancement enregistré et prochain rendez-vous créé.'
          : 'Avancement enregistré.')
      onSaved()
      onClose()
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
    <Modal
      open={open && !pickerOpen}
      onClose={onClose}
      title="Nouvel avancement"
      description={`${treatment.title} · Dr. ${treatment.doctorName}`}
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button type="submit" form="progress-form" loading={saving}>Enregistrer l’avancement</Button>
        </>
      }
    >
      <form id="progress-form" className="progress-form" onSubmit={submit}>
        <section className="form-section">
          <span className="form-section__title">Séance et état général</span>
          <div className="form-grid form-grid--2">
            <Field label="Date" required>
              <Input type="date" value={progressDate} onChange={(event) => setProgressDate(event.target.value)} required />
            </Field>
            <Field label="Rendez-vous associé">
              <Select value={appointmentId} onChange={(event) => setAppointmentId(event.target.value)}>
                <option value="">Aucun rendez-vous</option>
                {appointments.map((appointment) => (
                  <option key={appointment.id} value={appointment.id}>{formatDateTime(appointment.startAt)} · {appointment.reason}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Avancement général (optionnel)">
            <Textarea rows={4} value={generalNotes} onChange={(event) => setGeneralNotes(event.target.value)} placeholder="État clinique, travail réalisé, réaction du patient…" />
          </Field>
          <Field label="État du traitement après cette séance" required>
            <Select value={effectiveStatusAfter} onChange={(event) => setStatusAfter(event.target.value as TreatmentStatus)}>
              {(['in_progress', 'paused', 'monitoring', 'completed'] as TreatmentStatus[]).map((status) => (
                <option key={status} value={status}>{treatmentStatusLabels[status]}</option>
              ))}
            </Select>
          </Field>
          {effectiveStatusAfter === 'completed' && (
            <div className="completion-note"><Check size={16} /> {treatment.scope === 'all'
              ? 'Le traitement global sera marqué terminé et son prix unique sera facturé.'
              : 'Toutes les dents seront marquées terminées et les actes non facturés seront ajoutés au solde.'}</div>
          )}
        </section>

        {treatment.scope === 'selected' && <section className="form-section">
          <span className="form-section__title">Avancement par dent</span>
          <p className="form-section__hint">Sélectionnez uniquement les dents travaillées pendant cette séance.</p>
          <div className="progress-tooth-picker">
            {treatment.teeth.map((tooth) => {
              const selected = updates.some((item) => item.treatmentToothId === tooth.id)
              return (
                <button type="button" key={tooth.id} className={selected ? 'is-selected' : ''} onClick={() => toggleTooth(tooth.id)}>
                  <ToothIcon code={tooth.toothCode} selected={selected} />
                  <strong>{tooth.toothCode}</strong>
                  <span>{tooth.procedureName}</span>
                  <small>{treatmentToothStatusLabels[tooth.status]}</small>
                  {selected && <Check size={13} />}
                </button>
              )
            })}
          </div>
          {!!updates.length && (
            <div className="progress-tooth-updates">
              {updates.map((update) => (
                <div key={update.treatmentToothId || update.toothCode}>
                  <strong>Dent {update.toothCode}</strong>
                  <Select value={update.statusAfter} onChange={(event) => updateTooth(update.treatmentToothId || '', 'statusAfter', event.target.value as TreatmentToothStatus)}>
                    {(['planned', 'in_progress', 'completed'] as TreatmentToothStatus[]).map((status) => (
                      <option key={status} value={status}>{treatmentToothStatusLabels[status]}</option>
                    ))}
                  </Select>
                  <Input value={update.notes || ''} onChange={(event) => updateTooth(update.treatmentToothId || '', 'notes', event.target.value)} placeholder="Avancement sur cette dent…" />
                </div>
              ))}
            </div>
          )}
        </section>}

        <section className="form-section">
          <button type="button" className={`follow-up-toggle ${scheduleNext ? 'is-active' : ''}`} onClick={() => setPickerOpen(true)}>
            <span>{scheduleNext ? <Check size={16} /> : <CalendarPlus size={16} />}</span>
            <div><strong>{scheduleNext ? `${formatDateTime(`${nextDate}T${nextTime}`)} · Modifier le créneau` : 'Planifier la prochaine séance'}</strong><small>Consultez le calendrier du docteur, puis choisissez un jour et une heure libres.</small></div>
          </button>
          {scheduleNext && (
            <div className="follow-up-details">
              <div className="follow-up-selected-slot">
                <span><CalendarPlus size={16} /></span>
                <div><small>Créneau sélectionné</small><strong>{formatDateTime(`${nextDate}T${nextTime}`)}</strong></div>
                <Button type="button" variant="ghost" size="sm" onClick={() => setPickerOpen(true)}>Changer</Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => {
                  setScheduleNext(false)
                  setNextDate('')
                }}>Retirer</Button>
              </div>
              <div className="form-grid form-grid--2">
                <Field label="Durée"><Select value={nextDuration} onChange={(event) => setNextDuration(Number(event.target.value))}>{[15, 20, 30, 45, 60, 90].map((duration) => <option key={duration} value={duration}>{duration} min</option>)}</Select></Field>
                <Field label="Motif"><Input value={nextReason} onChange={(event) => setNextReason(event.target.value)} required /></Field>
              </div>
            </div>
          )}
        </section>
      </form>
    </Modal>
    <TreatmentAppointmentPicker
      open={open && pickerOpen}
      doctorId={treatment.doctorId}
      doctorName={treatment.doctorName}
      patientName={`${patient.firstName} ${patient.lastName}`}
      durationMinutes={nextDuration}
      selectedStartAt={scheduleNext && nextDate ? `${nextDate}T${nextTime}` : undefined}
      onCancel={() => setPickerOpen(false)}
      onSelect={(startAt) => {
        setNextDate(startAt.slice(0, 10))
        setNextTime(startAt.slice(11, 16))
        setScheduleNext(true)
        setPickerOpen(false)
      }}
    />
    </>
  )
}
