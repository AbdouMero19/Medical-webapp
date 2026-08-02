import { useEffect, useState, type FormEvent } from 'react'
import type { PatientDetail } from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input, Textarea } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { dateInputValue, formatMoney } from '../../lib/format'

export function PaymentForm({
  open,
  onClose,
  onSaved,
  patient
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
  patient: PatientDetail
}) {
  const notify = useToast()
  const [amount, setAmount] = useState('')
  const [paidAt, setPaidAt] = useState(dateInputValue())
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setAmount(patient.balanceMinor > 0 ? String(patient.balanceMinor / 100) : '')
    setPaidAt(dateInputValue())
    setNote('')
  }, [open, patient.balanceMinor])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setSaving(true)
      const result = unwrap(await window.clinic.recordPayment({
        patientId: patient.id,
        amountMinor: Math.round(Number(amount) * 100),
        paidAt,
        note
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
        <Field label="Montant reçu (DZD)" required>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="0"
            autoFocus
            required
          />
        </Field>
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
