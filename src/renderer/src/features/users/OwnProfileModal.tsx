import { useEffect, useState, type FormEvent } from 'react'
import { Phone, UserRoundPen } from 'lucide-react'
import type { SessionUser } from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { normalizePhoneInput } from '../../lib/phone'

export function OwnProfileModal({
  open,
  user,
  onClose,
  onUpdated
}: {
  open: boolean
  user: SessionUser
  onClose: () => void
  onUpdated: (user: SessionUser) => void
}) {
  const notify = useToast()
  const [displayName, setDisplayName] = useState(user.displayName)
  const [phone, setPhone] = useState(user.phone)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setDisplayName(user.displayName)
    setPhone(user.phone)
  }, [open, user.displayName, user.phone])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      setSaving(true)
      const updated = unwrap(await window.clinic.updateOwnProfile({ displayName, phone }))
      onUpdated(updated)
      notify('Vos informations ont été mises à jour.')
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
      onClose={() => !saving && onClose()}
      title="Mes informations"
      description="Modifiez le nom et le numéro de téléphone affichés pour votre compte."
      size="sm"
      footer={(
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Annuler</Button>
          <Button type="submit" form="own-profile-form" loading={saving}>Enregistrer</Button>
        </>
      )}
    >
      <form id="own-profile-form" className="stack-form" onSubmit={submit}>
        <Field label="Nom" required>
          <Input
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            autoFocus
            required
          />
        </Field>
        <Field label="Téléphone">
          <Input
            value={phone}
            onChange={(event) => setPhone(normalizePhoneInput(event.target.value))}
            maxLength={50}
            placeholder="0550 00 00 00"
          />
        </Field>
        <div className="secure-note">
          <UserRoundPen size={18} />
          <span>Ces informations concernent uniquement votre compte utilisateur.</span>
          <Phone size={16} />
        </div>
      </form>
    </Modal>
  )
}
