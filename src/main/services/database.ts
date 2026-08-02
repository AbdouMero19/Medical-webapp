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
  type Charge,
  type ClinicSettings,
  type DashboardData,
  type PatientDetail,
  type PatientInput,
  type PatientSummary,
  type Payment,
  type Procedure,
  type Role,
  type SessionUser,
  type SetupInput,
  type UserAccount,
  type Visit,
  type VisitInput,
  type VisitProcedure
} from '../../shared/types'
import { createDatabaseKey, hashPassword, normalizeUsername, verifyPassword } from './security'
import { EncryptedSqlite } from './encryptedSqlite'

type SqliteDatabase = EncryptedSqlite
type Row = Record<string, any>

const DEFAULT_PROCEDURES = [
  ['CONS', 'Consultation', 200000],
  ['DETAR', 'Détartrage', 400000],
  ['SOIN', 'Soin carie', 500000],
  ['EXTR', 'Extraction', 500000],
  ['ENDO', 'Traitement canalaire', 1200000],
  ['COMP', 'Composite', 600000],
  ['COUR', 'Couronne', 2500000],
  ['PROTH', 'Prothèse dentaire', 3000000]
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

function nullableText(value: unknown): string | null {
  const cleaned = cleanText(value)
  return cleaned || null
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

  setup(input: SetupInput): SessionUser {
    if (this.hasUsers()) throw new Error('Le cabinet est déjà configuré.')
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
          updated_at = ?
        WHERE id = 1
      `).run(
        cleanText(input.clinicName),
        cleanText(input.doctorName),
        cleanText(input.phone),
        cleanText(input.address),
        timestamp
      )

      db.prepare(`
        INSERT INTO users (
          id, username, display_name, role, password_hash,
          is_active, created_at, updated_at
        ) VALUES (?, ?, ?, 'doctor', ?, 1, ?, ?)
      `).run(
        userId,
        normalizeUsername(input.username),
        cleanText(input.doctorName),
        hashPassword(input.password),
        timestamp,
        timestamp
      )

      this.audit(userId, 'cabinet.setup', 'clinic', '1', {
        clinicName: cleanText(input.clinicName)
      })
    })()

    return {
      id: userId,
      username: normalizeUsername(input.username),
      displayName: cleanText(input.doctorName),
      role: 'doctor'
    }
  }

  authenticate(username: string, password: string): SessionUser | null {
    const db = this.requireDb()
    const row = db.prepare(`
      SELECT id, username, display_name, role, password_hash, is_active
      FROM users WHERE username = ?
    `).get(normalizeUsername(username)) as Row | undefined

    if (!row || !row.is_active || !verifyPassword(password, row.password_hash)) {
      return null
    }

    db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?')
      .run(nowIso(), nowIso(), row.id)

    return {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      role: row.role
    }
  }

  getSettings(): ClinicSettings {
    const row = this.requireDb().prepare('SELECT * FROM clinic_settings WHERE id = 1').get() as Row
    return {
      clinicName: row.clinic_name,
      doctorName: row.doctor_name,
      phone: row.phone,
      address: row.address,
      currency: row.currency,
      locale: row.locale,
      backupFolder: row.backup_folder,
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
      backupFolder: 'backup_folder'
    }
    const entries = Object.entries(input).filter(([key]) => key in allowed)
    if (!entries.length) return

    const sets = entries.map(([key]) => `${allowed[key]} = ?`)
    const values = entries.map(([, value]) => value ?? null)
    this.requireDb().prepare(`
      UPDATE clinic_settings
      SET ${sets.join(', ')}, updated_at = ?
      WHERE id = 1
    `).run(...values, nowIso())
    this.audit(actorId, 'settings.update', 'clinic', '1', {
      fields: entries.map(([key]) => key)
    })
  }

  configureBackup(folder: string, protectedSecret: string, actorId: string): void {
    this.requireDb().prepare(`
      UPDATE clinic_settings
      SET backup_folder = ?, backup_secret_protected = ?, updated_at = ?
      WHERE id = 1
    `).run(folder, protectedSecret, nowIso())
    this.audit(actorId, 'backup.configure', 'clinic', '1', { folder })
  }

  listPatients(query = '', archived = false): PatientSummary[] {
    const term = `%${query.trim()}%`
    const rows = this.requireDb().prepare(`
      SELECT
        p.*,
        COALESCE((
          SELECT SUM(c.amount_minor) FROM charges c
          WHERE c.patient_id = p.id AND c.voided_at IS NULL
        ), 0) - COALESCE((
          SELECT SUM(pay.amount_minor) FROM payments pay
          WHERE pay.patient_id = p.id AND pay.voided_at IS NULL
        ), 0) AS balance_minor,
        (
          SELECT a.start_at FROM appointments a
          WHERE a.patient_id = p.id
            AND a.start_at >= ?
            AND a.status IN ('scheduled', 'confirmed')
          ORDER BY a.start_at ASC LIMIT 1
        ) AS next_appointment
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
    `).all(nowIso(), term, term, term, term, term, term) as Row[]

    return rows.map(this.mapPatientSummary)
  }

  createPatient(input: PatientInput, actor: SessionUser): string {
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
        allergies, chronic_conditions, medications, medical_notes,
        created_by, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `).run(
      id,
      patientNumber,
      cleanText(input.firstName),
      cleanText(input.lastName),
      cleanText(input.phone),
      cleanText(input.email),
      nullableText(input.dateOfBirth),
      nullableText(input.gender),
      cleanText(input.address),
      cleanText(input.occupation),
      cleanText(input.emergencyContact),
      actor.role === 'doctor' ? cleanText(input.allergies) : '',
      actor.role === 'doctor' ? cleanText(input.chronicConditions) : '',
      actor.role === 'doctor' ? cleanText(input.medications) : '',
      actor.role === 'doctor' ? cleanText(input.medicalNotes) : '',
      actor.id,
      timestamp,
      timestamp
    )
    this.audit(actor.id, 'patient.create', 'patient', id, { patientNumber })
    return id
  }

  updatePatient(id: string, input: PatientInput, actor: SessionUser): void {
    const commonFields: Array<[string, unknown]> = [
      ['first_name', cleanText(input.firstName)],
      ['last_name', cleanText(input.lastName)],
      ['phone', cleanText(input.phone)],
      ['email', cleanText(input.email)],
      ['date_of_birth', nullableText(input.dateOfBirth)],
      ['gender', nullableText(input.gender)],
      ['address', cleanText(input.address)],
      ['occupation', cleanText(input.occupation)],
      ['emergency_contact', cleanText(input.emergencyContact)]
    ]
    const clinicalFields: Array<[string, unknown]> = actor.role === 'doctor'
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
        updated_at = ?
      WHERE id = ? AND archived_at IS NULL
    `).run(...fields.map(([, value]) => value), nowIso(), id)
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
    const row = db.prepare(`
      SELECT
        p.*,
        COALESCE((
          SELECT SUM(c.amount_minor) FROM charges c
          WHERE c.patient_id = p.id AND c.voided_at IS NULL
        ), 0) - COALESCE((
          SELECT SUM(pay.amount_minor) FROM payments pay
          WHERE pay.patient_id = p.id AND pay.voided_at IS NULL
        ), 0) AS balance_minor,
        (
          SELECT a.start_at FROM appointments a
          WHERE a.patient_id = p.id
            AND a.start_at >= ?
            AND a.status IN ('scheduled', 'confirmed')
          ORDER BY a.start_at ASC LIMIT 1
        ) AS next_appointment
      FROM patients p WHERE p.id = ?
    `).get(nowIso(), id) as Row | undefined
    if (!row) throw new Error('Patient introuvable.')

    const appointments = this.listAppointmentsForPatient(id)
    const payments = this.listPaymentsForPatient(id)
    const charges = this.listChargesForPatient(id)
    const visits = actor.role === 'doctor' ? this.listVisitsForPatient(id) : []

    this.audit(actor.id, 'patient.view', 'patient', id, {})

    return {
      ...this.mapPatientSummary(row),
      email: row.email,
      address: row.address,
      occupation: row.occupation,
      emergencyContact: row.emergency_contact,
      allergies: actor.role === 'doctor' ? row.allergies : '',
      chronicConditions: actor.role === 'doctor' ? row.chronic_conditions : '',
      medications: actor.role === 'doctor' ? row.medications : '',
      medicalNotes: actor.role === 'doctor' ? row.medical_notes : '',
      appointments,
      visits,
      payments,
      charges
    }
  }

  listAppointments(from: string, to: string): Appointment[] {
    const rows = this.requireDb().prepare(`
      SELECT
        a.*,
        COALESCE(p.first_name || ' ' || p.last_name, a.guest_name) AS patient_name,
        CASE WHEN a.patient_id IS NULL THEN 'Sans dossier' ELSE p.patient_number END AS patient_number,
        COALESCE(p.phone, a.guest_phone, '') AS phone
      FROM appointments a
      LEFT JOIN patients p ON p.id = a.patient_id
      WHERE a.start_at >= ? AND a.start_at < ?
      ORDER BY a.start_at ASC
    `).all(from, to) as Row[]
    return rows.map(this.mapAppointment)
  }

  saveAppointment(input: AppointmentInput, actorId: string): string {
    const db = this.requireDb()
    const id = input.id || randomUUID()
    const existing = input.id
      ? db.prepare('SELECT id FROM appointments WHERE id = ?').get(input.id)
      : null
    const duration = Math.max(10, Math.min(480, Number(input.durationMinutes) || 30))
    const patientId = input.patientId || null
    const guestName = patientId ? null : nullableText(input.guestName)
    const guestPhone = patientId ? null : nullableText(input.guestPhone)
    if (!patientId && !guestName) {
      throw new Error('Indiquez le nom du patient sans dossier.')
    }
    this.ensureNoAppointmentConflict(id, input.startAt, duration)

    if (existing) {
      db.prepare(`
        UPDATE appointments SET
          patient_id = ?, guest_name = ?, guest_phone = ?,
          start_at = ?, duration_minutes = ?,
          reason = ?, notes = ?, updated_by = ?, updated_at = ?
        WHERE id = ?
      `).run(
        patientId,
        guestName,
        guestPhone,
        input.startAt,
        duration,
        cleanText(input.reason),
        cleanText(input.notes),
        actorId,
        nowIso(),
        id
      )
      this.audit(actorId, 'appointment.update', 'appointment', id, {
        fields: ['patient', 'schedule', 'reason', 'notes']
      })
    } else {
      const timestamp = nowIso()
      db.prepare(`
        INSERT INTO appointments (
          id, patient_id, guest_name, guest_phone,
          start_at, duration_minutes, reason, notes,
          status, created_by, updated_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?, ?, ?)
      `).run(
        id,
        patientId,
        guestName,
        guestPhone,
        input.startAt,
        duration,
        cleanText(input.reason),
        cleanText(input.notes),
        actorId,
        actorId,
        timestamp,
        timestamp
      )
      db.prepare(`
        INSERT INTO appointment_status_history (
          id, appointment_id, from_status, to_status, reason, changed_by, changed_at
        ) VALUES (?, ?, NULL, 'scheduled', '', ?, ?)
      `).run(randomUUID(), id, actorId, timestamp)
      this.audit(actorId, 'appointment.create', 'appointment', id, {
        startAt: input.startAt,
        patientType: patientId ? 'registered' : 'without_record'
      })
    }
    return id
  }

  setAppointmentStatus(
    id: string,
    status: AppointmentStatus,
    reason: string,
    actorId: string
  ): void {
    const db = this.requireDb()
    const row = db.prepare('SELECT status FROM appointments WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new Error('Rendez-vous introuvable.')
    const timestamp = nowIso()

    db.transaction(() => {
      db.prepare(`
        UPDATE appointments SET
          status = ?, cancellation_reason = ?, updated_by = ?, updated_at = ?
        WHERE id = ?
      `).run(
        status,
        ['cancelled', 'missed'].includes(status) ? cleanText(reason) : null,
        actorId,
        timestamp,
        id
      )
      db.prepare(`
        INSERT INTO appointment_status_history (
          id, appointment_id, from_status, to_status, reason, changed_by, changed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(randomUUID(), id, row.status, status, cleanText(reason), actorId, timestamp)
      this.audit(actorId, 'appointment.status', 'appointment', id, {
        from: row.status,
        to: status,
        reason: cleanText(reason)
      })
    })()
  }

  saveVisit(input: VisitInput, actorId: string): string {
    const db = this.requireDb()
    const id = input.id || randomUUID()
    const timestamp = nowIso()

    db.transaction(() => {
      const exists = input.id
        ? db.prepare('SELECT id FROM visits WHERE id = ?').get(input.id)
        : null

      if (exists) {
        db.prepare(`
          UPDATE visits SET
            appointment_id = ?, visit_date = ?, symptoms = ?, diagnosis = ?,
            clinical_notes = ?, follow_up_date = ?, status = ?,
            updated_by = ?, updated_at = ?
          WHERE id = ?
        `).run(
          input.appointmentId || null,
          input.visitDate,
          cleanText(input.symptoms),
          cleanText(input.diagnosis),
          cleanText(input.clinicalNotes),
          nullableText(input.followUpDate),
          input.status,
          actorId,
          timestamp,
          id
        )
        db.prepare('DELETE FROM visit_teeth WHERE visit_id = ?').run(id)
        db.prepare('DELETE FROM visit_procedures WHERE visit_id = ?').run(id)
        db.prepare(`
          UPDATE charges SET
            voided_at = ?, voided_by = ?, void_reason = 'Recalcul de la visite'
          WHERE visit_id = ? AND voided_at IS NULL
        `).run(timestamp, actorId, id)
      } else {
        db.prepare(`
          INSERT INTO visits (
            id, patient_id, appointment_id, visit_date, symptoms, diagnosis,
            clinical_notes, follow_up_date, status, created_by, updated_by,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          input.patientId,
          input.appointmentId || null,
          input.visitDate,
          cleanText(input.symptoms),
          cleanText(input.diagnosis),
          cleanText(input.clinicalNotes),
          nullableText(input.followUpDate),
          input.status,
          actorId,
          actorId,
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
            actorId,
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
          `).run(actorId, timestamp, input.appointmentId)
          db.prepare(`
            INSERT INTO appointment_status_history (
              id, appointment_id, from_status, to_status, reason, changed_by, changed_at
            ) VALUES (?, ?, ?, 'completed', 'Visite enregistrée', ?, ?)
          `).run(randomUUID(), input.appointmentId, current.status, actorId, timestamp)
        }
      }

      this.audit(actorId, exists ? 'visit.update' : 'visit.create', 'visit', id, {
        patientId: input.patientId,
        status: input.status,
        teethCount: input.teeth.length,
        proceduresCount: input.procedures.length
      })
    })()

    return id
  }

  recordPayment(
    patientId: string,
    amountMinor: number,
    paidAt: string,
    note: string,
    actorId: string
  ): { id: string; receiptNumber: string } {
    const db = this.requireDb()
    const amount = Math.round(amountMinor)
    if (amount <= 0) throw new Error('Le montant doit être supérieur à zéro.')

    const year = new Date(paidAt).getFullYear() || new Date().getFullYear()
    const count = db.prepare(`
      SELECT count(*) AS count FROM payments
      WHERE receipt_number LIKE ?
    `).get(`REC-${year}-%`) as Row
    const receiptNumber = `REC-${year}-${String(Number(count.count) + 1).padStart(5, '0')}`
    const id = randomUUID()

    db.prepare(`
      INSERT INTO payments (
        id, patient_id, amount_minor, paid_at, note, receipt_number,
        created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      patientId,
      amount,
      paidAt,
      cleanText(note),
      receiptNumber,
      actorId,
      nowIso()
    )
    this.audit(actorId, 'payment.create', 'payment', id, {
      patientId,
      amountMinor: amount,
      receiptNumber
    })
    return { id, receiptNumber }
  }

  voidPayment(id: string, reason: string, actorId: string): void {
    if (!cleanText(reason)) throw new Error('Le motif d’annulation est obligatoire.')
    const result = this.requireDb().prepare(`
      UPDATE payments SET voided_at = ?, voided_by = ?, void_reason = ?
      WHERE id = ? AND voided_at IS NULL
    `).run(nowIso(), actorId, cleanText(reason), id)
    if (!result.changes) throw new Error('Paiement introuvable ou déjà annulé.')
    this.audit(actorId, 'payment.void', 'payment', id, { reason: cleanText(reason) })
  }

  listProcedures(includeArchived = false): Procedure[] {
    const rows = this.requireDb().prepare(`
      SELECT * FROM procedures
      ${includeArchived ? '' : 'WHERE archived_at IS NULL'}
      ORDER BY name COLLATE NOCASE
    `).all() as Row[]
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      defaultPriceMinor: row.default_price_minor,
      archivedAt: row.archived_at
    }))
  }

  saveProcedure(
    input: { id?: string; code: string; name: string; defaultPriceMinor: number },
    actorId: string
  ): string {
    const db = this.requireDb()
    const id = input.id || randomUUID()
    if (input.id) {
      db.prepare(`
        UPDATE procedures SET code = ?, name = ?, default_price_minor = ?, updated_at = ?
        WHERE id = ?
      `).run(
        cleanText(input.code).toUpperCase(),
        cleanText(input.name),
        Math.max(0, Math.round(input.defaultPriceMinor)),
        nowIso(),
        id
      )
    } else {
      db.prepare(`
        INSERT INTO procedures (
          id, code, name, default_price_minor, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        id,
        cleanText(input.code).toUpperCase(),
        cleanText(input.name),
        Math.max(0, Math.round(input.defaultPriceMinor)),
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
      SELECT id, username, display_name, role, is_active, last_login_at, created_at
      FROM users ORDER BY role DESC, display_name COLLATE NOCASE
    `).all() as Row[]
    return rows.map((row) => ({
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      role: row.role,
      isActive: Boolean(row.is_active),
      lastLoginAt: row.last_login_at,
      createdAt: row.created_at
    }))
  }

  listPublicUsers(): Array<{ id: string; username: string; displayName: string; role: Role }> {
    const rows = this.requireDb().prepare(`
      SELECT id, username, display_name, role
      FROM users WHERE is_active = 1
      ORDER BY role DESC, display_name COLLATE NOCASE
    `).all() as Row[]
    return rows.map((row) => ({
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      role: row.role as Role
    }))
  }

  createUser(
    input: { username: string; displayName: string; password: string; role: Role },
    actorId: string
  ): string {
    const id = randomUUID()
    const timestamp = nowIso()
    this.requireDb().prepare(`
      INSERT INTO users (
        id, username, display_name, role, password_hash,
        is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      id,
      normalizeUsername(input.username),
      cleanText(input.displayName),
      input.role,
      hashPassword(input.password),
      timestamp,
      timestamp
    )
    this.audit(actorId, 'user.create', 'user', id, {
      username: normalizeUsername(input.username),
      role: input.role
    })
    return id
  }

  toggleUser(id: string, isActive: boolean, actorId: string): void {
    if (id === actorId && !isActive) throw new Error('Vous ne pouvez pas désactiver votre compte.')
    const result = this.requireDb().prepare(`
      UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?
    `).run(isActive ? 1 : 0, nowIso(), id)
    if (!result.changes) throw new Error('Compte introuvable.')
    this.audit(actorId, isActive ? 'user.enable' : 'user.disable', 'user', id, {})
  }

  dashboard(): DashboardData {
    const db = this.requireDb()
    const today = localDateIso()
    const tomorrowDate = new Date()
    tomorrowDate.setDate(tomorrowDate.getDate() + 1)
    const appointments = this.listAppointments(`${today}T00:00`, `${localDateIso(tomorrowDate)}T00:00`)
    const patientCount = db.prepare(`
      SELECT count(*) AS count FROM patients WHERE archived_at IS NULL
    `).get() as Row
    const balance = db.prepare(`
      SELECT
        COALESCE((SELECT SUM(amount_minor) FROM charges WHERE voided_at IS NULL), 0)
        - COALESCE((SELECT SUM(amount_minor) FROM payments WHERE voided_at IS NULL), 0)
        AS balance
    `).get() as Row
    const backup = db.prepare(`
      SELECT status, created_at
      FROM backup_history
      ORDER BY created_at DESC LIMIT 1
    `).get() as Row | undefined
    const settings = this.getSettings()

    return {
      todayLabel: today,
      appointments,
      counts: {
        today: appointments.length,
        waiting: appointments.filter((a) =>
          ['confirmed', 'arrived', 'in_progress'].includes(a.status)
        ).length,
        completed: appointments.filter((a) => a.status === 'completed').length,
        missed: appointments.filter((a) => a.status === 'missed').length,
        patients: Number(patientCount.count)
      },
      outstandingMinor: Number(balance.balance),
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
      SET backup_secret_protected = NULL, backup_folder = NULL, updated_at = ?
      WHERE id = 1
    `).run(nowIso())
  }

  private listAppointmentsForPatient(patientId: string): Appointment[] {
    const rows = this.requireDb().prepare(`
      SELECT
        a.*,
        p.first_name || ' ' || p.last_name AS patient_name,
        p.patient_number,
        p.phone
      FROM appointments a
      JOIN patients p ON p.id = a.patient_id
      WHERE a.patient_id = ?
      ORDER BY a.start_at DESC LIMIT 100
    `).all(patientId) as Row[]
    return rows.map(this.mapAppointment)
  }

  private listVisitsForPatient(patientId: string): Visit[] {
    const db = this.requireDb()
    const rows = db.prepare(`
      SELECT * FROM visits WHERE patient_id = ?
      ORDER BY visit_date DESC, created_at DESC
    `).all(patientId) as Row[]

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
        patientId: row.patient_id,
        appointmentId: row.appointment_id,
        visitDate: row.visit_date,
        symptoms: row.symptoms,
        diagnosis: row.diagnosis,
        clinicalNotes: row.clinical_notes,
        followUpDate: row.follow_up_date,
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

  private listPaymentsForPatient(patientId: string): Payment[] {
    const rows = this.requireDb().prepare(`
      SELECT p.*, u.display_name AS created_by_name
      FROM payments p
      LEFT JOIN users u ON u.id = p.created_by
      WHERE p.patient_id = ?
      ORDER BY p.paid_at DESC, p.created_at DESC
    `).all(patientId) as Row[]
    return rows.map((row) => ({
      id: row.id,
      amountMinor: row.amount_minor,
      paidAt: row.paid_at,
      note: row.note,
      receiptNumber: row.receipt_number,
      voidedAt: row.voided_at,
      voidReason: row.void_reason,
      createdByName: row.created_by_name || '—'
    }))
  }

  private listChargesForPatient(patientId: string): Charge[] {
    const rows = this.requireDb().prepare(`
      SELECT * FROM charges WHERE patient_id = ?
      ORDER BY created_at DESC
    `).all(patientId) as Row[]
    return rows.map((row) => ({
      id: row.id,
      visitId: row.visit_id,
      description: row.description,
      amountMinor: row.amount_minor,
      createdAt: row.created_at,
      voidedAt: row.voided_at
    }))
  }

  private ensureNoAppointmentConflict(id: string, startAt: string, durationMinutes: number): void {
    const date = startAt.slice(0, 10)
    const rows = this.requireDb().prepare(`
      SELECT id, start_at, duration_minutes
      FROM appointments
      WHERE id <> ?
        AND substr(start_at, 1, 10) = ?
        AND status NOT IN ('cancelled', 'missed', 'completed')
    `).all(id, date) as Row[]
    const start = new Date(startAt).getTime()
    const end = start + durationMinutes * 60_000
    const conflict = rows.some((row) => {
      const otherStart = new Date(row.start_at).getTime()
      const otherEnd = otherStart + Number(row.duration_minutes) * 60_000
      return start < otherEnd && end > otherStart
    })
    if (conflict) throw new Error('Ce créneau chevauche un autre rendez-vous.')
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
    archivedAt: row.archived_at || null
  })

  private mapAppointment = (row: Row): Appointment => ({
    id: row.id,
    patientId: row.patient_id || null,
    patientName: row.patient_name,
    patientNumber: row.patient_number,
    phone: row.phone,
    startAt: row.start_at,
    durationMinutes: row.duration_minutes,
    reason: row.reason,
    notes: row.notes,
    status: row.status,
    cancellationReason: row.cancellation_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at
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
        backup_folder TEXT,
        backup_secret_protected TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        display_name TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('doctor', 'assistant')),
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
        created_by TEXT NOT NULL REFERENCES users(id),
        archived_at TEXT,
        archived_by TEXT REFERENCES users(id),
        archive_reason TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS appointments (
        id TEXT PRIMARY KEY,
        patient_id TEXT REFERENCES patients(id),
        guest_name TEXT,
        guest_phone TEXT,
        start_at TEXT NOT NULL,
        duration_minutes INTEGER NOT NULL,
        reason TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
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

      CREATE TABLE IF NOT EXISTS visits (
        id TEXT PRIMARY KEY,
        patient_id TEXT NOT NULL REFERENCES patients(id),
        appointment_id TEXT REFERENCES appointments(id),
        visit_date TEXT NOT NULL,
        symptoms TEXT NOT NULL DEFAULT '',
        diagnosis TEXT NOT NULL DEFAULT '',
        clinical_notes TEXT NOT NULL DEFAULT '',
        follow_up_date TEXT,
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
        condition TEXT NOT NULL DEFAULT '',
        treatment TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS procedures (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE COLLATE NOCASE,
        name TEXT NOT NULL,
        default_price_minor INTEGER NOT NULL DEFAULT 0,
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

    const appointmentColumns = db.pragma('table_info(appointments)') as Row[]
    if (!appointmentColumns.some((column) => column.name === 'guest_name')) {
      db.pragma('foreign_keys = OFF')
      try {
        db.transaction(() => {
          db.exec(`
            CREATE TABLE appointments_v2 (
              id TEXT PRIMARY KEY,
              patient_id TEXT REFERENCES patients(id),
              guest_name TEXT,
              guest_phone TEXT,
              start_at TEXT NOT NULL,
              duration_minutes INTEGER NOT NULL,
              reason TEXT NOT NULL,
              notes TEXT NOT NULL DEFAULT '',
              status TEXT NOT NULL CHECK (
                status IN ('scheduled','confirmed','arrived','in_progress','completed','cancelled','missed')
              ),
              cancellation_reason TEXT,
              created_by TEXT NOT NULL REFERENCES users(id),
              updated_by TEXT NOT NULL REFERENCES users(id),
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );

            INSERT INTO appointments_v2 (
              id, patient_id, guest_name, guest_phone, start_at, duration_minutes,
              reason, notes, status, cancellation_reason, created_by, updated_by,
              created_at, updated_at
            )
            SELECT
              id, patient_id, NULL, NULL, start_at, duration_minutes,
              reason, notes, status, cancellation_reason, created_by, updated_by,
              created_at, updated_at
            FROM appointments;

            DROP TABLE appointments;
            ALTER TABLE appointments_v2 RENAME TO appointments;
            CREATE INDEX idx_appointments_start ON appointments(start_at);
            CREATE INDEX idx_appointments_patient ON appointments(patient_id);
          `)
        })()
      } finally {
        db.pragma('foreign_keys = ON')
      }
    }

    const timestamp = nowIso()
    db.prepare(`
      INSERT OR IGNORE INTO clinic_settings (id, updated_at) VALUES (1, ?)
    `).run(timestamp)
    db.prepare(`
      INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', '2')
    `).run()

    const procedureCount = db.prepare('SELECT count(*) AS count FROM procedures').get() as Row
    if (!procedureCount.count) {
      const insert = db.prepare(`
        INSERT INTO procedures (
          id, code, name, default_price_minor, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?)
      `)
      db.transaction(() => {
        for (const [code, name, price] of DEFAULT_PROCEDURES) {
          insert.run(randomUUID(), code, name, price, timestamp, timestamp)
        }
      })()
    }
  }
}
