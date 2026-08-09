import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { PatientDetail, PublicUser, SessionUser } from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { dateInputValue, formatDate, formatMoney } from '../../lib/format'
import { treatmentDisplayLabel } from '../../lib/treatments'

export function PaymentForm({
  open,
  onClose,
  onSaved,
  patient,
  user
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
  patient: PatientDetail
  user: SessionUser
}) {
  const notify = useToast()
  const [amount, setAmount] = useState('')
  const [paidAt, setPaidAt] = useState(dateInputValue())
  const [note, setNote] = useState('')
  const [doctors, setDoctors] = useState<PublicUser[]>([])
  const [doctorId, setDoctorId] = useState('')
  const [treatmentId, setTreatmentId] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setAmount('')
    setPaidAt(dateInputValue())
    setNote('')
    setTreatmentId('')
    void window.clinic.listDoctors().then((result) => {
      if (!result.ok) return
      setDoctors(result.data)
      setDoctorId(user.role === 'doctor'
        ? user.id
        : user.role === 'chief_doctor'
          ? user.id
          : '')
    })
  }, [open, user])

  const eligibleTreatments = useMemo(
    () => patient.treatments.filter((treatment) =>
      treatment.doctorId === doctorId
      && treatment.status !== 'cancelled'
      && treatment.balanceMinor > 0
    ),
    [doctorId, patient.treatments]
  )
  const sortedEligibleTreatments = useMemo(() => [...eligibleTreatments].sort((a, b) => {
    const aLatest = a.lastProgressAt || a.createdAt
    const bLatest = b.lastProgressAt || b.createdAt
    return bLatest.localeCompare(aLatest) || b.createdAt.localeCompare(a.createdAt)
  }), [eligibleTreatments])
  const selectedTreatment = eligibleTreatments.find((treatment) => treatment.id === treatmentId)
  const allocations = selectedTreatment
    ? [{
        treatmentId: selectedTreatment.id,
        toothCode: null,
        amountMinor: Math.round(Number(amount || 0) * 100)
      }].filter((allocation) => allocation.amountMinor > 0)
    : []

  const selectTreatment = (id: string) => {
    setTreatmentId(id)
    const treatment = sortedEligibleTreatments.find((item) => item.id === id)
    setAmount(treatment?.balanceMinor ? String(treatment.balanceMinor / 100) : '')
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setSaving(true)
      const result = unwrap(await window.clinic.recordPayment({
        patientId: patient.id,
        doctorId,
        amountMinor: Math.round(Number(amount) * 100),
        paidAt,
        note,
        allocations
      }))
      notify(`Paiement enregistré · reçu ${result.receiptNumber}.`)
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
      title="Encaisser un paiement"
      description={`${patient.firstName} ${patient.lastName} · Solde ${formatMoney(patient.balanceMinor)}`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button type="submit" form="payment-form" loading={saving}>Enregistrer</Button>
        </>
      }
    >
      <form id="payment-form" className="stack-form" onSubmit={submit}>
        {user.role !== 'doctor' && (
          <Field label="Paiement pour le docteur" required>
            <Select
              value={doctorId}
              onChange={(event) => {
                setDoctorId(event.target.value)
                setTreatmentId('')
                setAmount('')
              }}
              required
            >
              <option value="">Sélectionner un docteur…</option>
              {doctors.map((doctor) => (
                <option key={doctor.id} value={doctor.id}>
                  {doctor.displayName}{doctor.role === 'chief_doctor' ? ' · Chef docteur' : ''}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="tooth-payment-section">
          <Field label="Traitement" required>
            <Select value={treatmentId} onChange={(event) => selectTreatment(event.target.value)} required>
              <option value="">Sélectionner un traitement…</option>
              {sortedEligibleTreatments.map((treatment) => (
                <option key={treatment.id} value={treatment.id}>
                  {treatmentDisplayLabel(treatment)} · dernière séance {treatment.lastProgressAt ? formatDate(treatment.lastProgressAt) : 'aucune'} · reste {formatMoney(treatment.balanceMinor)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Montant reçu pour ce traitement (DZD)" required>
            <Input
              type="number"
              min="0.01"
              max={selectedTreatment ? selectedTreatment.balanceMinor / 100 : undefined}
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0"
              required
            />
          </Field>
          {selectedTreatment && (
            <div className="treatment-payment-summary">
              <span>Reste avant paiement</span>
              <strong>{formatMoney(selectedTreatment.balanceMinor)}</strong>
            </div>
          )}
        </div>
        <Field label="Date du paiement" required>
          <Input
            type="date"
            value={paidAt}
            onChange={(event) => setPaidAt(event.target.value)}
            required
          />
        </Field>
        <Field label="Note">
          <Textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={2}
            placeholder="Paiement en espèces…"
          />
        </Field>
      </form>
    </Modal>
  )
}
