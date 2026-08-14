import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  Stethoscope
} from 'lucide-react'
import {
  addDays,
  addMonths,
  format,
  parseISO,
  startOfMonth,
  startOfWeek
} from 'date-fns'
import type {
  Appointment,
  AppointmentStatus,
  PublicUser,
  SessionUser
} from '../../../shared/types'
import { AppointmentForm } from '../features/appointments/AppointmentForm'
import { DayCalendar } from '../features/appointments/DayCalendar'
import { MonthCalendar } from '../features/appointments/MonthCalendar'
import { WeekCalendar } from '../features/appointments/WeekCalendar'
import { Button } from '../components/ui/Button'
import { Select } from '../components/ui/FormField'
import { useToast } from '../components/ui/Toast'
import { errorMessage, unwrap } from '../lib/api'
import { dateInputValue, getDateLocale, statusLabels } from '../lib/format'

type CalendarView = 'day' | 'week' | 'month'

export function AppointmentsPage({
  user,
  onOpenPatient,
  initialPatientId = null,
  onContextAppointmentSaved
}: {
  user: SessionUser
  onOpenPatient: (patientId: string) => void
  initialPatientId?: string | null
  onContextAppointmentSaved?: () => void
}) {
  const notify = useToast()
  const [selectedDate, setSelectedDate] = useState(dateInputValue())
  const [calendarView, setCalendarView] = useState<CalendarView>('week')
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Appointment | null>(null)
  const [initialStartAt, setInitialStartAt] = useState<string | undefined>()
  const [scrollToNowSignal, setScrollToNowSignal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [doctors, setDoctors] = useState<PublicUser[]>([])
  const [selectedDoctorId, setSelectedDoctorId] = useState(
    user.role === 'doctor' || user.role === 'chief_doctor' ? user.id : ''
  )

  useEffect(() => {
    void window.clinic.listDoctors().then((result) => {
      if (result.ok) setDoctors(result.data)
    })
  }, [])

  const periodStart = useMemo(() => {
    const selected = parseISO(selectedDate)
    if (calendarView === 'month') {
      return startOfWeek(startOfMonth(selected), { weekStartsOn: 0 })
    }
    if (calendarView === 'week') return startOfWeek(selected, { weekStartsOn: 0 })
    return selected
  }, [calendarView, selectedDate])

  const periodEnd = useMemo(() => addDays(
    periodStart,
    calendarView === 'month' ? 42 : calendarView === 'week' ? 7 : 1
  ), [calendarView, periodStart])

  const visibleDays = useMemo(() => Array.from(
    { length: calendarView === 'month' ? 42 : calendarView === 'week' ? 7 : 1 },
    (_, index) => addDays(periodStart, index)
  ), [calendarView, periodStart])

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setAppointments(unwrap(await window.clinic.listAppointments({
        from: `${dateInputValue(periodStart)}T00:00`,
        to: `${dateInputValue(periodEnd)}T00:00`,
        doctorId: selectedDoctorId || null
      })))
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [periodStart, periodEnd, selectedDoctorId, notify])

  useEffect(() => {
    void load()
  }, [load])

  const movePeriod = (direction: -1 | 1) => {
    const selected = parseISO(selectedDate)
    if (calendarView === 'month') {
      setSelectedDate(dateInputValue(addMonths(selected, direction)))
      return
    }
    setSelectedDate(dateInputValue(addDays(selected, direction * (calendarView === 'week' ? 7 : 1))))
  }

  const addAppointment = (date = selectedDate, startAt?: string) => {
    const nextHour = Math.min(23, Math.max(8, new Date().getHours() + 1))
    setSelectedDate(date)
    setEditing(null)
    setInitialStartAt(startAt || `${date}T${String(nextHour).padStart(2, '0')}:00`)
    setFormOpen(true)
  }

  const editAppointment = (appointment: Appointment) => {
    setInitialStartAt(undefined)
    setEditing(appointment)
    setFormOpen(true)
  }

  const goToToday = () => {
    setSelectedDate(dateInputValue())
    if (calendarView === 'day') setScrollToNowSignal((current) => current + 1)
  }

  const openFirstWeekOfMonth = () => {
    setSelectedDate(dateInputValue(startOfMonth(parseISO(selectedDate))))
    setCalendarView('week')
  }

  const openDay = (date: string) => {
    setSelectedDate(date)
    setCalendarView('day')
  }

  const openAppointmentPatient = (appointment: Appointment) => {
    if (appointment.patientId) {
      onOpenPatient(appointment.patientId)
      return
    }
    notify('Ce rendez-vous n’est pas lié à un dossier patient.')
  }

  const rescheduleAppointment = async (
    appointment: Appointment,
    startAt: string,
    durationMinutes = appointment.durationMinutes
  ) => {
    if (
      appointment.startAt.slice(0, 16) === startAt
      && appointment.durationMinutes === durationMinutes
    ) return
    try {
      unwrap(await window.clinic.saveAppointment({
        id: appointment.id,
        doctorId: appointment.doctorId,
        patientId: appointment.patientId,
        guestName: appointment.patientId ? '' : appointment.patientName,
        guestPhone: appointment.patientId ? '' : appointment.phone,
        startAt,
        durationMinutes,
        reason: appointment.reason,
        notes: appointment.notes
      }))
      notify(`Rendez-vous déplacé au ${format(parseISO(startAt), 'd MMMM à HH:mm', { locale: getDateLocale() })}.`)
      setSelectedDate(startAt.slice(0, 10))
      await load()
    } catch (error) {
      notify(errorMessage(error), 'error')
      await load()
    }
  }

  const changeStatus = async (appointment: Appointment, status: AppointmentStatus) => {
    try {
      unwrap(await window.clinic.setAppointmentStatus({ id: appointment.id, status, reason: '' }))
      notify(`Statut mis à jour : ${statusLabels[status]}.`)
      await load()
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  const periodTitle = calendarView === 'day'
    ? format(parseISO(selectedDate), 'EEEE d MMMM', { locale: getDateLocale() })
    : calendarView === 'week'
      ? `Semaine du ${format(periodStart, 'd MMM', { locale: getDateLocale() })} au ${format(addDays(periodStart, 6), 'd MMM yyyy', { locale: getDateLocale() })}`
      : format(parseISO(selectedDate), 'MMMM yyyy', { locale: getDateLocale() })

  const calendarProps = {
    days: visibleDays,
    selectedDate,
    appointments,
    loading,
    onSelectDate: setSelectedDate,
    onAdd: addAppointment,
    onOpenPatient: openAppointmentPatient,
    onEdit: editAppointment,
    onStatusChange: (appointment: Appointment, status: AppointmentStatus) => void changeStatus(appointment, status),
    onReschedule: (appointment: Appointment, startAt: string, durationMinutes?: number) => void rescheduleAppointment(appointment, startAt, durationMinutes)
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <span className="overline">Organisation</span>
          <h1>Rendez-vous</h1>
          <p>Planifiez et suivez chaque passage au cabinet.</p>
        </div>
        <Button icon={<Plus size={17} />} onClick={() => addAppointment()}>
          Nouveau rendez-vous
        </Button>
      </header>

      <section className="calendar-toolbar">
        <div className="date-navigator">
          <button className="icon-button" onClick={() => movePeriod(-1)}><ChevronLeft /></button>
          <label>
            <CalendarDays size={18} />
            <input type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} />
          </label>
          <button className="icon-button" onClick={() => movePeriod(1)}><ChevronRight /></button>
        </div>
        <label className="calendar-doctor-filter">
          <Stethoscope size={16} />
          <Select
            value={selectedDoctorId}
            onChange={(event) => setSelectedDoctorId(event.target.value)}
            aria-label="Filtrer le calendrier par docteur"
          >
            <option value="">Tous les docteurs</option>
            {doctors.map((doctor) => (
              <option key={doctor.id} value={doctor.id}>
                {doctor.displayName}{doctor.role === 'chief_doctor' ? ' · Chef docteur' : ''}
              </option>
            ))}
          </Select>
        </label>
        <div
          className={`calendar-toolbar__title ${calendarView === 'month' ? 'is-drillable' : ''}`}
          title={calendarView === 'month' ? 'Double-cliquer pour ouvrir la première semaine du mois' : undefined}
          onDoubleClick={calendarView === 'month' ? openFirstWeekOfMonth : undefined}
        >
          <strong>{periodTitle}</strong>
          <span>{appointments.length} rendez-vous</span>
        </div>
        <div className="calendar-toolbar__actions">
          <div className="calendar-view-toggle" aria-label="Vue du calendrier">
            {([['day', 'Jour'], ['week', 'Semaine'], ['month', 'Mois']] as const).map(([view, label]) => (
              <button key={view} className={calendarView === view ? 'is-active' : ''} onClick={() => setCalendarView(view)}>
                {label}
              </button>
            ))}
          </div>
          <Button variant="ghost" size="sm" onClick={goToToday}>
            Aujourd’hui
          </Button>
        </div>
      </section>

      {initialPatientId && (
        <div className="calendar-patient-context">
          <CalendarDays size={18} />
          <span>Sélectionnez un jour ou un créneau libre pour planifier le rendez-vous de ce patient.</span>
        </div>
      )}

      {calendarView === 'month' ? (
        <MonthCalendar
          {...calendarProps}
          onAdd={(date) => addAppointment(date)}
          onOpenWeek={openFirstWeekOfMonth}
        />
      ) : calendarView === 'day' ? (
        <DayCalendar
          day={visibleDays[0]}
          appointments={appointments}
          loading={loading}
          scrollToNowSignal={scrollToNowSignal}
          onAdd={addAppointment}
          onOpenPatient={openAppointmentPatient}
          onEdit={editAppointment}
          onStatusChange={(appointment, status) => void changeStatus(appointment, status)}
          onReschedule={(appointment, startAt) => void rescheduleAppointment(appointment, startAt)}
        />
      ) : (
        <WeekCalendar {...calendarProps} onOpenDay={openDay} />
      )}

      <AppointmentForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          void load()
          if (!editing) onContextAppointmentSaved?.()
        }}
        appointment={editing}
        initialDate={selectedDate}
        initialStartAt={initialStartAt}
        initialDoctorId={selectedDoctorId || undefined}
        initialPatientId={initialPatientId || undefined}
        user={user}
      />
    </div>
  )
}
