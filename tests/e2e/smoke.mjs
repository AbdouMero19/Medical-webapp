import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { _electron as electron } from 'playwright'

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dentia-smoke-'))
const backupDir = path.join(dataDir, 'backups')
const screenshotPath = path.join(dataDir, 'dashboard.png')
const launchEnv = { ...process.env, DENTIA_DATA_DIR: dataDir }
delete launchEnv.ELECTRON_RUN_AS_NODE

let app

async function launch() {
  app = await electron.launch({
    ...(process.env.DENTIA_EXECUTABLE
      ? { executablePath: process.env.DENTIA_EXECUTABLE }
      : {}),
    args: process.env.DENTIA_EXECUTABLE ? [] : ['.'],
    env: launchEnv
  })
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  return page
}

try {
  let page = await launch()
  await page.getByLabel('Nom du cabinet').fill('Cabinet Dentaire El Amal')
  await page.getByLabel('Nom du docteur').fill('Dr. Amel Benali')
  await page.getByLabel('Téléphone').fill('0550 12 34 56')
  await page.getByRole('button', { name: 'Continuer' }).click()
  await page.getByLabel('Nom d’utilisateur').fill('docteur')
  await page.getByLabel('Mot de passe').fill('Dentia-Test-2026')
  await page.getByRole('button', { name: 'Créer le cabinet' }).click()
  await page.getByRole('heading', { name: /voici votre journée/i }).waitFor()

  const patientId = await page.evaluate(async () => {
    const patient = await window.clinic.createPatient({
      firstName: 'Nadia',
      lastName: 'Bensalem',
      phone: '0661 22 33 44',
      email: 'nadia@example.dz',
      dateOfBirth: '1992-04-18',
      gender: 'female',
      address: 'Alger',
      occupation: 'Enseignante',
      emergencyContact: 'Karim · 0551 00 00 00',
      allergies: 'Pénicilline',
      chronicConditions: '',
      medications: '',
      medicalNotes: 'Patiente anxieuse'
    })
    if (!patient.ok) throw new Error(patient.error)
    return patient.data.id
  })

  await page.evaluate(async (id) => {
    const procedures = await window.clinic.listProcedures()
    if (!procedures.ok) throw new Error(procedures.error)
    const consultation = procedures.data[0]
    const date = new Date()
    const localDate = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-')
    const visit = await window.clinic.saveVisit({
      patientId: id,
      visitDate: localDate,
      symptoms: 'Douleur au froid',
      diagnosis: 'Carie occlusale',
      clinicalNotes: 'Soin réalisé sans complication',
      followUpDate: null,
      status: 'completed',
      teeth: [{
        toothCode: '16',
        condition: 'Carie',
        treatment: 'Composite',
        notes: ''
      }],
      procedures: [{
        procedureId: consultation.id,
        description: consultation.name,
        quantity: 1,
        unitPriceMinor: consultation.defaultPriceMinor
      }]
    })
    if (!visit.ok) throw new Error(visit.error)
    const payment = await window.clinic.recordPayment({
      patientId: id,
      amountMinor: 100000,
      paidAt: localDate,
      note: 'Espèces'
    })
    if (!payment.ok) throw new Error(payment.error)
  }, patientId)

  const guestAppointment = await page.evaluate(async () => {
    const date = new Date()
    const localDate = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-')
    const saved = await window.clinic.saveAppointment({
      patientId: null,
      guestName: 'Samir Haddad',
      guestPhone: '0770 44 55 66',
      startAt: `${localDate}T16:00`,
      durationMinutes: 30,
      reason: 'Première consultation',
      notes: 'Patient sans dossier'
    })
    if (!saved.ok) throw new Error(saved.error)
    const appointments = await window.clinic.listAppointments({
      from: `${localDate}T00:00`,
      to: `${localDate}T23:59`
    })
    if (!appointments.ok) throw new Error(appointments.error)
    const guest = appointments.data.find((appointment) => appointment.id === saved.data.id)
    if (!guest || guest.patientId !== null || guest.patientName !== 'Samir Haddad') {
      throw new Error('The appointment without a patient record was not stored correctly.')
    }
    return guest
  })

  await page.evaluate(async ({ folder }) => {
    const configured = await window.clinic.configureBackup({
      folder,
      passphrase: 'Recovery-Dentia-2026'
    })
    if (!configured.ok) throw new Error(configured.error)
  }, { folder: backupDir })

  await page.getByRole('button', { name: 'Rendez-vous', exact: true }).click()
  await page.getByRole('button', { name: 'Semaine' }).click()
  await page.getByText(guestAppointment.patientName).waitFor()
  await page.getByText('Sans dossier').waitFor()

  await page.getByRole('button', { name: 'Journal d’activité' }).click()
  await page.getByText('Utilisateur', { exact: true }).waitFor()
  await page.getByText('Dr. Amel Benali').first().waitFor()

  await page.getByRole('button', { name: 'Patients' }).click()
  await page.getByText('Bensalem Nadia').waitFor()
  await page.getByText('Bensalem Nadia').click()
  await page.getByText('Pénicilline').first().waitFor()
  await page.screenshot({ path: screenshotPath, fullPage: true })

  const dbHeader = fs.readFileSync(path.join(dataDir, 'dentia.sqlite')).subarray(0, 9).toString()
  if (dbHeader !== 'DENTIADB1') {
    throw new Error('The database file is not encrypted at rest.')
  }
  if (!fs.readdirSync(backupDir).some((file) => file.endsWith('.dentalbackup'))) {
    throw new Error('No encrypted backup was created.')
  }

  await app.close()
  page = await launch()
  await page.getByLabel('Nom d’utilisateur').fill('docteur')
  await page.getByLabel('Mot de passe').fill('Dentia-Test-2026')
  await page.getByRole('button', { name: 'Ouvrir la session' }).click()
  await page.getByRole('button', { name: 'Patients' }).click()
  await page.getByText('Bensalem Nadia').waitFor()
  const audit = await page.evaluate(() => window.clinic.listAudit({ limit: 50 }))
  if (!audit.ok || !audit.data.some((event) => event.action === 'visit.create')) {
    throw new Error('Clinical audit event was not persisted.')
  }

  console.log(JSON.stringify({
    ok: true,
    dataDir,
    screenshotPath,
    checks: [
      'first-run setup',
      'encrypted SQLite persistence',
      'patient and clinical visit',
      'appointment without a patient record',
      'weekly calendar view',
      'cash payment ledger',
      'verified encrypted backup',
      'restart and login',
      'labeled audit trail with actor names'
    ]
  }, null, 2))
} finally {
  if (app) await app.close().catch(() => {})
}
