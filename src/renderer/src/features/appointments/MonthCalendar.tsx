import { useState } from 'react'
import { format, isSameDay, isSameMonth } from 'date-fns'
import { Plus } from 'lucide-react'
import type {
  Appointment,
  AppointmentStatus
} from '../../../../shared/types'
import { dateInputValue, getDateLocale } from '../../lib/format'
import { CalendarAppointment } from './CalendarAppointment'

const weekdayDates = ['2026-08-03', '2026-08-04', '2026-08-05', '2026-08-06', '2026-08-07', '2026-08-08', '2026-08-09']

export function MonthCalendar({
  days,
  selectedDate,
  appointments,
  loading,
  onSelectDate,
  onAdd,
  onOpenPatient,
  onEdit,
  onStatusChange,
  onReschedule,
  onOpenWeek
}: {
  days: Date[]
  selectedDate: string
  appointments: Appointment[]
  loading: boolean
  onSelectDate: (date: string) => void
  onAdd: (date: string) => void
  onOpenPatient: (appointment: Appointment) => void
  onEdit: (appointment: Appointment) => void
  onStatusChange: (appointment: Appointment, status: AppointmentStatus) => void
  onReschedule: (appointment: Appointment, startAt: string) => void
  onOpenWeek: () => void
}) {
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dropDate, setDropDate] = useState<string | null>(null)
  const currentMonth = new Date(`${selectedDate}T12:00`)
  const draggedAppointment = draggedId
    ? appointments.find((appointment) => appointment.id === draggedId)
    : null

  return (
    <section
      className="panel month-calendar"
      title="Double-cliquer dans le mois pour ouvrir sa première semaine"
      onDoubleClick={(event) => {
        const target = event.target as HTMLElement
        if (target.closest('.calendar-event, button, select')) return
        onOpenWeek()
      }}
    >
      <div className="month-calendar__weekdays">
        {weekdayDates.map((day) => <span key={day}>{format(new Date(`${day}T12:00:00`), 'EEE', { locale: getDateLocale() })}</span>)}
      </div>
      <div className="month-calendar__grid">
        {days.map((day) => {
          const date = dateInputValue(day)
          const dayAppointments = appointments.filter((appointment) => appointment.startAt.slice(0, 10) === date)
          return (
            <div
              key={date}
              className={`month-day ${date === selectedDate ? 'is-selected' : ''} ${!isSameMonth(day, currentMonth) ? 'is-outside' : ''} ${isSameDay(day, new Date()) ? 'is-today' : ''} ${dropDate === date ? 'is-drop-target' : ''}`}
              onClick={() => onSelectDate(date)}
              onDragOver={(event) => {
                if (!draggedAppointment) return
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                setDropDate(date)
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropDate(null)
              }}
              onDrop={(event) => {
                event.preventDefault()
                if (!draggedAppointment) return
                const time = draggedAppointment.startAt.slice(11, 16)
                setDropDate(null)
                onReschedule(draggedAppointment, `${date}T${time}`)
              }}
            >
              <div className="month-day__header">
                <strong>{format(day, 'd')}</strong>
                <span>{dayAppointments.length ? `${dayAppointments.length} RDV` : ''}</span>
                <button
                  type="button"
                  aria-label={`Ajouter un rendez-vous le ${format(day, 'd MMMM', { locale: getDateLocale() })}`}
                  onClick={(event) => {
                    event.stopPropagation()
                    onAdd(date)
                  }}
                >
                  <Plus size={13} />
                </button>
              </div>
              <div className="month-day__events">
                {dayAppointments.map((appointment) => (
                  <CalendarAppointment
                    key={appointment.id}
                    appointment={appointment}
                    variant="month"
                    onOpenPatient={onOpenPatient}
                    onEdit={onEdit}
                    onStatusChange={onStatusChange}
                    onDragStart={(selected, event) => {
                      event.stopPropagation()
                      setDraggedId(selected.id)
                      event.dataTransfer.effectAllowed = 'move'
                      event.dataTransfer.setData('text/plain', selected.id)
                    }}
                    onDragEnd={() => {
                      setDraggedId(null)
                      setDropDate(null)
                    }}
                  />
                ))}
              </div>
            </div>
          )
        })}
      </div>
      {loading && <div className="month-calendar__loading">Chargement du calendrier…</div>}
      <p className="calendar-drag-hint">Glissez un rendez-vous sur un autre jour pour le déplacer en conservant son heure.</p>
    </section>
  )
}
