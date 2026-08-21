import { contextBridge, ipcRenderer } from 'electron'
import type { ClinicApi } from '../shared/types'

const invoke = <T>(channel: string, input?: unknown): Promise<T> =>
  ipcRenderer.invoke(channel, input)

const api: ClinicApi = {
  bootstrap: () => invoke('app:bootstrap'),
  activateDeveloperAccess: (code) => invoke('auth:activate-developer-access', code),
  setup: (input) => invoke('auth:setup', input),
  login: (input) => invoke('auth:login', input),
  logout: () => invoke('auth:logout'),
  lock: () => invoke('auth:lock'),
  dashboard: () => invoke('dashboard:get'),
  listPatients: (input) => invoke('patients:list', input),
  getPatient: (id) => invoke('patients:get', id),
  createPatient: (input) => invoke('patients:create', input),
  updatePatient: (input) => invoke('patients:update', input),
  archivePatient: (input) => invoke('patients:archive', input),
  listAppointments: (input) => invoke('appointments:list', input),
  saveAppointment: (input) => invoke('appointments:save', input),
  setAppointmentStatus: (input) => invoke('appointments:status', input),
  saveTreatment: (input) => invoke('treatments:save', input),
  deleteTreatment: (id) => invoke('treatments:delete', id),
  addTreatmentProgress: (input) => invoke('treatments:add-progress', input),
  recordPayment: (input) => invoke('payments:create', input),
  getPaymentHistory: (input) => invoke('payments:history', input),
  getPaymentStats: (input) => invoke('payments:stats', input),
  getInventoryOverview: (input) => invoke('inventory:overview', input),
  saveInventoryItem: (input) => invoke('inventory:save', input),
  adjustInventoryQuantity: (input) => invoke('inventory:adjust', input),
  deleteInventoryItem: (id) => invoke('inventory:delete', id),
  listProcedures: (includeArchived) => invoke('procedures:list', includeArchived),
  saveProcedure: (input) => invoke('procedures:save', input),
  archiveProcedure: (input) => invoke('procedures:archive', input),
  getSettings: () => invoke('settings:get'),
  updateSettings: (input) => invoke('settings:update', input),
  listUsers: () => invoke('users:list'),
  listDoctors: () => invoke('users:doctors'),
  listPublicUsers: () => invoke('auth:list-public-users'),
  createUser: (input) => invoke('users:create', input),
  updateOwnProfile: (input) => invoke('users:update-own-profile', input),
  toggleUser: (input) => invoke('users:toggle', input),
  changeUserPassword: (input) => invoke('users:change-password', input),
  listAudit: (input) => invoke('audit:list', input),
  chooseBackupFolder: () => invoke('backup:choose-folder'),
  chooseBackupFile: () => invoke('backup:choose-file'),
  configureBackup: (input) => invoke('backup:configure', input),
  createBackup: () => invoke('backup:create'),
  exportBackup: (password) => invoke('backup:export', password),
  restoreBackup: (input) => invoke('backup:restore', input),
  listBackups: () => invoke('backup:list')
}

contextBridge.exposeInMainWorld('clinic', api)
