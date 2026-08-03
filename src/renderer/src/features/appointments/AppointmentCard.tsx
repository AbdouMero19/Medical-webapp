import { useEffect, useState } from 'react'
import { Check, Clock3, Edit3, Phone, X } from 'lucide-react'
import type { Appointment, AppointmentStatus } from '../../../../shared/types'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { formatTime, statusLabels } from '../../lib/format'

const availableStatuses: AppointmentStatus[] = [
  'scheduled',
  'completed',
  'missed',
  'cancelled'
]
const finalStatuses: AppointmentStatus[] = ['completed', 'cancelled', 'missed']
const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))
const minutes = ['00', '15', '30', '45']
const standardDurations = [15, 30, 45, 60, 90, 120]

export function AppointmentCard({
  appointment,
  onOpenPatient,
  onEdit,
  onStatusChange,
  onQuickReschedule,
  onDragStart,
  onDragEnd
}: {
  appointment: Appointment
  onOpenPatient: (appointment: Appointment) => void
  onEdit: (appointment: Appointment) => void
  onStatusChange: (appointment: Appointment, status: AppointmentStatus) => void
  onQuickReschedule: (appointment: Appointment, startAt: string, durationMinutes: number) => void
  onDragStart: (appointment: Appointment, event: React.DragEvent<HTMLElement>) => void
  onDragEnd: () => void
}) {
  const [editingTime, setEditingTime] = useState(false)
  const [hour, setHour] = useState(appointment.startAt.slice(11, 13))
  const [minute, setMinute] = useState(appointment.startAt.slice(14, 16))
  const [duration, setDuration] = useState(appointment.durationMinutes)
  const movable = !finalStatuses.includes(appointment.status)
  const locked = ['completed', 'missed'].includes(appointment.status)
  const initials = appointment.patientName
    .split(' ')
    .filter(Boolean)
    .map((word) => word[0])
    .slice(0, 2)
    .join('')

  useEffect(() => {
    setHour(appointment.startAt.slice(11, 13))
    setMinute(appointment.startAt.slice(14, 16))
    setDuration(appointment.durationMinutes)
  }, [appointment.durationMinutes, appointment.startAt])

  const closeTimeEditor = () => {
    setHour(appointment.startAt.slice(11, 13))
    setMinute(appointment.startAt.slice(14, 16))
    setDuration(appointment.durationMinutes)
    setEditingTime(false)
  }

  return (
    <article
      className={`appointment-card appointment-card--week ${editingTime ? 'appointment-card--editing-time' : ''}`}
      draggable={movable && !editingTime}
      onDragStart={(event) => onDragStart(appointment, event)}
      onDragEnd={onDragEnd}
    >
      <button
        type="button"
        className="appointment-card__time appointment-card__time-button"
        title={locked ? 'Ce rendez-vous ne peut plus être modifié' : 'Modifier l’heure et la durée'}
        disabled={locked}
        onClick={() => {
          if (!locked) setEditingTime((current) => !current)
        }}
      >
        <strong>{formatTime(appointment.startAt)}</strong>
        <span><Clock3 size={13} /> {appointment.durationMinutes} min</span>
      </button>
      <button
        type="button"
        className="appointment-card__patient"
        title={appointment.patientId ? `Ouvrir le dossier de ${appointment.patientName}` : 'Patient sans dossier'}
        onClick={() => onOpenPatient(appointment)}
      >
        <i className="appointment-card__avatar">{initials}</i>
        <span className="appointment-card__main">
          <span>
            <strong>{appointment.patientName}</strong>
            <em className={!appointment.patientId ? 'guest-record-label' : ''}>{appointment.patientNumber}</em>
          </span>
          <p>{appointment.reason || 'Consultation'}</p>
          <small>Dr. {appointment.doctorName}</small>
          {appointment.phone && <small><Phone size={13} /> {appointment.phone}</small>}
        </span>
      </button>
      <StatusBadge status={appointment.status} />
      <div className="appointment-card__actions">
        {!finalStatuses.includes(appointment.status) && (
          <select
            className="row-select"
            aria-label={`Changer le statut de ${appointment.patientName}`}
            value=""
            onChange={(event) => {
              if (event.target.value) onStatusChange(appointment, event.target.value as AppointmentStatus)
            }}
          >
            <option value="">Changer le statut…</option>
            {availableStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
          </select>
        )}
        {!locked && (
          <button className="icon-button" title="Modifier" onClick={() => onEdit(appointment)}>
            <Edit3 size={17} />
          </button>
        )}
      </div>

      {editingTime && (
        <div className="appointment-card__quick-time" onClick={(event) => event.stopPropagation()}>
          <label>
            Heure
            <select value={hour} onChange={(event) => setHour(event.target.value)}>
              {hours.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label>
            Minutes
            <select value={minute} onChange={(event) => setMinute(event.target.value)}>
              {minutes.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label>
            Durée
            <select value={duration} onChange={(event) => setDuration(Number(event.target.value))}>
              {[...new Set([...standardDurations, appointment.durationMinutes])]
                .sort((a, b) => a - b)
                .map((value) => <option key={value} value={value}>{value} min</option>)}
            </select>
          </label>
          <button type="button" title="Enregistrer l’heure" onClick={() => {
            onQuickReschedule(appointment, `${appointment.startAt.slice(0, 10)}T${hour}:${minute}`, duration)
            setEditingTime(false)
          }}>
            <Check size={14} />
          </button>
          <button type="button" title="Annuler" onClick={closeTimeEditor}><X size={14} /></button>
        </div>
      )}
    </article>
  )
}
