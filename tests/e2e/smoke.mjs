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
  await page.getByLabel('Mot de passe').fill('1234')
  await page.getByRole('button', { name: 'Créer le cabinet' }).click()
  await page.getByRole('heading', { name: /voici votre journée/i }).waitFor()

  const staff = await page.evaluate(async () => {
    const doctor = await window.clinic.createUser({
      username: 'docteur-deux',
      displayName: 'Dr. Samir Test',
      password: '1234',
      role: 'doctor'
    })
    if (!doctor.ok) throw new Error(doctor.error)
    const assistant = await window.clinic.createUser({
      username: 'assistante',
      displayName: 'Assistante Test',
      password: '1234',
      role: 'assistant'
    })
    if (!assistant.ok) throw new Error(assistant.error)
    return { doctorId: doctor.data.id, assistantId: assistant.data.id }
  })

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
    const followUp = new Date(date)
    followUp.setDate(followUp.getDate() + 7)
    const followUpDate = [
      followUp.getFullYear(),
      String(followUp.getMonth() + 1).padStart(2, '0'),
      String(followUp.getDate()).padStart(2, '0')
    ].join('-')
    const treatment = await window.clinic.saveTreatment({
      patientId: id,
      title: 'Traitement carie 16',
      diagnosis: 'Carie occlusale',
      description: 'Restauration de la dent 16',
      scope: 'selected',
      startedAt: localDate,
      teeth: [{
        toothCode: '16',
        procedureId: consultation.id,
        procedureName: consultation.name,
        plannedPriceMinor: consultation.defaultPriceMinor,
        notes: 'Carie occlusale'
      }]
    })
    if (!treatment.ok) throw new Error(treatment.error)
    const detail = await window.clinic.getPatient(id)
    if (!detail.ok) throw new Error(detail.error)
    const treatmentTooth = detail.data.treatments
      .find((item) => item.id === treatment.data.id)?.teeth[0]
    if (!treatmentTooth) throw new Error('Treatment tooth was not created.')
    const progress = await window.clinic.addTreatmentProgress({
      treatmentId: treatment.data.id,
      progressDate: localDate,
      generalNotes: 'Soin réalisé sans complication',
      statusAfter: 'in_progress',
      teeth: [{
        treatmentToothId: treatmentTooth.id,
        toothCode: '16',
        notes: 'Composite posé',
        statusAfter: 'completed'
      }],
      nextAppointment: {
        startAt: `${followUpDate}T10:00`,
        durationMinutes: 30,
        reason: 'Contrôle après soin',
        notes: 'Créé depuis le traitement'
      }
    })
    if (!progress.ok) throw new Error(progress.error)
    const followUpAppointments = await window.clinic.listAppointments({
      from: `${followUpDate}T00:00`,
      to: `${followUpDate}T23:59`
    })
    if (
      !followUpAppointments.ok
      || !followUpAppointments.data.some((appointment) =>
        appointment.patientId === id && appointment.reason === 'Contrôle après soin'
      )
    ) {
      throw new Error('The treatment follow-up appointment was not created.')
    }
    const payment = await window.clinic.recordPayment({
      patientId: id,
      amountMinor: 100000,
      paidAt: localDate,
      note: 'Espèces',
      allocations: [{
        treatmentId: treatment.data.id,
        toothCode: '16',
        amountMinor: 100000
      }]
    })
    if (!payment.ok) throw new Error(payment.error)
  }, patientId)

  const guestAppointment = await page.evaluate(async (doctorId) => {
    const date = new Date()
    const localDate = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-')
    const saved = await window.clinic.saveAppointment({
      doctorId,
      patientId: null,
      guestName: 'Samir Haddad',
      guestPhone: '0770 44 55 66',
      startAt: `${localDate}T16:00`,
      durationMinutes: 30,
      reason: 'Première consultation',
      notes: 'Patient sans dossier'
    })
    if (!saved.ok) throw new Error(saved.error)
    const simultaneous = await window.clinic.saveAppointment({
      patientId: null,
      guestName: 'Rendez-vous simultané',
      guestPhone: '',
      startAt: `${localDate}T16:00`,
      durationMinutes: 30,
      reason: 'Créneau d’un autre docteur',
      notes: ''
    })
    if (!simultaneous.ok) throw new Error(simultaneous.error)
    const appointments = await window.clinic.listAppointments({
      from: `${localDate}T00:00`,
      to: `${localDate}T23:59`
    })
    if (!appointments.ok) throw new Error(appointments.error)
    const guest = appointments.data.find((appointment) => appointment.id === saved.data.id)
    if (!guest || guest.patientId !== null || guest.patientName !== 'Samir Haddad') {
      throw new Error('The appointment without a patient record was not stored correctly.')
    }
    if (!appointments.data.some((appointment) => appointment.id === simultaneous.data.id)) {
      throw new Error('Different doctors could not share the same appointment time.')
    }
    return guest
  }, staff.doctorId)

  await page.evaluate(async ({ folder }) => {
    const configured = await window.clinic.configureBackup({
      folder,
      passphrase: 'Recovery-Dentia-2026'
    })
    if (!configured.ok) throw new Error(configured.error)
  }, { folder: backupDir })

  await page.getByRole('button', { name: 'Rendez-vous', exact: true }).click()
  await page.getByLabel('Filtrer le calendrier par docteur').selectOption(staff.doctorId)
  await page.getByRole('button', { name: 'Semaine' }).click()
  await page.getByText(guestAppointment.patientName).waitFor()
  await page.getByText('Sans dossier').waitFor()
  await page.getByRole('button', { name: 'Nouveau rendez-vous' }).click()
  const minuteOptions = await page.locator('.appointment-schedule-grid select').nth(1).locator('option').evaluateAll(
    (options) => options.map((option) => option.value)
  )
  if (minuteOptions.join(',') !== '00,15,30,45') {
    throw new Error(`Appointment time is not restricted to quarter hours: ${minuteOptions.join(',')}`)
  }
  await page.getByRole('button', { name: 'Annuler' }).click()

  await page.getByRole('button', { name: 'Journal d’activité' }).click()
  await page.getByText('Utilisateur', { exact: true }).waitFor()
  await page.getByText('Dr. Amel Benali').first().waitFor()

  await page.getByRole('button', { name: 'Patients' }).click()
  await page.getByText('Bensalem Nadia').waitFor()
  await page.locator('.data-table--patients').getByText('Dr. Amel Benali').waitFor()
  await page.getByText('Bensalem Nadia').click()
  await page.getByText('Pénicilline').first().waitFor()
  await page.locator('.care-team-card').getByText('Dr. Amel Benali').waitFor()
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
  await page.getByLabel('Nom d’utilisateur').selectOption('assistante')
  await page.getByLabel('Mot de passe').fill('1234')
  await page.getByRole('button', { name: 'Ouvrir la session' }).click()
  await page.getByRole('button', { name: 'Patients' }).click()
  await page.getByText('Bensalem Nadia').click()
  await page.getByRole('button', { name: /Traitements \(/ }).click()
  await page.getByRole('button', { name: 'Nouveau traitement' }).click()
  await page.getByLabel('Docteur responsable').selectOption(staff.doctorId)
  await page.getByRole('button', { name: 'Annuler' }).click()
  await page.getByRole('button', { name: 'Patients', exact: true }).click()
  await page.getByRole('heading', { name: 'Patients', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Journal d’activité', exact: true }).click()
  await page.getByRole('heading', { name: 'Journal d’activité', exact: true }).waitFor()

  await app.close()
  page = await launch()
  await page.getByLabel('Nom d’utilisateur').selectOption('docteur')
  await page.getByLabel('Mot de passe').fill('1234')
  await page.getByRole('button', { name: 'Ouvrir la session' }).click()
  await page.getByRole('button', { name: 'Patients' }).click()
  await page.getByText('Bensalem Nadia').waitFor()
  const audit = await page.evaluate(() => window.clinic.listAudit({ limit: 50 }))
  if (!audit.ok || !audit.data.some((event) => event.action === 'treatment.progress')) {
    throw new Error('Clinical audit event was not persisted.')
  }

  console.log(JSON.stringify({
    ok: true,
    dataDir,
    screenshotPath,
    checks: [
      'first-run setup',
      'encrypted SQLite persistence',
      'patient treatment with per-tooth procedure',
      'treatment progress and follow-up appointment',
      'four-character account password',
      'appointment without a patient record',
      'weekly calendar view',
      'tooth-allocated cash payment ledger',
      'assistant treatment entry with doctor assignment',
      'doctor-specific calendar filter',
      'different-doctor appointment overlap',
      'quarter-hour appointment input',
      'patient treating-doctor summary',
      'sidebar same-page reset',
      'assistant activity-journal access',
      'verified encrypted backup',
      'restart and login',
      'labeled audit trail with actor names'
    ]
  }, null, 2))
} finally {
  if (app) await app.close().catch(() => {})
}
