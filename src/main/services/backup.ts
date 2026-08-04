import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto'
import AdmZip from 'adm-zip'
import { safeStorage } from 'electron'
import type { BackupRecord } from '../../shared/types'
import { ClinicDatabase } from './database'

const MAGIC = Buffer.from('DENTIA01')
const HEADER_BYTES = 4

interface PackageManifest {
  format: 'dentia-cabinet-backup'
  version: 1
  createdAt: string
  databaseKey: string
  schemaVersion: 1
}

function safeTimestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-')
}

function deriveKey(passphrase: string, salt: Buffer): Buffer {
  return scryptSync(passphrase, salt, 32, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024
  })
}

function encryptBuffer(source: Buffer, passphrase: string): Buffer {
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const key = deriveKey(passphrase, salt)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(source), cipher.final()])
  const header = Buffer.from(JSON.stringify({
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64')
  }), 'utf8')
  const length = Buffer.alloc(HEADER_BYTES)
  length.writeUInt32BE(header.length, 0)
  return Buffer.concat([MAGIC, length, header, encrypted])
}

function decryptBuffer(source: Buffer, passphrase: string): Buffer {
  if (!source.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('Ce fichier n’est pas une sauvegarde Dentia valide.')
  }
  const headerStart = MAGIC.length + HEADER_BYTES
  const headerLength = source.readUInt32BE(MAGIC.length)
  const headerEnd = headerStart + headerLength
  const header = JSON.parse(source.subarray(headerStart, headerEnd).toString('utf8')) as {
    salt: string
    iv: string
    tag: string
  }
  const decipher = createDecipheriv(
    'aes-256-gcm',
    deriveKey(passphrase, Buffer.from(header.salt, 'base64')),
    Buffer.from(header.iv, 'base64')
  )
  decipher.setAuthTag(Buffer.from(header.tag, 'base64'))
  try {
    return Buffer.concat([
      decipher.update(source.subarray(headerEnd)),
      decipher.final()
    ])
  } catch {
    throw new Error('Mot de passe incorrect ou sauvegarde endommagée.')
  }
}

export class BackupService {
  constructor(
    private readonly database: ClinicDatabase,
    private readonly recoveryDirectory: string
  ) {}

  protectPassphrase(passphrase: string): string {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('Le coffre sécurisé Windows est indisponible.')
    }
    return safeStorage.encryptString(passphrase).toString('base64')
  }

  getConfiguredPassphrase(): string | null {
    const protectedSecret = this.database.getProtectedBackupSecret()
    if (!protectedSecret) return null
    try {
      return safeStorage.decryptString(Buffer.from(protectedSecret, 'base64'))
    } catch {
      return null
    }
  }

  async createConfigured(
    type: 'automatic' | 'manual',
    actorId: string | null
  ): Promise<BackupRecord> {
    const settings = this.database.getSettings()
    const passphrase = this.getConfiguredPassphrase()
    if (!settings.backupFolder || !passphrase) {
      throw new Error('Configurez d’abord le dossier de sauvegarde avec votre mot de passe de connexion.')
    }
    fs.mkdirSync(settings.backupFolder, { recursive: true })
    const filePath = path.join(
      settings.backupFolder,
      `dentia-${type}-${safeTimestamp()}.dentalbackup`
    )
    const localRecord = await this.createAt(filePath, passphrase, type, actorId)
    if (localRecord.status === 'failed') return localRecord
    if (!settings.cloudBackupFolder) {
      return { ...localRecord, cloudCopyStatus: 'not_configured' }
    }

    const cloudFilePath = path.join(settings.cloudBackupFolder, path.basename(filePath))
    const temporaryCloudPath = `${cloudFilePath}.tmp`
    try {
      fs.mkdirSync(settings.cloudBackupFolder, { recursive: true })
      fs.copyFileSync(filePath, temporaryCloudPath)
      fs.renameSync(temporaryCloudPath, cloudFilePath)
      const verified = await this.extractAndVerify(cloudFilePath, passphrase)
      fs.rmSync(verified.tempDirectory, { recursive: true, force: true })
      this.database.audit(actorId, 'backup.cloud_copy', 'backup', localRecord.id, {
        fileName: path.basename(cloudFilePath),
        verified: true
      })
      return {
        ...localRecord,
        cloudCopyStatus: 'success',
        cloudFilePath,
        cloudErrorMessage: null
      }
    } catch (error) {
      fs.rmSync(temporaryCloudPath, { force: true })
      const cloudErrorMessage = error instanceof Error
        ? error.message
        : 'La deuxième copie cloud a échoué.'
      this.database.audit(actorId, 'backup.cloud_copy_failed', 'backup', localRecord.id, {
        fileName: path.basename(cloudFilePath),
        error: cloudErrorMessage,
        localBackupVerified: true
      })
      return {
        ...localRecord,
        cloudCopyStatus: 'failed',
        cloudFilePath,
        cloudErrorMessage
      }
    }
  }

  async createExport(
    filePath: string,
    passphrase: string,
    actorId: string
  ): Promise<BackupRecord> {
    if (passphrase.length < 4) {
      throw new Error('Utilisez un mot de passe d’au moins 4 caractères.')
    }
    return this.createAt(filePath, passphrase, 'export', actorId)
  }

  async restore(filePath: string, passphrase: string): Promise<void> {
    const extracted = await this.extractAndVerify(filePath, passphrase)
    fs.mkdirSync(this.recoveryDirectory, { recursive: true })

    try {
      const emergencyPath = path.join(
        this.recoveryDirectory,
        `avant-restauration-${safeTimestamp()}.dentalbackup`
      )
      await this.createAt(emergencyPath, passphrase, 'pre_restore', null)
      this.database.close()

      const stagingPath = `${this.database.dbPath}.restore`
      fs.copyFileSync(extracted.databasePath, stagingPath)
      fs.copyFileSync(stagingPath, this.database.dbPath)
      fs.rmSync(stagingPath, { force: true })
      this.database.replaceKeyFile(extracted.manifest.databaseKey)
      await this.database.open()
      this.database.clearMachineBoundBackupSecret()
      this.database.audit(null, 'backup.restore', 'clinic', '1', {
        sourceFile: path.basename(filePath)
      })
    } catch (error) {
      if (!this.isDatabaseOpen()) {
        try {
          await this.database.open()
        } catch {
          // The original error is more useful to the caller.
        }
      }
      throw error
    } finally {
      fs.rmSync(extracted.tempDirectory, { recursive: true, force: true })
    }
  }

  private async createAt(
    filePath: string,
    passphrase: string,
    type: BackupRecord['type'],
    actorId: string | null
  ): Promise<BackupRecord> {
    try {
      this.database.checkpoint()
      const zip = new AdmZip()
      const manifest: PackageManifest = {
        format: 'dentia-cabinet-backup',
        version: 1,
        createdAt: new Date().toISOString(),
        databaseKey: this.database.getKey(),
        schemaVersion: 1
      }
      zip.addLocalFile(this.database.dbPath, '', 'cabinet.sqlite')
      zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest), 'utf8'))
      const encrypted = encryptBuffer(zip.toBuffer(), passphrase)

      const temporaryPath = `${filePath}.tmp`
      fs.writeFileSync(temporaryPath, encrypted)
      fs.renameSync(temporaryPath, filePath)
      const verified = await this.extractAndVerify(filePath, passphrase)
      fs.rmSync(verified.tempDirectory, { recursive: true, force: true })

      const record = this.database.addBackupRecord(
        type,
        'success',
        filePath,
        fs.statSync(filePath).size,
        new Date().toISOString(),
        actorId,
        null
      )
      this.database.audit(actorId, `backup.${type}`, 'backup', record.id, {
        fileName: path.basename(filePath),
        verified: true
      })
      return record
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erreur de sauvegarde'
      try {
        return this.database.addBackupRecord(
          type,
          'failed',
          filePath,
          null,
          null,
          actorId,
          message
        )
      } catch {
        throw new Error(message)
      }
    }
  }

  private async extractAndVerify(
    filePath: string,
    passphrase: string
  ): Promise<{
    tempDirectory: string
    databasePath: string
    manifest: PackageManifest
  }> {
    const decrypted = decryptBuffer(fs.readFileSync(filePath), passphrase)
    const zip = new AdmZip(decrypted)
    const manifestEntry = zip.getEntry('manifest.json')
    const databaseEntry = zip.getEntry('cabinet.sqlite')
    if (!manifestEntry || !databaseEntry) {
      throw new Error('La sauvegarde est incomplète.')
    }

    const manifest = JSON.parse(manifestEntry.getData().toString('utf8')) as PackageManifest
    if (manifest.format !== 'dentia-cabinet-backup' || manifest.version !== 1) {
      throw new Error('Version de sauvegarde non prise en charge.')
    }

    const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'dentia-restore-'))
    const databasePath = path.join(tempDirectory, 'cabinet.sqlite')
    fs.writeFileSync(databasePath, databaseEntry.getData())
    if (!await this.database.integrityCheck(databasePath, manifest.databaseKey)) {
      fs.rmSync(tempDirectory, { recursive: true, force: true })
      throw new Error('La vérification de la base restaurée a échoué.')
    }
    return { tempDirectory, databasePath, manifest }
  }

  private isDatabaseOpen(): boolean {
    try {
      this.database.hasUsers()
      return true
    } catch {
      return false
    }
  }
}
