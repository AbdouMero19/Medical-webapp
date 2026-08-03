import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { PatientDetail, PublicUser, SessionUser } from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { dateInputValue, formatDate, formatMoney } from '../../lib/format'

type PaymentMode = 'treatment' | 'teeth'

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
  const [mode, setMode] = useState<PaymentMode>('treatment')
  const [treatmentId, setTreatmentId] = useState('')
  const [toothAmounts, setToothAmounts] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setAmount('')
    setPaidAt(dateInputValue())
    setNote('')
    setMode('treatment')
    setTreatmentId('')
    setToothAmounts({})
    void window.clinic.listDoctors().then((result) => {
      if (!result.ok) return
      setDoctors(result.data)
      setDoctorId(user.role === 'doctor'
        ? user.id
        : user.role === 'chief_doctor'
          ? user.id
          : result.data[0]?.id || '')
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
    ? mode === 'treatment'
      ? [{
          treatmentId: selectedTreatment.id,
          toothCode: null,
          amountMinor: Math.round(Number(amount || 0) * 100)
        }].filter((allocation) => allocation.amountMinor > 0)
      : mode === 'teeth'
        ? selectedTreatment.teeth
          .filter((tooth) => Object.hasOwn(toothAmounts, tooth.toothCode))
          .map((tooth) => ({
            treatmentId: selectedTreatment.id,
            toothCode: tooth.toothCode,
            amountMinor: Math.round(Number(toothAmounts[tooth.toothCode] || 0) * 100)
          }))
          .filter((allocation) => allocation.amountMinor > 0)
        : []
    : []
  const allocatedTotalMinor = allocations.reduce((sum, allocation) => sum + allocation.amountMinor, 0)

  const selectTreatment = (id: string) => {
    setTreatmentId(id)
    setToothAmounts({})
    if (mode === 'treatment') {
      const treatment = sortedEligibleTreatments.find((item) => item.id === id)
      setAmount(treatment?.balanceMinor ? String(treatment.balanceMinor / 100) : '')
    }
  }

  const changeMode = (nextMode: PaymentMode) => {
    setMode(nextMode)
    setTreatmentId('')
    setToothAmounts({})
    setAmount('')
  }

  const toggleTooth = (toothCode: string, balanceMinor: number) => {
    setToothAmounts((current) => {
      if (Object.hasOwn(current, toothCode)) {
        const next = { ...current }
        delete next[toothCode]
        return next
      }
      return { ...current, [toothCode]: balanceMinor > 0 ? String(balanceMinor / 100) : '' }
    })
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setSaving(true)
      const result = unwrap(await window.clinic.recordPayment({
        patientId: patient.id,
        doctorId,
        amountMinor: mode === 'teeth' ? allocatedTotalMinor : Math.round(Number(amount) * 100),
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
      size={mode === 'teeth' ? 'lg' : 'sm'}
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
                setToothAmounts({})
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
        <fieldset className="payment-mode">
          <legend>Type d’encaissement</legend>
          <div>
            <button type="button" className={mode === 'treatment' ? 'is-active' : ''} onClick={() => changeMode('treatment')}>
              Par traitement <small>Affecter le paiement à un traitement</small>
            </button>
            <button type="button" className={mode === 'teeth' ? 'is-active' : ''} onClick={() => changeMode('teeth')}>
              Par dent(s) <small>Répartir sur une ou plusieurs dents</small>
            </button>
          </div>
        </fieldset>
        {mode === 'treatment' ? (
          <div className="tooth-payment-section">
            <Field label="Traitement" required>
              <Select value={treatmentId} onChange={(event) => selectTreatment(event.target.value)} required>
                <option value="">Sélectionner un traitement…</option>
                {sortedEligibleTreatments.map((treatment) => (
                  <option key={treatment.id} value={treatment.id}>
                    {treatment.title} · dernière séance {treatment.lastProgressAt ? formatDate(treatment.lastProgressAt) : 'aucune'} · reste {formatMoney(treatment.balanceMinor)}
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
        ) : (
          <div className="tooth-payment-section">
            <Field label="Traitement" required>
              <Select value={treatmentId} onChange={(event) => selectTreatment(event.target.value)} required>
                <option value="">Sélectionner un traitement…</option>
                {sortedEligibleTreatments.filter((treatment) =>
                  treatment.scope === 'selected' && treatment.teeth.some((tooth) => tooth.balanceMinor > 0)
                ).map((treatment) => (
                  <option key={treatment.id} value={treatment.id}>
                    {treatment.title} · dernière séance {treatment.lastProgressAt ? formatDate(treatment.lastProgressAt) : 'aucune'} · reste {formatMoney(treatment.balanceMinor)}
                  </option>
                ))}
              </Select>
            </Field>
            {selectedTreatment && (
              <div className="tooth-payment-list">
                {selectedTreatment.teeth.filter((tooth) => tooth.balanceMinor > 0).map((tooth) => {
                  const selected = Object.hasOwn(toothAmounts, tooth.toothCode)
                  return (
                    <div className={selected ? 'is-selected' : ''} key={tooth.id}>
                      <button type="button" onClick={() => toggleTooth(tooth.toothCode, tooth.balanceMinor)}>
                        <span className="checkbox-mark">{selected ? '✓' : ''}</span>
                        <strong>Dent {tooth.toothCode}</strong>
                        <small>{tooth.procedureName || 'Traitement dentaire'} · reste {formatMoney(tooth.balanceMinor)}</small>
                      </button>
                      {selected && (
                        <label>
                          <Input
                            type="number"
                            min="0.01"
                            max={tooth.balanceMinor / 100}
                            step="0.01"
                            value={toothAmounts[tooth.toothCode]}
                            onChange={(event) => setToothAmounts((current) => ({ ...current, [tooth.toothCode]: event.target.value }))}
                            placeholder="Montant"
                            required
                          />
                          <span>DZD</span>
                        </label>
                      )}
                    </div>
                  )
                })}
                <footer><span>Total réparti</span><strong>{formatMoney(allocatedTotalMinor)}</strong></footer>
              </div>
            )}
          </div>
        )}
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
