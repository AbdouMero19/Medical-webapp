import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { addDays, format, isSameDay, parseISO, startOfWeek } from 'date-fns'
import { CalendarDays, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react'
import type { Appointment, PublicUser } from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Select } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { dateInputValue, formatTime, getDateLocale, statusLabels } from '../../lib/format'

const HOUR_HEIGHT = 64
const DAY_MINUTES = 24 * 60
const slots = Array.from({ length: 96 }, (_, index) => index * 15)
const hours = Array.from({ length: 24 }, (_, hour) => hour)
const blockingStatuses = new Set(['scheduled', 'confirmed'])

function timeAt(date: string, minutes: number): string {
  const hour = String(Math.floor(minutes / 60)).padStart(2, '0')
  const minute = String(minutes % 60).padStart(2, '0')
  return `${date}T${hour}:${minute}`
}

export function TreatmentAppointmentPicker({
  open,
  doctorId,
  doctorName,
  patientName,
  durationMinutes,
  selectedStartAt,
  doctors,
  onDoctorChange,
  onCancel,
  onSelect
}: {
  open: boolean
  doctorId: string
  doctorName: string
  patientName: string
  durationMinutes: number
  selectedStartAt?: string
  doctors?: PublicUser[]
  onDoctorChange?: (doctorId: string) => void
  onCancel: () => void
  onSelect: (startAt: string) => void
}) {
  const notify = useToast()
  const [selectedDate, setSelectedDate] = useState(dateInputValue())
  const [view, setView] = useState<'week' | 'day'>('week')
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [loading, setLoading] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const weekStart = useMemo(
    () => startOfWeek(parseISO(selectedDate), { weekStartsOn: 0 }),
    [selectedDate]
  )
  const weekStartDate = dateInputValue(weekStart)
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)),
    [weekStart]
  )

  useEffect(() => {
    if (!open) return
    setSelectedDate(selectedStartAt?.slice(0, 10) || dateInputValue())
    setView(selectedStartAt ? 'day' : 'week')
  }, [open, selectedStartAt])

  const load = useCallback(async () => {
    if (!open) return
    try {
      setLoading(true)
      setAppointments(unwrap(await window.clinic.listAppointments({
        from: `${weekStartDate}T00:00`,
        to: `${dateInputValue(addDays(weekStart, 7))}T00:00`,
        doctorId
      })))
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [doctorId, notify, open, weekStart, weekStartDate])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!open || view !== 'day' || !scrollRef.current) return
    const current = new Date()
    const selectedMinutes = selectedStartAt?.startsWith(`${selectedDate}T`)
      ? Number(selectedStartAt.slice(11, 13)) * 60 + Number(selectedStartAt.slice(14, 16))
      : null
    const targetMinutes = selectedMinutes ?? (isSameDay(parseISO(selectedDate), current)
      ? current.getHours() * 60 + current.getMinutes()
      : 8 * 60)
    const scroller = scrollRef.current
    const frame = window.requestAnimationFrame(() => {
      scroller.scrollTop = Math.max(0, targetMinutes / 60 * HOUR_HEIGHT - scroller.clientHeight / 2)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [open, selectedDate, selectedStartAt, view])

  const dayAppointments = appointments.filter((appointment) => appointment.startAt.startsWith(`${selectedDate}T`))
  const slotAvailable = (minutes: number) => {
    const start = new Date(timeAt(selectedDate, minutes)).getTime()
    const end = start + durationMinutes * 60_000
    return !dayAppointments.some((appointment) => {
      if (!blockingStatuses.has(appointment.status)) return false
      const appointmentStart = new Date(appointment.startAt).getTime()
      const appointmentEnd = appointmentStart + appointment.durationMinutes * 60_000
      return start < appointmentEnd && end > appointmentStart
    })
  }

  const move = (direction: -1 | 1) => {
    setSelectedDate(dateInputValue(addDays(
      parseISO(selectedDate),
      direction * (view === 'week' ? 7 : 1)
    )))
  }

  const today = new Date()
  const currentMinutes = today.getHours() * 60 + today.getMinutes()

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title="Choisir le prochain rendez-vous"
      description={`${patientName} · Dr. ${doctorName} · durée prévue ${durationMinutes} min`}
      size="xl"
      footer={<Button variant="ghost" onClick={onCancel}>Retour à l’avancement</Button>}
    >
      <div className="treatment-slot-picker">
        <header className="treatment-slot-picker__toolbar">
          <div>
            <button className="icon-button" type="button" onClick={() => move(-1)} aria-label="Période précédente"><ChevronLeft size={18} /></button>
            <Button variant="ghost" size="sm" onClick={() => setSelectedDate(dateInputValue())}>Aujourd’hui</Button>
            <button className="icon-button" type="button" onClick={() => move(1)} aria-label="Période suivante"><ChevronRight size={18} /></button>
          </div>
          <strong>{view === 'week'
            ? `Semaine du ${format(weekStart, 'd MMMM yyyy', { locale: getDateLocale() })}`
            : format(parseISO(selectedDate), 'EEEE d MMMM yyyy', { locale: getDateLocale() })}</strong>
          {doctors && doctors.length > 1 && onDoctorChange && (
            <Select
              value={doctorId}
              onChange={(event) => onDoctorChange(event.target.value)}
              aria-label="Changer le docteur"
              style={{ width: 'auto', minWidth: '160px' }}
            >
              {doctors.map((doctor) => (
                <option key={doctor.id} value={doctor.id}>
                  Dr. {doctor.displayName}
                </option>
              ))}
            </Select>
          )}
          <div className="calendar-view-toggle" aria-label="Vue du sélecteur de créneau">
            <button type="button" className={view === 'week' ? 'is-active' : ''} onClick={() => setView('week')}>Semaine</button>
            <button type="button" className={view === 'day' ? 'is-active' : ''} onClick={() => setView('day')}>Jour</button>
          </div>
        </header>

        {loading ? <div className="treatment-slot-picker__loading">Chargement des horaires…</div> : view === 'week' ? (
          <div className="treatment-slot-week">
            {weekDays.map((day) => {
              const date = dateInputValue(day)
              const dayItems = appointments.filter((appointment) => appointment.startAt.startsWith(`${date}T`))
              return (
                <button
                  type="button"
                  key={date}
                  data-date={date}
                  className={`${date === selectedDate ? 'is-selected' : ''} ${isSameDay(day, today) ? 'is-today' : ''}`}
                  onClick={() => {
                    setSelectedDate(date)
                    setView('day')
                  }}
                >
                  <span><small>{format(day, 'EEE', { locale: getDateLocale() })}</small><strong>{format(day, 'd')}</strong></span>
                  <em>{dayItems.length} rendez-vous</em>
                  <div>
                    {dayItems.length ? dayItems.slice(0, 5).map((appointment) => (
                      <span className={`is-${appointment.status}`} key={appointment.id}>
                        <strong>{formatTime(appointment.startAt)}</strong>
                        <small>{appointment.patientName}</small>
                      </span>
                    )) : <i>Aucun rendez-vous</i>}
                    {dayItems.length > 5 && <i>+ {dayItems.length - 5} autre(s)</i>}
                  </div>
                  <b><CalendarDays size={13} /> Voir les horaires</b>
                </button>
              )
            })}
          </div>
        ) : (
          <div className="treatment-slot-day" ref={scrollRef}>
            <div className="treatment-slot-day__hours" aria-hidden="true">
              {hours.map((hour) => <span key={hour} style={{ top: `${hour * HOUR_HEIGHT}px` }}>{String(hour).padStart(2, '0')}:00</span>)}
            </div>
            <div className="treatment-slot-day__grid" style={{ height: `${24 * HOUR_HEIGHT}px` }}>
              {slots.map((minutes) => {
                const available = slotAvailable(minutes)
                const startAt = timeAt(selectedDate, minutes)
                return (
                  <button
                    type="button"
                    key={minutes}
                    className="treatment-slot-day__slot"
                    style={{ top: `${minutes / 60 * HOUR_HEIGHT}px`, height: `${HOUR_HEIGHT / 4}px` }}
                    disabled={!available}
                    data-time={startAt.slice(11)}
                    aria-label={available ? `Choisir ${startAt.slice(11)}` : `${startAt.slice(11)} indisponible`}
                    onClick={() => onSelect(startAt)}
                  />
                )
              })}
              {isSameDay(parseISO(selectedDate), today) && (
                <span className="treatment-slot-day__now" style={{ top: `${currentMinutes / 60 * HOUR_HEIGHT}px` }} />
              )}
              {dayAppointments.map((appointment) => {
                const start = new Date(appointment.startAt)
                const minutes = start.getHours() * 60 + start.getMinutes()
                return (
                  <div
                    className={`treatment-slot-day__appointment is-${appointment.status}`}
                    key={appointment.id}
                    style={{
                      top: `${minutes / 60 * HOUR_HEIGHT}px`,
                      height: `${Math.max(24, appointment.durationMinutes / 60 * HOUR_HEIGHT)}px`
                    }}
                  >
                    <strong>{formatTime(appointment.startAt)} · {appointment.patientName}</strong>
                    <small>{appointment.reason || 'Consultation'} · {appointment.durationMinutes} min · {statusLabels[appointment.status]}</small>
                  </div>
                )
              })}
            </div>
          </div>
        )}
        <p className="treatment-slot-picker__hint"><Clock3 size={14} /> Choisissez d’abord un jour, puis cliquez sur un créneau libre. Les rendez-vous terminés, annulés ou absents n’occupent pas le créneau.</p>
      </div>
    </Modal>
  )
}
