import { useEffect, useMemo, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Check, Clock3, Edit3, X } from 'lucide-react'
import type { Appointment, AppointmentStatus } from '../../../../shared/types'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { statusLabels } from '../../lib/format'

const availableStatuses: AppointmentStatus[] = [
  'scheduled',
  'confirmed',
  'completed',
  'missed',
  'cancelled'
]
const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))
const minutes = ['00', '15', '30', '45']
const durations = [15, 20, 30, 45, 60, 90, 120]

export function DashboardAppointmentRow({
  appointment,
  onOpenPatient,
  onEdit,
  onStatusChange,
  onReschedule
}: {
  appointment: Appointment
  onOpenPatient: (appointment: Appointment) => void
  onEdit: (appointment: Appointment) => void
  onStatusChange: (appointment: Appointment, status: AppointmentStatus) => void
  onReschedule: (appointment: Appointment, startAt: string, durationMinutes: number) => void
}) {
  const [editingTime, setEditingTime] = useState(false)
  const [hour, setHour] = useState(appointment.startAt.slice(11, 13))
  const [minute, setMinute] = useState(appointment.startAt.slice(14, 16))
  const [duration, setDuration] = useState(appointment.durationMinutes)
  const endAt = useMemo(() => new Date(
    parseISO(appointment.startAt).getTime() + appointment.durationMinutes * 60_000
  ), [appointment.durationMinutes, appointment.startAt])

  useEffect(() => {
    setHour(appointment.startAt.slice(11, 13))
    setMinute(appointment.startAt.slice(14, 16))
    setDuration(appointment.durationMinutes)
  }, [appointment.durationMinutes, appointment.startAt])

  const closeEditor = () => {
    setHour(appointment.startAt.slice(11, 13))
    setMinute(appointment.startAt.slice(14, 16))
    setDuration(appointment.durationMinutes)
    setEditingTime(false)
  }

  return (
    <div
      className={`schedule-row ${editingTime ? 'is-editing-time' : ''}`}
    >
      <button
        type="button"
        className="schedule-row__time"
        title="Modifier l’heure et la durée"
        onClick={() => setEditingTime((current) => !current)}
      >
        <strong>{format(parseISO(appointment.startAt), 'HH:mm')} – {format(endAt, 'HH:mm')}</strong>
        <span><Clock3 size={11} /> {appointment.durationMinutes} min</span>
      </button>
      <div className="schedule-row__line"><i /></div>
      <button
        type="button"
        className="schedule-row__patient"
        onClick={() => onOpenPatient(appointment)}
        title={appointment.patientId ? `Ouvrir le dossier de ${appointment.patientName}` : 'Patient sans dossier'}
      >
        <strong>{appointment.patientName}</strong>
        <span>
          {appointment.patientIncomplete && 'Dossier à compléter · '}
          {appointment.reason || 'Consultation'} · Dr. {appointment.doctorName}
        </span>
      </button>
      <StatusBadge status={appointment.status} />
      <div className="schedule-row__actions">
        <select
          className="row-select"
          value=""
          aria-label={`Changer le statut de ${appointment.patientName}`}
          onChange={(event) => {
            if (event.target.value) onStatusChange(appointment, event.target.value as AppointmentStatus)
          }}
        >
          <option value="">Action…</option>
          {availableStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
        </select>
        <button type="button" className="icon-button" title="Modifier" onClick={() => onEdit(appointment)}>
          <Edit3 size={15} />
        </button>
      </div>
      {editingTime && (
        <div className="schedule-row__quick-time">
          <label>Heure<select value={hour} onChange={(event) => setHour(event.target.value)}>{hours.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Minutes<select value={minute} onChange={(event) => setMinute(event.target.value)}>{minutes.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Durée<select value={duration} onChange={(event) => setDuration(Number(event.target.value))}>{[...new Set([...durations, appointment.durationMinutes])].sort((a, b) => a - b).map((value) => <option key={value} value={value}>{value} min</option>)}</select></label>
          <button type="button" title="Enregistrer l’heure" onClick={() => {
            onReschedule(appointment, `${appointment.startAt.slice(0, 10)}T${hour}:${minute}`, duration)
            setEditingTime(false)
          }}><Check size={14} /></button>
          <button type="button" title="Annuler la modification" onClick={closeEditor}><X size={14} /></button>
        </div>
      )}
    </div>
  )
}
