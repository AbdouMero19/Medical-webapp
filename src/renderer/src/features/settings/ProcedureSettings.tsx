import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Edit3, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { OdontogramEffect, Procedure } from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { formatMoney } from '../../lib/format'
import {
  odontogramEffectLabels,
  odontogramEffectOptions
} from '../treatments/odontogramEffects'
import { ToothIcon } from '../treatments/ToothIcon'

export function ProcedureSettings() {
  const notify = useToast()
  const [procedures, setProcedures] = useState<Procedure[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Procedure | null>(null)
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [odontogramEffect, setOdontogramEffect] = useState<OdontogramEffect>('none')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const result = await window.clinic.listProcedures(true)
    if (result.ok) setProcedures(result.data)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const openModal = (procedure?: Procedure) => {
    setEditing(procedure || null)
    setName(procedure?.name || '')
    setPrice(procedure ? String(procedure.defaultPriceMinor / 100) : '')
    setOdontogramEffect(procedure?.odontogramEffect || 'none')
    setModalOpen(true)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setSaving(true)
      unwrap(await window.clinic.saveProcedure({
        id: editing?.id,
        name,
        defaultPriceMinor: Math.round(Number(price) * 100),
        odontogramEffect
      }))
      notify(editing ? 'Acte mis à jour.' : 'Acte ajouté au catalogue.')
      setModalOpen(false)
      await load()
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  const toggleArchive = async (procedure: Procedure) => {
    try {
      unwrap(await window.clinic.archiveProcedure({
        id: procedure.id,
        restore: Boolean(procedure.archivedAt)
      }))
      notify(procedure.archivedAt ? 'Acte restauré.' : 'Acte archivé.')
      await load()
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  return (
    <>
      <div className="settings-section-heading">
        <div><h2>Actes et tarifs</h2><p>Catalogue utilisé pour planifier les traitements dentaires.</p></div>
        <Button size="sm" icon={<Plus size={15} />} onClick={() => openModal()}>
          Nouvel acte
        </Button>
      </div>
      <div className="settings-list">
        {procedures.map((procedure) => (
          <div className={`settings-row settings-row--procedure ${procedure.archivedAt ? 'settings-row--muted' : ''}`} key={procedure.id}>
            <span className="procedure-list-preview" title={odontogramEffectLabels[procedure.odontogramEffect]}>
              <ToothIcon
                code="16"
                effects={procedure.odontogramEffect === 'none'
                  ? []
                  : [{ effect: procedure.odontogramEffect, status: 'completed' }]}
              />
            </span>
            <div>
              <strong>{procedure.name}</strong>
              <span>
                {procedure.archivedAt ? 'Archivé' : 'Actif'} · {odontogramEffectLabels[procedure.odontogramEffect]}
              </span>
            </div>
            <strong>{formatMoney(procedure.defaultPriceMinor)}</strong>
            <button className="icon-button" onClick={() => openModal(procedure)}><Edit3 size={16} /></button>
            <button className="icon-button" onClick={() => toggleArchive(procedure)}>
              {procedure.archivedAt ? <RotateCcw size={16} /> : <Trash2 size={16} />}
            </button>
          </div>
        ))}
      </div>
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Modifier l’acte' : 'Nouvel acte'}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Annuler</Button>
            <Button type="submit" form="procedure-form" loading={saving}>Enregistrer</Button>
          </>
        }
      >
        <form id="procedure-form" className="stack-form" onSubmit={submit}>
          <div className="form-grid form-grid--2">
            <Field label="Nom de l’acte" required>
              <Input value={name} onChange={(event) => setName(event.target.value)} required autoFocus />
            </Field>
            <Field label="Prix par défaut (DZD)" required>
              <Input
                type="number"
                min="0"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                required
              />
            </Field>
          </div>
          <Field
            label="Effet sur le plan dentaire"
            hint={odontogramEffectOptions.find((option) => option.value === odontogramEffect)?.description}
          >
            <div
              className="odontogram-effect-options"
              role="radiogroup"
              aria-label="Effet sur le plan dentaire"
            >
              {odontogramEffectOptions.map((option) => (
                <button
                  type="button"
                  role="radio"
                  aria-checked={odontogramEffect === option.value}
                  className={`odontogram-effect-option ${odontogramEffect === option.value ? 'is-selected' : ''}`}
                  key={option.value}
                  onClick={() => setOdontogramEffect(option.value)}
                >
                  <span className="odontogram-effect-option__tooth">
                    <ToothIcon
                      code="16"
                      effects={option.value === 'none' ? [] : [{ effect: option.value, status: 'completed' }]}
                    />
                  </span>
                  <span>
                    <strong>{option.label}</strong>
                    <small>{option.description}</small>
                  </span>
                </button>
              ))}
            </div>
          </Field>
        </form>
      </Modal>
    </>
  )
}
