import { Plus } from 'lucide-react'
import { format, isSameDay } from 'date-fns'
import { fr } from 'date-fns/locale'
import type {
  Appointment,
  AppointmentStatus
} from '../../../../shared/types'
import { dateInputValue } from '../../lib/format'
import { AppointmentCard } from './AppointmentCard'

export function WeekCalendar({
  days,
  selectedDate,
  appointments,
  loading,
  onSelectDate,
  onAdd,
  onEdit,
  onStatusChange
}: {
  days: Date[]
  selectedDate: string
  appointments: Appointment[]
  loading: boolean
  onSelectDate: (date: string) => void
  onAdd: (date: string) => void
  onEdit: (appointment: Appointment) => void
  onStatusChange: (appointment: Appointment, status: AppointmentStatus) => void
}) {
  const today = new Date()

  return (
    <section className="panel week-calendar">
      <div className="week-calendar__grid">
        {days.map((day) => {
          const date = dateInputValue(day)
          const dayAppointments = appointments.filter(
            (appointment) => appointment.startAt.slice(0, 10) === date
          )
          return (
            <div
              className={`week-day ${date === selectedDate ? 'is-selected' : ''}`}
              key={date}
            >
              <button
                className={`week-day__header ${isSameDay(day, today) ? 'is-today' : ''}`}
                onClick={() => onSelectDate(date)}
              >
                <span>{format(day, 'EEE', { locale: fr })}</span>
                <strong>{format(day, 'd')}</strong>
                <small>{dayAppointments.length} RDV</small>
              </button>
              <div className="week-day__appointments">
                {loading ? (
                  <div className="week-day__loading"><i /><i /></div>
                ) : dayAppointments.length ? (
                  dayAppointments.map((appointment) => (
                    <AppointmentCard
                      key={appointment.id}
                      appointment={appointment}
                      variant="week"
                      onEdit={onEdit}
                      onStatusChange={onStatusChange}
                    />
                  ))
                ) : (
                  <span className="week-day__empty">Aucun rendez-vous</span>
                )}
              </div>
              <button className="week-day__add" onClick={() => onAdd(date)}>
                <Plus size={13} /> Ajouter
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}
