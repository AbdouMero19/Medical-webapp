import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  CheckCircle2,
  DatabaseBackup,
  Download,
  FolderOpen,
  HardDrive,
  RefreshCcw,
  ShieldCheck,
  Upload
} from 'lucide-react'
import type { BackupRecord, ClinicSettings } from '../../../../shared/types'
import { Button } from '../../components/ui/Button'
import { Field, Input } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { errorMessage, unwrap } from '../../lib/api'
import { formatDateTime } from '../../lib/format'

type SecretAction = 'configure' | 'export' | 'restore' | null

export function BackupSettings() {
  const notify = useToast()
  const [settings, setSettings] = useState<ClinicSettings | null>(null)
  const [records, setRecords] = useState<BackupRecord[]>([])
  const [action, setAction] = useState<SecretAction>(null)
  const [folder, setFolder] = useState('')
  const [passphrase, setPassphrase] = useState('')
  const [working, setWorking] = useState(false)

  const load = useCallback(async () => {
    const [settingsResult, recordsResult] = await Promise.all([
      window.clinic.getSettings(),
      window.clinic.listBackups()
    ])
    if (settingsResult.ok) {
      setSettings(settingsResult.data)
      setFolder(settingsResult.data.backupFolder || '')
    }
    if (recordsResult.ok) setRecords(recordsResult.data)
  }, [])

  useEffect(() => { void load() }, [load])

  const chooseFolder = async () => {
    try {
      const selected = unwrap(await window.clinic.chooseBackupFolder())
      if (selected) setFolder(selected)
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  const createManual = async () => {
    try {
      setWorking(true)
      const record = unwrap(await window.clinic.createBackup())
      if (record.status === 'failed') throw new Error(record.errorMessage || 'Échec de la sauvegarde.')
      notify('Sauvegarde créée et vérifiée.')
      await load()
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setWorking(false)
    }
  }

  const submitSecretAction = async (event: FormEvent) => {
    event.preventDefault()
    if (!action) return
    try {
      setWorking(true)
      if (action === 'configure') {
        unwrap(await window.clinic.configureBackup({ folder, passphrase }))
        notify('Sauvegarde configurée et première copie vérifiée.')
        setAction(null)
        setPassphrase('')
        await load()
      } else if (action === 'export') {
        const record = unwrap(await window.clinic.exportBackup(passphrase))
        if (record?.status === 'failed') throw new Error(record.errorMessage || 'Échec de l’export.')
        if (record) notify('Export complet créé.')
        setAction(null)
        setPassphrase('')
        await load()
      } else {
        const result = unwrap(await window.clinic.restoreBackup({ passphrase }))
        if (result.restored) {
          notify('Restauration terminée. Reconnexion nécessaire.')
          window.setTimeout(() => window.location.reload(), 700)
        }
      }
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setWorking(false)
    }
  }

  const latestSuccess = records.find((record) => record.status === 'success')

  return (
    <>
      <div className="settings-section-heading">
        <div><h2>Sauvegarde et transfert</h2><p>Copies chiffrées et vérifiées pour protéger le cabinet.</p></div>
        {settings?.backupConfigured && (
          <Button
            size="sm"
            icon={<RefreshCcw size={15} />}
            loading={working}
            onClick={createManual}
          >
            Sauvegarder maintenant
          </Button>
        )}
      </div>

      <div className="backup-overview">
        <article className={settings?.backupConfigured ? 'backup-health backup-health--ok' : 'backup-health'}>
          <span className="backup-health__icon">
            {settings?.backupConfigured ? <CheckCircle2 /> : <DatabaseBackup />}
          </span>
          <div>
            <span className="eyebrow">État de protection</span>
            <h3>{settings?.backupConfigured ? 'Sauvegarde active' : 'Sauvegarde non configurée'}</h3>
            <p>
              {latestSuccess
                ? `Dernière copie vérifiée le ${formatDateTime(latestSuccess.createdAt)}.`
                : 'Aucune copie vérifiée pour le moment.'}
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setPassphrase('')
              setAction('configure')
            }}
          >
            {settings?.backupConfigured ? 'Modifier' : 'Configurer'}
          </Button>
        </article>

        <div className="backup-actions">
          <button onClick={() => { setPassphrase(''); setAction('export') }}>
            <span><Download size={19} /></span>
            <strong>Exporter le cabinet</strong>
            <small>Pour changer d’ordinateur</small>
          </button>
          <button onClick={() => { setPassphrase(''); setAction('restore') }}>
            <span><Upload size={19} /></span>
            <strong>Restaurer une copie</strong>
            <small>Remplace les données actuelles</small>
          </button>
        </div>
      </div>

      <div className="security-note-card">
        <ShieldCheck size={19} />
        <div>
          <strong>Le mot de passe de récupération est indispensable</strong>
          <span>
            Conservez-le séparément de l’ordinateur. Sans ce mot de passe, une sauvegarde
            chiffrée ne peut pas être ouverte.
          </span>
        </div>
      </div>

      <div className="backup-history">
        <h3>Historique récent</h3>
        {records.length ? records.slice(0, 10).map((record) => (
          <div key={record.id}>
            <span className={record.status === 'success' ? 'backup-dot backup-dot--ok' : 'backup-dot'} />
            <HardDrive size={17} />
            <div>
              <strong>
                {record.type === 'automatic'
                  ? 'Sauvegarde automatique'
                  : record.type === 'manual'
                    ? 'Sauvegarde manuelle'
                    : record.type === 'export'
                      ? 'Export complet'
                      : 'Copie avant restauration'}
              </strong>
              <span>{formatDateTime(record.createdAt)}</span>
            </div>
            <span>{record.status === 'success' ? 'Vérifiée' : record.errorMessage || 'Échec'}</span>
          </div>
        )) : (
          <p className="muted-copy">Aucune sauvegarde créée.</p>
        )}
      </div>

      <Modal
        open={Boolean(action)}
        onClose={() => !working && setAction(null)}
        title={
          action === 'configure'
            ? 'Configurer les sauvegardes'
            : action === 'export'
              ? 'Exporter le cabinet'
              : 'Restaurer un cabinet'
        }
        description={
          action === 'restore'
            ? 'Une copie de sécurité des données actuelles sera créée avant le remplacement.'
            : 'Le fichier sera chiffré avant d’être écrit sur le disque.'
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAction(null)} disabled={working}>Annuler</Button>
            <Button type="submit" form="backup-action-form" loading={working}>
              {action === 'configure' ? 'Activer' : action === 'export' ? 'Choisir la destination' : 'Choisir le fichier'}
            </Button>
          </>
        }
      >
        <form id="backup-action-form" className="stack-form" onSubmit={submitSecretAction}>
          {action === 'configure' && (
            <Field label="Dossier de sauvegarde" required>
              <div className="folder-input">
                <Input value={folder} readOnly placeholder="Choisir un dossier externe…" required />
                <Button type="button" variant="secondary" size="sm" onClick={chooseFolder}>
                  <FolderOpen size={16} />
                </Button>
              </div>
            </Field>
          )}
          <Field
            label="Mot de passe de récupération"
            hint={action === 'configure' || action === 'export'
              ? 'Au moins 10 caractères. Notez-le dans un lieu sûr.'
              : 'Le mot de passe utilisé lors de la création de la copie.'}
            required
          >
            <Input
              type="password"
              value={passphrase}
              onChange={(event) => setPassphrase(event.target.value)}
              minLength={action === 'restore' ? 1 : 10}
              autoFocus
              required
            />
          </Field>
        </form>
      </Modal>
    </>
  )
}
