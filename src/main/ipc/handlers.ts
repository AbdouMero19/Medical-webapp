import fs from 'node:fs'
import path from 'node:path'
import { BrowserWindow, dialog, ipcMain } from 'electron'
import { z } from 'zod'
import type {
  ApiResult,
  AppointmentStatus,
  Role,
  SessionUser
} from '../../shared/types'
import { ClinicDatabase } from '../services/database'
import { BackupService } from '../services/backup'

const text = z.string().trim()
const requiredText = text.min(1)
const password = z.string().min(8)
const roleSchema = z.enum(['doctor', 'assistant'])
const statusSchema = z.enum([
  'scheduled',
  'confirmed',
  'arrived',
  'in_progress',
  'completed',
  'cancelled',
  'missed'
])

const patientSchema = z.object({
  id: z.string().uuid().optional(),
  firstName: requiredText,
  lastName: requiredText,
  phone: z.string().default(''),
  email: z.string().default(''),
  dateOfBirth: z.string().nullable().optional(),
  gender: z.string().nullable().optional(),
  address: z.string().default(''),
  occupation: z.string().default(''),
  emergencyContact: z.string().default(''),
  allergies: z.string().default(''),
  chronicConditions: z.string().default(''),
  medications: z.string().default(''),
  medicalNotes: z.string().default('')
})

const appointmentSchema = z.object({
  id: z.string().uuid().optional(),
  patientId: z.string().uuid().nullable().optional(),
  guestName: z.string().default(''),
  guestPhone: z.string().default(''),
  startAt: requiredText,
  durationMinutes: z.number().int().min(10).max(480),
  reason: requiredText,
  notes: z.string().default('')
}).superRefine((input, context) => {
  if (!input.patientId && !input.guestName.trim()) {
    context.addIssue({
      code: 'custom',
      path: ['guestName'],
      message: 'Indiquez le nom du patient sans dossier.'
    })
  }
})

const visitSchema = z.object({
  id: z.string().uuid().optional(),
  patientId: z.string().uuid(),
  appointmentId: z.string().uuid().nullable().optional(),
  visitDate: requiredText,
  symptoms: z.string().default(''),
  diagnosis: requiredText,
  clinicalNotes: z.string().default(''),
  followUpDate: z.string().nullable().optional(),
  status: z.enum(['draft', 'completed']),
  teeth: z.array(z.object({
    toothCode: requiredText,
    condition: z.string().default(''),
    treatment: z.string().default(''),
    notes: z.string().default('')
  })),
  procedures: z.array(z.object({
    procedureId: z.string().uuid().nullable().optional(),
    description: requiredText,
    quantity: z.number().int().min(1).max(50),
    unitPriceMinor: z.number().int().min(0)
  }))
})

type HandlerContext = {
  database: ClinicDatabase
  backup: BackupService
  window: BrowserWindow
  getSession: () => SessionUser | null
  setSession: (session: SessionUser | null) => void
  scheduleAutomaticBackup: () => void
}

function ok<T>(data: T): ApiResult<T> {
  return { ok: true, data }
}

function failure(error: unknown): ApiResult<never> {
  let message = error instanceof Error ? error.message : 'Une erreur inattendue est survenue.'
  if (message.includes('UNIQUE constraint failed: users.username')) {
    message = 'Ce nom d’utilisateur existe déjà.'
  } else if (message.includes('UNIQUE constraint failed: procedures.code')) {
    message = 'Ce code d’acte existe déjà.'
  } else if (error instanceof z.ZodError) {
    message = error.issues[0]?.message || 'Données invalides.'
  }
  return { ok: false, error: message }
}

function register<TInput, TOutput>(
  channel: string,
  callback: (input: TInput) => Promise<TOutput> | TOutput
): void {
  ipcMain.handle(channel, async (_event, input: TInput) => {
    try {
      return ok(await callback(input))
    } catch (error) {
      return failure(error)
    }
  })
}

export function registerIpcHandlers(context: HandlerContext): void {
  const {
    database,
    backup,
    window,
    getSession,
    setSession,
    scheduleAutomaticBackup
  } = context

  const requireUser = (): SessionUser => {
    const session = getSession()
    if (!session) throw new Error('Votre session a expiré. Reconnectez-vous.')
    return session
  }
  const requireDoctor = (): SessionUser => {
    const session = requireUser()
    if (session.role !== 'doctor') throw new Error('Action réservée au docteur.')
    return session
  }
  const changed = (): void => scheduleAutomaticBackup()

  register('app:bootstrap', () => ({
    needsSetup: !database.hasUsers(),
    session: getSession(),
    clinic: database.hasUsers() ? database.getSettings() : null
  }))

  register('auth:setup', (raw: unknown) => {
    const input = z.object({
      clinicName: requiredText,
      doctorName: requiredText,
      username: requiredText.min(3),
      password,
      phone: z.string().optional(),
      address: z.string().optional()
    }).parse(raw)
    const session = database.setup(input)
    setSession(session)
    changed()
    return session
  })

  register('auth:login', (raw: unknown) => {
    const input = z.object({ username: requiredText, password: z.string() }).parse(raw)
    const session = database.authenticate(input.username, input.password)
    if (!session) {
      database.audit(null, 'auth.login_failed', 'user', null, {
        username: input.username
      })
      throw new Error('Nom d’utilisateur ou mot de passe incorrect.')
    }
    setSession(session)
    database.audit(session.id, 'auth.login', 'user', session.id, {})
    return session
  })

  register('auth:logout', () => {
    const session = getSession()
    if (session) database.audit(session.id, 'auth.logout', 'user', session.id, {})
    setSession(null)
  })

  register('auth:lock', () => {
    const session = getSession()
    if (session) database.audit(session.id, 'auth.lock', 'user', session.id, {})
    setSession(null)
  })

  register('dashboard:get', () => {
    requireUser()
    return database.dashboard()
  })

  register('patients:list', (raw: unknown) => {
    requireUser()
    const input = z.object({
      query: z.string().optional(),
      archived: z.boolean().optional()
    }).optional().parse(raw)
    return database.listPatients(input?.query, input?.archived)
  })

  register('patients:get', (raw: unknown) => {
    const session = requireUser()
    const id = z.string().uuid().parse(raw)
    return database.getPatient(id, session)
  })

  register('patients:create', (raw: unknown) => {
    const session = requireUser()
    const id = database.createPatient(patientSchema.parse(raw), session)
    changed()
    return { id }
  })

  register('patients:update', (raw: unknown) => {
    const session = requireUser()
    const input = patientSchema.extend({ id: z.string().uuid() }).parse(raw)
    database.updatePatient(input.id, input, session)
    changed()
  })

  register('patients:archive', (raw: unknown) => {
    const session = requireDoctor()
    const input = z.object({
      id: z.string().uuid(),
      reason: z.string().default(''),
      restore: z.boolean().optional()
    }).parse(raw)
    if (!input.restore && !input.reason.trim()) {
      throw new Error('Indiquez un motif d’archivage.')
    }
    database.archivePatient(input.id, input.reason, Boolean(input.restore), session.id)
    changed()
  })

  register('appointments:list', (raw: unknown) => {
    requireUser()
    const input = z.object({ from: requiredText, to: requiredText }).parse(raw)
    return database.listAppointments(input.from, input.to)
  })

  register('appointments:save', (raw: unknown) => {
    const session = requireUser()
    const id = database.saveAppointment(appointmentSchema.parse(raw), session.id)
    changed()
    return { id }
  })

  register('appointments:status', (raw: unknown) => {
    const session = requireUser()
    const input = z.object({
      id: z.string().uuid(),
      status: statusSchema,
      reason: z.string().optional()
    }).parse(raw)
    database.setAppointmentStatus(
      input.id,
      input.status as AppointmentStatus,
      input.reason || '',
      session.id
    )
    changed()
  })

  register('visits:save', (raw: unknown) => {
    const session = requireDoctor()
    const id = database.saveVisit(visitSchema.parse(raw), session.id)
    changed()
    return { id }
  })

  register('payments:create', (raw: unknown) => {
    const session = requireUser()
    const input = z.object({
      patientId: z.string().uuid(),
      amountMinor: z.number().int().positive(),
      paidAt: requiredText,
      note: z.string().optional()
    }).parse(raw)
    const result = database.recordPayment(
      input.patientId,
      input.amountMinor,
      input.paidAt,
      input.note || '',
      session.id
    )
    changed()
    return result
  })

  register('payments:void', (raw: unknown) => {
    const session = requireDoctor()
    const input = z.object({
      id: z.string().uuid(),
      reason: requiredText
    }).parse(raw)
    database.voidPayment(input.id, input.reason, session.id)
    changed()
  })

  register('procedures:list', (raw: unknown) => {
    requireUser()
    return database.listProcedures(z.boolean().optional().parse(raw) || false)
  })

  register('procedures:save', (raw: unknown) => {
    const session = requireDoctor()
    const input = z.object({
      id: z.string().uuid().optional(),
      code: requiredText,
      name: requiredText,
      defaultPriceMinor: z.number().int().min(0)
    }).parse(raw)
    const id = database.saveProcedure(input, session.id)
    changed()
    return { id }
  })

  register('procedures:archive', (raw: unknown) => {
    const session = requireDoctor()
    const input = z.object({
      id: z.string().uuid(),
      restore: z.boolean().optional()
    }).parse(raw)
    database.archiveProcedure(input.id, Boolean(input.restore), session.id)
    changed()
  })

  register('settings:get', () => {
    requireDoctor()
    return database.getSettings()
  })

  register('settings:update', (raw: unknown) => {
    const session = requireDoctor()
    const input = z.object({
      clinicName: z.string().optional(),
      doctorName: z.string().optional(),
      phone: z.string().optional(),
      address: z.string().optional(),
      currency: z.string().optional(),
      locale: z.string().optional()
    }).parse(raw)
    database.updateSettings(input, session.id)
    changed()
  })

  register('users:list', () => {
    requireDoctor()
    return database.listUsers()
  })

  register('auth:list-public-users', () => {
    return database.listPublicUsers()
  })

  register('users:create', (raw: unknown) => {
    const session = requireDoctor()
    const input = z.object({
      username: requiredText.min(3),
      displayName: requiredText,
      password,
      role: roleSchema
    }).parse(raw)
    const id = database.createUser(
      { ...input, role: input.role as Role },
      session.id
    )
    changed()
    return { id }
  })

  register('users:toggle', (raw: unknown) => {
    const session = requireDoctor()
    const input = z.object({
      id: z.string().uuid(),
      isActive: z.boolean()
    }).parse(raw)
    database.toggleUser(input.id, input.isActive, session.id)
    changed()
  })

  register('audit:list', (raw: unknown) => {
    requireDoctor()
    const input = z.object({
      query: z.string().optional(),
      limit: z.number().int().optional()
    }).optional().parse(raw)
    return database.listAudit(input?.query, input?.limit)
  })

  register('backup:choose-folder', async () => {
    requireDoctor()
    const result = await dialog.showOpenDialog(window, {
      title: 'Choisir le dossier de sauvegarde',
      properties: ['openDirectory', 'createDirectory']
    })
    return result.canceled ? null : result.filePaths[0]
  })

  register('backup:configure', async (raw: unknown) => {
    const session = requireDoctor()
    const input = z.object({
      folder: requiredText,
      passphrase: z.string().min(10)
    }).parse(raw)
    if (!fs.existsSync(input.folder)) fs.mkdirSync(input.folder, { recursive: true })
    database.configureBackup(
      path.resolve(input.folder),
      backup.protectPassphrase(input.passphrase),
      session.id
    )
    await backup.createConfigured('manual', session.id)
  })

  register('backup:create', () => {
    const session = requireUser()
    return backup.createConfigured('manual', session.id)
  })

  register('backup:export', async (raw: unknown) => {
    const session = requireDoctor()
    const passphrase = z.string().min(10).parse(raw)
    const result = await dialog.showSaveDialog(window, {
      title: 'Exporter le cabinet',
      defaultPath: `dentia-export-${new Date().toISOString().slice(0, 10)}.dentalbackup`,
      filters: [{ name: 'Sauvegarde Dentia', extensions: ['dentalbackup'] }]
    })
    if (result.canceled || !result.filePath) return null
    return backup.createExport(result.filePath, passphrase, session.id)
  })

  register('backup:restore', async (raw: unknown) => {
    const passphrase = z.object({ passphrase: z.string().min(1) }).parse(raw).passphrase
    const result = await dialog.showOpenDialog(window, {
      title: 'Restaurer un cabinet',
      properties: ['openFile'],
      filters: [{ name: 'Sauvegarde Dentia', extensions: ['dentalbackup'] }]
    })
    if (result.canceled || !result.filePaths[0]) return { restored: false }
    await backup.restore(result.filePaths[0], passphrase)
    setSession(null)
    return { restored: true }
  })

  register('backup:list', () => {
    requireDoctor()
    return database.listBackups()
  })
}
