import path from 'node:path'
import { app, BrowserWindow, shell } from 'electron'
import type { SessionUser } from '../shared/types'
import { ClinicDatabase } from './services/database'
import { BackupService } from './services/backup'
import { registerIpcHandlers } from './ipc/handlers'
import { DEFAULT_PRODUCT_NAME } from '../shared/branding'

let mainWindow: BrowserWindow | null = null
let database: ClinicDatabase
let backupService: BackupService
let session: SessionUser | null = null
let automaticBackupTimer: NodeJS.Timeout | null = null

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 650,
    show: false,
    backgroundColor: '#f2f6fb',
    title: DEFAULT_PRODUCT_NAME,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false
    }
  })

  window.once('ready-to-show', () => {
    window.maximize()
    window.show()
  })
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event, url) => {
    const allowedDevUrl = process.env.ELECTRON_RENDERER_URL
    if (!allowedDevUrl || !url.startsWith(allowedDevUrl)) event.preventDefault()
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void window.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void window.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
  return window
}

function scheduleAutomaticBackup(): void {
  if (automaticBackupTimer) clearTimeout(automaticBackupTimer)
  automaticBackupTimer = setTimeout(() => {
    if (backupService.getConfiguredPassphrase()) {
      void backupService
        .createConfigured('automatic', session?.id || null)
        .catch(() => {
          // The failed backup is recorded by the service and surfaced in the UI.
        })
    }
  }, 120_000)
}

app.whenReady().then(async () => {
  app.setAppUserModelId('dz.dentalvision.app')

  const userData = process.env.DENTIA_DATA_DIR || app.getPath('userData')
  database = new ClinicDatabase(userData)
  await database.open()
  backupService = new BackupService(database, path.join(userData, 'Recovery'))
  mainWindow = createWindow()

  registerIpcHandlers({
    database,
    backup: backupService,
    window: mainWindow,
    getSession: () => session,
    setSession: (next) => { session = next },
    scheduleAutomaticBackup
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow()
  })
})

app.on('window-all-closed', () => {
  app.quit()
})

app.on('before-quit', () => {
  if (automaticBackupTimer) clearTimeout(automaticBackupTimer)
  database?.close()
})
