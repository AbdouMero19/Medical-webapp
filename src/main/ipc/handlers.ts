import fs from 'node:fs'
import path from 'node:path'
import { createHash, timingSafeEqual } from 'node:crypto'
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
const appointmentDateTime = requiredText.refine(
  (value) => /T(?:[01]\d|2[0-3]):(?:00|15|30|45)(?::00)?$/.test(value),
  'Choisissez une heure par tranche de 15 minutes.'
)
const password = z.string().min(4, 'Le mot de passe doit contenir au moins 4 caractères.')
const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i, 'Couleur de thème invalide.')
const brandThemeSchema = z.object({
  colorContrast: z.number().min(75).max(125).optional(),
  brand: hexColor,
  brandDark: hexColor,
  brandSoft: hexColor,
  accent: hexColor,
  sidebar: hexColor,
  sidebarDeep: hexColor,
  background: hexColor,
  surfaceMuted: hexColor,
  ink: hexColor,
  muted: hexColor,
  muted2: hexColor,
  line: hexColor,
  lineStrong: hexColor,
  tint: hexColor,
  accentSoft: hexColor
})
const logoDataUrl = z.string()
  .max(4_500_000, 'Le logo recadré est trop volumineux.')
  .regex(/^data:image\/(?:png|jpeg|webp);base64,/i, 'Format de logo invalide.')
  .nullable()
const roleSchema = z.enum(['chief_doctor', 'doctor', 'assistant'])
const statusSchema = z.enum([
  'scheduled',
  'confirmed',
  'completed',
  'cancelled',
  'missed'
])
const treatmentStatusSchema = z.enum([
  'planned',
  'in_progress',
  'paused',
  'monitoring',
  'completed',
  'cancelled'
])
const treatmentToothStatusSchema = z.enum(['planned', 'in_progress', 'completed'])
const odontogramEffectSchema = z.enum([
  'none',
  'root_canal',
  'extraction',
  'implant',
  'crown',
  'post_core',
  'veneer',
  'sealant',
  'composite_filling',
  'amalgam_filling',
  'inlay_onlay',
  'orthodontic',
  'bridge',
  'temporary_crown'
])
const developerAccessHash = Buffer.from(
  '4a8c6d77857b73bc88149148ea509d50c6108cc3d3fee24e96e8fbe74b638b07',
  'hex'
)

const patientSchema = z.object({
  id: z.string().uuid().optional(),
  firstName: requiredText,
  lastName: requiredText,
  phone: z.string().default(''),
  isComplete: z.boolean().default(true),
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
  doctorId: z.string().uuid().optional(),
  patientId: z.string().uuid().nullable().optional(),
  guestFirstName: z.string().default(''),
  guestLastName: z.string().default(''),
  guestName: z.string().default(''),
  guestPhone: z.string().default(''),
  startAt: appointmentDateTime,
  durationMinutes: z.number().int().min(10).max(480),
  reason: z.string().default(''),
  notes: z.string().default('')
}).superRefine((input, context) => {
  const hasSeparatedName = input.guestFirstName.trim() && input.guestLastName.trim()
  if (!input.patientId && !hasSeparatedName && !input.guestName.trim()) {
    context.addIssue({
      code: 'custom',
      path: ['guestFirstName'],
      message: 'Indiquez le prénom et le nom du patient.'
    })
  }
  if (!input.patientId && !input.id && !input.guestPhone.trim()) {
    context.addIssue({
      code: 'custom',
      path: ['guestPhone'],
      message: 'Indiquez le numéro de téléphone du patient.'
    })
  }
})

const treatmentSchema = z.object({
  id: z.string().uuid().optional(),
  patientId: z.string().uuid(),
  doctorId: z.string().uuid().optional(),
  title: z.string().default(''),
  diagnosis: z.string().default(''),
  description: z.string().default(''),
  scope: z.enum(['all', 'selected']),
  procedureId: z.string().uuid().nullable().optional(),
  procedureName: z.string().default(''),
  plannedPriceMinor: z.number().int().min(0).default(0),
  startedAt: requiredText,
  status: treatmentStatusSchema.optional(),
  nextAppointment: z.object({
    startAt: appointmentDateTime,
    durationMinutes: z.number().int().min(10).max(480),
    reason: requiredText,
    notes: z.string().default('')
  }).optional(),
  teeth: z.array(z.object({
    toothCode: requiredText,
    procedureId: z.string().uuid().nullable().optional(),
    procedureName: requiredText,
    plannedPriceMinor: z.number().int().min(0),
    notes: z.string().default('')
  }))
}).superRefine((input, context) => {
  if (input.scope === 'all' && !input.procedureName.trim()) {
    context.addIssue({
      code: 'custom',
      path: ['procedureName'],
      message: 'Sélectionnez un acte pour le traitement global.'
    })
  }
  if (input.scope === 'selected' && input.teeth.length !== 1) {
    context.addIssue({
      code: 'custom',
      path: ['teeth'],
      message: 'Sélectionnez exactement une dent pour ce traitement.'
    })
  }
})

const treatmentProgressSchema = z.object({
  treatmentId: z.string().uuid(),
  appointmentId: z.string().uuid().nullable().optional(),
  progressDate: requiredText,
  generalNotes: z.string().default(''),
  statusAfter: treatmentStatusSchema,
  teeth: z.array(z.object({
    treatmentToothId: z.string().uuid().nullable().optional(),
    toothCode: requiredText,
    notes: z.string().default(''),
    statusAfter: treatmentToothStatusSchema
  })),
  nextAppointment: z.object({
    startAt: appointmentDateTime,
    durationMinutes: z.number().int().min(10).max(480),
    reason: requiredText,
    notes: z.string().default('')
  }).optional()
})

const inventoryInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: requiredText,
  category: z.string().default('Consommable'),
  sku: z.string().default(''),
  quantity: z.number().int().min(0).default(0),
  unit: z.string().default('unité'),
  unitPriceMinor: z.number().int().min(0).default(0),
  warningThreshold: z.number().int().min(0).default(5),
  location: z.string().default(''),
  supplier: z.string().default(''),
  expiryDate: z.string().nullable().optional(),
  notes: z.string().default('')
})

const adjustQuantitySchema = z.object({
  id: z.string().uuid(),
  delta: z.number().int(),
  reason: z.string().default('')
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
    message = 'Ce compte existe déjà.'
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
  const requireClinicalUser = (): SessionUser => {
    const session = requireUser()
    if (!['chief_doctor', 'doctor'].includes(session.role)) {
      throw new Error('Action réservée aux docteurs.')
    }
    return session
  }
  const requireChiefDoctor = (): SessionUser => {
    const session = requireUser()
    if (session.role !== 'chief_doctor') {
      throw new Error('Action réservée au chef docteur.')
    }
    return session
  }
  const requireAuditViewer = (): SessionUser => {
    return requireUser()
  }
  const changed = (): void => scheduleAutomaticBackup()
  let activationFailures = 0
  let activationBlockedUntil = 0

  register('app:bootstrap', () => ({
    needsDeveloperAccess: !database.hasUsers() && !database.hasDeveloperAccess(),
    needsSetup: !database.hasUsers(),
    session: getSession(),
    clinic: database.hasUsers() ? database.getSettings() : null
  }))

  register('auth:activate-developer-access', (raw: unknown) => {
    if (database.hasUsers() || database.hasDeveloperAccess()) return
    if (Date.now() < activationBlockedUntil) {
      throw new Error('Trop de tentatives. Réessayez dans quelques instants.')
    }
    const code = z.string().trim().regex(/^\d{5}$/, 'Saisissez le code d’accès à 5 chiffres.').parse(raw)
    const candidate = createHash('sha256').update(code).digest()
    if (!timingSafeEqual(candidate, developerAccessHash)) {
      activationFailures += 1
      if (activationFailures >= 5) {
        activationBlockedUntil = Date.now() + 30_000
        activationFailures = 0
      }
      throw new Error('Code d’accès développeur incorrect.')
    }
    activationFailures = 0
    activationBlockedUntil = 0
    database.grantDeveloperAccess()
  })

  register('auth:setup', (raw: unknown) => {
    const input = z.object({
      clinicName: requiredText,
      doctorName: requiredText,
      password,
      phone: z.string().optional(),
      address: z.string().optional(),
      logoDataUrl: logoDataUrl.optional(),
      useLogoColors: z.boolean().optional(),
      brandTheme: brandThemeSchema.nullable().optional()
    }).parse(raw)
    const session = database.setup(input)
    setSession(session)
    changed()
    return session
  })

  register('auth:login', (raw: unknown) => {
    const input = z.object({ userId: z.string().uuid(), password: z.string() }).parse(raw)
    const session = database.authenticate(input.userId, input.password)
    if (!session) {
      database.audit(null, 'auth.login_failed', 'user', null, {
        userId: input.userId
      })
      throw new Error('Nom ou mot de passe incorrect.')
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
    const session = requireUser()
    return database.dashboard(session)
  })

  register('patients:list', (raw: unknown) => {
    const session = requireUser()
    const input = z.object({
      query: z.string().optional(),
      archived: z.boolean().optional()
    }).optional().parse(raw)
    return database.listPatients(input?.query, input?.archived, session)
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
    const session = requireChiefDoctor()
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
    const session = requireUser()
    const input = z.object({
      from: requiredText,
      to: requiredText,
      doctorId: z.string().uuid().nullable().optional()
    }).parse(raw)
    return database.listAppointments(input.from, input.to, session, input.doctorId)
  })

  register('appointments:save', (raw: unknown) => {
    const session = requireUser()
    const id = database.saveAppointment(appointmentSchema.parse(raw), session)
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
      session
    )
    changed()
  })

  register('treatments:save', (raw: unknown) => {
    const session = requireUser()
    const id = database.saveTreatment(treatmentSchema.parse(raw), session)
    changed()
    return { id }
  })

  register('treatments:delete', (raw: unknown) => {
    const session = requireUser()
    database.deleteTreatment(z.string().uuid().parse(raw), session)
    changed()
  })

  register('treatments:add-progress', (raw: unknown) => {
    const session = requireUser()
    const id = database.addTreatmentProgress(treatmentProgressSchema.parse(raw), session)
    changed()
    return { id }
  })

  register('payments:create', (raw: unknown) => {
    const session = requireUser()
    const input = z.object({
      patientId: z.string().uuid(),
      doctorId: z.string().uuid().optional(),
      amountMinor: z.number().int().positive(),
      paidAt: requiredText,
      note: z.string().optional(),
      allocations: z.array(z.object({
        treatmentId: z.string().uuid(),
        toothCode: z.string().nullable().optional(),
        amountMinor: z.number().int().positive()
      })).optional()
    }).parse(raw)
    const result = database.recordPayment(
      input.patientId,
      input.doctorId,
      input.amountMinor,
      input.paidAt,
      input.note || '',
      input.allocations || [],
      session
    )
    changed()
    return result
  })

  register('payments:history', (raw: unknown) => {
    const session = requireUser()
    const input = z.object({
      doctorId: z.string().uuid().nullable().optional()
    }).optional().parse(raw)
    return database.getPaymentHistory(session, input?.doctorId)
  })

  register('payments:stats', (raw: unknown) => {
    const session = requireClinicalUser()
    const input = z.object({
      doctorId: z.string().uuid().nullable().optional(),
      date: z.string().nullable().optional()
    }).optional().parse(raw)
    return database.getPaymentStats(session, input?.doctorId, input?.date)
  })

  register('inventory:overview', (raw: unknown) => {
    requireUser()
    const input = z.object({
      query: z.string().optional(),
      category: z.string().optional(),
      status: z.string().optional()
    }).optional().parse(raw)
    return database.getInventoryOverview(input)
  })

  register('inventory:save', (raw: unknown) => {
    const session = requireUser()
    const input = inventoryInputSchema.parse(raw)
    const result = database.saveInventoryItem(input, session.id)
    changed()
    return result
  })

  register('inventory:adjust', (raw: unknown) => {
    const session = requireUser()
    const input = adjustQuantitySchema.parse(raw)
    database.adjustInventoryQuantity(input.id, input.delta, input.reason, session.id)
    changed()
  })

  register('inventory:delete', (raw: unknown) => {
    const session = requireChiefDoctor()
    const input = z.string().uuid().parse(raw)
    database.deleteInventoryItem(input, session.id)
    changed()
  })

  register('procedures:list', (raw: unknown) => {
    requireUser()
    return database.listProcedures(z.boolean().optional().parse(raw) || false)
  })

  register('procedures:save', (raw: unknown) => {
    const session = requireChiefDoctor()
    const input = z.object({
      id: z.string().uuid().optional(),
      name: requiredText,
      defaultPriceMinor: z.number().int().min(0),
      odontogramEffect: odontogramEffectSchema.default('none')
    }).parse(raw)
    const id = database.saveProcedure(input, session.id)
    changed()
    return { id }
  })

  register('procedures:archive', (raw: unknown) => {
    const session = requireChiefDoctor()
    const input = z.object({
      id: z.string().uuid(),
      restore: z.boolean().optional()
    }).parse(raw)
    database.archiveProcedure(input.id, Boolean(input.restore), session.id)
    changed()
  })

  register('settings:get', () => {
    requireChiefDoctor()
    return database.getSettings()
  })

  register('settings:update', (raw: unknown) => {
    const session = requireChiefDoctor()
    const input = z.object({
      clinicName: requiredText.optional(),
      doctorName: z.string().optional(),
      phone: z.string().optional(),
      address: z.string().optional(),
      currency: z.string().optional(),
      locale: z.string().optional(),
      logoDataUrl: logoDataUrl.optional(),
      useLogoColors: z.boolean().optional(),
      brandTheme: brandThemeSchema.nullable().optional()
    }).parse(raw)
    database.updateSettings(input, session.id)
    changed()
  })

  register('users:list', () => {
    requireChiefDoctor()
    return database.listUsers()
  })

  register('users:doctors', () => {
    requireUser()
    return database.listDoctors()
  })

  register('auth:list-public-users', () => {
    return database.listPublicUsers()
  })

  register('users:create', (raw: unknown) => {
    const session = requireChiefDoctor()
    const input = z.object({
      displayName: requiredText,
      phone: z.string().max(50).optional(),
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

  register('users:update-own-profile', (raw: unknown) => {
    const session = requireUser()
    const input = z.object({
      displayName: requiredText,
      phone: z.string().max(50).default('')
    }).parse(raw)
    const updated = database.updateOwnProfile(session.id, input)
    setSession(updated)
    changed()
    return updated
  })

  register('users:toggle', (raw: unknown) => {
    const session = requireChiefDoctor()
    const input = z.object({
      id: z.string().uuid(),
      isActive: z.boolean()
    }).parse(raw)
    database.toggleUser(input.id, input.isActive, session.id)
    changed()
  })

  register('users:change-password', (raw: unknown) => {
    const session = requireChiefDoctor()
    const input = z.object({
      id: z.string().uuid(),
      newPassword: password
    }).parse(raw)
    database.changeUserPassword(input.id, input.newPassword, session.id)
    changed()
  })

  register('audit:list', (raw: unknown) => {
    requireAuditViewer()
    const input = z.object({
      query: z.string().optional(),
      limit: z.number().int().optional()
    }).optional().parse(raw)
    return database.listAudit(input?.query, input?.limit)
  })

  register('backup:choose-folder', async () => {
    requireChiefDoctor()
    const result = await dialog.showOpenDialog(window, {
      title: 'Choisir le dossier de sauvegarde',
      properties: ['openDirectory', 'createDirectory']
    })
    return result.canceled ? null : result.filePaths[0]
  })

  register('backup:choose-file', async () => {
    if (database.hasUsers()) requireChiefDoctor()
    const result = await dialog.showOpenDialog(window, {
      title: 'Choisir une sauvegarde à restaurer',
      properties: ['openFile'],
      filters: [{ name: 'Sauvegarde Dentia', extensions: ['dentalbackup'] }]
    })
    return result.canceled ? null : result.filePaths[0] || null
  })

  register('backup:configure', async (raw: unknown) => {
    const session = requireChiefDoctor()
    const input = z.object({
      localFolder: requiredText,
      cloudFolder: text.nullable().optional(),
      password
    }).parse(raw)
    if (!database.verifyUserPassword(session.id, input.password)) {
      throw new Error('Le mot de passe de votre session est incorrect.')
    }
    const localFolder = path.resolve(input.localFolder)
    const cloudFolder = input.cloudFolder ? path.resolve(input.cloudFolder) : null
    if (cloudFolder && cloudFolder.toLowerCase() === localFolder.toLowerCase()) {
      throw new Error('Choisissez deux dossiers différents pour les copies locale et cloud.')
    }
    if (!fs.existsSync(localFolder)) fs.mkdirSync(localFolder, { recursive: true })
    database.configureBackup(
      localFolder,
      cloudFolder,
      backup.protectPassphrase(input.password),
      session.id
    )
    return backup.createConfigured('manual', session.id)
  })

  register('backup:create', () => {
    const session = requireChiefDoctor()
    return backup.createConfigured('manual', session.id)
  })

  register('backup:export', async (raw: unknown) => {
    const session = requireChiefDoctor()
    const currentPassword = password.parse(raw)
    if (!database.verifyUserPassword(session.id, currentPassword)) {
      throw new Error('Le mot de passe de votre session est incorrect.')
    }
    const result = await dialog.showSaveDialog(window, {
      title: 'Exporter le cabinet',
      defaultPath: `dentia-export-${new Date().toISOString().slice(0, 10)}.dentalbackup`,
      filters: [{ name: 'Sauvegarde Dentia', extensions: ['dentalbackup'] }]
    })
    if (result.canceled || !result.filePath) return null
    return backup.createExport(result.filePath, currentPassword, session.id)
  })

  register('backup:restore', async (raw: unknown) => {
    const input = z.object({
      filePath: requiredText,
      backupPassword: password,
      authorizationPassword: password.optional()
    }).parse(raw)
    if (database.hasUsers()) {
      const session = requireChiefDoctor()
      if (!input.authorizationPassword ||
          !database.verifyUserPassword(session.id, input.authorizationPassword)) {
        throw new Error('Le mot de passe de votre session est incorrect.')
      }
    }
    const filePath = path.resolve(input.filePath)
    if (path.extname(filePath).toLowerCase() !== '.dentalbackup' || !fs.existsSync(filePath)) {
      throw new Error('Sélectionnez un fichier de sauvegarde valide.')
    }
    await backup.restore(filePath, input.backupPassword)
    setSession(null)
    return { restored: true }
  })

  register('backup:list', () => {
    requireChiefDoctor()
    return database.listBackups()
  })
}
