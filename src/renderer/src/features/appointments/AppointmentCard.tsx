import { Clock3, Edit3, Phone } from 'lucide-react'
import type {
  Appointment,
  AppointmentStatus
} from '../../../../shared/types'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { formatTime, statusLabels } from '../../lib/format'

const availableStatuses: AppointmentStatus[] = [
  'confirmed',
  'arrived',
  'in_progress',
  'completed',
  'missed',
  'cancelled'
]

export function AppointmentCard({
  appointment,
  variant = 'day',
  onEdit,
  onStatusChange
}: {
  appointment: Appointment
  variant?: 'day' | 'week'
  onEdit: (appointment: Appointment) => void
  onStatusChange: (appointment: Appointment, status: AppointmentStatus) => void
}) {
  const initials = appointment.patientName
    .split(' ')
    .filter(Boolean)
    .map((word) => word[0])
    .slice(0, 2)
    .join('')

  return (
    <article className={`appointment-card appointment-card--${variant}`}>
      <div className="appointment-card__time">
        <strong>{formatTime(appointment.startAt)}</strong>
        <span><Clock3 size={13} /> {appointment.durationMinutes} min</span>
      </div>
      <div className="appointment-card__avatar">{initials}</div>
      <div className="appointment-card__main">
        <div>
          <strong>{appointment.patientName}</strong>
          <span className={!appointment.patientId ? 'guest-record-label' : ''}>
            {appointment.patientNumber}
          </span>
        </div>
        <p>{appointment.reason}</p>
        <small>Dr. {appointment.doctorName}</small>
        {appointment.phone && <small><Phone size={13} /> {appointment.phone}</small>}
      </div>
      <StatusBadge status={appointment.status} />
      <div className="appointment-card__actions">
        {!['completed', 'cancelled', 'missed'].includes(appointment.status) && (
          <select
            className="row-select"
            aria-label={`Changer le statut de ${appointment.patientName}`}
            value=""
            onChange={(event) => {
              if (event.target.value) {
                onStatusChange(appointment, event.target.value as AppointmentStatus)
              }
            }}
          >
            <option value="">Changer le statut…</option>
            {availableStatuses.map((status) => (
              <option key={status} value={status}>{statusLabels[status]}</option>
            ))}
          </select>
        )}
        <button
          className="icon-button"
          title="Modifier"
          onClick={() => onEdit(appointment)}
        >
          <Edit3 size={17} />
        </button>
      </div>
    </article>
  )
}
