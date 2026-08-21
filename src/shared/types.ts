export type Role = 'chief_doctor' | 'doctor' | 'assistant'
export type AppointmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'missed'
export type TreatmentScope = 'all' | 'selected'
export type TreatmentStatus = 'planned' | 'in_progress' | 'paused' | 'monitoring' | 'completed' | 'cancelled'
export type TreatmentToothStatus = 'planned' | 'in_progress' | 'completed'
export type OdontogramEffect =
  | 'none'
  | 'root_canal'
  | 'extraction'
  | 'implant'
  | 'crown'
  | 'post_core'
  | 'veneer'
  | 'sealant'
  | 'composite_filling'
  | 'amalgam_filling'
  | 'inlay_onlay'
  | 'orthodontic'
  | 'bridge'
  | 'temporary_crown'

export interface OdontogramEffectState {
  effect: OdontogramEffect
  status: TreatmentToothStatus
}

export interface SessionUser {
  id: string
  displayName: string
  phone: string
  role: Role
}

export interface PublicUser {
  id: string
  displayName: string
  role: Role
}

export interface BrandTheme {
  colorContrast?: number
  brand: string
  brandDark: string
  brandSoft: string
  accent: string
  sidebar: string
  sidebarDeep: string
  background: string
  surfaceMuted: string
  ink: string
  muted: string
  muted2: string
  line: string
  lineStrong: string
  tint: string
  accentSoft: string
}

export interface ClinicSettings {
  clinicName: string
  doctorName: string
  phone: string
  address: string
  currency: string
  locale: string
  logoDataUrl: string | null
  useLogoColors: boolean
  brandTheme: BrandTheme | null
  backupFolder: string | null
  cloudBackupFolder: string | null
  backupConfigured: boolean
}

export interface BootstrapState {
  needsDeveloperAccess: boolean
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
  lastDoctorName: string | null
  isIncomplete: boolean
  archivedAt: string | null
}

export interface Appointment {
  id: string
  doctorId: string
  doctorName: string
  patientId: string | null
  patientName: string
  patientNumber: string
  phone: string
  patientIncomplete: boolean
  startAt: string
  durationMinutes: number
  reason: string
  notes: string
  status: AppointmentStatus
  cancellationReason: string | null
  createdAt: string
  updatedAt: string
  calendarOrder: number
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
  doctorId: string
  doctorName: string
  patientId: string
  appointmentId: string | null
  visitDate: string
  symptoms: string
  diagnosis: string
  clinicalNotes: string
  followUpDate: string | null
  followUpAppointmentId: string | null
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
  doctorId: string
  doctorName: string
  amountMinor: number
  paidAt: string
  note: string
  receiptNumber: string
  voidedAt: string | null
  voidReason: string | null
  createdByName: string
  allocations: PaymentAllocation[]
}

export interface PaymentAllocation {
  id: string
  treatmentId: string | null
  treatmentTitle: string | null
  toothCode: string | null
  amountMinor: number
  treatmentPriceMinor: number | null
  treatmentPaidTotalMinor: number | null
  treatmentBalanceMinor: number | null
}

export interface PaymentHistoryItem extends Payment {
  patientId: string
  patientName: string
  patientNumber: string
}

export interface PaymentsOverview {
  estimatedTotalMinor: number
  paidTotalMinor: number
  remainingTotalMinor: number
  payments: PaymentHistoryItem[]
}

export interface DoctorPaymentStat {
  doctorId: string
  doctorName: string
  totalPaidMinor: number
  paymentCount: number
  percentage: number
}

export interface PaymentTrendPoint {
  label: string
  dateKey: string
  totalPaidMinor: number
  paymentCount: number
}

export interface PaymentPeriodStats {
  period: 'week' | 'month' | 'year' | 'all' | 'day'
  startDate: string
  endDate: string
  totalPaidMinor: number
  paymentCount: number
  averagePaymentMinor: number
  maxPaymentMinor: number
  distinctPatientCount: number
  doctorBreakdown: DoctorPaymentStat[]
  trend: PaymentTrendPoint[]
}

export interface PaymentStatsOverview {
  week: PaymentPeriodStats
  month: PaymentPeriodStats
  year: PaymentPeriodStats
  all: PaymentPeriodStats
  day: PaymentPeriodStats
  generatedAt: string
}

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock'

export interface InventoryItem {
  id: string
  name: string
  category: string
  sku: string
  quantity: number
  unit: string
  unitPriceMinor: number
  warningThreshold: number
  location: string
  supplier: string
  expiryDate: string | null
  notes: string
  totalValueMinor: number
  status: StockStatus
  createdByName: string
  updatedByName: string
  createdAt: string
  updatedAt: string
}

export interface InventoryInput {
  id?: string
  name: string
  category?: string
  sku?: string
  quantity: number
  unit?: string
  unitPriceMinor: number
  warningThreshold?: number
  location?: string
  supplier?: string
  expiryDate?: string | null
  notes?: string
}

export interface InventoryStats {
  totalItemsCount: number
  totalQuantity: number
  totalValueMinor: number
  lowStockCount: number
  outOfStockCount: number
  expiringSoonCount: number
}

export interface InventoryOverview {
  stats: InventoryStats
  items: InventoryItem[]
  categories: string[]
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
  careTeam: PatientCareDoctor[]
  appointments: Appointment[]
  treatments: Treatment[]
  payments: Payment[]
  charges: Charge[]
}

export interface PatientCareDoctor {
  id: string
  displayName: string
  role: 'chief_doctor' | 'doctor'
  treatmentCount: number
  activeTreatmentCount: number
  lastTreatmentAt: string
}

export interface TreatmentTooth {
  id: string
  toothCode: string
  procedureId: string | null
  procedureName: string
  odontogramEffect: OdontogramEffect
  plannedPriceMinor: number
  status: TreatmentToothStatus
  notes: string
  chargedMinor: number
  paidMinor: number
  balanceMinor: number
}

export interface TreatmentProgressTooth {
  id: string
  treatmentToothId: string | null
  toothCode: string
  notes: string
  statusAfter: TreatmentToothStatus
}

export interface TreatmentProgress {
  id: string
  appointmentId: string | null
  progressDate: string
  generalNotes: string
  statusAfter: TreatmentStatus
  doctorId: string
  doctorName: string
  teeth: TreatmentProgressTooth[]
  createdAt: string
}

export interface Treatment {
  id: string
  patientId: string
  doctorId: string
  doctorName: string
  title: string
  diagnosis: string
  description: string
  scope: TreatmentScope
  procedureId: string | null
  procedureName: string
  plannedPriceMinor: number
  status: TreatmentStatus
  startedAt: string
  completedAt: string | null
  lastProgressAt: string | null
  estimatedTotalMinor: number
  chargedMinor: number
  paidMinor: number
  balanceMinor: number
  teeth: TreatmentTooth[]
  progress: TreatmentProgress[]
  createdAt: string
  updatedAt: string
}

export interface Procedure {
  id: string
  name: string
  defaultPriceMinor: number
  odontogramEffect: OdontogramEffect
  archivedAt: string | null
}

export interface DashboardData {
  todayLabel: string
  appointments: Appointment[]
  counts: {
    today: number
    waiting: number
    confirmed: number
    completed: number
    missed: number
    lastAppointmentEndTime: string | null
  }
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
  displayName: string
  phone: string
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
  cloudCopyStatus?: 'not_configured' | 'success' | 'failed'
  cloudFilePath?: string | null
  cloudErrorMessage?: string | null
}

export type ApiResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string }

export interface SetupInput {
  clinicName: string
  doctorName: string
  password: string
  phone?: string
  address?: string
  logoDataUrl?: string | null
  useLogoColors?: boolean
  brandTheme?: BrandTheme | null
}

export interface PatientInput {
  firstName: string
  lastName: string
  phone: string
  isComplete?: boolean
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
  doctorId?: string
  patientId?: string | null
  guestFirstName?: string
  guestLastName?: string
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
  followUpAppointment?: {
    startAt: string
    durationMinutes: number
    reason: string
    notes?: string
  }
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

export interface TreatmentInput {
  id?: string
  patientId: string
  doctorId?: string
  title?: string
  diagnosis: string
  description?: string
  scope: TreatmentScope
  procedureId?: string | null
  procedureName?: string
  plannedPriceMinor?: number
  startedAt: string
  status?: TreatmentStatus
  nextAppointment?: {
    startAt: string
    durationMinutes: number
    reason: string
    notes?: string
  }
  teeth: Array<{
    toothCode: string
    procedureId?: string | null
    procedureName: string
    plannedPriceMinor: number
    notes?: string
  }>
}

export interface TreatmentProgressInput {
  treatmentId: string
  appointmentId?: string | null
  progressDate: string
  generalNotes?: string
  statusAfter: TreatmentStatus
  teeth: Array<{
    treatmentToothId?: string | null
    toothCode: string
    notes?: string
    statusAfter: TreatmentToothStatus
  }>
  nextAppointment?: {
    startAt: string
    durationMinutes: number
    reason: string
    notes?: string
  }
}

export interface ClinicApi {
  bootstrap: () => Promise<ApiResult<BootstrapState>>
  activateDeveloperAccess: (code: string) => Promise<ApiResult>
  setup: (input: SetupInput) => Promise<ApiResult<SessionUser>>
  login: (input: { userId: string; password: string }) => Promise<ApiResult<SessionUser>>
  logout: () => Promise<ApiResult>
  lock: () => Promise<ApiResult>
  dashboard: () => Promise<ApiResult<DashboardData>>
  listPatients: (input?: { query?: string; archived?: boolean }) => Promise<ApiResult<PatientSummary[]>>
  getPatient: (id: string) => Promise<ApiResult<PatientDetail>>
  createPatient: (input: PatientInput) => Promise<ApiResult<{ id: string }>>
  updatePatient: (input: PatientInput & { id: string }) => Promise<ApiResult>
  archivePatient: (input: { id: string; reason: string; restore?: boolean }) => Promise<ApiResult>
  listAppointments: (input: {
    from: string
    to: string
    doctorId?: string | null
  }) => Promise<ApiResult<Appointment[]>>
  saveAppointment: (input: AppointmentInput) => Promise<ApiResult<{ id: string }>>
  setAppointmentStatus: (input: {
    id: string
    status: AppointmentStatus
    reason?: string
  }) => Promise<ApiResult>
  saveTreatment: (input: TreatmentInput) => Promise<ApiResult<{ id: string }>>
  deleteTreatment: (id: string) => Promise<ApiResult>
  addTreatmentProgress: (input: TreatmentProgressInput) => Promise<ApiResult<{ id: string }>>
  recordPayment: (input: {
    patientId: string
    doctorId?: string
    amountMinor: number
    paidAt: string
    note?: string
    allocations?: Array<{
      treatmentId: string
      toothCode?: string | null
      amountMinor: number
    }>
  }) => Promise<ApiResult<{ id: string; receiptNumber: string }>>
  getPaymentHistory: (input?: { doctorId?: string | null }) => Promise<ApiResult<PaymentsOverview>>
  getPaymentStats: (input?: { doctorId?: string | null; date?: string | null }) => Promise<ApiResult<PaymentStatsOverview>>
  getInventoryOverview: (input?: {
    query?: string
    category?: string
    status?: string
  }) => Promise<ApiResult<InventoryOverview>>
  saveInventoryItem: (input: InventoryInput) => Promise<ApiResult<{ id: string }>>
  adjustInventoryQuantity: (input: {
    id: string
    delta: number
    reason?: string
  }) => Promise<ApiResult>
  deleteInventoryItem: (id: string) => Promise<ApiResult>
  listProcedures: (includeArchived?: boolean) => Promise<ApiResult<Procedure[]>>
  saveProcedure: (input: {
    id?: string
    name: string
    defaultPriceMinor: number
    odontogramEffect: OdontogramEffect
  }) => Promise<ApiResult<{ id: string }>>
  archiveProcedure: (input: { id: string; restore?: boolean }) => Promise<ApiResult>
  getSettings: () => Promise<ApiResult<ClinicSettings>>
  updateSettings: (input: Partial<ClinicSettings>) => Promise<ApiResult>
  listUsers: () => Promise<ApiResult<UserAccount[]>>
  listDoctors: () => Promise<ApiResult<PublicUser[]>>
  listPublicUsers: () => Promise<ApiResult<PublicUser[]>>
  createUser: (input: {
    displayName: string
    phone?: string
    password: string
    role: Role
  }) => Promise<ApiResult<{ id: string }>>
  updateOwnProfile: (input: {
    displayName: string
    phone: string
  }) => Promise<ApiResult<SessionUser>>
  toggleUser: (input: { id: string; isActive: boolean }) => Promise<ApiResult>
  changeUserPassword: (input: { id: string; newPassword: string }) => Promise<ApiResult>
  listAudit: (input?: { query?: string; limit?: number }) => Promise<ApiResult<AuditEvent[]>>
  chooseBackupFolder: () => Promise<ApiResult<string | null>>
  chooseBackupFile: () => Promise<ApiResult<string | null>>
  configureBackup: (input: {
    localFolder: string
    cloudFolder?: string | null
    password: string
  }) => Promise<ApiResult<BackupRecord>>
  createBackup: () => Promise<ApiResult<BackupRecord>>
  exportBackup: (password: string) => Promise<ApiResult<BackupRecord | null>>
  restoreBackup: (input: {
    filePath: string
    backupPassword: string
    authorizationPassword?: string
  }) => Promise<ApiResult<{ restored: boolean }>>
  listBackups: () => Promise<ApiResult<BackupRecord[]>>
}
