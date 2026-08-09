import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CalendarPlus, Check, Trash2 } from 'lucide-react'
import type {
  OdontogramEffectState,
  PatientDetail,
  PublicUser,
  Procedure,
  SessionUser,
  Treatment,
  TreatmentInput,
  TreatmentScope,
  TreatmentStatus
} from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { dateInputValue, formatDateTime, formatMoney, treatmentStatusLabels } from '../../lib/format'
import { DentalChart } from './DentalChart'
import { ToothIcon } from './ToothIcon'
import { TreatmentAppointmentPicker } from './TreatmentAppointmentPicker'

type ToothPlan = TreatmentInput['teeth'][number]

const emptyTooth = (toothCode: string): ToothPlan => ({
  toothCode,
  procedureId: null,
  procedureName: '',
  plannedPriceMinor: 0,
  notes: ''
})

export function TreatmentForm({
  open,
  onClose,
  onSaved,
  patient,
  treatment,
  user
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
  patient: PatientDetail
  treatment?: Treatment | null
  user: SessionUser
}) {
  const notify = useToast()
  const [procedures, setProcedures] = useState<Procedure[]>([])
  const [doctors, setDoctors] = useState<PublicUser[]>([])
  const [saving, setSaving] = useState(false)
  const [doctorId, setDoctorId] = useState(user.role === 'assistant' ? '' : user.id)
  const [diagnosis, setDiagnosis] = useState('')
  const [description, setDescription] = useState('')
  const [scope, setScope] = useState<TreatmentScope>('selected')
  const [procedureId, setProcedureId] = useState('')
  const [procedureName, setProcedureName] = useState('')
  const [plannedPrice, setPlannedPrice] = useState('')
  const [startedAt, setStartedAt] = useState(dateInputValue())
  const [status, setStatus] = useState<TreatmentStatus>('in_progress')
  const [teeth, setTeeth] = useState<ToothPlan[]>([])
  const [scheduleNext, setScheduleNext] = useState(false)
  const [nextDate, setNextDate] = useState('')
  const [nextTime, setNextTime] = useState('09:00')
  const [nextDuration, setNextDuration] = useState(30)
  const [nextReason, setNextReason] = useState('Suite du traitement')
  const [pickerOpen, setPickerOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    void window.clinic.listProcedures().then((result) => {
      if (result.ok) setProcedures(result.data)
    })
    if (user.role !== 'doctor') {
      void window.clinic.listDoctors().then((result) => {
        if (result.ok) setDoctors(result.data)
      })
    }
    setDoctorId(treatment?.doctorId || (user.role === 'assistant' ? '' : user.id))
    setDiagnosis(treatment?.diagnosis || '')
    setDescription(treatment?.description || '')
    setScope(treatment?.scope || 'selected')
    setProcedureId(treatment?.procedureId || '')
    setProcedureName(treatment?.procedureName || '')
    setPlannedPrice(treatment ? String(treatment.plannedPriceMinor / 100) : '')
    setStartedAt(treatment?.startedAt || dateInputValue())
    setStatus(treatment?.status || 'in_progress')
    setScheduleNext(false)
    setNextDate('')
    setNextTime('09:00')
    setNextDuration(30)
    setNextReason('Suite du traitement')
    setPickerOpen(false)
    setTeeth(treatment?.teeth.map((tooth) => ({
      toothCode: tooth.toothCode,
      procedureId: tooth.procedureId,
      procedureName: tooth.procedureName,
      plannedPriceMinor: tooth.plannedPriceMinor,
      notes: tooth.notes
    })) || [])
  }, [open, treatment, user])

  const estimatedTotal = useMemo(
    () => scope === 'all'
      ? Math.round(Number(plannedPrice || 0) * 100)
      : teeth.reduce((sum, tooth) => sum + tooth.plannedPriceMinor, 0),
    [plannedPrice, scope, teeth]
  )
  const selectedCodes = useMemo(() => new Set(teeth.map((tooth) => tooth.toothCode)), [teeth])
  const effectForTooth = (tooth: ToothPlan): OdontogramEffectState[] => {
    const effect = procedures.find((procedure) => procedure.id === tooth.procedureId)?.odontogramEffect || 'none'
    return effect === 'none' ? [] : [{ effect, status: status === 'completed' ? 'completed' : 'in_progress' }]
  }
  const previewEffectsByCode = useMemo(() => new Map(
    teeth.map((tooth) => [tooth.toothCode, effectForTooth(tooth)])
  ), [procedures, status, teeth])

  const selectedDoctorName = user.role === 'doctor'
    ? user.displayName
    : doctors.find((doctor) => doctor.id === doctorId)?.displayName || ''

  const changeScope = (nextScope: TreatmentScope) => {
    setScope(nextScope)
  }

  const toggleTooth = (code: string) => {
    setTeeth((current) => current.length === 1 && current[0].toothCode === code
      ? []
      : [current.find((tooth) => tooth.toothCode === code) || emptyTooth(code)])
  }

  const chooseGlobalProcedure = (nextProcedureId: string) => {
    const procedure = procedures.find((item) => item.id === nextProcedureId)
    setProcedureId(procedure?.id || '')
    setProcedureName(procedure?.name || '')
    setPlannedPrice(procedure ? String(procedure.defaultPriceMinor / 100) : '')
  }

  const chooseProcedure = (code: string, procedureId: string) => {
    const procedure = procedures.find((item) => item.id === procedureId)
    setTeeth((current) => current.map((tooth) => tooth.toothCode === code
      ? {
          ...tooth,
          procedureId: procedure?.id || null,
          procedureName: procedure?.name || '',
          plannedPriceMinor: procedure?.defaultPriceMinor || 0
        }
      : tooth))
  }

  const updateTooth = (code: string, field: keyof ToothPlan, value: string | number) => {
    setTeeth((current) => current.map((tooth) => tooth.toothCode === code
      ? { ...tooth, [field]: value }
      : tooth))
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (scope === 'selected' && teeth.length !== 1) {
      notify('Sélectionnez exactement une dent.', 'error')
      return
    }
    if (scope === 'selected' && !teeth[0]?.procedureName.trim()) {
      notify('Sélectionnez un acte pour cette dent.', 'error')
      return
    }
    if (scope === 'all' && !procedureName.trim()) {
      notify('Sélectionnez un acte pour le traitement global.', 'error')
      return
    }
    try {
      setSaving(true)
      unwrap(await window.clinic.saveTreatment({
        id: treatment?.id,
        patientId: patient.id,
        doctorId,
        title: scope === 'all' ? procedureName : teeth[0]?.procedureName || '',
        diagnosis,
        description,
        scope,
        procedureId: scope === 'all' ? procedureId || null : null,
        procedureName: scope === 'all' ? procedureName : '',
        plannedPriceMinor: scope === 'all' ? Math.round(Number(plannedPrice || 0) * 100) : 0,
        startedAt,
        status: treatment?.status || status,
        nextAppointment: !treatment && status === 'in_progress' && scheduleNext && nextDate ? {
          startAt: `${nextDate}T${nextTime}`,
          durationMinutes: nextDuration,
          reason: nextReason,
          notes: 'Planifié depuis la création du traitement'
        } : undefined,
        teeth: scope === 'selected' ? teeth : []
      }))
      notify(treatment ? 'Traitement modifié.' : 'Traitement créé.')
      onSaved()
      onClose()
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
    <Modal
      open={open && !pickerOpen}
      onClose={onClose}
      title={treatment ? 'Modifier le traitement' : 'Nouveau traitement'}
      description={`${patient.firstName} ${patient.lastName} · un acte pour une dent ou un traitement global`}
      size="xl"
      footer={
        <>
          <div className="visit-total"><span>Estimation</span><strong>{formatMoney(estimatedTotal)}</strong></div>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button type="submit" form="treatment-form" loading={saving}>Enregistrer</Button>
        </>
      }
    >
      <form id="treatment-form" className="treatment-form" onSubmit={submit}>
        <div className="form-section">
          <span className="form-section__title">Informations du traitement</span>
          <div className="form-grid form-grid--2">
            <Field label="Date de début" required>
              <Input type="date" value={startedAt} onChange={(event) => setStartedAt(event.target.value)} required />
            </Field>
          </div>
          {user.role !== 'doctor' && (
            <Field label="Docteur responsable" required>
              <Select value={doctorId} onChange={(event) => setDoctorId(event.target.value)} required>
                <option value="">Sélectionner un docteur…</option>
                {doctors.map((doctor) => (
                  <option key={doctor.id} value={doctor.id}>{doctor.displayName}{doctor.role === 'chief_doctor' ? ' · Chef docteur' : ''}</option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Diagnostic (optionnel)">
            <Textarea rows={2} value={diagnosis} onChange={(event) => setDiagnosis(event.target.value)} />
          </Field>
          <Field label="Objectif et plan général">
            <Textarea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} />
          </Field>
          {!treatment && (
            <Field label="État initial du traitement" required>
              <Select value={status} onChange={(event) => {
                const nextStatus = event.target.value as TreatmentStatus
                setStatus(nextStatus)
                if (nextStatus === 'completed') {
                  setScheduleNext(false)
                  setNextDate('')
                }
              }}>
                <option value="in_progress">{treatmentStatusLabels.in_progress}</option>
                <option value="completed">{treatmentStatusLabels.completed}</option>
              </Select>
            </Field>
          )}
        </div>

        <div className="form-section">
          <span className="form-section__title">Portée du traitement</span>
          <div className="scope-selector">
            <button type="button" className={scope === 'selected' ? 'is-active' : ''} onClick={() => changeScope('selected')}>
              Une dent <small>Un acte appliqué à une seule dent précise</small>
            </button>
            <button type="button" className={scope === 'all' ? 'is-active' : ''} onClick={() => changeScope('all')}>
              Traitement global <small>Un seul acte et un seul prix pour toutes les dents</small>
            </button>
          </div>
          {scope === 'selected' && (
            <>
              <div className="tooth-selection-actions">
                <span>{teeth.length ? `Dent ${teeth[0].toothCode} sélectionnée` : 'Aucune dent sélectionnée'}</span>
                <div>
                  <button type="button" onClick={() => setTeeth([])} disabled={!teeth.length}>Désélectionner</button>
                </div>
              </div>
              <DentalChart
                selectedCodes={selectedCodes}
                effectsByCode={previewEffectsByCode}
                onToggle={toggleTooth}
              />
            </>
          )}
        </div>

        {scope === 'all' && (
          <div className="form-section">
            <span className="form-section__title">Acte global</span>
            <p className="form-section__hint">Cet acte concerne l’ensemble de la dentition et possède un prix unique, par exemple un blanchiment.</p>
            <div className="form-grid form-grid--2">
              <Field label="Acte" required>
                <Select value={procedureId} onChange={(event) => chooseGlobalProcedure(event.target.value)} required>
                  <option value="">Sélectionner un acte…</option>
                  {procedures.map((procedure) => <option key={procedure.id} value={procedure.id}>{procedure.name}</option>)}
                </Select>
              </Field>
              <Field label="Prix global (DZD)" required>
                <Input type="number" min="0" step="0.01" value={plannedPrice} onChange={(event) => setPlannedPrice(event.target.value)} required />
              </Field>
            </div>
          </div>
        )}

        {scope === 'selected' && !!teeth.length && (
          <div className="form-section">
            <span className="form-section__title">Acte prévu pour la dent</span>
            <div className="treatment-tooth-plans">
              {teeth.map((tooth) => (
                <div className="treatment-tooth-plan" key={tooth.toothCode}>
                  <span className="treatment-tooth-plan__preview">
                    <ToothIcon code={tooth.toothCode} effects={effectForTooth(tooth)} />
                  </span>
                  <strong>Dent {tooth.toothCode}</strong>
                  <Select value={tooth.procedureId || ''} onChange={(event) => chooseProcedure(tooth.toothCode, event.target.value)} required>
                    <option value="">Sélectionner un acte…</option>
                    {procedures.map((procedure) => <option key={procedure.id} value={procedure.id}>{procedure.name}</option>)}
                  </Select>
                  <div className="money-input">
                    <Input type="number" min="0" value={tooth.plannedPriceMinor / 100} onChange={(event) => updateTooth(tooth.toothCode, 'plannedPriceMinor', Math.round(Number(event.target.value) * 100))} />
                    <span>DZD</span>
                  </div>
                  <Input value={tooth.notes || ''} onChange={(event) => updateTooth(tooth.toothCode, 'notes', event.target.value)} placeholder="Note optionnelle" />
                  {scope === 'selected' && <button type="button" className="icon-button" onClick={() => toggleTooth(tooth.toothCode)}><Trash2 size={15} /></button>}
                </div>
              ))}
            </div>
          </div>
        )}

        {!treatment && status === 'in_progress' && (
          <section className="form-section">
            <span className="form-section__title">Prochain rendez-vous</span>
            <button
              type="button"
              className={`follow-up-toggle ${scheduleNext ? 'is-active' : ''}`}
              onClick={() => {
                if (!doctorId) {
                  notify('Sélectionnez d’abord le docteur responsable.', 'error')
                  return
                }
                setPickerOpen(true)
              }}
            >
              <span>{scheduleNext ? <Check size={16} /> : <CalendarPlus size={16} />}</span>
              <div>
                <strong>{scheduleNext
                  ? `${formatDateTime(`${nextDate}T${nextTime}`)} · Modifier le créneau`
                  : 'Planifier un rendez-vous'}</strong>
                <small>Consultez le calendrier du docteur et choisissez un créneau libre.</small>
              </div>
            </button>
            {scheduleNext && (
              <div className="follow-up-details">
                <div className="follow-up-selected-slot">
                  <span><CalendarPlus size={16} /></span>
                  <div><small>Créneau sélectionné</small><strong>{formatDateTime(`${nextDate}T${nextTime}`)}</strong></div>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setPickerOpen(true)}>Changer</Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => {
                    setScheduleNext(false)
                    setNextDate('')
                  }}>Retirer</Button>
                </div>
                <div className="form-grid form-grid--2">
                  <Field label="Durée">
                    <Select value={nextDuration} onChange={(event) => setNextDuration(Number(event.target.value))}>
                      {[15, 20, 30, 45, 60, 90].map((duration) => <option key={duration} value={duration}>{duration} min</option>)}
                    </Select>
                  </Field>
                  <Field label="Motif">
                    <Input value={nextReason} onChange={(event) => setNextReason(event.target.value)} required />
                  </Field>
                </div>
              </div>
            )}
          </section>
        )}

        {!treatment && status === 'completed' && (
          <div className="completion-note"><Check size={16} /> {scope === 'all'
            ? 'Le traitement global sera enregistré comme terminé et son montant sera facturé immédiatement.'
            : 'Le traitement et la dent concernée seront enregistrés comme terminés. Le montant sera facturé immédiatement.'}</div>
        )}
      </form>
    </Modal>
    <TreatmentAppointmentPicker
      open={open && pickerOpen}
      doctorId={doctorId}
      doctorName={selectedDoctorName}
      patientName={`${patient.firstName} ${patient.lastName}`}
      durationMinutes={nextDuration}
      selectedStartAt={scheduleNext && nextDate ? `${nextDate}T${nextTime}` : undefined}
      onCancel={() => setPickerOpen(false)}
      onSelect={(startAt) => {
        setNextDate(startAt.slice(0, 10))
        setNextTime(startAt.slice(11, 16))
        setScheduleNext(true)
        setPickerOpen(false)
      }}
    />
    </>
  )
}
