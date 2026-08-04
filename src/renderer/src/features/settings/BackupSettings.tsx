import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  CheckCircle2,
  Cloud,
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
  const [localFolder, setLocalFolder] = useState('')
  const [cloudFolder, setCloudFolder] = useState('')
  const [password, setPassword] = useState('')
  const [backupPassword, setBackupPassword] = useState('')
  const [restoreFilePath, setRestoreFilePath] = useState('')
  const [working, setWorking] = useState(false)

  const load = useCallback(async () => {
    const [settingsResult, recordsResult] = await Promise.all([
      window.clinic.getSettings(),
      window.clinic.listBackups()
    ])
    if (settingsResult.ok) {
      setSettings(settingsResult.data)
      setLocalFolder(settingsResult.data.backupFolder || '')
      setCloudFolder(settingsResult.data.cloudBackupFolder || '')
    }
    if (recordsResult.ok) setRecords(recordsResult.data)
  }, [])

  useEffect(() => { void load() }, [load])

  const chooseFolder = async (destination: 'local' | 'cloud') => {
    try {
      const selected = unwrap(await window.clinic.chooseBackupFolder())
      if (selected) {
        if (destination === 'local') setLocalFolder(selected)
        else setCloudFolder(selected)
      }
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  const notifyBackupResult = (record: BackupRecord, configured = false) => {
    if (record.cloudCopyStatus === 'failed') {
      notify(
        'La copie locale est vérifiée. La copie cloud est indisponible et pourra être retentée plus tard.',
        'error'
      )
      return
    }
    if (record.cloudCopyStatus === 'success') {
      notify(configured
        ? 'Sauvegarde configurée : copies locale et cloud vérifiées.'
        : 'Copies locale et cloud créées et vérifiées.')
      return
    }
    notify(configured
      ? 'Sauvegarde locale configurée et vérifiée.'
      : 'Sauvegarde locale créée et vérifiée.')
  }

  const createManual = async () => {
    try {
      setWorking(true)
      const record = unwrap(await window.clinic.createBackup())
      if (record.status === 'failed') throw new Error(record.errorMessage || 'Échec de la sauvegarde.')
      notifyBackupResult(record)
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
        const record = unwrap(await window.clinic.configureBackup({
          localFolder,
          cloudFolder: cloudFolder || null,
          password
        }))
        if (record.status === 'failed') throw new Error(record.errorMessage || 'Échec de la sauvegarde locale.')
        notifyBackupResult(record, true)
        setAction(null)
        setPassword('')
        await load()
      } else if (action === 'export') {
        const record = unwrap(await window.clinic.exportBackup(password))
        if (record?.status === 'failed') throw new Error(record.errorMessage || 'Échec de l’export.')
        if (record) notify('Export complet créé.')
        setAction(null)
        setPassword('')
        await load()
      } else {
        const result = unwrap(await window.clinic.restoreBackup({
          filePath: restoreFilePath,
          authorizationPassword: password,
          backupPassword
        }))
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

  const startRestore = async () => {
    try {
      const selected = unwrap(await window.clinic.chooseBackupFile())
      if (!selected) return
      setPassword('')
      setBackupPassword('')
      setRestoreFilePath(selected)
      setAction('restore')
    } catch (error) {
      notify(errorMessage(error), 'error')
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
              setPassword('')
              setAction('configure')
            }}
          >
            {settings?.backupConfigured ? 'Modifier' : 'Configurer'}
          </Button>
        </article>

        <div className="backup-actions">
          <button onClick={() => { setPassword(''); setAction('export') }}>
            <span><Download size={19} /></span>
            <strong>Exporter le cabinet</strong>
            <small>Pour changer d’ordinateur</small>
          </button>
          <button onClick={startRestore}>
            <span><Upload size={19} /></span>
            <strong>Restaurer une copie</strong>
            <small>Remplace les données actuelles</small>
          </button>
        </div>
      </div>

      {settings?.backupConfigured && (
        <div className="backup-destinations">
          <div>
            <span><HardDrive size={17} /></span>
            <div><strong>Copie locale obligatoire</strong><small>{settings.backupFolder}</small></div>
          </div>
          <div className={settings.cloudBackupFolder ? '' : 'is-optional'}>
            <span><Cloud size={17} /></span>
            <div>
              <strong>Deuxième copie cloud</strong>
              <small>{settings.cloudBackupFolder || 'Non configurée · optionnelle'}</small>
            </div>
          </div>
        </div>
      )}

      <div className="security-note-card">
        <ShieldCheck size={19} />
        <div>
          <strong>Aucune clé de récupération séparée</strong>
          <span>
            Les nouvelles copies utilisent le mot de passe saisi lors de l’activation ou de l’export.
            Si ce mot de passe change, réactivez la sauvegarde. Lors d’une restauration, le mot de passe
            de la copie est demandé séparément de celui du chef docteur connecté.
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
            ? 'Autorisez le remplacement avec votre mot de passe actuel, puis ouvrez la copie avec son propre mot de passe.'
            : action === 'configure'
              ? 'La copie locale est toujours écrite et vérifiée en premier. La deuxième destination cloud est facultative.'
              : 'Le fichier sera chiffré avant d’être écrit sur le disque.'
        }
        size={action === 'configure' ? 'md' : 'sm'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAction(null)} disabled={working}>Annuler</Button>
            <Button type="submit" form="backup-action-form" loading={working}>
              {action === 'configure' ? 'Activer' : action === 'export' ? 'Choisir la destination' : 'Restaurer'}
            </Button>
          </>
        }
      >
        <form id="backup-action-form" className="stack-form" onSubmit={submitSecretAction}>
          {action === 'configure' && (
            <>
              <Field
                label="Dossier local"
                hint="Obligatoire. Cette copie fonctionne même sans Internet."
                required
              >
                <div className="folder-input">
                  <Input value={localFolder} readOnly placeholder="Choisir un dossier sur ce PC…" required />
                  <Button type="button" variant="secondary" size="sm" onClick={() => chooseFolder('local')} title="Choisir le dossier local">
                    <FolderOpen size={16} />
                  </Button>
                </div>
              </Field>
              <Field
                label="Dossier cloud"
                hint="Optionnel. Choisissez par exemple un dossier Google Drive, OneDrive ou Dropbox synchronisé sur ce PC."
              >
                <div className="folder-input folder-input--optional">
                  <Input value={cloudFolder} readOnly placeholder="Aucune deuxième copie cloud" />
                  {cloudFolder && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setCloudFolder('')}>
                      Retirer
                    </Button>
                  )}
                  <Button type="button" variant="secondary" size="sm" onClick={() => chooseFolder('cloud')} title="Choisir le dossier cloud">
                    <Cloud size={16} />
                  </Button>
                </div>
              </Field>
            </>
          )}
          {action === 'restore' && (
            <div className="restore-selected-file">
              <span>Fichier sélectionné</span>
              <strong>{restoreFilePath.split(/[\\/]/).pop()}</strong>
              <Button type="button" variant="ghost" size="sm" onClick={startRestore}>Changer</Button>
            </div>
          )}
          <Field
            label={action === 'restore' ? 'Mot de passe du chef actuellement connecté' : 'Votre mot de passe de connexion'}
            hint={action === 'restore' ? 'Autorise le remplacement des données présentes sur ce PC.' : 'Confirmez le mot de passe du chef docteur actuellement connecté.'}
            required
          >
            <Input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={4}
              autoFocus
              required
            />
          </Field>
          {action === 'restore' && (
            <Field
              label="Mot de passe de la sauvegarde"
              hint="Utilisez le mot de passe qui a servi à créer cette copie, même s’il appartient à un autre chef docteur."
              required
            >
              <Input
                type="password"
                value={backupPassword}
                onChange={(event) => setBackupPassword(event.target.value)}
                minLength={4}
                required
              />
            </Field>
          )}
        </form>
      </Modal>
    </>
  )
}
