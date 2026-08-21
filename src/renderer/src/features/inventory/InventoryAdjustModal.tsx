import { useEffect, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, Check, RefreshCw } from 'lucide-react'
import type { InventoryItem } from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'

interface InventoryAdjustModalProps {
  open: boolean
  item: InventoryItem | null
  onClose: () => void
  onSaved: () => void
}

const COMMON_REASONS = [
  'Réception commande fournisseur',
  'Utilisation au cabinet / Soin patient',
  'Correction d’inventaire physique',
  'Retour produit non conforme',
  'Péremption / Détérioration',
  'Autre motif…'
]

export function InventoryAdjustModal({
  open,
  item,
  onClose,
  onSaved
}: InventoryAdjustModalProps) {
  const notify = useToast()
  const [mode, setMode] = useState<'add' | 'remove' | 'set'>('add')
  const [amount, setAmount] = useState('1')
  const [reason, setReason] = useState(COMMON_REASONS[0])
  const [customReason, setCustomReason] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setMode('add')
      setAmount('1')
      setReason(COMMON_REASONS[0])
      setCustomReason('')
    }
  }, [open])

  if (!item) return null

  const currentQty = item.quantity
  const inputNum = Math.max(0, parseInt(amount, 10) || 0)

  let resultingQty = currentQty
  let delta = 0

  if (mode === 'add') {
    delta = inputNum
    resultingQty = currentQty + delta
  } else if (mode === 'remove') {
    delta = -inputNum
    resultingQty = Math.max(0, currentQty - inputNum)
    delta = resultingQty - currentQty
  } else {
    resultingQty = inputNum
    delta = resultingQty - currentQty
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (delta === 0 && mode !== 'set') {
      notify('Indiquez une quantité valide à ajuster.', 'error')
      return
    }

    const finalReason =
      reason === 'Autre motif…'
        ? customReason.trim() || 'Ajustement de stock'
        : reason

    try {
      setSaving(true)
      unwrap(
        await window.clinic.adjustInventoryQuantity({
          id: item.id,
          delta,
          reason: finalReason
        })
      )
      notify(`Stock de "${item.name}" mis à jour : ${resultingQty} ${item.unit}(s).`)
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
      title={`Ajuster le stock : ${item.name}`}
      subtitle={`Stock actuel : ${currentQty} ${item.unit}(s) · Seuil d'alerte : ${item.warningThreshold}`}
      footer={
        <div className="modal-footer-actions">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button
            variant="primary"
            onClick={handleSubmit}
            disabled={saving}
            icon={<Check size={16} />}
          >
            {saving ? 'Enregistrement…' : 'Valider le mouvement de stock'}
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="inventory-adjust-form">
        <div className="inventory-adjust-mode-toggle" role="group" aria-label="Type de mouvement">
          <button
            type="button"
            className={`inventory-adjust-mode-btn ${mode === 'add' ? 'is-active is-add' : ''}`}
            onClick={() => {
              setMode('add')
              setReason('Réception commande fournisseur')
            }}
          >
            <ArrowUpRight size={17} />
            <span>Entrée / Réapprovisionnement (+)</span>
          </button>
          <button
            type="button"
            className={`inventory-adjust-mode-btn ${mode === 'remove' ? 'is-active is-remove' : ''}`}
            onClick={() => {
              setMode('remove')
              setReason('Utilisation au cabinet / Soin patient')
            }}
          >
            <ArrowDownRight size={17} />
            <span>Sortie / Consommation (-)</span>
          </button>
          <button
            type="button"
            className={`inventory-adjust-mode-btn ${mode === 'set' ? 'is-active is-set' : ''}`}
            onClick={() => {
              setMode('set')
              setAmount(String(currentQty))
              setReason('Correction d’inventaire physique')
            }}
          >
            <RefreshCw size={16} />
            <span>Définir la quantité exacte (=)</span>
          </button>
        </div>

        <div className="form-row form-row--two" style={{ marginTop: 16 }}>
          <Field
            label={
              mode === 'add'
                ? `Quantité à ajouter (${item.unit})`
                : mode === 'remove'
                ? `Quantité à retirer (${item.unit})`
                : `Nouvelle quantité totale (${item.unit})`
            }
            required
          >
            <Input
              type="number"
              min="0"
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
              required
            />
          </Field>

          <div className="inventory-adjust-preview-card">
            <span className="inventory-adjust-preview-label">Nouveau stock résultant</span>
            <div className="inventory-adjust-preview-value">
              <strong>{resultingQty}</strong>
              <span>{item.unit}(s)</span>
              {delta !== 0 && (
                <em className={delta > 0 ? 'delta-positive' : 'delta-negative'}>
                  ({delta > 0 ? `+${delta}` : delta})
                </em>
              )}
            </div>
          </div>
        </div>

        <div className="form-row form-row--full" style={{ marginTop: 12 }}>
          <Field label="Motif de l’opération">
            <Select value={reason} onChange={(e) => setReason(e.target.value)}>
              {COMMON_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {reason === 'Autre motif…' && (
          <Field label="Précisez le motif">
            <Input
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              placeholder="Ex : Don, casse, transfert entre cabinets…"
              required
            />
          </Field>
        )}
      </form>
    </Modal>
  )
}
