import { useEffect, useRef, useState } from 'react'
import { format, isSameDay } from 'date-fns'
import { Plus } from 'lucide-react'
import type { Appointment, AppointmentStatus } from '../../../../shared/types'
import { dateInputValue, getDateLocale } from '../../lib/format'
import { CalendarAppointment } from './CalendarAppointment'

const HOUR_HEIGHT = 88
const DAY_MINUTES = 24 * 60
const hours = Array.from({ length: 24 }, (_, hour) => hour)

interface PositionedAppointment {
  appointment: Appointment
  columnIndex: number
  totalColumns: number
}

function computeAppointmentOverlaps(appointments: Appointment[]): PositionedAppointment[] {
  if (!appointments.length) return []

  const items = appointments.map((apt) => {
    const start = new Date(apt.startAt).getTime()
    const duration = Math.max(15, apt.durationMinutes || 30)
    const end = start + duration * 60_000
    return { appointment: apt, start, end }
  })

  items.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start))

  const clusters: (typeof items)[] = []
  let currentCluster: (typeof items) = []
  let currentClusterEnd = -1

  for (const item of items) {
    if (currentCluster.length === 0 || item.start < currentClusterEnd) {
      currentCluster.push(item)
      currentClusterEnd = Math.max(currentClusterEnd, item.end)
    } else {
      clusters.push(currentCluster)
      currentCluster = [item]
      currentClusterEnd = item.end
    }
  }
  if (currentCluster.length) clusters.push(currentCluster)

  const result: PositionedAppointment[] = []

  for (const cluster of clusters) {
    const columnEnds: number[] = []
    const clusterPositions: { appointment: Appointment; col: number }[] = []

    for (const item of cluster) {
      let assignedCol = -1
      for (let c = 0; c < columnEnds.length; c++) {
        if (columnEnds[c] <= item.start) {
          assignedCol = c
          break
        }
      }
      if (assignedCol === -1) {
        assignedCol = columnEnds.length
        columnEnds.push(item.end)
      } else {
        columnEnds[assignedCol] = item.end
      }
      clusterPositions.push({ appointment: item.appointment, col: assignedCol })
    }

    const totalCols = columnEnds.length
    for (const pos of clusterPositions) {
      result.push({
        appointment: pos.appointment,
        columnIndex: pos.col,
        totalColumns: totalCols
      })
    }
  }

  return result
}

function snappedMinutes(event: { clientY: number; currentTarget: HTMLDivElement }): number {
  const rect = event.currentTarget.getBoundingClientRect()
  const rawMinutes = ((event.clientY - rect.top) / HOUR_HEIGHT) * 60
  return Math.max(0, Math.min(DAY_MINUTES - 15, Math.round(rawMinutes / 15) * 15))
}

function slotMinutes(event: { clientY: number; currentTarget: HTMLDivElement }): number {
  const rect = event.currentTarget.getBoundingClientRect()
  const rawMinutes = ((event.clientY - rect.top) / HOUR_HEIGHT) * 60
  return Math.max(0, Math.min(DAY_MINUTES - 15, Math.floor(rawMinutes / 15) * 15))
}

function timeAt(date: string, minutes: number): string {
  const hour = String(Math.floor(minutes / 60)).padStart(2, '0')
  const minute = String(minutes % 60).padStart(2, '0')
  return `${date}T${hour}:${minute}`
}

export function DayCalendar({
  day,
  appointments,
  loading,
  scrollToNowSignal,
  onAdd,
  onOpenPatient,
  onEdit,
  onStatusChange,
  onReschedule
}: {
  day: Date
  appointments: Appointment[]
  loading: boolean
  scrollToNowSignal: number
  onAdd: (date: string, startAt?: string) => void
  onOpenPatient: (appointment: Appointment) => void
  onEdit: (appointment: Appointment) => void
  onStatusChange: (appointment: Appointment, status: AppointmentStatus) => void
  onReschedule: (appointment: Appointment, startAt: string) => void
}) {
  const date = dateInputValue(day)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(() => new Date())
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dropMinutes, setDropMinutes] = useState<number | null>(null)
  const [hoverMinutes, setHoverMinutes] = useState<number | null>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const current = new Date()
    const targetMinutes = isSameDay(day, current)
      ? current.getHours() * 60 + current.getMinutes()
      : 8 * 60
    const frame = window.requestAnimationFrame(() => {
      scroller.scrollTop = Math.max(
        0,
        (targetMinutes / 60) * HOUR_HEIGHT - scroller.clientHeight / 2
      )
    })
    return () => window.cancelAnimationFrame(frame)
  }, [date, day, scrollToNowSignal])

  const draggedAppointment = draggedId
    ? appointments.find((appointment) => appointment.id === draggedId)
    : null
  const currentMinutes = now.getHours() * 60 + now.getMinutes()
  const today = isSameDay(day, now)

  return (
    <section className="panel time-calendar time-calendar--day">
      <div className="time-calendar__header" style={{ gridTemplateColumns: '56px minmax(280px, 1fr)' }}>
        <span className="time-calendar__timezone">Heure</span>
        <button className={today ? 'is-today' : ''}>
          <span>{format(day, 'EEEE', { locale: getDateLocale() })}</span>
          <strong>{format(day, 'd')}</strong>
          <small>{appointments.length} RDV</small>
        </button>
      </div>
      <div className="time-calendar__scroll" ref={scrollRef}>
        <div
          className="time-calendar__body"
          style={{ gridTemplateColumns: '56px minmax(280px, 1fr)', height: `${24 * HOUR_HEIGHT}px` }}
        >
          <div className="time-calendar__hours" aria-hidden="true">
            {hours.map((hour) => (
              <span key={hour} style={{ top: `${hour * HOUR_HEIGHT}px` }}>
                {String(hour).padStart(2, '0')}:00
              </span>
            ))}
          </div>
          <div
            className="time-calendar__day is-selected"
            title="Cliquer dans un créneau libre pour ajouter un rendez-vous"
            onMouseMove={(event) => {
              if (loading || draggedAppointment || (event.target as HTMLElement).closest('.calendar-event')) {
                setHoverMinutes(null)
                return
              }
              setHoverMinutes(slotMinutes(event))
            }}
            onMouseLeave={() => setHoverMinutes(null)}
            onClick={(event) => {
              if (loading || (event.target as HTMLElement).closest('.calendar-event') || draggedAppointment) return
              const minutes = slotMinutes(event)
              setHoverMinutes(null)
              onAdd(date, timeAt(date, minutes))
            }}
            onDragOver={(event) => {
              if (!draggedAppointment) return
              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
              setHoverMinutes(null)
              setDropMinutes(snappedMinutes(event))
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropMinutes(null)
            }}
            onDrop={(event) => {
              event.preventDefault()
              if (!draggedAppointment) return
              const minutes = snappedMinutes(event)
              setDropMinutes(null)
              onReschedule(draggedAppointment, timeAt(date, minutes))
            }}
          >
            {hoverMinutes !== null && dropMinutes === null && !draggedAppointment && (
              <span
                className="time-calendar__hover-target"
                style={{ top: `${(hoverMinutes / 60) * HOUR_HEIGHT}px` }}
              >
                <Plus size={10} /> {timeAt(date, hoverMinutes).slice(11)} · Nouveau rendez-vous
              </span>
            )}
            {today && (
              <span
                className="time-calendar__now-line"
                style={{ top: `${(currentMinutes / 60) * HOUR_HEIGHT}px` }}
              >
                <small>{format(now, 'HH:mm')}</small>
              </span>
            )}
            {dropMinutes !== null && (
              <span className="time-calendar__drop-target" style={{ top: `${(dropMinutes / 60) * HOUR_HEIGHT}px` }}>
                {timeAt(date, dropMinutes).slice(11)}
              </span>
            )}
            {computeAppointmentOverlaps(appointments).map(({ appointment, columnIndex, totalColumns }) => {
              const start = new Date(appointment.startAt)
              const minuteOfDay = start.getHours() * 60 + start.getMinutes()
              return (
                <CalendarAppointment
                  key={appointment.id}
                  appointment={appointment}
                  variant="time"
                  style={{
                    top: `${(minuteOfDay / 60) * HOUR_HEIGHT}px`,
                    height: `${Math.max(34, (appointment.durationMinutes / 60) * HOUR_HEIGHT)}px`,
                    left: `calc(${(columnIndex / totalColumns) * 100}% + 3px)`,
                    width: `calc(${100 / totalColumns}% - 6px)`
                  }}
                  onOpenPatient={onOpenPatient}
                  onEdit={onEdit}
                  onStatusChange={onStatusChange}
                  onDragStart={(selected, event) => {
                    setDraggedId(selected.id)
                    event.dataTransfer.effectAllowed = 'move'
                    event.dataTransfer.setData('text/plain', selected.id)
                  }}
                  onDragEnd={() => {
                    setDraggedId(null)
                    setDropMinutes(null)
                  }}
                />
              )
            })}
          </div>
          {loading && <div className="time-calendar__loading">Chargement du calendrier…</div>}
        </div>
      </div>
      <p className="calendar-drag-hint">Glissez le rendez-vous pour modifier l’heure · Cliquez sur un créneau libre pour en ajouter un.</p>
    </section>
  )
}
