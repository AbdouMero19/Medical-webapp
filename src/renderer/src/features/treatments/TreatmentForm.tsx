import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import type {
  PatientDetail,
  PublicUser,
  Procedure,
  SessionUser,
  Treatment,
  TreatmentInput,
  TreatmentScope
} from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { dateInputValue, formatMoney } from '../../lib/format'
import { PERMANENT_TOOTH_CODES } from './constants'
import { DentalChart } from './DentalChart'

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
  const [title, setTitle] = useState('')
  const [doctorId, setDoctorId] = useState(user.role === 'assistant' ? '' : user.id)
  const [diagnosis, setDiagnosis] = useState('')
  const [description, setDescription] = useState('')
  const [scope, setScope] = useState<TreatmentScope>('selected')
  const [procedureId, setProcedureId] = useState('')
  const [procedureName, setProcedureName] = useState('')
  const [plannedPrice, setPlannedPrice] = useState('')
  const [startedAt, setStartedAt] = useState(dateInputValue())
  const [teeth, setTeeth] = useState<ToothPlan[]>([])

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
    setTitle(treatment?.title || '')
    setDiagnosis(treatment?.diagnosis || '')
    setDescription(treatment?.description || '')
    setScope(treatment?.scope || 'selected')
    setProcedureId(treatment?.procedureId || '')
    setProcedureName(treatment?.procedureName || '')
    setPlannedPrice(treatment ? String(treatment.plannedPriceMinor / 100) : '')
    setStartedAt(treatment?.startedAt || dateInputValue())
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

  const changeScope = (nextScope: TreatmentScope) => {
    setScope(nextScope)
  }

  const toggleTooth = (code: string) => {
    setTeeth((current) => current.some((tooth) => tooth.toothCode === code)
      ? current.filter((tooth) => tooth.toothCode !== code)
      : [...current, emptyTooth(code)])
  }

  const selectAllTeeth = () => {
    setTeeth((current) => PERMANENT_TOOTH_CODES.map(
      (code) => current.find((tooth) => tooth.toothCode === code) || emptyTooth(code)
    ))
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

  const applyProcedureToAll = (procedureId: string) => {
    const procedure = procedures.find((item) => item.id === procedureId)
    if (!procedure) return
    setTeeth((current) => current.map((tooth) => ({
      ...tooth,
      procedureId: procedure.id,
      procedureName: procedure.name,
      plannedPriceMinor: procedure.defaultPriceMinor
    })))
  }

  const updateTooth = (code: string, field: keyof ToothPlan, value: string | number) => {
    setTeeth((current) => current.map((tooth) => tooth.toothCode === code
      ? { ...tooth, [field]: value }
      : tooth))
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (scope === 'selected' && !teeth.length) {
      notify('Sélectionnez au moins une dent.', 'error')
      return
    }
    if (scope === 'selected' && teeth.some((tooth) => !tooth.procedureName.trim())) {
      notify('Sélectionnez un acte pour chaque dent.', 'error')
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
        title,
        diagnosis,
        description,
        scope,
        procedureId: scope === 'all' ? procedureId || null : null,
        procedureName: scope === 'all' ? procedureName : '',
        plannedPriceMinor: scope === 'all' ? Math.round(Number(plannedPrice || 0) * 100) : 0,
        startedAt,
        status: treatment?.status,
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
    <Modal
      open={open}
      onClose={onClose}
      title={treatment ? 'Modifier le traitement' : 'Nouveau traitement'}
      description={`${patient.firstName} ${patient.lastName} · plan clinique par dent`}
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
            <Field label="Titre" required>
              <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex. Réhabilitation secteur supérieur" required />
            </Field>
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
        </div>

        <div className="form-section">
          <span className="form-section__title">Portée du traitement</span>
          <div className="scope-selector">
            <button type="button" className={scope === 'selected' ? 'is-active' : ''} onClick={() => changeScope('selected')}>
              Dents sélectionnées <small>Choisir une ou plusieurs dents précises</small>
            </button>
            <button type="button" className={scope === 'all' ? 'is-active' : ''} onClick={() => changeScope('all')}>
              Traitement global <small>Un seul acte et un seul prix pour toutes les dents</small>
            </button>
          </div>
          {scope === 'selected' && (
            <>
              <div className="tooth-selection-actions">
                <span>{teeth.length} dent(s) sélectionnée(s)</span>
                <div>
                  <button type="button" onClick={selectAllTeeth}>Sélectionner toutes</button>
                  <button type="button" onClick={() => setTeeth([])} disabled={!teeth.length}>Tout désélectionner</button>
                </div>
              </div>
              <DentalChart selectedCodes={selectedCodes} onToggle={toggleTooth} />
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
            <div className="treatment-procedure-heading">
              <span className="form-section__title">Acte prévu pour chaque dent</span>
              <Select value="" onChange={(event) => applyProcedureToAll(event.target.value)}>
                <option value="">Appliquer un même acte à toutes…</option>
                {procedures.map((procedure) => <option key={procedure.id} value={procedure.id}>{procedure.name}</option>)}
              </Select>
            </div>
            <div className="treatment-tooth-plans">
              {teeth.map((tooth) => (
                <div className="treatment-tooth-plan" key={tooth.toothCode}>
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
      </form>
    </Modal>
  )
}
