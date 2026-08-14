import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { safeStorage } from 'electron'
import {
  type Appointment,
  type AppointmentInput,
  type AppointmentStatus,
  type AuditEvent,
  type BackupRecord,
  type BrandTheme,
  type Charge,
  type ClinicSettings,
  type DashboardData,
  type PatientDetail,
  type PatientInput,
  type PatientSummary,
  type Payment,
  type PaymentsOverview,
  type DoctorPaymentStat,
  type PaymentPeriodStats,
  type PaymentStatsOverview,
  type PaymentTrendPoint,
  type OdontogramEffect,
  type Procedure,
  type Role,
  type SessionUser,
  type SetupInput,
  type Treatment,
  type TreatmentInput,
  type TreatmentProgressInput,
  type UserAccount,
  type Visit,
  type VisitInput,
  type VisitProcedure
} from '../../shared/types'
import { DEFAULT_CLINIC_NAME } from '../../shared/branding'
import { createDatabaseKey, hashPassword, verifyPassword } from './security'
import { EncryptedSqlite } from './encryptedSqlite'

type SqliteDatabase = EncryptedSqlite
type Row = Record<string, any>

const DEFAULT_PROCEDURES: Array<[string, string, number, OdontogramEffect]> = [
  ['CONS', 'Consultation', 200000, 'none'],
  ['DETAR', 'Détartrage', 400000, 'none'],
  ['SOIN', 'Soin carie', 500000, 'none'],
  ['EXTR', 'Extraction', 500000, 'extraction'],
  ['ENDO', 'Traitement canalaire', 1200000, 'root_canal'],
  ['COMP', 'Composite', 600000, 'none'],
  ['COUR', 'Couronne', 2500000, 'crown'],
  ['PROTH', 'Prothèse dentaire', 3000000, 'none']
]

function nowIso(): string {
  return new Date().toISOString()
}

function localDateIso(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function cleanPhone(value: unknown): string {
  return cleanText(value).replace(/\s+/g, '')
}

function nullableText(value: unknown): string | null {
  const cleaned = cleanText(value)
  return cleaned || null
}

function parseBrandTheme(value: unknown): BrandTheme | null {
  if (typeof value !== 'string' || !value) return null
  try {
    return JSON.parse(value) as BrandTheme
  } catch {
    return null
  }
}

export class ClinicDatabase {
  private db: SqliteDatabase | null = null
  readonly dbPath: string
  readonly keyPath: string
  private databaseKey = ''

  constructor(private readonly dataDirectory: string) {
    this.dbPath = path.join(dataDirectory, 'dentia.sqlite')
    this.keyPath = path.join(dataDirectory, 'dentia.key')
  }

  async open(): Promise<void> {
    fs.mkdirSync(this.dataDirectory, { recursive: true })
    this.databaseKey = this.loadOrCreateDatabaseKey()

    this.db = await EncryptedSqlite.create(this.dbPath, this.databaseKey)
    this.db.pragma('foreign_keys = ON')
    this.db.pragma('journal_mode = WAL')
    this.db.pragma('synchronous = FULL')
    this.db.pragma('busy_timeout = 5000')
    this.migrate()
  }

  close(): void {
    if (!this.db?.open) return
    try {
      this.db.pragma('wal_checkpoint(TRUNCATE)')
    } finally {
      this.db.close()
      this.db = null
    }
  }

  async reopen(): Promise<void> {
    this.close()
    await this.open()
  }

  getKey(): string {
    return this.databaseKey
  }

  replaceKeyFile(databaseKey: string): void {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('Le chiffrement sécurisé de Windows est indisponible.')
    }
    const protectedKey = safeStorage.encryptString(databaseKey)
    fs.writeFileSync(this.keyPath, protectedKey)
  }

  checkpoint(): void {
    this.requireDb().pragma('wal_checkpoint(TRUNCATE)')
  }

  async integrityCheck(databasePath = this.dbPath, key = this.databaseKey): Promise<boolean> {
    return EncryptedSqlite.checkFile(databasePath, key)
  }

  hasUsers(): boolean {
    const row = this.requireDb().prepare('SELECT count(*) AS count FROM users').get() as Row
    return Number(row.count) > 0
  }

  hasDeveloperAccess(): boolean {
    if (this.hasUsers()) return true
    const row = this.requireDb().prepare(`
      SELECT value FROM meta WHERE key = 'developer_access_granted'
    `).get() as Row | undefined
    return row?.value === '1'
  }

  grantDeveloperAccess(): void {
    this.requireDb().prepare(`
      INSERT OR REPLACE INTO meta (key, value)
      VALUES ('developer_access_granted', '1')
    `).run()
  }

  setup(input: SetupInput): SessionUser {
    if (this.hasUsers()) throw new Error('Le cabinet est déjà configuré.')
    if (!this.hasDeveloperAccess()) {
      throw new Error('Le code d’accès développeur doit être validé avant la configuration.')
    }
    const db = this.requireDb()
    const timestamp = nowIso()
    const userId = randomUUID()

    db.transaction(() => {
      db.prepare(`
        UPDATE clinic_settings SET
          clinic_name = ?,
          doctor_name = ?,
          phone = ?,
          address = ?,
          logo_data_url = ?,
          use_logo_colors = ?,
          brand_theme_json = ?,
          updated_at = ?
        WHERE id = 1
      `).run(
        cleanText(input.clinicName) || DEFAULT_CLINIC_NAME,
        cleanText(input.doctorName),
        cleanPhone(input.phone),
        cleanText(input.address),
        input.logoDataUrl || null,
        input.useLogoColors ? 1 : 0,
        input.brandTheme ? JSON.stringify(input.brandTheme) : null,
        timestamp
      )

      db.prepare(`
        INSERT INTO users (
          id, username, display_name, phone, role, password_hash,
          is_active, created_at, updated_at
        ) VALUES (?, ?, ?, '', 'chief_doctor', ?, 1, ?, ?)
      `).run(
        userId,
        userId,
        cleanText(input.doctorName),
        hashPassword(input.password),
        timestamp,
        timestamp
      )

      this.audit(userId, 'cabinet.setup', 'clinic', '1', {
        clinicName: cleanText(input.clinicName) || DEFAULT_CLINIC_NAME,
        customBranding: Boolean(input.logoDataUrl)
      })
    })()

    return {
      id: userId,
      displayName: cleanText(input.doctorName),
      phone: '',
      role: 'chief_doctor'
    }
  }

  authenticate(userId: string, password: string): SessionUser | null {
    const db = this.requireDb()
    const row = db.prepare(`
      SELECT id, display_name, phone, role, password_hash, is_active
      FROM users WHERE id = ?
    `).get(userId) as Row | undefined

    if (!row || !row.is_active || !verifyPassword(password, row.password_hash)) {
      return null
    }

    db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?')
      .run(nowIso(), nowIso(), row.id)

    return {
      id: row.id,
      displayName: row.display_name,
      phone: row.phone || '',
      role: row.role
    }
  }

  verifyUserPassword(userId: string, password: string): boolean {
    const row = this.requireDb().prepare(`
      SELECT password_hash, is_active FROM users WHERE id = ?
    `).get(userId) as Row | undefined
    return Boolean(row?.is_active && verifyPassword(password, row.password_hash))
  }

  getSettings(): ClinicSettings {
    const row = this.requireDb().prepare('SELECT * FROM clinic_settings WHERE id = 1').get() as Row
    return {
      clinicName: row.clinic_name || DEFAULT_CLINIC_NAME,
      doctorName: row.doctor_name,
      phone: row.phone,
      address: row.address,
      currency: row.currency,
      locale: row.locale,
      logoDataUrl: row.logo_data_url || null,
      useLogoColors: Boolean(row.use_logo_colors),
      brandTheme: parseBrandTheme(row.brand_theme_json),
      backupFolder: row.backup_folder,
      cloudBackupFolder: row.cloud_backup_folder || null,
      backupConfigured: Boolean(row.backup_folder && row.backup_secret_protected)
    }
  }

  getProtectedBackupSecret(): string | null {
    const row = this.requireDb()
      .prepare('SELECT backup_secret_protected FROM clinic_settings WHERE id = 1')
      .get() as Row
    return row.backup_secret_protected || null
  }

  updateSettings(input: Partial<ClinicSettings>, actorId: string): void {
    const allowed: Record<string, string> = {
      clinicName: 'clinic_name',
      doctorName: 'doctor_name',
      phone: 'phone',
      address: 'address',
      currency: 'currency',
      locale: 'locale',
      backupFolder: 'backup_folder',
      cloudBackupFolder: 'cloud_backup_folder',
      logoDataUrl: 'logo_data_url',
      useLogoColors: 'use_logo_colors',
      brandTheme: 'brand_theme_json'
    }
    const entries = Object.entries(input).filter(([key]) => key in allowed)
    if (!entries.length) return

    const sets = entries.map(([key]) => `${allowed[key]} = ?`)
    const values = entries.map(([key, value]) => {
      if (key === 'useLogoColors') return value ? 1 : 0
      if (key === 'brandTheme') return value ? JSON.stringify(value) : null
      if (key === 'phone') return cleanPhone(value)
      return value ?? null
    })
    this.requireDb().prepare(`
      UPDATE clinic_settings
      SET ${sets.join(', ')}, updated_at = ?
      WHERE id = 1
    `).run(...values, nowIso())
    this.audit(actorId, 'settings.update', 'clinic', '1', {
      fields: entries.map(([key]) => key)
    })
  }

  configureBackup(
    folder: string,
    cloudFolder: string | null,
    protectedSecret: string,
    actorId: string
  ): void {
    this.requireDb().prepare(`
      UPDATE clinic_settings
      SET backup_folder = ?, cloud_backup_folder = ?, backup_secret_protected = ?, updated_at = ?
      WHERE id = 1
    `).run(folder, cloudFolder, protectedSecret, nowIso())
    this.audit(actorId, 'backup.configure', 'clinic', '1', {
      localFolder: folder,
      cloudFolder
    })
  }

  listPatients(query = '', archived = false, actor: SessionUser): PatientSummary[] {
    const term = `%${query.trim()}%`
    const phoneTerm = `%${cleanPhone(query)}%`
    const doctorId = actor.role === 'doctor' ? actor.id : null
    const rows = this.requireDb().prepare(`
      SELECT
        p.*,
        COALESCE((
          SELECT SUM(c.amount_minor) FROM charges c
          LEFT JOIN visits cv ON cv.id = c.visit_id
          LEFT JOIN treatments ct ON ct.id = c.treatment_id
          WHERE c.patient_id = p.id AND c.voided_at IS NULL
            AND (? IS NULL OR COALESCE(ct.doctor_id, cv.doctor_id) = ?)
        ), 0) - COALESCE((
          SELECT SUM(pay.amount_minor) FROM payments pay
          WHERE pay.patient_id = p.id AND pay.voided_at IS NULL
            AND (? IS NULL OR pay.doctor_id = ?)
        ), 0) AS balance_minor,
        (
          SELECT a.start_at FROM appointments a
          WHERE a.patient_id = p.id
            AND a.start_at >= ?
            AND a.status IN ('scheduled', 'confirmed')
            AND (? IS NULL OR a.doctor_id = ?)
          ORDER BY a.start_at ASC LIMIT 1
        ) AS next_appointment,
        (
          SELECT d.display_name
          FROM treatments t
          JOIN users d ON d.id = t.doctor_id
          WHERE t.patient_id = p.id
            AND t.deleted_at IS NULL
            AND (? IS NULL OR t.doctor_id = ?)
          ORDER BY
            COALESCE(
              (SELECT MAX(v.visit_date) FROM visits v WHERE v.treatment_id = t.id),
              t.started_at,
              substr(t.created_at, 1, 10)
            ) DESC,
            t.created_at DESC
          LIMIT 1
        ) AS last_doctor_name
      FROM patients p
      WHERE
        (${archived ? 'p.archived_at IS NOT NULL' : 'p.archived_at IS NULL'})
        AND (
          ? = '%%'
          OR p.first_name LIKE ?
          OR p.last_name LIKE ?
          OR p.phone LIKE ?
          OR p.patient_number LIKE ?
          OR (p.first_name || ' ' || p.last_name) LIKE ?
        )
      ORDER BY p.last_name COLLATE NOCASE, p.first_name COLLATE NOCASE
      LIMIT 300
    `).all(
      doctorId,
      doctorId,
      doctorId,
      doctorId,
      nowIso(),
      doctorId,
      doctorId,
      doctorId,
      doctorId,
      term,
      term,
      term,
      phoneTerm,
      term,
      term
    ) as Row[]

    return rows.map(this.mapPatientSummary)
  }

  createPatient(input: PatientInput, actor: SessionUser, forceIncomplete = false): string {
    const db = this.requireDb()
    const id = randomUUID()
    const timestamp = nowIso()
    const sequence = db.prepare(`
      SELECT COALESCE(MAX(CAST(SUBSTR(patient_number, 3) AS INTEGER)), 0) + 1 AS next
      FROM patients
    `).get() as Row
    const patientNumber = `P-${String(sequence.next).padStart(5, '0')}`

    db.prepare(`
      INSERT INTO patients (
        id, patient_number, first_name, last_name, phone, email,
        date_of_birth, gender, address, occupation, emergency_contact,
        allergies, chronic_conditions, medications, medical_notes, is_incomplete,
        created_by, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `).run(
      id,
      patientNumber,
      cleanText(input.firstName),
      cleanText(input.lastName),
      cleanPhone(input.phone),
      cleanText(input.email),
      nullableText(input.dateOfBirth),
      nullableText(input.gender),
      cleanText(input.address),
      cleanText(input.occupation),
      cleanText(input.emergencyContact),
      actor.role !== 'assistant' ? cleanText(input.allergies) : '',
      actor.role !== 'assistant' ? cleanText(input.chronicConditions) : '',
      actor.role !== 'assistant' ? cleanText(input.medications) : '',
      actor.role !== 'assistant' ? cleanText(input.medicalNotes) : '',
      forceIncomplete || input.isComplete === false ? 1 : 0,
      actor.id,
      timestamp,
      timestamp
    )
    this.audit(actor.id, 'patient.create', 'patient', id, {
      patientNumber,
      incomplete: forceIncomplete || input.isComplete === false
    })
    return id
  }

  updatePatient(id: string, input: PatientInput, actor: SessionUser): void {
    const commonFields: Array<[string, unknown]> = [
      ['first_name', cleanText(input.firstName)],
      ['last_name', cleanText(input.lastName)],
      ['phone', cleanPhone(input.phone)],
      ['email', cleanText(input.email)],
      ['date_of_birth', nullableText(input.dateOfBirth)],
      ['gender', nullableText(input.gender)],
      ['address', cleanText(input.address)],
      ['occupation', cleanText(input.occupation)],
      ['emergency_contact', cleanText(input.emergencyContact)]
    ]
    const clinicalFields: Array<[string, unknown]> = actor.role !== 'assistant'
      ? [
        ['allergies', cleanText(input.allergies)],
        ['chronic_conditions', cleanText(input.chronicConditions)],
        ['medications', cleanText(input.medications)],
        ['medical_notes', cleanText(input.medicalNotes)]
      ]
      : []
    const fields = [...commonFields, ...clinicalFields]

    const result = this.requireDb().prepare(`
      UPDATE patients SET
        ${fields.map(([column]) => `${column} = ?`).join(', ')},
        is_incomplete = ?,
        updated_at = ?
      WHERE id = ? AND archived_at IS NULL
    `).run(...fields.map(([, value]) => value), input.isComplete === false ? 1 : 0, nowIso(), id)
    if (!result.changes) throw new Error('Patient introuvable ou archivé.')
    this.audit(actor.id, 'patient.update', 'patient', id, {
      fields: fields.map(([field]) => field)
    })
  }

  archivePatient(id: string, reason: string, restore: boolean, actorId: string): void {
    const timestamp = nowIso()
    const result = restore
      ? this.requireDb().prepare(`
          UPDATE patients
          SET archived_at = NULL, archived_by = NULL, archive_reason = NULL, updated_at = ?
          WHERE id = ?
        `).run(timestamp, id)
      : this.requireDb().prepare(`
          UPDATE patients
          SET archived_at = ?, archived_by = ?, archive_reason = ?, updated_at = ?
          WHERE id = ?
        `).run(timestamp, actorId, cleanText(reason), timestamp, id)
    if (!result.changes) throw new Error('Patient introuvable.')
    this.audit(actorId, restore ? 'patient.restore' : 'patient.archive', 'patient', id, {
      reason: cleanText(reason)
    })
  }

  getPatient(id: string, actor: SessionUser): PatientDetail {
    const db = this.requireDb()
    const doctorId = actor.role === 'doctor' ? actor.id : null
    const row = db.prepare(`
      SELECT
        p.*,
        COALESCE((
          SELECT SUM(c.amount_minor) FROM charges c
          LEFT JOIN visits cv ON cv.id = c.visit_id
          LEFT JOIN treatments ct ON ct.id = c.treatment_id
          WHERE c.patient_id = p.id AND c.voided_at IS NULL
            AND (? IS NULL OR COALESCE(ct.doctor_id, cv.doctor_id) = ?)
        ), 0) - COALESCE((
          SELECT SUM(pay.amount_minor) FROM payments pay
          WHERE pay.patient_id = p.id AND pay.voided_at IS NULL
            AND (? IS NULL OR pay.doctor_id = ?)
        ), 0) AS balance_minor,
        (
          SELECT a.start_at FROM appointments a
          WHERE a.patient_id = p.id
            AND a.start_at >= ?
            AND a.status IN ('scheduled', 'confirmed')
            AND (? IS NULL OR a.doctor_id = ?)
          ORDER BY a.start_at ASC LIMIT 1
        ) AS next_appointment,
        (
          SELECT d.display_name
          FROM treatments t
          JOIN users d ON d.id = t.doctor_id
          WHERE t.patient_id = p.id
            AND t.deleted_at IS NULL
            AND (? IS NULL OR t.doctor_id = ?)
          ORDER BY
            COALESCE(
              (SELECT MAX(v.visit_date) FROM visits v WHERE v.treatment_id = t.id),
              t.started_at,
              substr(t.created_at, 1, 10)
            ) DESC,
            t.created_at DESC
          LIMIT 1
        ) AS last_doctor_name
      FROM patients p WHERE p.id = ?
    `).get(
      doctorId,
      doctorId,
      doctorId,
      doctorId,
      nowIso(),
      doctorId,
      doctorId,
      doctorId,
      doctorId,
      id
    ) as Row | undefined
    if (!row) throw new Error('Patient introuvable.')

    const appointments = this.listAppointmentsForPatient(id, actor)
    const payments = this.listPaymentsForPatient(id, actor)
    const charges = this.listChargesForPatient(id, actor)
    const treatments = this.listTreatmentsForPatient(id, actor)
    const careTeam = this.listPatientCareTeam(id, actor)

    return {
      ...this.mapPatientSummary(row),
      email: row.email,
      address: row.address,
      occupation: row.occupation,
      emergencyContact: row.emergency_contact,
      allergies: actor.role !== 'assistant' ? row.allergies : '',
      chronicConditions: actor.role !== 'assistant' ? row.chronic_conditions : '',
      medications: actor.role !== 'assistant' ? row.medications : '',
      medicalNotes: actor.role !== 'assistant' ? row.medical_notes : '',
      careTeam,
      appointments,
      treatments,
      payments,
      charges
    }
  }

  listAppointments(
    from: string,
    to: string,
    actor: SessionUser,
    requestedDoctorId?: string | null
  ): Appointment[] {
    const doctorId = requestedDoctorId !== undefined
      ? (requestedDoctorId ? this.resolveDoctor(actor, requestedDoctorId) : null)
      : (actor.role === 'doctor' ? actor.id : null)
    const rows = this.requireDb().prepare(`
      SELECT
        a.*,
        COALESCE(p.first_name || ' ' || p.last_name, a.guest_name) AS patient_name,
        CASE WHEN a.patient_id IS NULL THEN 'Sans dossier' ELSE p.patient_number END AS patient_number,
        COALESCE(p.phone, a.guest_phone, '') AS phone,
        COALESCE(p.is_incomplete, 0) AS patient_incomplete,
        d.display_name AS doctor_name
      FROM appointments a
      LEFT JOIN patients p ON p.id = a.patient_id
      JOIN users d ON d.id = a.doctor_id
      WHERE a.start_at >= ? AND a.start_at < ?
        AND (? IS NULL OR a.doctor_id = ?)
      ORDER BY a.start_at ASC
    `).all(from, to, doctorId, doctorId) as Row[]
    return rows.map(this.mapAppointment)
  }

  saveAppointment(input: AppointmentInput, actor: SessionUser): string {
    const db = this.requireDb()
    const id = input.id || randomUUID()
    const existing = input.id
      ? db.prepare('SELECT id, doctor_id, start_at, calendar_order, status FROM appointments WHERE id = ?').get(input.id) as Row | undefined
      : null
    if (existing && actor.role === 'doctor' && existing.doctor_id !== actor.id) {
      throw new Error('Vous ne pouvez modifier que vos propres rendez-vous.')
    }
    const doctorId = this.resolveDoctor(actor, input.doctorId || existing?.doctor_id)
    const duration = Math.max(10, Math.min(480, Number(input.durationMinutes) || 30))
    let patientId = input.patientId || null
    const legacyNameParts = cleanText(input.guestName).split(/\s+/).filter(Boolean)
    const guestFirstName = cleanText(input.guestFirstName) || legacyNameParts[0] || ''
    const guestLastName = cleanText(input.guestLastName) || legacyNameParts.slice(1).join(' ')
    const guestPhone = cleanPhone(input.guestPhone)
    if (!patientId && (!guestFirstName || !guestLastName || (!existing && !guestPhone))) {
      throw new Error('Indiquez le prénom, le nom et le téléphone du patient.')
    }
    this.ensureNoAppointmentConflict(id, doctorId, input.startAt, duration)
    const targetDate = input.startAt.slice(0, 10)
    const calendarOrder = existing && existing.start_at.slice(0, 10) === targetDate
      ? Number(existing.calendar_order || 0)
      : this.nextAppointmentOrder(targetDate)

    db.transaction(() => {
      const createdIncompleteRecord = !patientId
      if (!patientId) {
        patientId = this.createPatient({
          firstName: guestFirstName,
          lastName: guestLastName,
          phone: guestPhone
        }, actor, true)
      }

      if (existing) {
        db.prepare(`
          UPDATE appointments SET
            doctor_id = ?, patient_id = ?, guest_name = NULL, guest_phone = NULL,
            start_at = ?, duration_minutes = ?,
            reason = ?, notes = ?, calendar_order = ?, updated_by = ?, updated_at = ?
          WHERE id = ?
        `).run(
          doctorId,
          patientId,
          input.startAt,
          duration,
          cleanText(input.reason),
          cleanText(input.notes),
          calendarOrder,
          actor.id,
          nowIso(),
          id
        )
        this.audit(actor.id, 'appointment.update', 'appointment', id, {
          fields: ['patient', 'schedule', 'reason', 'notes']
        })
      } else {
        const timestamp = nowIso()
        db.prepare(`
          INSERT INTO appointments (
            id, doctor_id, patient_id, guest_name, guest_phone,
            start_at, duration_minutes, reason, notes, calendar_order,
            status, created_by, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, 'scheduled', ?, ?, ?, ?)
        `).run(
          id,
          doctorId,
          patientId,
          input.startAt,
          duration,
          cleanText(input.reason),
          cleanText(input.notes),
          calendarOrder,
          actor.id,
          actor.id,
          timestamp,
          timestamp
        )
        db.prepare(`
          INSERT INTO appointment_status_history (
            id, appointment_id, from_status, to_status, reason, changed_by, changed_at
          ) VALUES (?, ?, NULL, 'scheduled', '', ?, ?)
        `).run(randomUUID(), id, actor.id, timestamp)
        this.audit(actor.id, 'appointment.create', 'appointment', id, {
          startAt: input.startAt,
          doctorId,
          patientType: createdIncompleteRecord ? 'incomplete_record' : 'registered'
        })
      }
    })()
    return id
  }

  setAppointmentStatus(
    id: string,
    status: AppointmentStatus,
    reason: string,
    actor: SessionUser
  ): void {
    const db = this.requireDb()
    const row = db.prepare('SELECT status, doctor_id FROM appointments WHERE id = ?')
      .get(id) as Row | undefined
    if (!row) throw new Error('Rendez-vous introuvable.')
    if (actor.role === 'doctor' && row.doctor_id !== actor.id) {
      throw new Error('Vous ne pouvez modifier que vos propres rendez-vous.')
    }
    const timestamp = nowIso()

    db.transaction(() => {
      db.prepare(`
        UPDATE appointments SET
          status = ?, cancellation_reason = ?, updated_by = ?, updated_at = ?
        WHERE id = ?
      `).run(
        status,
        ['cancelled', 'missed'].includes(status) ? cleanText(reason) : null,
        actor.id,
        timestamp,
        id
      )
      db.prepare(`
        INSERT INTO appointment_status_history (
          id, appointment_id, from_status, to_status, reason, changed_by, changed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(randomUUID(), id, row.status, status, cleanText(reason), actor.id, timestamp)
      this.audit(actor.id, 'appointment.status', 'appointment', id, {
        from: row.status,
        to: status,
        reason: cleanText(reason)
      })
    })()
  }

  saveTreatment(input: TreatmentInput, actor: SessionUser): string {
    const db = this.requireDb()
    const id = input.id || randomUUID()
    const existing = input.id
      ? db.prepare(`
          SELECT id, doctor_id, scope, procedure_id, procedure_name, planned_price_minor
          FROM treatments
          WHERE id = ? AND deleted_at IS NULL
        `).get(input.id) as Row | undefined
      : null
    if (input.id && !existing) throw new Error('Traitement introuvable.')
    if (existing && actor.role === 'doctor' && existing.doctor_id !== actor.id) {
      throw new Error('Vous ne pouvez modifier que vos propres traitements.')
    }
    const hasHistory = existing
      ? Boolean(db.prepare(`
        SELECT 1 AS used FROM visits WHERE treatment_id = ?
        UNION ALL
        SELECT 1 AS used FROM charges WHERE treatment_id = ?
        UNION ALL
        SELECT 1 AS used FROM payment_allocations WHERE treatment_id = ?
        LIMIT 1
      `).get(existing.id, existing.id, existing.id))
      : false
    const hasClinicalOrPaymentHistory = existing
      ? Boolean(db.prepare(`
        SELECT 1 AS used FROM visits WHERE treatment_id = ?
        UNION ALL
        SELECT 1 AS used FROM payment_allocations WHERE treatment_id = ?
        LIMIT 1
      `).get(existing.id, existing.id))
      : false
    if (existing && existing.scope !== input.scope && hasHistory) {
      throw new Error('La portée ne peut plus être modifiée après un avancement, une facture ou un paiement.')
    }
    const uniqueTeeth = new Set(input.teeth.map((tooth) => tooth.toothCode))
    if (uniqueTeeth.size !== input.teeth.length) {
      throw new Error('Une dent ne peut apparaître qu’une fois dans un traitement.')
    }
    if (input.scope === 'all' && !cleanText(input.procedureName)) {
      throw new Error('Sélectionnez un acte pour le traitement global.')
    }
    if (input.scope === 'selected' && input.teeth.length !== 1) {
      throw new Error('Sélectionnez exactement une dent pour ce traitement.')
    }
    const derivedTitle = input.scope === 'all'
      ? cleanText(input.procedureName)
      : cleanText(input.teeth[0]?.procedureName)
    if (!derivedTitle) throw new Error('Sélectionnez un acte pour ce traitement.')

    if (existing && hasClinicalOrPaymentHistory) {
      const currentTooth = existing.scope === 'selected'
        ? db.prepare(`
            SELECT tooth_code, procedure_id, procedure_name, planned_price_minor
            FROM treatment_teeth WHERE treatment_id = ? LIMIT 1
          `).get(existing.id) as Row | undefined
        : null
      const financialPlanChanged = input.scope === 'all'
        ? existing.scope !== 'all'
        || existing.procedure_id !== (input.procedureId || null)
        || existing.procedure_name !== cleanText(input.procedureName)
        || Number(existing.planned_price_minor) !== Math.max(0, Math.round(input.plannedPriceMinor || 0))
        : existing.scope !== 'selected'
        || currentTooth?.tooth_code !== input.teeth[0]?.toothCode
        || currentTooth?.procedure_id !== (input.teeth[0]?.procedureId || null)
        || currentTooth?.procedure_name !== cleanText(input.teeth[0]?.procedureName)
        || Number(currentTooth?.planned_price_minor || 0) !== Math.max(0, Math.round(input.teeth[0]?.plannedPriceMinor || 0))
      if (financialPlanChanged) {
        throw new Error('L’acte, la dent et le prix ne peuvent plus être modifiés après un avancement ou un paiement.')
      }
    }

    const timestamp = nowIso()
    const doctorId = existing
      ? actor.role !== 'doctor'
        ? this.resolveDoctor(actor, input.doctorId || existing.doctor_id)
        : actor.id
      : this.resolveDoctor(actor, input.doctorId)
    if (existing && doctorId !== existing.doctor_id && hasHistory) {
      throw new Error('Le docteur ne peut plus être modifié après un avancement, une facture ou un paiement.')
    }
    const status = input.status || (existing ? undefined : 'in_progress')
    if (input.nextAppointment && status !== 'in_progress') {
      throw new Error('Un rendez-vous ne peut être planifié ici que pour un traitement en cours.')
    }
    const procedureEffectStatement = db.prepare(`
      SELECT odontogram_effect FROM procedures WHERE id = ? AND archived_at IS NULL
    `)
    const odontogramEffectFor = (procedureId?: string | null): OdontogramEffect => {
      if (!procedureId) return 'none'
      const procedure = procedureEffectStatement.get(procedureId) as Row | undefined
      return (procedure?.odontogram_effect || 'none') as OdontogramEffect
    }

    let nextAppointmentId: string | null = null
    db.transaction(() => {
      if (existing) {
        db.prepare(`
          UPDATE treatments SET
            doctor_id = ?, title = ?, diagnosis = ?, description = ?, scope = ?,
            procedure_id = ?, procedure_name = ?, planned_price_minor = ?,
            status = COALESCE(?, status),
            completed_at = CASE
              WHEN ? = 'completed' THEN COALESCE(completed_at, ?)
              WHEN ? IS NOT NULL THEN NULL
              ELSE completed_at
            END,
            started_at = ?, updated_at = ?
          WHERE id = ?
        `).run(
          doctorId,
          derivedTitle,
          cleanText(input.diagnosis),
          cleanText(input.description),
          input.scope,
          input.scope === 'all' ? input.procedureId || null : null,
          input.scope === 'all' ? cleanText(input.procedureName) : '',
          input.scope === 'all' ? Math.max(0, Math.round(input.plannedPriceMinor || 0)) : 0,
          status || null,
          status || null,
          timestamp,
          status || null,
          input.startedAt,
          timestamp,
          id
        )
      } else {
        db.prepare(`
          INSERT INTO treatments (
            id, patient_id, doctor_id, title, diagnosis, description, scope,
            procedure_id, procedure_name, planned_price_minor,
            status, started_at, completed_at, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          input.patientId,
          doctorId,
          derivedTitle,
          cleanText(input.diagnosis),
          cleanText(input.description),
          input.scope,
          input.scope === 'all' ? input.procedureId || null : null,
          input.scope === 'all' ? cleanText(input.procedureName) : '',
          input.scope === 'all' ? Math.max(0, Math.round(input.plannedPriceMinor || 0)) : 0,
          status || 'in_progress',
          input.startedAt,
          status === 'completed' ? timestamp : null,
          actor.id,
          timestamp,
          timestamp
        )
      }

      const currentTeeth = db.prepare(`
        SELECT id, tooth_code, procedure_id, odontogram_effect
        FROM treatment_teeth
        WHERE treatment_id = ?
      `).all(id) as Row[]
      const currentByCode = new Map(currentTeeth.map((tooth) => [tooth.tooth_code, tooth]))
      for (const tooth of input.teeth) {
        const current = currentByCode.get(tooth.toothCode)
        if (current) {
          db.prepare(`
            UPDATE treatment_teeth SET
              procedure_id = ?, procedure_name = ?, odontogram_effect = ?, planned_price_minor = ?,
              notes = ?, updated_at = ?
            WHERE id = ?
          `).run(
            tooth.procedureId || null,
            cleanText(tooth.procedureName),
            current.procedure_id === (tooth.procedureId || null)
              ? current.odontogram_effect || 'none'
              : odontogramEffectFor(tooth.procedureId),
            Math.max(0, Math.round(tooth.plannedPriceMinor)),
            cleanText(tooth.notes),
            timestamp,
            current.id
          )
          currentByCode.delete(tooth.toothCode)
        } else {
          db.prepare(`
            INSERT INTO treatment_teeth (
              id, treatment_id, tooth_code, procedure_id, procedure_name, odontogram_effect,
              planned_price_minor, status, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            randomUUID(),
            id,
            tooth.toothCode,
            tooth.procedureId || null,
            cleanText(tooth.procedureName),
            odontogramEffectFor(tooth.procedureId),
            Math.max(0, Math.round(tooth.plannedPriceMinor)),
            status === 'completed' ? 'completed' : status === 'in_progress' ? 'in_progress' : 'planned',
            cleanText(tooth.notes),
            timestamp,
            timestamp
          )
        }
      }

      for (const removed of currentByCode.values()) {
        const used = db.prepare(`
          SELECT 1 AS used FROM visit_teeth WHERE treatment_tooth_id = ?
          UNION ALL
          SELECT 1 AS used FROM charges WHERE treatment_tooth_id = ?
          LIMIT 1
        `).get(removed.id, removed.id)
        if (used && input.scope === 'selected') {
          throw new Error(`La dent ${removed.tooth_code} possède déjà un historique et ne peut pas être retirée.`)
        }
        if (!used) db.prepare('DELETE FROM treatment_teeth WHERE id = ?').run(removed.id)
      }

      if (status === 'completed') {
        db.prepare(`
          UPDATE treatment_teeth SET status = 'completed', updated_at = ?
          WHERE treatment_id = ?
        `).run(timestamp, id)
      }

      if (!existing) {
        if (input.scope === 'all') {
          const amount = Math.max(0, Math.round(input.plannedPriceMinor || 0))
          if (amount > 0) {
            db.prepare(`
              INSERT INTO charges (
                id, patient_id, visit_id, treatment_id, treatment_tooth_id,
                tooth_code, description, amount_minor, created_by, created_at
              ) VALUES (?, ?, NULL, ?, NULL, NULL, ?, ?, ?, ?)
            `).run(
              randomUUID(),
              input.patientId,
              id,
              cleanText(input.procedureName) || derivedTitle,
              amount,
              actor.id,
              timestamp
            )
          }
        } else {
          const tooth = db.prepare(`
            SELECT id, tooth_code, procedure_name, planned_price_minor
            FROM treatment_teeth WHERE treatment_id = ? LIMIT 1
          `).get(id) as Row | undefined
          if (tooth && Number(tooth.planned_price_minor) > 0) {
            db.prepare(`
              INSERT INTO charges (
                id, patient_id, visit_id, treatment_id, treatment_tooth_id,
                tooth_code, description, amount_minor, created_by, created_at
              ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              randomUUID(),
              input.patientId,
              id,
              tooth.id,
              tooth.tooth_code,
              `${tooth.procedure_name} · Dent ${tooth.tooth_code}`,
              Number(tooth.planned_price_minor),
              actor.id,
              timestamp
            )
          }
        }
      } else if (!hasClinicalOrPaymentHistory) {
        const tooth = input.scope === 'selected'
          ? db.prepare(`
              SELECT id, tooth_code, procedure_name, planned_price_minor
              FROM treatment_teeth WHERE treatment_id = ? LIMIT 1
            `).get(id) as Row | undefined
          : null
        const desiredAmount = input.scope === 'all'
          ? Math.max(0, Math.round(input.plannedPriceMinor || 0))
          : Number(tooth?.planned_price_minor || 0)
        const desiredDescription = input.scope === 'all'
          ? cleanText(input.procedureName) || derivedTitle
          : `${tooth?.procedure_name || derivedTitle} · Dent ${tooth?.tooth_code || ''}`
        const activeCharges = db.prepare(`
          SELECT id FROM charges
          WHERE treatment_id = ? AND voided_at IS NULL
          ORDER BY created_at, id
        `).all(id) as Row[]

        if (desiredAmount <= 0) {
          db.prepare(`
            UPDATE charges SET
              voided_at = ?, voided_by = ?, void_reason = 'Facture remplacée lors de la modification du traitement'
            WHERE treatment_id = ? AND voided_at IS NULL
          `).run(timestamp, actor.id, id)
        } else if (activeCharges.length === 1) {
          db.prepare(`
            UPDATE charges SET
              treatment_tooth_id = ?, tooth_code = ?, description = ?, amount_minor = ?
            WHERE id = ?
          `).run(
            tooth?.id || null,
            tooth?.tooth_code || null,
            desiredDescription,
            desiredAmount,
            activeCharges[0].id
          )
        } else {
          db.prepare(`
            UPDATE charges SET
              voided_at = ?, voided_by = ?, void_reason = 'Facture remplacée lors de la modification du traitement'
            WHERE treatment_id = ? AND voided_at IS NULL
          `).run(timestamp, actor.id, id)
          db.prepare(`
            INSERT INTO charges (
              id, patient_id, visit_id, treatment_id, treatment_tooth_id,
              tooth_code, description, amount_minor, created_by, created_at
            ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            randomUUID(),
            input.patientId,
            id,
            tooth?.id || null,
            tooth?.tooth_code || null,
            desiredDescription,
            desiredAmount,
            actor.id,
            timestamp
          )
        }
      }

      if (input.nextAppointment) {
        nextAppointmentId = this.saveAppointment({
          doctorId,
          patientId: input.patientId,
          startAt: input.nextAppointment.startAt,
          durationMinutes: input.nextAppointment.durationMinutes,
          reason: input.nextAppointment.reason,
          notes: input.nextAppointment.notes || `Planifié depuis le traitement : ${derivedTitle}`
        }, actor)
      }

      this.audit(actor.id, existing ? 'treatment.update' : 'treatment.create', 'treatment', id, {
        patientId: input.patientId,
        doctorId,
        scope: input.scope,
        procedureName: input.scope === 'all' ? cleanText(input.procedureName) : null,
        teethCount: input.teeth.length,
        status: status || null,
        nextAppointmentId
      })
    })()
    return id
  }

  deleteTreatment(id: string, actor: SessionUser): void {
    const db = this.requireDb()
    const treatment = db.prepare(`
      SELECT id, patient_id, doctor_id, title
      FROM treatments
      WHERE id = ? AND deleted_at IS NULL
    `).get(id) as Row | undefined
    if (!treatment) throw new Error('Traitement introuvable.')
    if (actor.role === 'doctor' && treatment.doctor_id !== actor.id) {
      throw new Error('Vous ne pouvez supprimer que vos propres traitements.')
    }

    const timestamp = nowIso()
    db.transaction(() => {
      db.prepare(`
        UPDATE treatments SET
          deleted_at = ?, deleted_by = ?, status = 'cancelled', updated_at = ?
        WHERE id = ? AND deleted_at IS NULL
      `).run(timestamp, actor.id, timestamp, id)
      this.audit(actor.id, 'treatment.delete', 'treatment', id, {
        patientId: treatment.patient_id,
        doctorId: treatment.doctor_id,
        title: treatment.title,
        clinicalAndFinancialHistoryPreserved: true
      })
    })()
  }

  addTreatmentProgress(input: TreatmentProgressInput, actor: SessionUser): string {
    const db = this.requireDb()
    const treatment = db.prepare(`
      SELECT * FROM treatments WHERE id = ? AND deleted_at IS NULL
    `).get(input.treatmentId) as Row | undefined
    if (!treatment) throw new Error('Traitement introuvable.')
    if (actor.role === 'doctor' && treatment.doctor_id !== actor.id) {
      throw new Error('Vous ne pouvez avancer que vos propres traitements.')
    }
    if (['completed', 'cancelled'].includes(treatment.status)) {
      throw new Error('Ce traitement est clôturé. Modifiez son statut avant d’ajouter un avancement.')
    }
    if (input.appointmentId) {
      const appointment = db.prepare(`
        SELECT patient_id, doctor_id FROM appointments WHERE id = ?
      `).get(input.appointmentId) as Row | undefined
      if (
        !appointment
        || appointment.patient_id !== treatment.patient_id
        || appointment.doctor_id !== treatment.doctor_id
      ) {
        throw new Error('Le rendez-vous sélectionné ne correspond pas au patient et au docteur du traitement.')
      }
    }

    const progressId = randomUUID()
    const timestamp = nowIso()
    let nextAppointmentId: string | null = null

    db.transaction(() => {
      if (input.nextAppointment) {
        nextAppointmentId = this.saveAppointment({
          doctorId: treatment.doctor_id,
          patientId: treatment.patient_id,
          startAt: input.nextAppointment.startAt,
          durationMinutes: input.nextAppointment.durationMinutes,
          reason: input.nextAppointment.reason,
          notes: input.nextAppointment.notes || `Suivi du traitement : ${treatment.title}`
        }, actor)
      }

      db.prepare(`
        INSERT INTO visits (
          id, doctor_id, patient_id, appointment_id, visit_date,
          symptoms, diagnosis, clinical_notes, follow_up_date,
          follow_up_appointment_id, treatment_id, treatment_status_after,
          status, created_by, updated_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?)
      `).run(
        progressId,
        treatment.doctor_id,
        treatment.patient_id,
        input.appointmentId || null,
        input.progressDate,
        treatment.diagnosis,
        cleanText(input.generalNotes),
        input.nextAppointment?.startAt.slice(0, 10) || null,
        nextAppointmentId,
        treatment.id,
        input.statusAfter,
        actor.id,
        actor.id,
        timestamp,
        timestamp
      )

      const treatmentTeeth = db.prepare(`
        SELECT * FROM treatment_teeth WHERE treatment_id = ?
      `).all(treatment.id) as Row[]
      const teethById = new Map(treatmentTeeth.map((tooth) => [tooth.id, tooth]))
      const teethByCode = new Map(treatmentTeeth.map((tooth) => [tooth.tooth_code, tooth]))
      const updates = new Map(input.teeth.map((tooth) => [tooth.toothCode, tooth]))

      for (const update of input.teeth) {
        const tooth = update.treatmentToothId
          ? teethById.get(update.treatmentToothId)
          : teethByCode.get(update.toothCode)
        if (!tooth || tooth.treatment_id !== treatment.id) {
          throw new Error(`La dent ${update.toothCode} ne fait pas partie de ce traitement.`)
        }
        db.prepare(`
          UPDATE treatment_teeth SET status = ?, updated_at = ? WHERE id = ?
        `).run(update.statusAfter, timestamp, tooth.id)
        db.prepare(`
          INSERT INTO visit_teeth (
            id, visit_id, tooth_code, treatment_tooth_id,
            condition, treatment, status_after, notes
          ) VALUES (?, ?, ?, ?, '', ?, ?, ?)
        `).run(
          randomUUID(),
          progressId,
          tooth.tooth_code,
          tooth.id,
          tooth.procedure_name,
          update.statusAfter,
          cleanText(update.notes)
        )
      }

      const allTeethCompleted = treatment.scope === 'selected'
        && treatmentTeeth.length > 0
        && treatmentTeeth.every((tooth) => {
          const update = updates.get(tooth.tooth_code)
          return update ? update.statusAfter === 'completed' : tooth.status === 'completed'
        })
      const effectiveStatus = input.statusAfter === 'completed' || allTeethCompleted
        ? 'completed'
        : input.statusAfter

      db.prepare(`
        UPDATE visits SET treatment_status_after = ?, updated_at = ? WHERE id = ?
      `).run(effectiveStatus, timestamp, progressId)

      if (effectiveStatus === 'completed') {
        db.prepare(`
          UPDATE treatment_teeth SET status = 'completed', updated_at = ?
          WHERE treatment_id = ?
        `).run(timestamp, treatment.id)
      }

      if (treatment.scope === 'all') {
        const existingCharges = db.prepare(`
          SELECT COALESCE(SUM(amount_minor), 0) AS total FROM charges
          WHERE treatment_id = ? AND voided_at IS NULL
        `).get(treatment.id) as Row
        const amountToCharge = Math.max(
          0,
          Number(treatment.planned_price_minor) - Number(existingCharges.total || 0)
        )
        if (
          effectiveStatus === 'completed'
          && amountToCharge > 0
        ) {
          db.prepare(`
            INSERT INTO charges (
              id, patient_id, visit_id, treatment_id, treatment_tooth_id,
              tooth_code, description, amount_minor, created_by, created_at
            ) VALUES (?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?)
          `).run(
            randomUUID(),
            treatment.patient_id,
            progressId,
            treatment.id,
            treatment.procedure_name || treatment.title,
            amountToCharge,
            actor.id,
            timestamp
          )
        }
      } else {
        const teethToCharge = effectiveStatus === 'completed'
          ? treatmentTeeth
          : treatmentTeeth.filter((tooth) => updates.get(tooth.tooth_code)?.statusAfter === 'completed')
        for (const tooth of teethToCharge) {
          if (Number(tooth.planned_price_minor) <= 0) continue
          const charged = db.prepare(`
            SELECT id FROM charges
            WHERE treatment_tooth_id = ? AND voided_at IS NULL LIMIT 1
          `).get(tooth.id)
          if (!charged) {
            db.prepare(`
              INSERT INTO charges (
                id, patient_id, visit_id, treatment_id, treatment_tooth_id,
                tooth_code, description, amount_minor, created_by, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              randomUUID(),
              treatment.patient_id,
              progressId,
              treatment.id,
              tooth.id,
              tooth.tooth_code,
              `${tooth.procedure_name} · Dent ${tooth.tooth_code}`,
              tooth.planned_price_minor,
              actor.id,
              timestamp
            )
          }
        }
      }

      db.prepare(`
        UPDATE treatments SET
          status = ?, completed_at = ?, updated_at = ?
        WHERE id = ?
      `).run(
        effectiveStatus,
        effectiveStatus === 'completed' ? timestamp : null,
        timestamp,
        treatment.id
      )

      if (input.appointmentId) {
        const appointment = db.prepare('SELECT status FROM appointments WHERE id = ?')
          .get(input.appointmentId) as Row | undefined
        if (appointment && appointment.status !== 'completed') {
          db.prepare(`
            UPDATE appointments SET status = 'completed', updated_by = ?, updated_at = ?
            WHERE id = ?
          `).run(actor.id, timestamp, input.appointmentId)
          db.prepare(`
            INSERT INTO appointment_status_history (
              id, appointment_id, from_status, to_status, reason, changed_by, changed_at
            ) VALUES (?, ?, ?, 'completed', 'Avancement du traitement enregistré', ?, ?)
          `).run(randomUUID(), input.appointmentId, appointment.status, actor.id, timestamp)
          this.audit(actor.id, 'appointment.status', 'appointment', input.appointmentId, {
            from: appointment.status,
            to: 'completed',
            reason: 'Avancement du traitement enregistré'
          })
        }
      }

      this.audit(actor.id, 'treatment.progress', 'treatment', treatment.id, {
        progressId,
        doctorId: treatment.doctor_id,
        statusAfter: effectiveStatus,
        teethCount: input.teeth.length,
        nextAppointmentId
      })
      if (effectiveStatus === 'completed') {
        this.audit(actor.id, 'treatment.complete', 'treatment', treatment.id, { progressId })
      }
    })()

    return progressId
  }

  saveVisit(input: VisitInput, actor: SessionUser): string {
    const db = this.requireDb()
    const id = input.id || randomUUID()
    const timestamp = nowIso()

    db.transaction(() => {
      const exists = input.id
        ? db.prepare('SELECT id, doctor_id, follow_up_appointment_id FROM visits WHERE id = ?')
          .get(input.id) as Row | undefined
        : null
      if (exists && actor.role === 'doctor' && exists.doctor_id !== actor.id) {
        throw new Error('Vous ne pouvez modifier que vos propres visites.')
      }
      const doctorId = exists?.doctor_id || actor.id
      let followUpAppointmentId = exists?.follow_up_appointment_id || null

      if (input.followUpAppointment) {
        followUpAppointmentId = this.saveAppointment({
          id: followUpAppointmentId || undefined,
          doctorId,
          patientId: input.patientId,
          startAt: input.followUpAppointment.startAt,
          durationMinutes: input.followUpAppointment.durationMinutes,
          reason: input.followUpAppointment.reason,
          notes: input.followUpAppointment.notes || ''
        }, actor)
      }

      if (exists) {
        db.prepare(`
          UPDATE visits SET
            doctor_id = ?, appointment_id = ?, visit_date = ?, symptoms = ?, diagnosis = ?,
            clinical_notes = ?, follow_up_date = ?, follow_up_appointment_id = ?, status = ?,
            updated_by = ?, updated_at = ?
          WHERE id = ?
        `).run(
          doctorId,
          input.appointmentId || null,
          input.visitDate,
          cleanText(input.symptoms),
          cleanText(input.diagnosis),
          cleanText(input.clinicalNotes),
          nullableText(input.followUpDate),
          followUpAppointmentId,
          input.status,
          actor.id,
          timestamp,
          id
        )
        db.prepare('DELETE FROM visit_teeth WHERE visit_id = ?').run(id)
        db.prepare('DELETE FROM visit_procedures WHERE visit_id = ?').run(id)
        db.prepare(`
          UPDATE charges SET
            voided_at = ?, voided_by = ?, void_reason = 'Recalcul de la visite'
          WHERE visit_id = ? AND voided_at IS NULL
        `).run(timestamp, actor.id, id)
      } else {
        db.prepare(`
          INSERT INTO visits (
            id, doctor_id, patient_id, appointment_id, visit_date, symptoms, diagnosis,
            clinical_notes, follow_up_date, follow_up_appointment_id,
            status, created_by, updated_by,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          doctorId,
          input.patientId,
          input.appointmentId || null,
          input.visitDate,
          cleanText(input.symptoms),
          cleanText(input.diagnosis),
          cleanText(input.clinicalNotes),
          nullableText(input.followUpDate),
          followUpAppointmentId,
          input.status,
          actor.id,
          actor.id,
          timestamp,
          timestamp
        )
      }

      const toothInsert = db.prepare(`
        INSERT INTO visit_teeth (
          id, visit_id, tooth_code, condition, treatment, notes
        ) VALUES (?, ?, ?, ?, ?, ?)
      `)
      for (const tooth of input.teeth) {
        toothInsert.run(
          randomUUID(),
          id,
          cleanText(tooth.toothCode),
          cleanText(tooth.condition),
          cleanText(tooth.treatment),
          cleanText(tooth.notes)
        )
      }

      const procedureInsert = db.prepare(`
        INSERT INTO visit_procedures (
          id, visit_id, procedure_id, description, quantity, unit_price_minor
        ) VALUES (?, ?, ?, ?, ?, ?)
      `)
      const chargeInsert = db.prepare(`
        INSERT INTO charges (
          id, patient_id, visit_id, description, amount_minor,
          created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      for (const procedure of input.procedures) {
        const procedureId = randomUUID()
        const quantity = Math.max(1, Number(procedure.quantity) || 1)
        const unitPrice = Math.max(0, Math.round(procedure.unitPriceMinor))
        procedureInsert.run(
          procedureId,
          id,
          procedure.procedureId || null,
          cleanText(procedure.description),
          quantity,
          unitPrice
        )
        if (input.status === 'completed' && unitPrice > 0) {
          chargeInsert.run(
            randomUUID(),
            input.patientId,
            id,
            `${cleanText(procedure.description)} × ${quantity}`,
            unitPrice * quantity,
            actor.id,
            timestamp
          )
        }
      }

      if (input.status === 'completed' && input.appointmentId) {
        const current = db.prepare('SELECT status FROM appointments WHERE id = ?')
          .get(input.appointmentId) as Row | undefined
        if (current && current.status !== 'completed') {
          db.prepare(`
            UPDATE appointments
            SET status = 'completed', updated_by = ?, updated_at = ?
            WHERE id = ?
          `).run(actor.id, timestamp, input.appointmentId)
          db.prepare(`
            INSERT INTO appointment_status_history (
              id, appointment_id, from_status, to_status, reason, changed_by, changed_at
            ) VALUES (?, ?, ?, 'completed', 'Visite enregistrée', ?, ?)
          `).run(randomUUID(), input.appointmentId, current.status, actor.id, timestamp)
        }
      }

      this.audit(actor.id, exists ? 'visit.update' : 'visit.create', 'visit', id, {
        patientId: input.patientId,
        doctorId,
        status: input.status,
        teethCount: input.teeth.length,
        proceduresCount: input.procedures.length,
        followUpAppointmentId
      })
    })()

    return id
  }

  recordPayment(
    patientId: string,
    requestedDoctorId: string | undefined,
    amountMinor: number,
    paidAt: string,
    note: string,
    allocations: Array<{ treatmentId: string; toothCode?: string | null; amountMinor: number }>,
    actor: SessionUser
  ): { id: string; receiptNumber: string } {
    const db = this.requireDb()
    const doctorId = this.resolveDoctor(actor, requestedDoctorId)
    const amount = Math.round(amountMinor)
    if (allocations.some((allocation) => Boolean(allocation.toothCode))) {
      throw new Error('Les paiements doivent être affectés au traitement, pas à une dent.')
    }
    if (amount <= 0) throw new Error('Le montant doit être supérieur à zéro.')
    const doctorFinancials = db.prepare(`
      SELECT
        COALESCE((
          SELECT SUM(c.amount_minor)
          FROM charges c
          LEFT JOIN treatments t ON t.id = c.treatment_id
          LEFT JOIN visits v ON v.id = c.visit_id
          WHERE c.patient_id = ? AND c.voided_at IS NULL
            AND COALESCE(t.doctor_id, v.doctor_id) = ?
        ), 0) AS charged,
        COALESCE((
          SELECT SUM(p.amount_minor)
          FROM payments p
          WHERE p.patient_id = ? AND p.doctor_id = ? AND p.voided_at IS NULL
        ), 0) AS paid
    `).get(patientId, doctorId, patientId, doctorId) as Row
    const doctorBalance = Math.max(
      0,
      Number(doctorFinancials.charged) - Number(doctorFinancials.paid)
    )
    if (amount > doctorBalance) {
      throw new Error('Le paiement ne peut pas dépasser le montant facturé restant pour ce docteur.')
    }
    if (allocations.length) {
      const allocationTotal = allocations.reduce(
        (sum, allocation) => sum + Math.round(allocation.amountMinor),
        0
      )
      if (allocationTotal !== amount) {
        throw new Error('Le total réparti doit correspondre au montant reçu.')
      }
      const uniqueTargets = new Set(
        allocations.map((allocation) => `${allocation.treatmentId}:${allocation.toothCode || 'treatment'}`)
      )
      if (uniqueTargets.size !== allocations.length) {
        throw new Error('Une même cible ne peut recevoir qu’une seule allocation par paiement.')
      }
      const allocatedByTreatment = new Map<string, number>()
      for (const allocation of allocations) {
        allocatedByTreatment.set(
          allocation.treatmentId,
          (allocatedByTreatment.get(allocation.treatmentId) || 0) + Math.round(allocation.amountMinor)
        )
        const target = allocation.toothCode
          ? db.prepare(`
              SELECT
                tt.id,
                COALESCE((
                  SELECT SUM(c.amount_minor) FROM charges c
                  WHERE c.treatment_tooth_id = tt.id AND c.voided_at IS NULL
                ), 0) AS charged,
                COALESCE((
                  SELECT SUM(pa.amount_minor)
                  FROM payment_allocations pa
                  JOIN payments p ON p.id = pa.payment_id
                  WHERE pa.treatment_id = tt.treatment_id
                    AND pa.tooth_code = tt.tooth_code
                    AND p.voided_at IS NULL
                ), 0) AS paid
              FROM treatment_teeth tt
              JOIN treatments t ON t.id = tt.treatment_id
              WHERE tt.treatment_id = ? AND tt.tooth_code = ?
                AND t.patient_id = ? AND t.doctor_id = ? AND t.deleted_at IS NULL
            `).get(allocation.treatmentId, allocation.toothCode, patientId, doctorId) as Row | undefined
          : db.prepare(`
              SELECT id FROM treatments
              WHERE id = ? AND patient_id = ? AND doctor_id = ? AND deleted_at IS NULL
            `).get(allocation.treatmentId, patientId, doctorId) as Row | undefined
        if (!target) {
          throw new Error(allocation.toothCode
            ? `La dent ${allocation.toothCode} ne correspond pas au traitement sélectionné.`
            : 'Le traitement sélectionné ne correspond pas au patient et au docteur.')
        }
        if (
          allocation.toothCode
          && Math.round(allocation.amountMinor) > Number(target.charged) - Number(target.paid)
        ) {
          throw new Error(`Le paiement de la dent ${allocation.toothCode} dépasse son reste facturé.`)
        }
      }
      for (const [treatmentId, allocatedAmount] of allocatedByTreatment) {
        const financials = db.prepare(`
          SELECT
            COALESCE((
              SELECT SUM(c.amount_minor) FROM charges c
              WHERE c.treatment_id = t.id AND c.voided_at IS NULL
            ), 0) AS charged,
            COALESCE((
              SELECT SUM(pa.amount_minor)
              FROM payment_allocations pa
              JOIN payments p ON p.id = pa.payment_id
              WHERE pa.treatment_id = t.id AND p.voided_at IS NULL
            ), 0) AS paid
          FROM treatments t
          WHERE t.id = ? AND t.patient_id = ? AND t.doctor_id = ? AND t.deleted_at IS NULL
        `).get(treatmentId, patientId, doctorId) as Row | undefined
        if (!financials || allocatedAmount > Number(financials.charged) - Number(financials.paid)) {
          throw new Error('Le paiement dépasse le reste facturé du traitement sélectionné.')
        }
      }
    }

    const year = new Date(paidAt).getFullYear() || new Date().getFullYear()
    const count = db.prepare(`
      SELECT count(*) AS count FROM payments
      WHERE receipt_number LIKE ?
    `).get(`REC-${year}-%`) as Row
    const receiptNumber = `REC-${year}-${String(Number(count.count) + 1).padStart(5, '0')}`
    const id = randomUUID()

    db.transaction(() => {
      db.prepare(`
        INSERT INTO payments (
          id, doctor_id, patient_id, amount_minor, paid_at, note, receipt_number,
          created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        doctorId,
        patientId,
        amount,
        paidAt,
        cleanText(note),
        receiptNumber,
        actor.id,
        nowIso()
      )
      const insertAllocation = db.prepare(`
        INSERT INTO payment_allocations (
          id, payment_id, treatment_id, tooth_code, amount_minor
        ) VALUES (?, ?, ?, ?, ?)
      `)
      for (const allocation of allocations) {
        insertAllocation.run(
          randomUUID(),
          id,
          allocation.treatmentId,
          allocation.toothCode || null,
          Math.round(allocation.amountMinor)
        )
      }
      this.audit(actor.id, 'payment.create', 'payment', id, {
        patientId,
        doctorId,
        amountMinor: amount,
        receiptNumber,
        allocatedTargets: allocations.map((allocation) => allocation.toothCode || 'treatment')
      })
    })()
    return { id, receiptNumber }
  }

  getPaymentHistory(actor: SessionUser, requestedDoctorId?: string | null): PaymentsOverview {
    const db = this.requireDb()
    const doctorId = actor.role === 'doctor' ? actor.id : requestedDoctorId || null
    if (doctorId) {
      const doctor = db.prepare(`
        SELECT id FROM users
        WHERE id = ? AND role IN ('chief_doctor', 'doctor')
      `).get(doctorId)
      if (!doctor) throw new Error('Docteur introuvable.')
    }

    const estimated = db.prepare(`
      SELECT COALESCE(SUM(
        CASE
          WHEN t.scope = 'all' THEN t.planned_price_minor
          ELSE COALESCE((
            SELECT SUM(tt.planned_price_minor)
            FROM treatment_teeth tt
            WHERE tt.treatment_id = t.id
          ), 0)
        END
      ), 0) AS total
      FROM treatments t
      WHERE t.status <> 'cancelled' AND t.deleted_at IS NULL
        AND (? IS NULL OR t.doctor_id = ?)
    `).get(doctorId, doctorId) as Row
    const charged = db.prepare(`
      SELECT COALESCE(SUM(c.amount_minor), 0) AS total
      FROM charges c
      LEFT JOIN treatments t ON t.id = c.treatment_id
      LEFT JOIN visits v ON v.id = c.visit_id
      WHERE c.voided_at IS NULL
        AND (? IS NULL OR COALESCE(t.doctor_id, v.doctor_id) = ?)
    `).get(doctorId, doctorId) as Row
    const paid = db.prepare(`
      SELECT COALESCE(SUM(p.amount_minor), 0) AS total
      FROM payments p
      WHERE p.voided_at IS NULL AND (? IS NULL OR p.doctor_id = ?)
    `).get(doctorId, doctorId) as Row
    const rows = db.prepare(`
      SELECT
        p.*,
        patient.first_name || ' ' || patient.last_name AS patient_name,
        patient.patient_number,
        creator.display_name AS created_by_name,
        doctor.display_name AS doctor_name
      FROM payments p
      JOIN patients patient ON patient.id = p.patient_id
      LEFT JOIN users creator ON creator.id = p.created_by
      JOIN users doctor ON doctor.id = p.doctor_id
      WHERE (? IS NULL OR p.doctor_id = ?)
      ORDER BY p.paid_at DESC, p.created_at DESC
    `).all(doctorId, doctorId) as Row[]
    const allocationStatement = db.prepare(`
      SELECT
        pa.*,
        t.title AS treatment_title,
        COALESCE(pa.tooth_code, (
          SELECT tt.tooth_code
          FROM treatment_teeth tt
          WHERE tt.treatment_id = t.id
          ORDER BY tt.id LIMIT 1
        )) AS display_tooth_code,
        CASE WHEN t.id IS NULL THEN NULL ELSE COALESCE((
          SELECT SUM(c.amount_minor)
          FROM charges c
          WHERE c.treatment_id = t.id AND c.voided_at IS NULL
        ), 0) END AS treatment_price_minor,
        CASE WHEN t.id IS NULL THEN NULL ELSE COALESCE((
          SELECT SUM(other.amount_minor)
          FROM payment_allocations other
          JOIN payments paid ON paid.id = other.payment_id
          WHERE other.treatment_id = t.id AND paid.voided_at IS NULL
        ), 0) END AS treatment_paid_total_minor,
        CASE WHEN t.id IS NULL THEN NULL ELSE MAX(0,
          COALESCE((
            SELECT SUM(c.amount_minor)
            FROM charges c
            WHERE c.treatment_id = t.id AND c.voided_at IS NULL
          ), 0) - COALESCE((
            SELECT SUM(other.amount_minor)
            FROM payment_allocations other
            JOIN payments paid ON paid.id = other.payment_id
            WHERE other.treatment_id = t.id AND paid.voided_at IS NULL
          ), 0)
        ) END AS treatment_balance_minor
      FROM payment_allocations pa
      LEFT JOIN treatments t ON t.id = pa.treatment_id
      WHERE pa.payment_id = ?
      ORDER BY pa.id
    `)

    const paidTotalMinor = Number(paid.total || 0)
    const chargedTotalMinor = Number(charged.total || 0)
    return {
      estimatedTotalMinor: Number(estimated.total || 0),
      paidTotalMinor,
      remainingTotalMinor: Math.max(0, chargedTotalMinor - paidTotalMinor),
      payments: rows.map((row) => ({
        id: row.id,
        patientId: row.patient_id,
        patientName: row.patient_name,
        patientNumber: row.patient_number,
        doctorId: row.doctor_id,
        doctorName: row.doctor_name,
        amountMinor: Number(row.amount_minor),
        paidAt: row.paid_at,
        note: row.note,
        receiptNumber: row.receipt_number,
        voidedAt: row.voided_at,
        voidReason: row.void_reason,
        createdByName: row.created_by_name || '—',
        allocations: (allocationStatement.all(row.id) as Row[]).map((allocation) => ({
          id: allocation.id,
          treatmentId: allocation.treatment_id || null,
          treatmentTitle: allocation.treatment_title || null,
          toothCode: allocation.display_tooth_code || null,
          amountMinor: Number(allocation.amount_minor),
          treatmentPriceMinor: allocation.treatment_price_minor === null
            ? null
            : Number(allocation.treatment_price_minor),
          treatmentPaidTotalMinor: allocation.treatment_paid_total_minor === null
            ? null
            : Number(allocation.treatment_paid_total_minor),
          treatmentBalanceMinor: allocation.treatment_balance_minor === null
            ? null
            : Number(allocation.treatment_balance_minor)
        }))
      }))
    }
  }

  getPaymentStats(
    actor: SessionUser,
    requestedDoctorId?: string | null,
    requestedDate?: string | null
  ): PaymentStatsOverview {
    if (actor.role !== 'chief_doctor' && actor.role !== 'doctor') {
      throw new Error('Les statistiques financières sont réservées aux docteurs.')
    }
    const db = this.requireDb()
    const doctorId = actor.role === 'doctor' ? actor.id : (requestedDoctorId || null)

    const baseDate = requestedDate ? new Date(`${requestedDate.slice(0, 10)}T12:00:00`) : new Date()
    const formatDateKey = (d: Date) => {
      const year = d.getFullYear()
      const month = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      return `${year}-${month}-${day}`
    }
    const getSunday = (d: Date) => {
      const date = new Date(d)
      const day = date.getDay()
      const diff = date.getDate() - day
      return new Date(date.setDate(diff))
    }
    const addDaysToDate = (d: Date, days: number) => {
      const date = new Date(d)
      date.setDate(date.getDate() + days)
      return date
    }

    const selectedDayStr = formatDateKey(baseDate)
    const sunday = getSunday(baseDate)
    const saturday = addDaysToDate(sunday, 6)
    const weekStartStr = formatDateKey(sunday)
    const weekEndStr = formatDateKey(saturday)

    const monthPrefix = selectedDayStr.slice(0, 7)
    const monthStartStr = `${monthPrefix}-01`
    const lastDayOfMonth = new Date(baseDate.getFullYear(), baseDate.getMonth() + 1, 0).getDate()
    const monthEndStr = `${monthPrefix}-${String(lastDayOfMonth).padStart(2, '0')}`

    const yearPrefix = selectedDayStr.slice(0, 4)
    const yearStartStr = `${yearPrefix}-01-01`
    const yearEndStr = `${yearPrefix}-12-31`

    const getStatsForRange = (
      period: 'day' | 'week' | 'month' | 'year' | 'all',
      startDate: string,
      endDate: string
    ): PaymentPeriodStats => {
      const isAll = period === 'all'

      const summary = db.prepare(`
        SELECT
          COALESCE(SUM(p.amount_minor), 0) AS total_paid,
          COUNT(p.id) AS count,
          COALESCE(MAX(p.amount_minor), 0) AS max_paid,
          COUNT(DISTINCT p.patient_id) AS distinct_patients
        FROM payments p
        WHERE p.voided_at IS NULL
          AND (? IS NULL OR p.doctor_id = ?)
          ${isAll ? '' : 'AND SUBSTR(p.paid_at, 1, 10) >= ? AND SUBSTR(p.paid_at, 1, 10) <= ?'}
      `).get(
        ...(isAll ? [doctorId, doctorId] : [doctorId, doctorId, startDate, endDate])
      ) as Row

      const totalPaidMinor = Number(summary.total_paid || 0)
      const paymentCount = Number(summary.count || 0)
      const averagePaymentMinor = paymentCount > 0 ? Math.round(totalPaidMinor / paymentCount) : 0
      const maxPaymentMinor = Number(summary.max_paid || 0)
      const distinctPatientCount = Number(summary.distinct_patients || 0)

      const docRows = db.prepare(`
        SELECT
          d.id AS doctor_id,
          d.display_name AS doctor_name,
          COALESCE(SUM(p.amount_minor), 0) AS total_paid,
          COUNT(p.id) AS count
        FROM users d
        LEFT JOIN payments p ON p.doctor_id = d.id
          AND p.voided_at IS NULL
          ${isAll ? '' : 'AND SUBSTR(p.paid_at, 1, 10) >= ? AND SUBSTR(p.paid_at, 1, 10) <= ?'}
        WHERE d.role IN ('chief_doctor', 'doctor') AND d.is_active = 1
          AND (? IS NULL OR d.id = ?)
        GROUP BY d.id, d.display_name
        ORDER BY total_paid DESC
      `).all(
        ...(isAll ? [doctorId, doctorId] : [startDate, endDate, doctorId, doctorId])
      ) as Row[]

      const doctorBreakdown = docRows.map((r) => {
        const docTotal = Number(r.total_paid || 0)
        return {
          doctorId: String(r.doctor_id),
          doctorName: String(r.doctor_name),
          totalPaidMinor: docTotal,
          paymentCount: Number(r.count || 0),
          percentage: totalPaidMinor > 0 ? Math.round((docTotal / totalPaidMinor) * 100) : 0
        }
      })

      const trend: PaymentTrendPoint[] = []
      const dayNames = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']
      const monthNames = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc']

      if (period === 'day') {
        const row = db.prepare(`
          SELECT COALESCE(SUM(amount_minor), 0) AS total, COUNT(id) AS count
          FROM payments
          WHERE voided_at IS NULL AND (? IS NULL OR doctor_id = ?) AND SUBSTR(paid_at, 1, 10) = ?
        `).get(doctorId, doctorId, selectedDayStr) as Row
        trend.push({
          label: `${dayNames[baseDate.getDay()]} ${baseDate.getDate()}`,
          dateKey: selectedDayStr,
          totalPaidMinor: Number(row.total || 0),
          paymentCount: Number(row.count || 0)
        })
      } else if (period === 'week') {
        for (let i = 0; i < 7; i++) {
          const d = addDaysToDate(sunday, i)
          const dStr = formatDateKey(d)
          const row = db.prepare(`
            SELECT COALESCE(SUM(amount_minor), 0) AS total, COUNT(id) AS count
            FROM payments
            WHERE voided_at IS NULL AND (? IS NULL OR doctor_id = ?) AND SUBSTR(paid_at, 1, 10) = ?
          `).get(doctorId, doctorId, dStr) as Row
          trend.push({
            label: `${dayNames[d.getDay()]} ${d.getDate()}`,
            dateKey: dStr,
            totalPaidMinor: Number(row.total || 0),
            paymentCount: Number(row.count || 0)
          })
        }
      } else if (period === 'month') {
        const totalMonthDays = lastDayOfMonth
        const weekSlices = [
          { start: 1, end: Math.min(7, totalMonthDays), label: `01-${String(Math.min(7, totalMonthDays)).padStart(2, '0')}` },
          { start: 8, end: Math.min(14, totalMonthDays), label: `08-${String(Math.min(14, totalMonthDays)).padStart(2, '0')}` },
          { start: 15, end: Math.min(21, totalMonthDays), label: `15-${String(Math.min(21, totalMonthDays)).padStart(2, '0')}` },
          { start: 22, end: Math.min(28, totalMonthDays), label: `22-${String(Math.min(28, totalMonthDays)).padStart(2, '0')}` }
        ]
        if (totalMonthDays > 28) {
          weekSlices.push({ start: 29, end: totalMonthDays, label: `29-${totalMonthDays}` })
        }
        for (let w = 0; w < weekSlices.length; w++) {
          const slice = weekSlices[w]
          const wStart = `${monthPrefix}-${String(slice.start).padStart(2, '0')}`
          const wEnd = `${monthPrefix}-${String(slice.end).padStart(2, '0')}`
          const row = db.prepare(`
            SELECT COALESCE(SUM(amount_minor), 0) AS total, COUNT(id) AS count
            FROM payments
            WHERE voided_at IS NULL AND (? IS NULL OR doctor_id = ?)
              AND SUBSTR(paid_at, 1, 10) >= ? AND SUBSTR(paid_at, 1, 10) <= ?
          `).get(doctorId, doctorId, wStart, wEnd) as Row
          trend.push({
            label: `Sem. ${w + 1} (${slice.label})`,
            dateKey: wStart,
            totalPaidMinor: Number(row.total || 0),
            paymentCount: Number(row.count || 0)
          })
        }
      } else if (period === 'year') {
        const yr = baseDate.getFullYear()
        for (let m = 0; m < 12; m++) {
          const mStr = `${yr}-${String(m + 1).padStart(2, '0')}`
          const row = db.prepare(`
            SELECT COALESCE(SUM(amount_minor), 0) AS total, COUNT(id) AS count
            FROM payments
            WHERE voided_at IS NULL AND (? IS NULL OR doctor_id = ?)
              AND SUBSTR(paid_at, 1, 7) = ?
          `).get(doctorId, doctorId, mStr) as Row
          trend.push({
            label: monthNames[m],
            dateKey: `${mStr}-01`,
            totalPaidMinor: Number(row.total || 0),
            paymentCount: Number(row.count || 0)
          })
        }
      } else {
        const currentYear = new Date().getFullYear()
        for (let y = currentYear - 4; y <= currentYear; y++) {
          const yStr = String(y)
          const row = db.prepare(`
            SELECT COALESCE(SUM(amount_minor), 0) AS total, COUNT(id) AS count
            FROM payments
            WHERE voided_at IS NULL AND (? IS NULL OR doctor_id = ?)
              AND SUBSTR(paid_at, 1, 4) = ?
          `).get(doctorId, doctorId, yStr) as Row
          trend.push({
            label: yStr,
            dateKey: `${yStr}-01-01`,
            totalPaidMinor: Number(row.total || 0),
            paymentCount: Number(row.count || 0)
          })
        }
      }

      return {
        period,
        startDate,
        endDate,
        totalPaidMinor,
        paymentCount,
        averagePaymentMinor,
        maxPaymentMinor,
        distinctPatientCount,
        doctorBreakdown,
        trend
      }
    }

    return {
      day: getStatsForRange('day', selectedDayStr, selectedDayStr),
      week: getStatsForRange('week', weekStartStr, weekEndStr),
      month: getStatsForRange('month', monthStartStr, monthEndStr),
      year: getStatsForRange('year', yearStartStr, yearEndStr),
      all: getStatsForRange('all', yearStartStr, yearEndStr),
      generatedAt: nowIso()
    }
  }

  listProcedures(includeArchived = false): Procedure[] {
    const rows = this.requireDb().prepare(`
      SELECT * FROM procedures
      ${includeArchived ? '' : 'WHERE archived_at IS NULL'}
      ORDER BY name COLLATE NOCASE
    `).all() as Row[]
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      defaultPriceMinor: row.default_price_minor,
      odontogramEffect: row.odontogram_effect || 'none',
      archivedAt: row.archived_at
    }))
  }

  saveProcedure(
    input: {
      id?: string
      name: string
      defaultPriceMinor: number
      odontogramEffect: OdontogramEffect
    },
    actorId: string
  ): string {
    const db = this.requireDb()
    const id = input.id || randomUUID()
    const normalizedName = cleanText(input.name)
    const duplicate = db.prepare(`
      SELECT id FROM procedures
      WHERE name = ? COLLATE NOCASE AND id <> ?
    `).get(normalizedName, id) as Row | undefined
    if (duplicate) throw new Error('Un acte portant ce nom existe déjà.')
    if (input.id) {
      db.prepare(`
        UPDATE procedures SET
          name = ?, default_price_minor = ?, odontogram_effect = ?, updated_at = ?
        WHERE id = ?
      `).run(
        normalizedName,
        Math.max(0, Math.round(input.defaultPriceMinor)),
        input.odontogramEffect,
        nowIso(),
        id
      )
    } else {
      db.prepare(`
        INSERT INTO procedures (
          id, code, name, default_price_minor, odontogram_effect, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        `ACT-${id}`,
        normalizedName,
        Math.max(0, Math.round(input.defaultPriceMinor)),
        input.odontogramEffect,
        nowIso(),
        nowIso()
      )
    }
    this.audit(actorId, input.id ? 'procedure.update' : 'procedure.create', 'procedure', id, {})
    return id
  }

  archiveProcedure(id: string, restore: boolean, actorId: string): void {
    const result = this.requireDb().prepare(`
      UPDATE procedures SET archived_at = ?, updated_at = ? WHERE id = ?
    `).run(restore ? null : nowIso(), nowIso(), id)
    if (!result.changes) throw new Error('Acte introuvable.')
    this.audit(actorId, restore ? 'procedure.restore' : 'procedure.archive', 'procedure', id, {})
  }

  listUsers(): UserAccount[] {
    const rows = this.requireDb().prepare(`
      SELECT id, display_name, phone, role, is_active, last_login_at, created_at
      FROM users ORDER BY role DESC, display_name COLLATE NOCASE
    `).all() as Row[]
    return rows.map((row) => ({
      id: row.id,
      displayName: row.display_name,
      phone: row.phone || '',
      role: row.role,
      isActive: Boolean(row.is_active),
      lastLoginAt: row.last_login_at,
      createdAt: row.created_at
    }))
  }

  listDoctors(): Array<{ id: string; displayName: string; role: Role }> {
    const rows = this.requireDb().prepare(`
      SELECT id, display_name, role
      FROM users
      WHERE is_active = 1 AND role IN ('chief_doctor', 'doctor')
      ORDER BY CASE role WHEN 'chief_doctor' THEN 0 ELSE 1 END, display_name COLLATE NOCASE
    `).all() as Row[]
    return rows.map((row) => ({
      id: row.id,
      displayName: row.display_name,
      role: row.role as Role
    }))
  }

  listPublicUsers(): Array<{ id: string; displayName: string; role: Role }> {
    const rows = this.requireDb().prepare(`
      SELECT id, display_name, role
      FROM users WHERE is_active = 1
      ORDER BY role DESC, display_name COLLATE NOCASE
    `).all() as Row[]
    return rows.map((row) => ({
      id: row.id,
      displayName: row.display_name,
      role: row.role as Role
    }))
  }

  createUser(
    input: { displayName: string; phone?: string; password: string; role: Role },
    actorId: string
  ): string {
    const id = randomUUID()
    const timestamp = nowIso()
    const displayName = cleanText(input.displayName)
    const existing = this.requireDb().prepare(`
      SELECT id FROM users WHERE display_name = ? COLLATE NOCASE
    `).get(displayName) as Row | undefined
    if (existing) throw new Error('Un compte utilise déjà ce nom.')
    this.requireDb().prepare(`
      INSERT INTO users (
        id, username, display_name, phone, role, password_hash,
        is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      id,
      id,
      displayName,
      cleanPhone(input.phone),
      input.role,
      hashPassword(input.password),
      timestamp,
      timestamp
    )
    this.audit(actorId, 'user.create', 'user', id, {
      displayName,
      role: input.role
    })
    return id
  }

  updateOwnProfile(
    id: string,
    input: { displayName: string; phone: string }
  ): SessionUser {
    const displayName = cleanText(input.displayName)
    const phone = cleanPhone(input.phone)
    const existing = this.requireDb().prepare(`
      SELECT id FROM users
      WHERE display_name = ? COLLATE NOCASE AND id <> ?
    `).get(displayName, id) as Row | undefined
    if (existing) throw new Error('Un compte utilise déjà ce nom.')

    const result = this.requireDb().prepare(`
      UPDATE users
      SET display_name = ?, phone = ?, updated_at = ?
      WHERE id = ? AND is_active = 1
    `).run(displayName, phone, nowIso(), id)
    if (!result.changes) throw new Error('Compte introuvable ou désactivé.')
    const row = this.requireDb().prepare(`
      SELECT id, display_name, phone, role FROM users WHERE id = ?
    `).get(id) as Row
    this.audit(id, 'user.profile_update', 'user', id, {
      fields: ['displayName', 'phone']
    })
    return {
      id: row.id,
      displayName: row.display_name,
      phone: row.phone || '',
      role: row.role
    }
  }

  toggleUser(id: string, isActive: boolean, actorId: string): void {
    if (id === actorId && !isActive) throw new Error('Vous ne pouvez pas désactiver votre compte.')
    const result = this.requireDb().prepare(`
      UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?
    `).run(isActive ? 1 : 0, nowIso(), id)
    if (!result.changes) throw new Error('Compte introuvable.')
    this.audit(actorId, isActive ? 'user.enable' : 'user.disable', 'user', id, {})
  }

  changeUserPassword(id: string, newPassword: string, actorId: string): void {
    const result = this.requireDb().prepare(`
      UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?
    `).run(hashPassword(newPassword), nowIso(), id)
    if (!result.changes) throw new Error('Compte introuvable.')
    this.audit(actorId, 'user.password_change', 'user', id, {})
  }

  dashboard(actor: SessionUser): DashboardData {
    const db = this.requireDb()
    const today = localDateIso()
    const tomorrowDate = new Date()
    tomorrowDate.setDate(tomorrowDate.getDate() + 1)
    const appointments = this.listAppointments(
      `${today}T00:00`,
      `${localDateIso(tomorrowDate)}T00:00`,
      actor
    )
    const backup = db.prepare(`
      SELECT status, created_at
      FROM backup_history
      ORDER BY created_at DESC LIMIT 1
    `).get() as Row | undefined
    const settings = this.getSettings()

    const lastAppointmentEndTime = appointments
      .filter((appointment) => !['cancelled', 'missed'].includes(appointment.status))
      .map((appointment) => new Date(
        new Date(appointment.startAt).getTime() + appointment.durationMinutes * 60_000
      ))
      .sort((a, b) => b.getTime() - a.getTime())[0]

    return {
      todayLabel: today,
      appointments,
      counts: {
        today: appointments.length,
        waiting: appointments.filter((a) => a.status === 'scheduled').length,
        confirmed: appointments.filter((a) => a.status === 'confirmed').length,
        completed: appointments.filter((a) => a.status === 'completed').length,
        missed: appointments.filter((a) => a.status === 'missed').length,
        lastAppointmentEndTime: lastAppointmentEndTime
          ? `${String(lastAppointmentEndTime.getHours()).padStart(2, '0')}:${String(lastAppointmentEndTime.getMinutes()).padStart(2, '0')}`
          : null
      },
      backup: {
        configured: settings.backupConfigured,
        lastSuccessAt: backup?.status === 'success' ? backup.created_at : null,
        lastStatus: backup?.status || null
      }
    }
  }

  audit(
    actorUserId: string | null,
    action: string,
    entityType: string,
    entityId: string | null,
    details: Record<string, unknown>
  ): void {
    const tracked = action.startsWith('appointment.')
      || action.startsWith('treatment.')
      || action.startsWith('payment.')
      || ['auth.login', 'auth.logout', 'auth.lock', 'auth.login_failed'].includes(action)
    if (!tracked) return
    this.requireDb().prepare(`
      INSERT INTO audit_events (
        actor_user_id, action, entity_type, entity_id, details_json, occurred_at
      ) VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      actorUserId,
      action,
      entityType,
      entityId,
      JSON.stringify(details),
      nowIso()
    )
  }

  listAudit(query = '', limit = 300): AuditEvent[] {
    const term = `%${query.trim()}%`
    const rows = this.requireDb().prepare(`
      SELECT
        a.*,
        u.display_name AS actor_name,
        u.role AS actor_role
      FROM audit_events a
      LEFT JOIN users u ON u.id = a.actor_user_id
      WHERE (
        a.action LIKE 'appointment.%'
        OR a.action LIKE 'treatment.%'
        OR a.action LIKE 'payment.%'
        OR a.action IN ('auth.login', 'auth.logout', 'auth.lock', 'auth.login_failed')
      ) AND (
        ? = '%%'
        OR a.action LIKE ?
        OR a.entity_type LIKE ?
        OR u.display_name LIKE ?
      )
      ORDER BY a.id DESC
      LIMIT ?
    `).all(term, term, term, term, Math.max(1, Math.min(1000, limit))) as Row[]

    return rows.map((row) => ({
      id: row.id,
      actorName: row.actor_name || 'Système',
      actorRole: row.actor_role || null,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      details: JSON.parse(row.details_json || '{}'),
      occurredAt: row.occurred_at
    }))
  }

  addBackupRecord(
    type: BackupRecord['type'],
    status: BackupRecord['status'],
    filePath: string | null,
    sizeBytes: number | null,
    verifiedAt: string | null,
    actorId: string | null,
    errorMessage: string | null
  ): BackupRecord {
    const record: BackupRecord = {
      id: randomUUID(),
      type,
      status,
      filePath,
      sizeBytes,
      verifiedAt,
      createdAt: nowIso(),
      errorMessage
    }
    this.requireDb().prepare(`
      INSERT INTO backup_history (
        id, type, status, file_path, size_bytes, verified_at,
        created_by, created_at, error_message
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      record.id,
      type,
      status,
      filePath,
      sizeBytes,
      verifiedAt,
      actorId,
      record.createdAt,
      errorMessage
    )
    return record
  }

  listBackups(): BackupRecord[] {
    const rows = this.requireDb().prepare(`
      SELECT * FROM backup_history ORDER BY created_at DESC LIMIT 100
    `).all() as Row[]
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      status: row.status,
      filePath: row.file_path,
      sizeBytes: row.size_bytes,
      verifiedAt: row.verified_at,
      createdAt: row.created_at,
      errorMessage: row.error_message
    }))
  }

  clearMachineBoundBackupSecret(): void {
    this.requireDb().prepare(`
      UPDATE clinic_settings
      SET backup_secret_protected = NULL,
          backup_folder = NULL,
          cloud_backup_folder = NULL,
          updated_at = ?
      WHERE id = 1
    `).run(nowIso())
  }

  resetOperationalDataKeepingPrimaryChief(): {
    chiefId: string
    chiefName: string
    removedUsers: number
  } {
    const db = this.requireDb()
    const chief = db.prepare(`
      SELECT id, display_name
      FROM users
      WHERE role = 'chief_doctor'
      ORDER BY created_at ASC, id ASC
      LIMIT 1
    `).get() as Row | undefined
    if (!chief) throw new Error('Aucun compte chef docteur à conserver.')

    const userCount = db.prepare('SELECT count(*) AS count FROM users').get() as Row
    db.transaction(() => {
      db.exec(`
        DELETE FROM payment_allocations;
        DELETE FROM payments;
        DELETE FROM charges;
        DELETE FROM visit_procedures;
        DELETE FROM visit_teeth;
        DELETE FROM visits;
        DELETE FROM appointment_status_history;
        DELETE FROM treatment_teeth;
        DELETE FROM treatments;
        DELETE FROM appointments;
        DELETE FROM patients;
        DELETE FROM backup_history;
        DELETE FROM audit_events;
      `)
      db.prepare('DELETE FROM users WHERE id <> ?').run(chief.id)
      db.prepare(`
        UPDATE users
        SET is_active = 1, last_login_at = NULL, updated_at = ?
        WHERE id = ?
      `).run(nowIso(), chief.id)
    })()

    return {
      chiefId: chief.id,
      chiefName: chief.display_name,
      removedUsers: Math.max(0, Number(userCount.count) - 1)
    }
  }

  private listPatientCareTeam(patientId: string, actor: SessionUser): PatientDetail['careTeam'] {
    const doctorId = actor.role === 'doctor' ? actor.id : null
    const rows = this.requireDb().prepare(`
      SELECT
        d.id,
        d.display_name,
        d.role,
        COUNT(t.id) AS treatment_count,
        SUM(CASE
          WHEN t.status NOT IN ('completed', 'cancelled') THEN 1
          ELSE 0
        END) AS active_treatment_count,
        MAX(COALESCE(
          (SELECT MAX(v.visit_date) FROM visits v WHERE v.treatment_id = t.id),
          t.started_at,
          substr(t.created_at, 1, 10)
        )) AS last_treatment_at
      FROM treatments t
      JOIN users d ON d.id = t.doctor_id
      WHERE t.patient_id = ? AND t.deleted_at IS NULL
        AND (? IS NULL OR t.doctor_id = ?)
      GROUP BY d.id, d.display_name, d.role
      ORDER BY
        active_treatment_count DESC,
        treatment_count DESC,
        last_treatment_at DESC,
        d.display_name COLLATE NOCASE
    `).all(patientId, doctorId, doctorId) as Row[]
    return rows.map((row) => ({
      id: row.id,
      displayName: row.display_name,
      role: row.role,
      treatmentCount: Number(row.treatment_count),
      activeTreatmentCount: Number(row.active_treatment_count),
      lastTreatmentAt: row.last_treatment_at
    }))
  }

  private listAppointmentsForPatient(patientId: string, actor: SessionUser): Appointment[] {
    const doctorId = actor.role === 'doctor' ? actor.id : null
    const rows = this.requireDb().prepare(`
      SELECT
        a.*,
        p.first_name || ' ' || p.last_name AS patient_name,
        p.patient_number,
        p.phone,
        p.is_incomplete AS patient_incomplete,
        d.display_name AS doctor_name
      FROM appointments a
      JOIN patients p ON p.id = a.patient_id
      JOIN users d ON d.id = a.doctor_id
      WHERE a.patient_id = ? AND (? IS NULL OR a.doctor_id = ?)
      ORDER BY a.start_at DESC LIMIT 100
    `).all(patientId, doctorId, doctorId) as Row[]
    return rows.map(this.mapAppointment)
  }

  private listTreatmentsForPatient(patientId: string, actor: SessionUser): Treatment[] {
    const db = this.requireDb()
    const doctorId = actor.role === 'doctor' ? actor.id : null
    const treatments = db.prepare(`
      SELECT
        t.*,
        d.display_name AS doctor_name,
        (
          SELECT MAX(v.visit_date) FROM visits v WHERE v.treatment_id = t.id
        ) AS last_progress_at
      FROM treatments t
      JOIN users d ON d.id = t.doctor_id
      WHERE t.patient_id = ? AND t.deleted_at IS NULL
        AND (? IS NULL OR t.doctor_id = ?)
      ORDER BY
        t.created_at DESC,
        t.rowid DESC
    `).all(patientId, doctorId, doctorId) as Row[]

    const toothStatement = db.prepare(`
      SELECT
        tt.*,
        COALESCE((
          SELECT SUM(c.amount_minor) FROM charges c
          WHERE c.treatment_tooth_id = tt.id AND c.voided_at IS NULL
        ), 0) AS charged_minor,
        COALESCE((
          SELECT SUM(pa.amount_minor)
          FROM payment_allocations pa
          JOIN payments p ON p.id = pa.payment_id
          WHERE pa.treatment_id = tt.treatment_id
            AND pa.tooth_code = tt.tooth_code
            AND p.voided_at IS NULL
        ), 0) AS paid_minor
      FROM treatment_teeth tt
      WHERE tt.treatment_id = ?
      ORDER BY CAST(tt.tooth_code AS INTEGER)
    `)
    const progressStatement = db.prepare(`
      SELECT v.*, d.display_name AS doctor_name
      FROM visits v
      JOIN users d ON d.id = v.doctor_id
      WHERE v.treatment_id = ?
      ORDER BY v.visit_date DESC, v.created_at DESC
    `)
    const progressTeethStatement = db.prepare(`
      SELECT * FROM visit_teeth WHERE visit_id = ? ORDER BY tooth_code
    `)
    const generalChargeStatement = db.prepare(`
      SELECT COALESCE(SUM(amount_minor), 0) AS total
      FROM charges
      WHERE treatment_id = ? AND treatment_tooth_id IS NULL AND voided_at IS NULL
    `)
    const treatmentPaymentStatement = db.prepare(`
      SELECT COALESCE(SUM(pa.amount_minor), 0) AS total
      FROM payment_allocations pa
      JOIN payments p ON p.id = pa.payment_id
      WHERE pa.treatment_id = ? AND p.voided_at IS NULL
    `)

    return treatments.map((treatment): Treatment => {
      const toothRows = toothStatement.all(treatment.id) as Row[]
      const teeth = toothRows.map((tooth) => ({
        id: tooth.id,
        toothCode: tooth.tooth_code,
        procedureId: tooth.procedure_id || null,
        procedureName: tooth.procedure_name,
        odontogramEffect: tooth.odontogram_effect || 'none',
        plannedPriceMinor: Number(tooth.planned_price_minor),
        status: tooth.status,
        notes: tooth.notes,
        chargedMinor: Number(tooth.charged_minor),
        paidMinor: Number(tooth.paid_minor),
        balanceMinor: Math.max(0, Number(tooth.charged_minor) - Number(tooth.paid_minor))
      }))
      const progressRows = progressStatement.all(treatment.id) as Row[]
      const progress = progressRows.map((entry) => ({
        id: entry.id,
        appointmentId: entry.appointment_id || null,
        progressDate: entry.visit_date,
        generalNotes: entry.clinical_notes,
        statusAfter: entry.treatment_status_after || treatment.status,
        doctorId: entry.doctor_id,
        doctorName: entry.doctor_name,
        teeth: (progressTeethStatement.all(entry.id) as Row[]).map((tooth) => ({
          id: tooth.id,
          treatmentToothId: tooth.treatment_tooth_id || null,
          toothCode: tooth.tooth_code,
          notes: tooth.notes,
          statusAfter: tooth.status_after || 'in_progress'
        })),
        createdAt: entry.created_at
      }))
      const estimatedTotal = treatment.scope === 'all'
        ? Number(treatment.planned_price_minor || 0)
        : teeth.reduce((sum, tooth) => sum + tooth.plannedPriceMinor, 0)
      const toothCharges = teeth.reduce((sum, tooth) => sum + tooth.chargedMinor, 0)
      const generalCharges = generalChargeStatement.get(treatment.id) as Row
      const treatmentPayments = treatmentPaymentStatement.get(treatment.id) as Row
      const chargedMinor = toothCharges + Number(generalCharges.total || 0)
      const paidMinor = Number(treatmentPayments.total || 0)
      return {
        id: treatment.id,
        patientId: treatment.patient_id,
        doctorId: treatment.doctor_id,
        doctorName: treatment.doctor_name,
        title: treatment.title,
        diagnosis: treatment.diagnosis,
        description: treatment.description,
        scope: treatment.scope,
        procedureId: treatment.procedure_id || null,
        procedureName: treatment.procedure_name,
        plannedPriceMinor: Number(treatment.planned_price_minor || 0),
        status: treatment.status,
        startedAt: treatment.started_at,
        completedAt: treatment.completed_at || null,
        lastProgressAt: treatment.last_progress_at || null,
        estimatedTotalMinor: estimatedTotal,
        chargedMinor,
        paidMinor,
        balanceMinor: Math.max(0, chargedMinor - paidMinor),
        teeth,
        progress,
        createdAt: treatment.created_at,
        updatedAt: treatment.updated_at
      }
    })
  }

  private listVisitsForPatient(patientId: string, actor: SessionUser): Visit[] {
    const db = this.requireDb()
    const doctorId = actor.role === 'doctor' ? actor.id : null
    const rows = db.prepare(`
      SELECT v.*, d.display_name AS doctor_name
      FROM visits v
      JOIN users d ON d.id = v.doctor_id
      WHERE v.patient_id = ? AND (? IS NULL OR v.doctor_id = ?)
      ORDER BY v.visit_date DESC, v.created_at DESC
    `).all(patientId, doctorId, doctorId) as Row[]

    const teethStatement = db.prepare(`
      SELECT * FROM visit_teeth WHERE visit_id = ? ORDER BY tooth_code
    `)
    const proceduresStatement = db.prepare(`
      SELECT * FROM visit_procedures WHERE visit_id = ? ORDER BY rowid
    `)
    return rows.map((row) => {
      const teeth = teethStatement.all(row.id) as Row[]
      const procedures = proceduresStatement.all(row.id) as Row[]
      return {
        id: row.id,
        doctorId: row.doctor_id,
        doctorName: row.doctor_name,
        patientId: row.patient_id,
        appointmentId: row.appointment_id,
        visitDate: row.visit_date,
        symptoms: row.symptoms,
        diagnosis: row.diagnosis,
        clinicalNotes: row.clinical_notes,
        followUpDate: row.follow_up_date,
        followUpAppointmentId: row.follow_up_appointment_id || null,
        status: row.status,
        teeth: teeth.map((tooth) => ({
          id: tooth.id,
          toothCode: tooth.tooth_code,
          condition: tooth.condition,
          treatment: tooth.treatment,
          notes: tooth.notes
        })),
        procedures: procedures.map((procedure): VisitProcedure => ({
          id: procedure.id,
          procedureId: procedure.procedure_id,
          description: procedure.description,
          quantity: procedure.quantity,
          unitPriceMinor: procedure.unit_price_minor
        })),
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }
    })
  }

  private listPaymentsForPatient(patientId: string, actor: SessionUser): Payment[] {
    const doctorId = actor.role === 'doctor' ? actor.id : null
    const rows = this.requireDb().prepare(`
      SELECT p.*, creator.display_name AS created_by_name, doctor.display_name AS doctor_name
      FROM payments p
      LEFT JOIN users creator ON creator.id = p.created_by
      JOIN users doctor ON doctor.id = p.doctor_id
      WHERE p.patient_id = ? AND (? IS NULL OR p.doctor_id = ?)
      ORDER BY p.paid_at DESC, p.created_at DESC
    `).all(patientId, doctorId, doctorId) as Row[]
    const allocationStatement = this.requireDb().prepare(`
      SELECT
        pa.*,
        t.title AS treatment_title,
        COALESCE(pa.tooth_code, (
          SELECT tt.tooth_code
          FROM treatment_teeth tt
          WHERE tt.treatment_id = t.id
          ORDER BY tt.id LIMIT 1
        )) AS display_tooth_code
      FROM payment_allocations pa
      LEFT JOIN treatments t ON t.id = pa.treatment_id
      WHERE pa.payment_id = ?
      ORDER BY pa.tooth_code
    `)
    return rows.map((row) => ({
      id: row.id,
      doctorId: row.doctor_id,
      doctorName: row.doctor_name,
      amountMinor: row.amount_minor,
      paidAt: row.paid_at,
      note: row.note,
      receiptNumber: row.receipt_number,
      voidedAt: row.voided_at,
      voidReason: row.void_reason,
      createdByName: row.created_by_name || '—',
      allocations: (allocationStatement.all(row.id) as Row[]).map((allocation) => ({
        id: allocation.id,
        treatmentId: allocation.treatment_id || null,
        treatmentTitle: allocation.treatment_title || null,
        toothCode: allocation.display_tooth_code || null,
        amountMinor: Number(allocation.amount_minor),
        treatmentBalanceMinor: null
      }))
    }))
  }

  private listChargesForPatient(patientId: string, actor: SessionUser): Charge[] {
    const doctorId = actor.role === 'doctor' ? actor.id : null
    const rows = this.requireDb().prepare(`
      SELECT c.* FROM charges c
      LEFT JOIN visits v ON v.id = c.visit_id
      LEFT JOIN treatments t ON t.id = c.treatment_id
      WHERE c.patient_id = ? AND (? IS NULL OR COALESCE(t.doctor_id, v.doctor_id) = ?)
      ORDER BY c.created_at DESC
    `).all(patientId, doctorId, doctorId) as Row[]
    return rows.map((row) => ({
      id: row.id,
      visitId: row.visit_id,
      description: row.description,
      amountMinor: row.amount_minor,
      createdAt: row.created_at,
      voidedAt: row.voided_at
    }))
  }

  private resolveDoctor(actor: SessionUser, requestedDoctorId?: string): string {
    const doctorId = requestedDoctorId || ((actor.role === 'doctor' || actor.role === 'chief_doctor') ? actor.id : '')
    if (!doctorId) throw new Error('Sélectionnez le docteur concerné.')
    const doctor = this.requireDb().prepare(`
      SELECT id FROM users
      WHERE id = ? AND is_active = 1 AND role IN ('chief_doctor', 'doctor')
    `).get(doctorId)
    if (!doctor) throw new Error('Le docteur sélectionné est introuvable ou désactivé.')
    return doctorId
  }

  private ensureNoAppointmentConflict(
    id: string,
    doctorId: string,
    startAt: string,
    durationMinutes: number
  ): void {
    const date = startAt.slice(0, 10)
    const rows = this.requireDb().prepare(`
      SELECT id, start_at, duration_minutes
      FROM appointments
      WHERE id <> ?
        AND doctor_id = ?
        AND substr(start_at, 1, 10) = ?
        AND status NOT IN ('cancelled', 'missed', 'completed')
    `).all(id, doctorId, date) as Row[]
    const start = new Date(startAt).getTime()
    const end = start + durationMinutes * 60_000
    const conflict = rows.some((row) => {
      const otherStart = new Date(row.start_at).getTime()
      const otherEnd = otherStart + Number(row.duration_minutes) * 60_000
      return start < otherEnd && end > otherStart
    })
    if (conflict) throw new Error('Ce créneau chevauche un autre rendez-vous.')
  }

  private nextAppointmentOrder(date: string): number {
    const row = this.requireDb().prepare(`
      SELECT COALESCE(MAX(calendar_order), -1) + 1 AS next_order
      FROM appointments
      WHERE substr(start_at, 1, 10) = ?
    `).get(date) as Row
    return Number(row.next_order || 0)
  }

  private mapPatientSummary = (row: Row): PatientSummary => ({
    id: row.id,
    patientNumber: row.patient_number,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    dateOfBirth: row.date_of_birth,
    gender: row.gender,
    hasMedicalAlert: Boolean(row.allergies || row.chronic_conditions || row.medications),
    balanceMinor: Number(row.balance_minor || 0),
    nextAppointment: row.next_appointment || null,
    lastDoctorName: row.last_doctor_name || null,
    isIncomplete: Boolean(row.is_incomplete),
    archivedAt: row.archived_at || null
  })

  private mapAppointment = (row: Row): Appointment => ({
    id: row.id,
    doctorId: row.doctor_id,
    doctorName: row.doctor_name,
    patientId: row.patient_id || null,
    patientName: row.patient_name,
    patientNumber: row.patient_number,
    phone: row.phone,
    patientIncomplete: Boolean(row.patient_incomplete),
    startAt: row.start_at,
    durationMinutes: row.duration_minutes,
    reason: row.reason,
    notes: row.notes,
    status: row.status,
    cancellationReason: row.cancellation_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    calendarOrder: Number(row.calendar_order || 0)
  })

  private loadOrCreateDatabaseKey(): string {
    if (fs.existsSync(this.keyPath)) {
      if (!safeStorage.isEncryptionAvailable()) {
        throw new Error('Le coffre de chiffrement Windows est indisponible.')
      }
      return safeStorage.decryptString(fs.readFileSync(this.keyPath))
    }

    if (fs.existsSync(this.dbPath) && fs.statSync(this.dbPath).size > 0) {
      throw new Error('La clé locale de la base est manquante. Restaurez une sauvegarde.')
    }

    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('Le coffre de chiffrement Windows est indisponible.')
    }
    const key = createDatabaseKey()
    this.replaceKeyFile(key)
    return key
  }

  private requireDb(): SqliteDatabase {
    if (!this.db) throw new Error('Base de données non ouverte.')
    return this.db
  }

  private migrate(): void {
    const db = this.requireDb()
    db.exec(`
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS clinic_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        clinic_name TEXT NOT NULL DEFAULT '',
        doctor_name TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        currency TEXT NOT NULL DEFAULT 'DZD',
        locale TEXT NOT NULL DEFAULT 'fr-DZ',
        logo_data_url TEXT,
        use_logo_colors INTEGER NOT NULL DEFAULT 0,
        brand_theme_json TEXT,
        backup_folder TEXT,
        cloud_backup_folder TEXT,
        backup_secret_protected TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        display_name TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL CHECK (role IN ('chief_doctor', 'doctor', 'assistant')),
        password_hash TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        last_login_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS patients (
        id TEXT PRIMARY KEY,
        patient_number TEXT NOT NULL UNIQUE,
        first_name TEXT NOT NULL,
        last_name TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        date_of_birth TEXT,
        gender TEXT,
        address TEXT NOT NULL DEFAULT '',
        occupation TEXT NOT NULL DEFAULT '',
        emergency_contact TEXT NOT NULL DEFAULT '',
        allergies TEXT NOT NULL DEFAULT '',
        chronic_conditions TEXT NOT NULL DEFAULT '',
        medications TEXT NOT NULL DEFAULT '',
        medical_notes TEXT NOT NULL DEFAULT '',
        is_incomplete INTEGER NOT NULL DEFAULT 0,
        created_by TEXT NOT NULL REFERENCES users(id),
        archived_at TEXT,
        archived_by TEXT REFERENCES users(id),
        archive_reason TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS appointments (
        id TEXT PRIMARY KEY,
        doctor_id TEXT NOT NULL REFERENCES users(id),
        patient_id TEXT REFERENCES patients(id),
        guest_name TEXT,
        guest_phone TEXT,
        start_at TEXT NOT NULL,
        duration_minutes INTEGER NOT NULL,
        reason TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        calendar_order INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK (
          status IN ('scheduled','confirmed','arrived','in_progress','completed','cancelled','missed')
        ),
        cancellation_reason TEXT,
        created_by TEXT NOT NULL REFERENCES users(id),
        updated_by TEXT NOT NULL REFERENCES users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_appointments_start ON appointments(start_at);
      CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patient_id);

      CREATE TABLE IF NOT EXISTS appointment_status_history (
        id TEXT PRIMARY KEY,
        appointment_id TEXT NOT NULL REFERENCES appointments(id),
        from_status TEXT,
        to_status TEXT NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        changed_by TEXT NOT NULL REFERENCES users(id),
        changed_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS treatments (
        id TEXT PRIMARY KEY,
        patient_id TEXT NOT NULL REFERENCES patients(id),
        doctor_id TEXT NOT NULL REFERENCES users(id),
        title TEXT NOT NULL,
        diagnosis TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        scope TEXT NOT NULL CHECK (scope IN ('all', 'selected')),
        procedure_id TEXT REFERENCES procedures(id),
        procedure_name TEXT NOT NULL DEFAULT '',
        planned_price_minor INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK (
          status IN ('planned', 'in_progress', 'paused', 'monitoring', 'completed', 'cancelled')
        ),
        started_at TEXT NOT NULL,
        completed_at TEXT,
        created_by TEXT NOT NULL REFERENCES users(id),
        deleted_at TEXT,
        deleted_by TEXT REFERENCES users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_treatments_patient ON treatments(patient_id);
      CREATE INDEX IF NOT EXISTS idx_treatments_doctor ON treatments(doctor_id);

      CREATE TABLE IF NOT EXISTS treatment_teeth (
        id TEXT PRIMARY KEY,
        treatment_id TEXT NOT NULL REFERENCES treatments(id),
        tooth_code TEXT NOT NULL,
        procedure_id TEXT REFERENCES procedures(id),
        procedure_name TEXT NOT NULL,
        odontogram_effect TEXT NOT NULL DEFAULT 'none',
        planned_price_minor INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK (status IN ('planned', 'in_progress', 'completed')),
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(treatment_id, tooth_code)
      );

      CREATE TABLE IF NOT EXISTS visits (
        id TEXT PRIMARY KEY,
        doctor_id TEXT NOT NULL REFERENCES users(id),
        patient_id TEXT NOT NULL REFERENCES patients(id),
        appointment_id TEXT REFERENCES appointments(id),
        visit_date TEXT NOT NULL,
        symptoms TEXT NOT NULL DEFAULT '',
        diagnosis TEXT NOT NULL DEFAULT '',
        clinical_notes TEXT NOT NULL DEFAULT '',
        follow_up_date TEXT,
        follow_up_appointment_id TEXT REFERENCES appointments(id),
        treatment_id TEXT REFERENCES treatments(id),
        treatment_status_after TEXT,
        status TEXT NOT NULL CHECK (status IN ('draft', 'completed')),
        created_by TEXT NOT NULL REFERENCES users(id),
        updated_by TEXT NOT NULL REFERENCES users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_visits_patient ON visits(patient_id);

      CREATE TABLE IF NOT EXISTS visit_teeth (
        id TEXT PRIMARY KEY,
        visit_id TEXT NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
        tooth_code TEXT NOT NULL,
        treatment_tooth_id TEXT REFERENCES treatment_teeth(id),
        condition TEXT NOT NULL DEFAULT '',
        treatment TEXT NOT NULL DEFAULT '',
        status_after TEXT,
        notes TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS procedures (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE COLLATE NOCASE,
        name TEXT NOT NULL,
        default_price_minor INTEGER NOT NULL DEFAULT 0,
        odontogram_effect TEXT NOT NULL DEFAULT 'none',
        archived_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS visit_procedures (
        id TEXT PRIMARY KEY,
        visit_id TEXT NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
        procedure_id TEXT REFERENCES procedures(id),
        description TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        unit_price_minor INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS charges (
        id TEXT PRIMARY KEY,
        patient_id TEXT NOT NULL REFERENCES patients(id),
        visit_id TEXT REFERENCES visits(id),
        treatment_id TEXT REFERENCES treatments(id),
        treatment_tooth_id TEXT REFERENCES treatment_teeth(id),
        tooth_code TEXT,
        description TEXT NOT NULL,
        amount_minor INTEGER NOT NULL,
        created_by TEXT NOT NULL REFERENCES users(id),
        created_at TEXT NOT NULL,
        voided_at TEXT,
        voided_by TEXT REFERENCES users(id),
        void_reason TEXT
      );

      CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        doctor_id TEXT NOT NULL REFERENCES users(id),
        patient_id TEXT NOT NULL REFERENCES patients(id),
        amount_minor INTEGER NOT NULL,
        paid_at TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        receipt_number TEXT NOT NULL UNIQUE,
        created_by TEXT NOT NULL REFERENCES users(id),
        created_at TEXT NOT NULL,
        voided_at TEXT,
        voided_by TEXT REFERENCES users(id),
        void_reason TEXT
      );

      CREATE TABLE IF NOT EXISTS payment_allocations (
        id TEXT PRIMARY KEY,
        payment_id TEXT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
        treatment_id TEXT REFERENCES treatments(id),
        tooth_code TEXT,
        amount_minor INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_payment_allocations_treatment
      ON payment_allocations(treatment_id, tooth_code);

      CREATE TABLE IF NOT EXISTS audit_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor_user_id TEXT REFERENCES users(id),
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT,
        details_json TEXT NOT NULL DEFAULT '{}',
        occurred_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_audit_occurred ON audit_events(occurred_at DESC);

      CREATE TABLE IF NOT EXISTS backup_history (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        status TEXT NOT NULL,
        file_path TEXT,
        size_bytes INTEGER,
        verified_at TEXT,
        created_by TEXT REFERENCES users(id),
        created_at TEXT NOT NULL,
        error_message TEXT
      );
    `)

    const clinicSettingColumns = db.pragma('table_info(clinic_settings)') as Row[]
    if (!clinicSettingColumns.some((column) => column.name === 'logo_data_url')) {
      db.exec(`ALTER TABLE clinic_settings ADD COLUMN logo_data_url TEXT`)
    }
    if (!clinicSettingColumns.some((column) => column.name === 'use_logo_colors')) {
      db.exec(`ALTER TABLE clinic_settings ADD COLUMN use_logo_colors INTEGER NOT NULL DEFAULT 0`)
    }
    if (!clinicSettingColumns.some((column) => column.name === 'brand_theme_json')) {
      db.exec(`ALTER TABLE clinic_settings ADD COLUMN brand_theme_json TEXT`)
    }
    if (!clinicSettingColumns.some((column) => column.name === 'cloud_backup_folder')) {
      db.exec(`ALTER TABLE clinic_settings ADD COLUMN cloud_backup_folder TEXT`)
    }

    const usersTable = db.prepare(`
      SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'
    `).get() as Row | undefined
    if (!String(usersTable?.sql || '').includes('chief_doctor')) {
      db.pragma('foreign_keys = OFF')
      try {
        db.transaction(() => {
          db.exec(`
            CREATE TABLE users_v4 (
              id TEXT PRIMARY KEY,
              username TEXT NOT NULL UNIQUE COLLATE NOCASE,
              display_name TEXT NOT NULL,
              role TEXT NOT NULL CHECK (role IN ('chief_doctor', 'doctor', 'assistant')),
              password_hash TEXT NOT NULL,
              is_active INTEGER NOT NULL DEFAULT 1,
              last_login_at TEXT,
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );

            INSERT INTO users_v4 (
              id, username, display_name, role, password_hash, is_active,
              last_login_at, created_at, updated_at
            )
            SELECT
              id, username, display_name,
              CASE
                WHEN role = 'doctor' AND id = (
                  SELECT id FROM users
                  WHERE role = 'doctor'
                  ORDER BY created_at ASC, id ASC LIMIT 1
                ) THEN 'chief_doctor'
                ELSE role
              END,
              password_hash, is_active, last_login_at, created_at, updated_at
            FROM users;

            DROP TABLE users;
            ALTER TABLE users_v4 RENAME TO users;
          `)
        })()
      } finally {
        db.pragma('foreign_keys = ON')
      }
    }

    const userColumns = db.pragma('table_info(users)') as Row[]
    if (!userColumns.some((column) => column.name === 'phone')) {
      db.exec(`ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''`)
    }

    const patientColumns = db.pragma('table_info(patients)') as Row[]
    if (!patientColumns.some((column) => column.name === 'is_incomplete')) {
      db.exec(`ALTER TABLE patients ADD COLUMN is_incomplete INTEGER NOT NULL DEFAULT 0`)
    }

    const procedureColumns = db.pragma('table_info(procedures)') as Row[]
    const addedProcedureEffect = !procedureColumns.some((column) => column.name === 'odontogram_effect')
    if (addedProcedureEffect) {
      db.exec(`ALTER TABLE procedures ADD COLUMN odontogram_effect TEXT NOT NULL DEFAULT 'none'`)
      db.exec(`
        UPDATE procedures
        SET odontogram_effect = CASE UPPER(code)
          WHEN 'EXTR' THEN 'extraction'
          WHEN 'ENDO' THEN 'root_canal'
          WHEN 'COUR' THEN 'crown'
          ELSE 'none'
        END
      `)
    }

    const treatmentToothColumns = db.pragma('table_info(treatment_teeth)') as Row[]
    if (!treatmentToothColumns.some((column) => column.name === 'odontogram_effect')) {
      db.exec(`ALTER TABLE treatment_teeth ADD COLUMN odontogram_effect TEXT NOT NULL DEFAULT 'none'`)
      db.exec(`
        UPDATE treatment_teeth
        SET odontogram_effect = COALESCE(
          (SELECT p.odontogram_effect FROM procedures p WHERE p.id = treatment_teeth.procedure_id),
          'none'
        )
      `)
    }

    const treatmentColumns = db.pragma('table_info(treatments)') as Row[]
    if (!treatmentColumns.some((column) => column.name === 'procedure_id')) {
      db.exec(`ALTER TABLE treatments ADD COLUMN procedure_id TEXT REFERENCES procedures(id)`)
    }
    if (!treatmentColumns.some((column) => column.name === 'procedure_name')) {
      db.exec(`ALTER TABLE treatments ADD COLUMN procedure_name TEXT NOT NULL DEFAULT ''`)
    }
    if (!treatmentColumns.some((column) => column.name === 'planned_price_minor')) {
      db.exec(`ALTER TABLE treatments ADD COLUMN planned_price_minor INTEGER NOT NULL DEFAULT 0`)
    }
    if (!treatmentColumns.some((column) => column.name === 'deleted_at')) {
      db.exec(`ALTER TABLE treatments ADD COLUMN deleted_at TEXT`)
    }
    if (!treatmentColumns.some((column) => column.name === 'deleted_by')) {
      db.exec(`ALTER TABLE treatments ADD COLUMN deleted_by TEXT REFERENCES users(id)`)
    }
    db.exec(`
      UPDATE treatments
      SET
        procedure_id = COALESCE(
          procedure_id,
          (SELECT tt.procedure_id FROM treatment_teeth tt
           WHERE tt.treatment_id = treatments.id ORDER BY tt.rowid LIMIT 1)
        ),
        procedure_name = CASE
          WHEN procedure_name = '' THEN COALESCE(
            (SELECT tt.procedure_name FROM treatment_teeth tt
             WHERE tt.treatment_id = treatments.id ORDER BY tt.rowid LIMIT 1),
            title
          )
          ELSE procedure_name
        END,
        planned_price_minor = CASE
          WHEN planned_price_minor = 0 THEN COALESCE(
            (SELECT MAX(tt.planned_price_minor) FROM treatment_teeth tt
             WHERE tt.treatment_id = treatments.id),
            0
          )
          ELSE planned_price_minor
        END
      WHERE scope = 'all'
    `)

    const appointmentColumns = db.pragma('table_info(appointments)') as Row[]
    const hasGuestColumns = appointmentColumns.some((column) => column.name === 'guest_name')
    const hasAppointmentDoctor = appointmentColumns.some((column) => column.name === 'doctor_id')
    if (!hasGuestColumns || !hasAppointmentDoctor) {
      const guestNameSource = hasGuestColumns ? 'guest_name' : 'NULL'
      const guestPhoneSource = hasGuestColumns ? 'guest_phone' : 'NULL'
      const doctorSource = hasAppointmentDoctor
        ? 'doctor_id'
        : `(SELECT id FROM users WHERE role = 'chief_doctor' ORDER BY created_at ASC LIMIT 1)`
      db.pragma('foreign_keys = OFF')
      try {
        db.transaction(() => {
          db.exec(`
            CREATE TABLE appointments_v4 (
              id TEXT PRIMARY KEY,
              doctor_id TEXT NOT NULL REFERENCES users(id),
              patient_id TEXT REFERENCES patients(id),
              guest_name TEXT,
              guest_phone TEXT,
              start_at TEXT NOT NULL,
              duration_minutes INTEGER NOT NULL,
              reason TEXT NOT NULL,
              notes TEXT NOT NULL DEFAULT '',
              calendar_order INTEGER NOT NULL DEFAULT 0,
              status TEXT NOT NULL CHECK (
                status IN ('scheduled','confirmed','arrived','in_progress','completed','cancelled','missed')
              ),
              cancellation_reason TEXT,
              created_by TEXT NOT NULL REFERENCES users(id),
              updated_by TEXT NOT NULL REFERENCES users(id),
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );

            INSERT INTO appointments_v4 (
              id, doctor_id, patient_id, guest_name, guest_phone, start_at, duration_minutes,
              reason, notes, calendar_order, status, cancellation_reason, created_by, updated_by,
              created_at, updated_at
            )
            SELECT
              id, ${doctorSource}, patient_id, ${guestNameSource}, ${guestPhoneSource},
              start_at, duration_minutes,
              reason, notes, 0, status, cancellation_reason, created_by, updated_by,
              created_at, updated_at
            FROM appointments;

            DROP TABLE appointments;
            ALTER TABLE appointments_v4 RENAME TO appointments;
            CREATE INDEX idx_appointments_start ON appointments(start_at);
            CREATE INDEX idx_appointments_patient ON appointments(patient_id);
            CREATE INDEX idx_appointments_doctor ON appointments(doctor_id);
          `)
        })()
      } finally {
        db.pragma('foreign_keys = ON')
      }
    }

    const currentAppointmentColumns = db.pragma('table_info(appointments)') as Row[]
    if (!currentAppointmentColumns.some((column) => column.name === 'calendar_order')) {
      db.exec(`ALTER TABLE appointments ADD COLUMN calendar_order INTEGER NOT NULL DEFAULT 0`)
    }
    db.exec(`
      UPDATE appointments
      SET status = 'scheduled'
      WHERE status IN ('arrived', 'in_progress')
    `)

    const visitColumns = db.pragma('table_info(visits)') as Row[]
    if (!visitColumns.some((column) => column.name === 'follow_up_appointment_id')) {
      db.exec(`
        ALTER TABLE visits
        ADD COLUMN follow_up_appointment_id TEXT REFERENCES appointments(id)
      `)
    }
    if (!visitColumns.some((column) => column.name === 'doctor_id')) {
      db.exec(`ALTER TABLE visits ADD COLUMN doctor_id TEXT REFERENCES users(id)`)
      db.exec(`
        UPDATE visits
        SET doctor_id = COALESCE(
          (SELECT a.doctor_id FROM appointments a WHERE a.id = visits.appointment_id),
          (SELECT id FROM users WHERE role = 'chief_doctor' ORDER BY created_at ASC LIMIT 1)
        )
      `)
      db.exec(`CREATE INDEX IF NOT EXISTS idx_visits_doctor ON visits(doctor_id)`)
    }
    if (!visitColumns.some((column) => column.name === 'treatment_id')) {
      db.exec(`ALTER TABLE visits ADD COLUMN treatment_id TEXT REFERENCES treatments(id)`)
    }
    if (!visitColumns.some((column) => column.name === 'treatment_status_after')) {
      db.exec(`ALTER TABLE visits ADD COLUMN treatment_status_after TEXT`)
    }

    const visitToothColumns = db.pragma('table_info(visit_teeth)') as Row[]
    if (!visitToothColumns.some((column) => column.name === 'treatment_tooth_id')) {
      db.exec(`
        ALTER TABLE visit_teeth
        ADD COLUMN treatment_tooth_id TEXT REFERENCES treatment_teeth(id)
      `)
    }
    if (!visitToothColumns.some((column) => column.name === 'status_after')) {
      db.exec(`ALTER TABLE visit_teeth ADD COLUMN status_after TEXT`)
    }

    const chargeColumns = db.pragma('table_info(charges)') as Row[]
    if (!chargeColumns.some((column) => column.name === 'treatment_id')) {
      db.exec(`ALTER TABLE charges ADD COLUMN treatment_id TEXT REFERENCES treatments(id)`)
    }
    if (!chargeColumns.some((column) => column.name === 'treatment_tooth_id')) {
      db.exec(`
        ALTER TABLE charges
        ADD COLUMN treatment_tooth_id TEXT REFERENCES treatment_teeth(id)
      `)
    }
    if (!chargeColumns.some((column) => column.name === 'tooth_code')) {
      db.exec(`ALTER TABLE charges ADD COLUMN tooth_code TEXT`)
    }

    const paymentColumns = db.pragma('table_info(payments)') as Row[]
    if (!paymentColumns.some((column) => column.name === 'doctor_id')) {
      db.exec(`ALTER TABLE payments ADD COLUMN doctor_id TEXT REFERENCES users(id)`)
      db.exec(`
        UPDATE payments
        SET doctor_id = (
          SELECT id FROM users WHERE role = 'chief_doctor' ORDER BY created_at ASC LIMIT 1
        )
      `)
      db.exec(`CREATE INDEX IF NOT EXISTS idx_payments_doctor ON payments(doctor_id)`)
    }

    const legacyVisits = db.prepare(`
      SELECT v.*
      FROM visits v
      WHERE v.treatment_id IS NULL
      ORDER BY v.visit_date ASC, v.created_at ASC
    `).all() as Row[]
    if (legacyVisits.length) {
      db.transaction(() => {
        for (const visit of legacyVisits) {
          const treatmentId = randomUUID()
          const treatmentStatus = visit.status === 'completed' ? 'completed' : 'in_progress'
          const legacyTeeth = db.prepare(`
            SELECT * FROM visit_teeth WHERE visit_id = ? ORDER BY tooth_code
          `).all(visit.id) as Row[]
          db.prepare(`
            INSERT INTO treatments (
              id, patient_id, doctor_id, title, diagnosis, description, scope,
              status, started_at, completed_at, created_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'selected', ?, ?, ?, ?, ?, ?)
          `).run(
            treatmentId,
            visit.patient_id,
            visit.doctor_id,
            visit.diagnosis || 'Traitement historique',
            visit.diagnosis || '',
            visit.clinical_notes || '',
            treatmentStatus,
            visit.visit_date,
            treatmentStatus === 'completed' ? visit.visit_date : null,
            visit.created_by,
            visit.created_at,
            visit.updated_at
          )
          db.prepare(`
            UPDATE visits
            SET treatment_id = ?, treatment_status_after = ?
            WHERE id = ?
          `).run(treatmentId, treatmentStatus, visit.id)

          for (const tooth of legacyTeeth) {
            const treatmentToothId = randomUUID()
            const toothStatus = visit.status === 'completed' ? 'completed' : 'in_progress'
            db.prepare(`
              INSERT INTO treatment_teeth (
                id, treatment_id, tooth_code, procedure_id, procedure_name,
                planned_price_minor, status, notes, created_at, updated_at
              ) VALUES (?, ?, ?, NULL, ?, 0, ?, ?, ?, ?)
            `).run(
              treatmentToothId,
              treatmentId,
              tooth.tooth_code,
              tooth.treatment || 'Soin historique',
              toothStatus,
              tooth.notes || tooth.condition || '',
              visit.created_at,
              visit.updated_at
            )
            db.prepare(`
              UPDATE visit_teeth
              SET treatment_tooth_id = ?, status_after = ?
              WHERE id = ?
            `).run(treatmentToothId, toothStatus, tooth.id)
          }
        }
        db.exec(`
          UPDATE charges
          SET treatment_id = (
            SELECT v.treatment_id FROM visits v WHERE v.id = charges.visit_id
          )
          WHERE treatment_id IS NULL AND visit_id IS NOT NULL
        `)
      })()
    }

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_appointments_doctor ON appointments(doctor_id);
      CREATE INDEX IF NOT EXISTS idx_visits_doctor ON visits(doctor_id);
      CREATE INDEX IF NOT EXISTS idx_payments_doctor ON payments(doctor_id);
    `)

    db.exec(`
      UPDATE clinic_settings SET phone = REPLACE(REPLACE(REPLACE(REPLACE(phone, ' ', ''), char(9), ''), char(10), ''), char(13), '');
      UPDATE patients SET phone = REPLACE(REPLACE(REPLACE(REPLACE(phone, ' ', ''), char(9), ''), char(10), ''), char(13), '');
      UPDATE users SET phone = REPLACE(REPLACE(REPLACE(REPLACE(phone, ' ', ''), char(9), ''), char(10), ''), char(13), '');
      UPDATE appointments
      SET guest_phone = REPLACE(REPLACE(REPLACE(REPLACE(guest_phone, ' ', ''), char(9), ''), char(10), ''), char(13), '')
      WHERE guest_phone IS NOT NULL;
    `)

    const timestamp = nowIso()
    db.prepare(`
      INSERT OR IGNORE INTO clinic_settings (id, updated_at) VALUES (1, ?)
    `).run(timestamp)
    db.prepare(`
      INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', '12')
    `).run()

    const procedureCount = db.prepare('SELECT count(*) AS count FROM procedures').get() as Row
    if (!procedureCount.count) {
      const insert = db.prepare(`
        INSERT INTO procedures (
          id, code, name, default_price_minor, odontogram_effect, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      db.transaction(() => {
        for (const [code, name, price, odontogramEffect] of DEFAULT_PROCEDURES) {
          insert.run(randomUUID(), code, name, price, odontogramEffect, timestamp, timestamp)
        }
      })()
    }
  }
}
