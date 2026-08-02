import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type {
  PatientDetail,
  Procedure,
  Visit,
  VisitInput
} from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { dateInputValue, formatDateTime } from '../../lib/format'

const toothCodes = [
  '18', '17', '16', '15', '14', '13', '12', '11',
  '21', '22', '23', '24', '25', '26', '27', '28',
  '48', '47', '46', '45', '44', '43', '42', '41',
  '31', '32', '33', '34', '35', '36', '37', '38'
]

type ToothDraft = VisitInput['teeth'][number]
type ProcedureDraft = VisitInput['procedures'][number]

export function VisitForm({
  open,
  onClose,
  onSaved,
  patient,
  visit
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
  patient: PatientDetail
  visit?: Visit | null
}) {
  const notify = useToast()
  const [procedures, setProcedures] = useState<Procedure[]>([])
  const [saving, setSaving] = useState(false)
  const [appointmentId, setAppointmentId] = useState('')
  const [visitDate, setVisitDate] = useState(dateInputValue())
  const [symptoms, setSymptoms] = useState('')
  const [diagnosis, setDiagnosis] = useState('')
  const [clinicalNotes, setClinicalNotes] = useState('')
  const [followUpDate, setFollowUpDate] = useState('')
  const [status, setStatus] = useState<'draft' | 'completed'>('completed')
  const [teeth, setTeeth] = useState<ToothDraft[]>([])
  const [acts, setActs] = useState<ProcedureDraft[]>([])

  useEffect(() => {
    if (!open) return
    void window.clinic.listProcedures().then((result) => {
      if (result.ok) setProcedures(result.data)
    })
    setAppointmentId(visit?.appointmentId || '')
    setVisitDate(visit?.visitDate || dateInputValue())
    setSymptoms(visit?.symptoms || '')
    setDiagnosis(visit?.diagnosis || '')
    setClinicalNotes(visit?.clinicalNotes || '')
    setFollowUpDate(visit?.followUpDate || '')
    setStatus(visit?.status || 'completed')
    setTeeth(visit?.teeth.map((tooth) => ({
      toothCode: tooth.toothCode,
      condition: tooth.condition,
      treatment: tooth.treatment,
      notes: tooth.notes
    })) || [])
    setActs(visit?.procedures.map((procedure) => ({
      procedureId: procedure.procedureId,
      description: procedure.description,
      quantity: procedure.quantity,
      unitPriceMinor: procedure.unitPriceMinor
    })) || [])
  }, [open, visit])

  const openAppointments = useMemo(
    () => patient.appointments.filter((appointment) =>
      !['cancelled', 'missed'].includes(appointment.status)
    ),
    [patient.appointments]
  )

  const toggleTooth = (code: string) => {
    setTeeth((current) => current.some((item) => item.toothCode === code)
      ? current.filter((item) => item.toothCode !== code)
      : [...current, { toothCode: code, condition: '', treatment: '', notes: '' }])
  }

  const updateTooth = (code: string, field: keyof ToothDraft, value: string) => {
    setTeeth((current) => current.map((item) =>
      item.toothCode === code ? { ...item, [field]: value } : item
    ))
  }

  const addProcedure = (procedureId: string) => {
    const procedure = procedures.find((item) => item.id === procedureId)
    if (!procedure) return
    setActs((current) => [
      ...current,
      {
        procedureId: procedure.id,
        description: procedure.name,
        quantity: 1,
        unitPriceMinor: procedure.defaultPriceMinor
      }
    ])
  }

  const updateProcedure = (
    index: number,
    field: keyof ProcedureDraft,
    value: string | number
  ) => {
    setActs((current) => current.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [field]: value } : item
    ))
  }

  const totalMinor = acts.reduce(
    (sum, item) => sum + item.quantity * item.unitPriceMinor,
    0
  )

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setSaving(true)
      unwrap(await window.clinic.saveVisit({
        id: visit?.id,
        patientId: patient.id,
        appointmentId: appointmentId || null,
        visitDate,
        symptoms,
        diagnosis,
        clinicalNotes,
        followUpDate: followUpDate || null,
        status,
        teeth,
        procedures: acts
      }))
      notify(status === 'completed' ? 'Visite terminée et enregistrée.' : 'Brouillon enregistré.')
      onSaved()
      onClose()
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={visit ? 'Modifier la visite' : 'Nouvelle visite'}
      description={`${patient.firstName} ${patient.lastName} · ${patient.patientNumber}`}
      size="xl"
      footer={
        <>
          <div className="visit-total">
            <span>Total de la visite</span>
            <strong>{new Intl.NumberFormat('fr-DZ').format(totalMinor / 100)} DZD</strong>
          </div>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button type="submit" form="visit-form" loading={saving}>
            {status === 'completed' ? 'Terminer la visite' : 'Enregistrer le brouillon'}
          </Button>
        </>
      }
    >
      <form id="visit-form" className="visit-form" onSubmit={submit}>
        <section className="visit-form__main">
          <div className="form-section">
            <span className="form-section__title">Contexte de la visite</span>
            <div className="form-grid form-grid--2">
              <Field label="Date" required>
                <Input
                  type="date"
                  value={visitDate}
                  onChange={(event) => setVisitDate(event.target.value)}
                  required
                />
              </Field>
              <Field label="Rendez-vous associé">
                <Select
                  value={appointmentId}
                  onChange={(event) => setAppointmentId(event.target.value)}
                >
                  <option value="">Aucun rendez-vous</option>
                  {openAppointments.map((appointment) => (
                    <option key={appointment.id} value={appointment.id}>
                      {formatDateTime(appointment.startAt)} · {appointment.reason}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Symptômes et motif clinique">
              <Textarea
                rows={2}
                value={symptoms}
                onChange={(event) => setSymptoms(event.target.value)}
                placeholder="Douleur, sensibilité, gêne…"
              />
            </Field>
            <Field label="Diagnostic / cas" required>
              <Textarea
                rows={2}
                value={diagnosis}
                onChange={(event) => setDiagnosis(event.target.value)}
                placeholder="Diagnostic observé…"
                required
              />
            </Field>
          </div>

          <div className="form-section">
            <span className="form-section__title">Odontogramme FDI</span>
            <p className="form-section__hint">Cliquez sur les dents concernées par cette visite.</p>
            <div className="tooth-chart">
              {toothCodes.map((code, index) => (
                <button
                  key={code}
                  type="button"
                  className={teeth.some((item) => item.toothCode === code)
                    ? 'tooth tooth--selected'
                    : 'tooth'}
                  onClick={() => toggleTooth(code)}
                  style={index === 16 ? { marginLeft: '18px' } : undefined}
                >
                  <span>{code}</span>
                  <i />
                </button>
              ))}
            </div>
            {teeth.length > 0 && (
              <div className="tooth-details">
                {teeth.map((tooth) => (
                  <div className="tooth-detail-row" key={tooth.toothCode}>
                    <strong>{tooth.toothCode}</strong>
                    <Input
                      value={tooth.condition}
                      onChange={(event) => updateTooth(
                        tooth.toothCode,
                        'condition',
                        event.target.value
                      )}
                      placeholder="État / condition"
                    />
                    <Input
                      value={tooth.treatment}
                      onChange={(event) => updateTooth(
                        tooth.toothCode,
                        'treatment',
                        event.target.value
                      )}
                      placeholder="Traitement effectué"
                    />
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => toggleTooth(tooth.toothCode)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="form-section">
            <span className="form-section__title">Actes et tarification</span>
            <Select value="" onChange={(event) => addProcedure(event.target.value)}>
              <option value="">+ Ajouter un acte du catalogue…</option>
              {procedures.map((procedure) => (
                <option key={procedure.id} value={procedure.id}>
                  {procedure.name} · {procedure.defaultPriceMinor / 100} DZD
                </option>
              ))}
            </Select>
            <div className="procedure-lines">
              {acts.map((procedure, index) => (
                <div className="procedure-line" key={`${procedure.procedureId}-${index}`}>
                  <Input
                    value={procedure.description}
                    onChange={(event) => updateProcedure(index, 'description', event.target.value)}
                  />
                  <Input
                    type="number"
                    min="1"
                    className="procedure-line__qty"
                    value={procedure.quantity}
                    onChange={(event) => updateProcedure(index, 'quantity', Number(event.target.value))}
                  />
                  <div className="money-input">
                    <Input
                      type="number"
                      min="0"
                      value={procedure.unitPriceMinor / 100}
                      onChange={(event) => updateProcedure(
                        index,
                        'unitPriceMinor',
                        Math.round(Number(event.target.value) * 100)
                      )}
                    />
                    <span>DZD</span>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setActs((current) => current.filter((_, i) => i !== index))}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              {!acts.length && (
                <button
                  className="procedure-add-empty"
                  type="button"
                  onClick={() => procedures[0] && addProcedure(procedures[0].id)}
                >
                  <Plus size={17} /> Ajouter le premier acte
                </button>
              )}
            </div>
          </div>
        </section>

        <aside className="visit-form__side">
          <div className="form-section">
            <span className="form-section__title">Notes cliniques</span>
            <Field label="Observation détaillée">
              <Textarea
                rows={8}
                value={clinicalNotes}
                onChange={(event) => setClinicalNotes(event.target.value)}
                placeholder="Déroulement, matériaux, recommandations…"
              />
            </Field>
            <Field label="Prochain contrôle">
              <Input
                type="date"
                value={followUpDate}
                onChange={(event) => setFollowUpDate(event.target.value)}
              />
            </Field>
            <Field label="État de la fiche">
              <Select value={status} onChange={(event) =>
                setStatus(event.target.value as 'draft' | 'completed')}>
                <option value="completed">Visite terminée</option>
                <option value="draft">Brouillon</option>
              </Select>
            </Field>
          </div>
        </aside>
      </form>
    </Modal>
  )
}
