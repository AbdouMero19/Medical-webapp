import { Edit3, MoreHorizontal } from 'lucide-react'
import type {
  Appointment,
  AppointmentStatus
} from '../../../../shared/types'
import { formatTime, statusLabels } from '../../lib/format'

const availableStatuses: AppointmentStatus[] = [
  'scheduled',
  'confirmed',
  'completed',
  'missed',
  'cancelled'
]

export function CalendarAppointment({
  appointment,
  variant,
  style,
  onOpenPatient,
  onEdit,
  onStatusChange,
  onDragStart,
  onDragEnd
}: {
  appointment: Appointment
  variant: 'time' | 'month'
  style?: React.CSSProperties
  onOpenPatient: (appointment: Appointment) => void
  onEdit: (appointment: Appointment) => void
  onStatusChange: (appointment: Appointment, status: AppointmentStatus) => void
  onDragStart: (appointment: Appointment, event: React.DragEvent<HTMLDivElement>) => void
  onDragEnd: () => void
}) {
  const open = () => onOpenPatient(appointment)

  return (
    <div
      className={`calendar-event calendar-event--${variant} calendar-event--${appointment.status}`}
      style={style}
      draggable
      role="link"
      tabIndex={0}
      title={appointment.patientId
        ? `Ouvrir le dossier de ${appointment.patientName}`
        : `${appointment.patientName} n’a pas encore de dossier`}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          open()
        }
      }}
      onDragStart={(event) => onDragStart(appointment, event)}
      onDragEnd={onDragEnd}
    >
      <span className="calendar-event__time">
        {formatTime(appointment.startAt)}{variant === 'month' ? ` · ${appointment.durationMinutes} min` : ''}
      </span>
      <strong>{appointment.patientName}</strong>
      <small>
        {appointment.patientIncomplete && 'Dossier à compléter · '}
        {appointment.reason || 'Consultation'} · Dr. {appointment.doctorName}
      </small>
      <span className="calendar-event__badge">{statusLabels[appointment.status]}</span>
      <div className="calendar-event__actions" onClick={(event) => event.stopPropagation()}>
        <label className="calendar-event__status" title="Changer le statut">
          <MoreHorizontal size={14} />
          <select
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
        </label>
        <button
          type="button"
          title="Modifier le rendez-vous"
          aria-label={`Modifier le rendez-vous de ${appointment.patientName}`}
          onClick={(event) => {
            event.stopPropagation()
            onEdit(appointment)
          }}
        >
          <Edit3 size={12} />
        </button>
      </div>
    </div>
  )
}
