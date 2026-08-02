export type Role = 'doctor' | 'assistant'
export type AppointmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'missed'

export interface SessionUser {
  id: string
  username: string
  displayName: string
  role: Role
}

export interface PublicUser {
  id: string
  username: string
  displayName: string
  role: Role
}

export interface ClinicSettings {
  clinicName: string
  doctorName: string
  phone: string
  address: string
  currency: string
  locale: string
  backupFolder: string | null
  backupConfigured: boolean
}

export interface BootstrapState {
  needsSetup: boolean
  session: SessionUser | null
  clinic: ClinicSettings | null
}

export interface PatientSummary {
  id: string
  patientNumber: string
  firstName: string
  lastName: string
  phone: string
  dateOfBirth: string | null
  gender: string | null
  hasMedicalAlert: boolean
  balanceMinor: number
  nextAppointment: string | null
  archivedAt: string | null
}

export interface Appointment {
  id: string
  patientId: string | null
  patientName: string
  patientNumber: string
  phone: string
  startAt: string
  durationMinutes: number
  reason: string
  notes: string
  status: AppointmentStatus
  cancellationReason: string | null
  createdAt: string
  updatedAt: string
}

export interface ToothEntry {
  id: string
  toothCode: string
  condition: string
  treatment: string
  notes: string
}

export interface Visit {
  id: string
  patientId: string
  appointmentId: string | null
  visitDate: string
  symptoms: string
  diagnosis: string
  clinicalNotes: string
  followUpDate: string | null
  status: 'draft' | 'completed'
  teeth: ToothEntry[]
  procedures: VisitProcedure[]
  createdAt: string
  updatedAt: string
}

export interface VisitProcedure {
  id: string
  procedureId: string | null
  description: string
  quantity: number
  unitPriceMinor: number
}

export interface Payment {
  id: string
  amountMinor: number
  paidAt: string
  note: string
  receiptNumber: string
  voidedAt: string | null
  voidReason: string | null
  createdByName: string
}

export interface Charge {
  id: string
  visitId: string | null
  description: string
  amountMinor: number
  createdAt: string
  voidedAt: string | null
}

export interface PatientDetail extends PatientSummary {
  email: string
  address: string
  occupation: string
  emergencyContact: string
  allergies: string
  chronicConditions: string
  medications: string
  medicalNotes: string
  appointments: Appointment[]
  visits: Visit[]
  payments: Payment[]
  charges: Charge[]
}

export interface Procedure {
  id: string
  code: string
  name: string
  defaultPriceMinor: number
  archivedAt: string | null
}

export interface DashboardData {
  todayLabel: string
  appointments: Appointment[]
  counts: {
    today: number
    waiting: number
    completed: number
    missed: number
    patients: number
  }
  outstandingMinor: number
  backup: {
    configured: boolean
    lastSuccessAt: string | null
    lastStatus: string | null
  }
}

export interface AuditEvent {
  id: number
  actorName: string
  actorRole: Role | null
  action: string
  entityType: string
  entityId: string | null
  details: Record<string, unknown>
  occurredAt: string
}

export interface UserAccount {
  id: string
  username: string
  displayName: string
  role: Role
  isActive: boolean
  lastLoginAt: string | null
  createdAt: string
}

export interface BackupRecord {
  id: string
  type: 'automatic' | 'manual' | 'export' | 'pre_restore'
  status: 'success' | 'failed'
  filePath: string | null
  sizeBytes: number | null
  verifiedAt: string | null
  createdAt: string
  errorMessage: string | null
}

export type ApiResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string }

export interface SetupInput {
  clinicName: string
  doctorName: string
  username: string
  password: string
  phone?: string
  address?: string
}

export interface PatientInput {
  firstName: string
  lastName: string
  phone: string
  email?: string
  dateOfBirth?: string | null
  gender?: string | null
  address?: string
  occupation?: string
  emergencyContact?: string
  allergies?: string
  chronicConditions?: string
  medications?: string
  medicalNotes?: string
}

export interface AppointmentInput {
  id?: string
  patientId?: string | null
  guestName?: string
  guestPhone?: string
  startAt: string
  durationMinutes: number
  reason: string
  notes?: string
}

export interface VisitInput {
  id?: string
  patientId: string
  appointmentId?: string | null
  visitDate: string
  symptoms: string
  diagnosis: string
  clinicalNotes?: string
  followUpDate?: string | null
  status: 'draft' | 'completed'
  teeth: Array<{
    toothCode: string
    condition: string
    treatment: string
    notes?: string
  }>
  procedures: Array<{
    procedureId?: string | null
    description: string
    quantity: number
    unitPriceMinor: number
  }>
}

export interface ClinicApi {
  bootstrap: () => Promise<ApiResult<BootstrapState>>
  setup: (input: SetupInput) => Promise<ApiResult<SessionUser>>
  login: (input: { username: string; password: string }) => Promise<ApiResult<SessionUser>>
  logout: () => Promise<ApiResult>
  lock: () => Promise<ApiResult>
  dashboard: () => Promise<ApiResult<DashboardData>>
  listPatients: (input?: { query?: string; archived?: boolean }) => Promise<ApiResult<PatientSummary[]>>
  getPatient: (id: string) => Promise<ApiResult<PatientDetail>>
  createPatient: (input: PatientInput) => Promise<ApiResult<{ id: string }>>
  updatePatient: (input: PatientInput & { id: string }) => Promise<ApiResult>
  archivePatient: (input: { id: string; reason: string; restore?: boolean }) => Promise<ApiResult>
  listAppointments: (input: { from: string; to: string }) => Promise<ApiResult<Appointment[]>>
  saveAppointment: (input: AppointmentInput) => Promise<ApiResult<{ id: string }>>
  setAppointmentStatus: (input: {
    id: string
    status: AppointmentStatus
    reason?: string
  }) => Promise<ApiResult>
  saveVisit: (input: VisitInput) => Promise<ApiResult<{ id: string }>>
  recordPayment: (input: {
    patientId: string
    amountMinor: number
    paidAt: string
    note?: string
  }) => Promise<ApiResult<{ id: string; receiptNumber: string }>>
  voidPayment: (input: { id: string; reason: string }) => Promise<ApiResult>
  listProcedures: (includeArchived?: boolean) => Promise<ApiResult<Procedure[]>>
  saveProcedure: (input: {
    id?: string
    code: string
    name: string
    defaultPriceMinor: number
  }) => Promise<ApiResult<{ id: string }>>
  archiveProcedure: (input: { id: string; restore?: boolean }) => Promise<ApiResult>
  getSettings: () => Promise<ApiResult<ClinicSettings>>
  updateSettings: (input: Partial<ClinicSettings>) => Promise<ApiResult>
  listUsers: () => Promise<ApiResult<UserAccount[]>>
  listPublicUsers: () => Promise<ApiResult<PublicUser[]>>
  createUser: (input: {
    username: string
    displayName: string
    password: string
    role: Role
  }) => Promise<ApiResult<{ id: string }>>
  toggleUser: (input: { id: string; isActive: boolean }) => Promise<ApiResult>
  listAudit: (input?: { query?: string; limit?: number }) => Promise<ApiResult<AuditEvent[]>>
  chooseBackupFolder: () => Promise<ApiResult<string | null>>
  configureBackup: (input: { folder: string; passphrase: string }) => Promise<ApiResult>
  createBackup: () => Promise<ApiResult<BackupRecord>>
  exportBackup: (passphrase: string) => Promise<ApiResult<BackupRecord | null>>
  restoreBackup: (input: { passphrase: string }) => Promise<ApiResult<{ restored: boolean }>>
  listBackups: () => Promise<ApiResult<BackupRecord[]>>
}
