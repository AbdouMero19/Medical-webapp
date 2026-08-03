import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  Stethoscope
} from 'lucide-react'
import { addDays, format, parseISO, startOfWeek } from 'date-fns'
import { fr } from 'date-fns/locale'
import type {
  Appointment,
  AppointmentStatus,
  PublicUser,
  SessionUser
} from '../../../shared/types'
import { AppointmentCard } from '../features/appointments/AppointmentCard'
import { AppointmentForm } from '../features/appointments/AppointmentForm'
import { WeekCalendar } from '../features/appointments/WeekCalendar'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { Select } from '../components/ui/FormField'
import { useToast } from '../components/ui/Toast'
import { errorMessage, unwrap } from '../lib/api'
import {
  dateInputValue,
  statusLabels
} from '../lib/format'

type CalendarView = 'day' | 'week'

export function AppointmentsPage({ user }: { user: SessionUser }) {
  const notify = useToast()
  const [selectedDate, setSelectedDate] = useState(dateInputValue())
  const [calendarView, setCalendarView] = useState<CalendarView>('day')
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Appointment | null>(null)
  const [loading, setLoading] = useState(true)
  const [doctors, setDoctors] = useState<PublicUser[]>([])
  const [selectedDoctorId, setSelectedDoctorId] = useState(
    user.role === 'doctor' ? user.id : ''
  )

  useEffect(() => {
    if (user.role === 'doctor') return
    void window.clinic.listDoctors().then((result) => {
      if (result.ok) setDoctors(result.data)
    })
  }, [user.role])

  const periodStart = useMemo(
    () => calendarView === 'week'
      ? startOfWeek(parseISO(selectedDate), { weekStartsOn: 1 })
      : parseISO(selectedDate),
    [calendarView, selectedDate]
  )
  const periodEnd = useMemo(
    () => addDays(periodStart, calendarView === 'week' ? 7 : 1),
    [calendarView, periodStart]
  )
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(periodStart, index)),
    [periodStart]
  )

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
    const days = calendarView === 'week' ? 7 : 1
    setSelectedDate(dateInputValue(addDays(parseISO(selectedDate), direction * days)))
  }

  const changeStatus = async (appointment: Appointment, status: AppointmentStatus) => {
    let reason = ''
    if (status === 'cancelled' || status === 'missed') {
      reason = window.prompt(
        status === 'cancelled' ? 'Motif de l’annulation :' : 'Note concernant l’absence :'
      ) || ''
      if (status === 'cancelled' && !reason) return
    }
    try {
      unwrap(await window.clinic.setAppointmentStatus({
        id: appointment.id,
        status,
        reason
      }))
      notify(`Statut mis à jour : ${statusLabels[status]}.`)
      await load()
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <span className="overline">Organisation</span>
          <h1>Rendez-vous</h1>
          <p>Planifiez et suivez chaque passage au cabinet.</p>
        </div>
        <Button
          icon={<Plus size={17} />}
          onClick={() => {
            setEditing(null)
            setFormOpen(true)
          }}
        >
          Nouveau rendez-vous
        </Button>
      </header>

      <section className="calendar-toolbar">
        <div className="date-navigator">
          <button className="icon-button" onClick={() => movePeriod(-1)}><ChevronLeft /></button>
          <label>
            <CalendarDays size={18} />
            <input
              type="date"
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
            />
          </label>
          <button className="icon-button" onClick={() => movePeriod(1)}><ChevronRight /></button>
        </div>
        {user.role !== 'doctor' && (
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
        )}
        <div className="calendar-toolbar__title">
          <strong>
            {calendarView === 'day'
              ? format(parseISO(selectedDate), 'EEEE d MMMM', { locale: fr })
              : `Semaine du ${format(periodStart, 'd MMM', { locale: fr })} au ${format(
                addDays(periodStart, 6),
                'd MMM yyyy',
                { locale: fr }
              )}`}
          </strong>
          <span>{appointments.length} rendez-vous</span>
        </div>
        <div className="calendar-toolbar__actions">
          <div className="calendar-view-toggle" aria-label="Vue du calendrier">
            <button
              className={calendarView === 'day' ? 'is-active' : ''}
              onClick={() => setCalendarView('day')}
            >
              Jour
            </button>
            <button
              className={calendarView === 'week' ? 'is-active' : ''}
              onClick={() => setCalendarView('week')}
            >
              Semaine
            </button>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setSelectedDate(dateInputValue())}>
            Aujourd’hui
          </Button>
        </div>
      </section>

      {calendarView === 'day' ? (
        <section className="panel appointment-board">
          <div className="appointment-board__hours" aria-hidden="true">
            {Array.from({ length: 11 }, (_, index) => (
              <span key={index}>{String(index + 8).padStart(2, '0')}:00</span>
            ))}
          </div>
          <div className="appointment-board__content">
            {loading ? (
              <div className="loading-list">{[1, 2, 3, 4].map((i) => <i key={i} />)}</div>
            ) : appointments.length ? (
              appointments.map((appointment) => (
                <AppointmentCard
                  key={appointment.id}
                  appointment={appointment}
                  onEdit={(selected) => {
                    setEditing(selected)
                    setFormOpen(true)
                  }}
                  onStatusChange={(selected, status) => void changeStatus(selected, status)}
                />
              ))
            ) : (
              <EmptyState
                icon={<CalendarDays size={25} />}
                title="Aucun rendez-vous ce jour"
                description="Cette journée est encore libre."
                action={
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditing(null)
                      setFormOpen(true)
                    }}
                  >
                    Ajouter un rendez-vous
                  </Button>
                }
              />
            )}
          </div>
        </section>
      ) : (
        <WeekCalendar
          days={weekDays}
          selectedDate={selectedDate}
          appointments={appointments}
          loading={loading}
          onSelectDate={setSelectedDate}
          onAdd={(date) => {
            setSelectedDate(date)
            setEditing(null)
            setFormOpen(true)
          }}
          onEdit={(selected) => {
            setEditing(selected)
            setFormOpen(true)
          }}
          onStatusChange={(selected, status) => void changeStatus(selected, status)}
        />
      )}

      <AppointmentForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={load}
        appointment={editing}
        initialDate={selectedDate}
        initialDoctorId={selectedDoctorId || undefined}
        user={user}
      />
    </div>
  )
}
