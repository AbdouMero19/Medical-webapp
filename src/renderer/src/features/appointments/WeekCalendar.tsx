import { useEffect, useRef, useState } from 'react'
import { addDays, format, isSameDay, parseISO } from 'date-fns'
import { fr } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import type { Appointment, AppointmentStatus } from '../../../../shared/types'
import { dateInputValue } from '../../lib/format'
import { AppointmentCard } from './AppointmentCard'

export function WeekCalendar({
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
  onOpenDay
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
  onReschedule: (appointment: Appointment, startAt: string, durationMinutes?: number) => void
  onOpenDay: (date: string) => void
}) {
  const today = new Date()
  const calendarRef = useRef<HTMLElement>(null)
  const dragPointerRef = useRef<{ x: number; y: number } | null>(null)
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const draggedAppointment = draggedId
    ? appointments.find((appointment) => appointment.id === draggedId)
    : null

  useEffect(() => {
    if (!draggedId) return
    let animationFrame = 0
    const trackPointer = (event: DragEvent) => {
      if (event.clientX || event.clientY) {
        dragPointerRef.current = { x: event.clientX, y: event.clientY }
      }
    }
    const scrollAtEdges = () => {
      const pointer = dragPointerRef.current
      const workspace = document.querySelector<HTMLElement>('.workspace__content')
      const calendar = calendarRef.current
      if (pointer && workspace) {
        const edge = 76
        if (pointer.y < edge) workspace.scrollTop -= 22
        if (pointer.y > window.innerHeight - edge) workspace.scrollTop += 22
      }
      if (pointer && calendar) {
        const rect = calendar.getBoundingClientRect()
        if (pointer.x < 76 || pointer.x < rect.left + 58) {
          calendar.scrollLeft -= 22
        }
        if (pointer.x > window.innerWidth - 76 || pointer.x > rect.right - 58) {
          calendar.scrollLeft += 22
        }
      }
      animationFrame = window.requestAnimationFrame(scrollAtEdges)
    }
    window.addEventListener('dragover', trackPointer, true)
    animationFrame = window.requestAnimationFrame(scrollAtEdges)
    return () => {
      window.removeEventListener('dragover', trackPointer, true)
      window.cancelAnimationFrame(animationFrame)
      dragPointerRef.current = null
    }
  }, [draggedId])

  const finishDrag = () => {
    setDraggedId(null)
    setDropTarget(null)
  }

  const moveToDate = (appointment: Appointment, date: string) => {
    onReschedule(appointment, `${date}T${appointment.startAt.slice(11, 16)}`)
    finishDrag()
  }

  const moveAcrossWeek = (direction: -1 | 1) => {
    if (!draggedAppointment) return
    const destination = dateInputValue(addDays(parseISO(draggedAppointment.startAt), direction * 7))
    moveToDate(draggedAppointment, destination)
  }

  return (
    <section ref={calendarRef} className={`panel week-calendar ${draggedAppointment ? 'is-dragging' : ''}`}>
      <div className="week-calendar__cross-week" aria-hidden={!draggedAppointment}>
        <div
          className={dropTarget === 'previous-week' ? 'is-over' : ''}
          onDragOver={(event) => {
            if (!draggedAppointment) return
            event.preventDefault()
            event.dataTransfer.dropEffect = 'move'
            setDropTarget('previous-week')
          }}
          onDrop={(event) => {
            event.preventDefault()
            moveAcrossWeek(-1)
          }}
        >
          <ChevronLeft size={16} /> Déplacer vers la semaine précédente
        </div>
        <div
          className={dropTarget === 'next-week' ? 'is-over' : ''}
          onDragOver={(event) => {
            if (!draggedAppointment) return
            event.preventDefault()
            event.dataTransfer.dropEffect = 'move'
            setDropTarget('next-week')
          }}
          onDrop={(event) => {
            event.preventDefault()
            moveAcrossWeek(1)
          }}
        >
          Déplacer vers la semaine suivante <ChevronRight size={16} />
        </div>
      </div>

      <div className="week-calendar__grid">
        {days.map((day) => {
          const date = dateInputValue(day)
          const dayAppointments = appointments.filter((appointment) => appointment.startAt.slice(0, 10) === date)
          return (
            <div
              className={`week-day ${date === selectedDate ? 'is-selected' : ''} ${dropTarget === date ? 'is-drop-target' : ''}`}
              key={date}
              data-date={date}
              onDragOver={(event) => {
                if (!draggedAppointment) return
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                setDropTarget(date)
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null)
              }}
              onDrop={(event) => {
                event.preventDefault()
                if (draggedAppointment) moveToDate(draggedAppointment, date)
              }}
            >
              <button
                className={`week-day__header ${isSameDay(day, today) ? 'is-today' : ''}`}
                onClick={() => onSelectDate(date)}
                onDoubleClick={() => onOpenDay(date)}
                title="Double-cliquer pour ouvrir la journée"
              >
                <span>{format(day, 'EEE', { locale: fr })}</span>
                <strong>{format(day, 'd')}</strong>
                <small>{dayAppointments.length} RDV</small>
              </button>
              <div
                className="week-day__appointments"
                title="Cliquer dans un espace libre pour ajouter un rendez-vous"
                onClick={(event) => {
                  const target = event.target as HTMLElement
                  if (loading || draggedAppointment || target.closest('.appointment-card, button, select')) return
                  onAdd(date)
                }}
              >
                {loading ? (
                  <div className="week-day__loading"><i /><i /></div>
                ) : dayAppointments.length ? (
                  dayAppointments.map((appointment) => (
                    <AppointmentCard
                      key={appointment.id}
                      appointment={appointment}
                      onOpenPatient={onOpenPatient}
                      onEdit={onEdit}
                      onStatusChange={onStatusChange}
                      onQuickReschedule={onReschedule}
                      onDragStart={(selected, event) => {
                        setDraggedId(selected.id)
                        event.dataTransfer.effectAllowed = 'move'
                        event.dataTransfer.setData('text/plain', selected.id)
                      }}
                      onDragEnd={finishDrag}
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
      <p className="calendar-drag-hint">Glissez une carte vers un autre jour. Cliquez sur un espace libre pour ajouter un rendez-vous, ou sur l’heure pour la modifier.</p>
    </section>
  )
}
