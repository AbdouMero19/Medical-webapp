import { useEffect, useState } from 'react'
import { Layers, Package, Plus, Sparkles } from 'lucide-react'
import type { InventoryInput, InventoryItem } from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'

const COMMON_UNITS = [
  'unité',
  'boîte',
  'flacon',
  'paquet',
  'tube',
  'kit',
  'rouleau',
  'paire',
  'lot',
  'cartouche'
]

const DEFAULT_CATEGORIES = [
  'Consommable',
  'Matériel & Instrument',
  'Médicament',
  'Équipement',
  'Protection & Hygiène',
  'Implantologie & Chirurgie',
  'Orthodontie & Prothèse',
  'Autre'
]

interface InventoryItemModalProps {
  open: boolean
  item: InventoryItem | null
  categories: string[]
  onClose: () => void
  onSaved: () => void
}

export function InventoryItemModal({
  open,
  item,
  categories,
  onClose,
  onSaved
}: InventoryItemModalProps) {
  const notify = useToast()
  const [name, setName] = useState('')
  const [category, setCategory] = useState('Consommable')
  const [customCategory, setCustomCategory] = useState('')
  const [isCustomCategory, setIsCustomCategory] = useState(false)
  const [sku, setSku] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [unit, setUnit] = useState('unité')
  const [unitPrice, setUnitPrice] = useState('0')
  const [warningThreshold, setWarningThreshold] = useState('5')
  const [location, setLocation] = useState('')
  const [supplier, setSupplier] = useState('')
  const [expiryDate, setExpiryDate] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const availableCategories = Array.from(
    new Set([...DEFAULT_CATEGORIES, ...categories])
  ).sort((a, b) => a.localeCompare(b, 'fr'))

  useEffect(() => {
    if (item) {
      setName(item.name)
      if (availableCategories.includes(item.category)) {
        setCategory(item.category)
        setIsCustomCategory(false)
        setCustomCategory('')
      } else {
        setCategory('__custom__')
        setIsCustomCategory(true)
        setCustomCategory(item.category)
      }
      setSku(item.sku || '')
      setQuantity(String(item.quantity))
      setUnit(item.unit || 'unité')
      setUnitPrice(String(Math.round(item.unitPriceMinor / 100)))
      setWarningThreshold(String(item.warningThreshold))
      setLocation(item.location || '')
      setSupplier(item.supplier || '')
      setExpiryDate(item.expiryDate || '')
      setNotes(item.notes || '')
    } else {
      setName('')
      setCategory('Consommable')
      setIsCustomCategory(false)
      setCustomCategory('')
      setSku('')
      setQuantity('1')
      setUnit('unité')
      setUnitPrice('0')
      setWarningThreshold('5')
      setLocation('')
      setSupplier('')
      setExpiryDate('')
      setNotes('')
    }
  }, [item, open])

  const handleCategoryChange = (val: string) => {
    if (val === '__custom__') {
      setIsCustomCategory(true)
      setCategory('__custom__')
    } else {
      setIsCustomCategory(false)
      setCategory(val)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      notify('Indiquez la désignation de l’article.', 'error')
      return
    }

    const finalCategory = isCustomCategory
      ? customCategory.trim() || 'Consommable'
      : category

    const numQty = Math.max(0, parseInt(quantity, 10) || 0)
    const numPriceDA = Math.max(0, parseFloat(unitPrice) || 0)
    const numPriceMinor = Math.round(numPriceDA * 100)
    const numThreshold = Math.max(0, parseInt(warningThreshold, 10) || 0)

    const payload: InventoryInput = {
      id: item?.id,
      name: trimmedName,
      category: finalCategory,
      sku: sku.trim(),
      quantity: numQty,
      unit: unit.trim() || 'unité',
      unitPriceMinor: numPriceMinor,
      warningThreshold: numThreshold,
      location: location.trim(),
      supplier: supplier.trim(),
      expiryDate: expiryDate ? expiryDate : null,
      notes: notes.trim()
    }

    try {
      setSaving(true)
      unwrap(await window.clinic.saveInventoryItem(payload))
      notify(item ? 'Article mis à jour avec succès.' : 'Article ajouté à l’inventaire.')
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
      title={item ? 'Modifier l’article d’inventaire' : 'Nouvel article / équipement'}
      subtitle="Suivi des stocks, consommables, instruments et équipements du cabinet."
      footer={
        <div className="modal-footer-actions">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button
            variant="primary"
            onClick={handleSubmit}
            disabled={saving}
            icon={item ? undefined : <Plus size={16} />}
          >
            {saving ? 'Enregistrement…' : item ? 'Enregistrer les modifications' : 'Ajouter au stock'}
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="form-grid">
        <div className="form-row form-row--two">
          <Field label="Désignation de l’article / équipement" required hint="Nom complet du produit, consommable ou appareil">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex : Gants nitrile M, Composite universel A2, Turbine LED…"
              autoFocus
              required
            />
          </Field>

          <Field label="Catégorie">
            <Select
              value={isCustomCategory ? '__custom__' : category}
              onChange={(e) => handleCategoryChange(e.target.value)}
            >
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
              <option value="__custom__">+ Autre catégorie personnalisée…</option>
            </Select>
            {isCustomCategory && (
              <Input
                style={{ marginTop: 8 }}
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Nom de la nouvelle catégorie…"
                required
              />
            )}
          </Field>
        </div>

        <div className="form-row form-row--three">
          <Field label="Référence / Code / SKU" hint="Facultatif">
            <Input
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="Ex : REF-8842, GNT-M-01"
            />
          </Field>

          <Field label="Quantité en stock" required>
            <Input
              type="number"
              min="0"
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
            />
          </Field>

          <Field label="Unité de mesure">
            <Select
              value={COMMON_UNITS.includes(unit) ? unit : '__custom__'}
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  setUnit(e.target.value)
                }
              }}
            >
              {COMMON_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u.charAt(0).toUpperCase() + u.slice(1)}
                </option>
              ))}
              {!COMMON_UNITS.includes(unit) && unit && (
                <option value="__custom__">{unit}</option>
              )}
            </Select>
          </Field>
        </div>

        <div className="form-row form-row--two">
          <Field label="Prix d'achat unitaire (DA)" hint="Valeur unitaire par pièce ou boîte">
            <Input
              type="number"
              min="0"
              step="10"
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              placeholder="0"
            />
          </Field>

          <Field label="Seuil d'alerte (Stock minimum)" hint="Alerte orange si le stock descend à ce niveau ou moins">
            <Input
              type="number"
              min="0"
              step="1"
              value={warningThreshold}
              onChange={(e) => setWarningThreshold(e.target.value)}
              placeholder="5"
            />
          </Field>
        </div>

        <div className="form-row form-row--three">
          <Field label="Emplacement / Rangement">
            <Input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ex : Armoire 1, Tiroir B, Stérilisation…"
            />
          </Field>

          <Field label="Fournisseur / Fabricant">
            <Input
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              placeholder="Ex : DentAl Maghreb, PharmaMed…"
            />
          </Field>

          <Field label="Date de péremption" hint="Pour consommables et anesthésiques">
            <Input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
            />
          </Field>
        </div>

        <Field label="Notes & Spécifications">
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Numéro de lot, protocole d'utilisation, caractéristiques techniques…"
          />
        </Field>
      </form>
    </Modal>
  )
}
