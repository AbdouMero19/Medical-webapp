import fs from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import type {
  AppointmentStatus,
  OdontogramEffect,
  Procedure,
  SessionUser,
  TreatmentStatus
} from '../src/shared/types'
import { ClinicDatabase } from '../src/main/services/database'

const CONFIRMATION = 'RESET_AND_SEED_DEMO'
const DEMO_PASSWORD = '1234'
const targetDataDirectory = process.env.DENTIA_DATA_DIR

// Electron safeStorage uses Chromium's user-data context on Windows. Point it
// at the real clinic folder before app readiness so the existing key can be
// decrypted by the same Windows profile and storage context as the application.
if (targetDataDirectory) app.setPath('userData', targetDataDirectory)

function localDate(offsetDays = 0): string {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + offsetDays)
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-')
}

function at(offsetDays: number, time: string): string {
  return `${localDate(offsetDays)}T${time}`
}

function archiveActiveDatabase(dataDirectory: string): string {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const archiveDirectory = path.join(dataDirectory, `pre-demo-seed-${timestamp}`)
  fs.mkdirSync(archiveDirectory, { recursive: true })
  for (const filename of ['dentia.sqlite', 'dentia.sqlite.previous', 'dentia.key']) {
    const source = path.join(dataDirectory, filename)
    if (fs.existsSync(source)) fs.copyFileSync(source, path.join(archiveDirectory, filename))
  }
  return archiveDirectory
}

async function seed(): Promise<void> {
  if (process.env.DENTIA_SEED_CONFIRM !== CONFIRMATION) {
    throw new Error(`Set DENTIA_SEED_CONFIRM=${CONFIRMATION} to authorize the demo reset.`)
  }

  const dataDirectory = targetDataDirectory
  if (!dataDirectory) throw new Error('DENTIA_DATA_DIR must point to the active Dentia data folder.')
  const archiveDirectory = archiveActiveDatabase(dataDirectory)
  const database = new ClinicDatabase(dataDirectory)
  await database.open()

  try {
    const beforeUsers = database.listUsers()
    const primaryChief = beforeUsers
      .filter((user) => user.role === 'chief_doctor')
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt))[0]
    if (!primaryChief) throw new Error('No chief-doctor account is available to preserve.')

    const reset = database.resetOperationalDataKeepingPrimaryChief()
    const chiefAccount = database.listUsers().find((user) => user.id === reset.chiefId)
    if (!chiefAccount) throw new Error('The preserved chief-doctor account could not be loaded.')
    const chief: SessionUser = {
      id: chiefAccount.id,
      displayName: chiefAccount.displayName,
      phone: chiefAccount.phone,
      role: 'chief_doctor'
    }

    const staffName = (preferred: string) => preferred.localeCompare(chief.displayName, 'fr', { sensitivity: 'base' }) === 0
      ? `${preferred} (Démo)`
      : preferred
    const linaId = database.createUser({
      displayName: staffName('Dr. Lina Bensalem'),
      phone: '0550 10 20 30',
      password: DEMO_PASSWORD,
      role: 'doctor'
    }, chief.id)
    const karimId = database.createUser({
      displayName: staffName('Dr. Karim Mansouri'),
      phone: '0550 40 50 60',
      password: DEMO_PASSWORD,
      role: 'doctor'
    }, chief.id)
    const assistantId = database.createUser({
      displayName: 'Amel Accueil',
      phone: '0550 70 80 90',
      password: DEMO_PASSWORD,
      role: 'assistant'
    }, chief.id)
    const lina: SessionUser = { id: linaId, displayName: staffName('Dr. Lina Bensalem'), phone: '0550 10 20 30', role: 'doctor' }
    const karim: SessionUser = { id: karimId, displayName: staffName('Dr. Karim Mansouri'), phone: '0550 40 50 60', role: 'doctor' }
    const assistant: SessionUser = { id: assistantId, displayName: 'Amel Accueil', phone: '0550 70 80 90', role: 'assistant' }

    const ensureProcedure = (
      name: string,
      defaultPriceMinor: number,
      odontogramEffect: OdontogramEffect
    ): Procedure => {
      const existing = database.listProcedures(true)
        .find((procedure) => procedure.name.localeCompare(name, 'fr', { sensitivity: 'base' }) === 0)
      if (existing) {
        if (existing.archivedAt) database.archiveProcedure(existing.id, true, chief.id)
        return { ...existing, archivedAt: null }
      }
      const id = database.saveProcedure({ name, defaultPriceMinor, odontogramEffect }, chief.id)
      const created = database.listProcedures(true).find((procedure) => procedure.id === id)
      if (!created) throw new Error(`Procedure ${name} could not be created.`)
      return created
    }

    const procedures = {
      consultation: ensureProcedure('Consultation', 200_000, 'none'),
      scaling: ensureProcedure('Détartrage', 400_000, 'none'),
      whitening: ensureProcedure('Blanchiment dentaire', 2_500_000, 'none'),
      rootCanal: ensureProcedure('Traitement canalaire', 1_200_000, 'root_canal'),
      postCore: ensureProcedure('Tenon et faux-moignon', 800_000, 'post_core'),
      crown: ensureProcedure('Couronne céramique', 2_500_000, 'crown'),
      implant: ensureProcedure('Implant dentaire', 7_000_000, 'implant'),
      extraction: ensureProcedure('Extraction', 500_000, 'extraction'),
      composite: ensureProcedure('Obturation composite', 600_000, 'composite_filling'),
      orthodontic: ensureProcedure('Appareil orthodontique', 1_500_000, 'orthodontic'),
      bridge: ensureProcedure('Bridge céramique', 3_500_000, 'bridge'),
      veneer: ensureProcedure('Facette céramique', 1_800_000, 'veneer')
    }

    const patient = (input: Parameters<ClinicDatabase['createPatient']>[0]) =>
      database.createPatient({ isComplete: true, ...input }, chief)

    const patients = {
      nadia: patient({
        firstName: 'Nadia', lastName: 'Bensalem', phone: '0550 00 00 01', email: 'nadia.demo@example.test',
        dateOfBirth: '1987-03-14', gender: 'female', address: 'Hydra, Alger', occupation: 'Architecte',
        emergencyContact: 'Sofiane — 0550 00 10 01', allergies: 'Pénicilline', chronicConditions: 'Hypertension légère',
        medications: 'Amlodipine 5 mg', medicalNotes: 'Prévenir avant toute prescription antibiotique.'
      }),
      mourad: patient({
        firstName: 'Mourad', lastName: 'Aït Ali', phone: '0550 00 00 02', dateOfBirth: '1978-11-02',
        gender: 'male', address: 'El Biar, Alger', occupation: 'Enseignant', allergies: '', chronicConditions: 'Diabète type 2',
        medications: 'Metformine', medicalNotes: 'Contrôle glycémique avant acte invasif.'
      }),
      samira: patient({
        firstName: 'Samira', lastName: 'Cherif', phone: '0550 00 00 03', dateOfBirth: '1991-07-22',
        gender: 'female', address: 'Kouba, Alger', occupation: 'Comptable', allergies: '', chronicConditions: '', medications: '', medicalNotes: ''
      }),
      walid: patient({ firstName: 'Walid', lastName: 'Benamar', phone: '0550 00 00 04', dateOfBirth: '1984-05-09', gender: 'male', address: 'Bab Ezzouar, Alger' }),
      leila: patient({ firstName: 'Leila', lastName: 'Saadi', phone: '0550 00 00 05', dateOfBirth: '1995-01-17', gender: 'female', address: 'Bir Mourad Raïs, Alger' }),
      youcef: patient({ firstName: 'Youcef', lastName: 'Bouzid', phone: '0550 00 00 06', dateOfBirth: '1989-09-28', gender: 'male', address: 'Dély Ibrahim, Alger' }),
      ines: patient({ firstName: 'Inès', lastName: 'Rahmani', phone: '0550 00 00 07', dateOfBirth: '2002-12-05', gender: 'female', address: 'Draria, Alger' }),
      lyna: patient({ firstName: 'Lyna', lastName: 'Amrane', phone: '0550 00 00 08', dateOfBirth: '1993-06-30', gender: 'female', address: 'Cheraga, Alger' }),
      amina: patient({ firstName: 'Amina', lastName: 'Touati', phone: '0550 00 00 09', dateOfBirth: '1969-04-12', gender: 'female', address: 'Birkhadem, Alger', chronicConditions: 'Asthme' }),
      mehdi: patient({ firstName: 'Mehdi', lastName: 'Zerrouki', phone: '0550 00 00 10', dateOfBirth: '1982-08-19', gender: 'male', address: 'Bordj El Kiffan, Alger' }),
      farid: patient({ firstName: 'Farid', lastName: 'Meziane', phone: '0550 00 00 11', dateOfBirth: '1975-02-23', gender: 'male', address: 'Alger Centre' }),
      sofia: patient({ firstName: 'Sofia', lastName: 'Khelifi', phone: '0550 00 00 12', dateOfBirth: '1998-10-08', gender: 'female', address: 'Béni Messous, Alger' }),
      karimPatient: patient({ firstName: 'Karim', lastName: 'Ouahab', phone: '0550 00 00 13', dateOfBirth: '1990-03-03', gender: 'male', address: 'Hussein Dey, Alger' })
    }

    const makeAppointment = ({
      patientId,
      doctor,
      day,
      time,
      duration = 30,
      reason = '',
      status = 'scheduled',
      notes = ''
    }: {
      patientId: string
      doctor: SessionUser
      day: number
      time: string
      duration?: number
      reason?: string
      status?: AppointmentStatus
      notes?: string
    }): string => {
      const id = database.saveAppointment({
        doctorId: doctor.id,
        patientId,
        startAt: at(day, time),
        durationMinutes: duration,
        reason,
        notes
      }, assistant)
      if (status !== 'scheduled') {
        database.setAppointmentStatus(id, status, status === 'missed' ? 'Patient non présenté' : status === 'cancelled' ? 'Annulé par téléphone' : '', assistant)
      }
      return id
    }

    const createToothTreatment = ({
      patientId,
      doctor,
      procedure,
      toothCode,
      startedDay,
      diagnosis = '',
      status = 'in_progress'
    }: {
      patientId: string
      doctor: SessionUser
      procedure: Procedure
      toothCode: string
      startedDay: number
      diagnosis?: string
      status?: TreatmentStatus
    }): string => database.saveTreatment({
      patientId,
      doctorId: doctor.id,
      diagnosis,
      scope: 'selected',
      startedAt: localDate(startedDay),
      status,
      teeth: [{
        toothCode,
        procedureId: procedure.id,
        procedureName: procedure.name,
        plannedPriceMinor: procedure.defaultPriceMinor
      }]
    }, assistant)

    const createGlobalTreatment = ({
      patientId,
      doctor,
      procedure,
      startedDay,
      diagnosis = ''
    }: {
      patientId: string
      doctor: SessionUser
      procedure: Procedure
      startedDay: number
      diagnosis?: string
    }): string => database.saveTreatment({
      patientId,
      doctorId: doctor.id,
      diagnosis,
      scope: 'all',
      procedureId: procedure.id,
      procedureName: procedure.name,
      plannedPriceMinor: procedure.defaultPriceMinor,
      startedAt: localDate(startedDay),
      status: 'in_progress',
      teeth: []
    }, assistant)

    const addProgress = ({
      patientId,
      treatmentId,
      doctor,
      day,
      notes,
      statusAfter,
      appointmentId,
      nextAppointment
    }: {
      patientId: string
      treatmentId: string
      doctor: SessionUser
      day: number
      notes: string
      statusAfter: 'in_progress' | 'completed'
      appointmentId?: string
      nextAppointment?: { day: number; time: string; duration: number; reason: string }
    }) => {
      const treatment = database.getPatient(patientId, chief).treatments.find((item) => item.id === treatmentId)
      if (!treatment) throw new Error(`Treatment ${treatmentId} could not be loaded.`)
      database.addTreatmentProgress({
        treatmentId,
        appointmentId: appointmentId || null,
        progressDate: localDate(day),
        generalNotes: notes,
        statusAfter,
        teeth: treatment.teeth.map((tooth) => ({
          treatmentToothId: tooth.id,
          toothCode: tooth.toothCode,
          notes: '',
          statusAfter: statusAfter === 'completed' ? 'completed' : 'in_progress'
        })),
        nextAppointment: nextAppointment ? {
          startAt: at(nextAppointment.day, nextAppointment.time),
          durationMinutes: nextAppointment.duration,
          reason: nextAppointment.reason
        } : undefined
      }, doctor)
    }

    const pay = (
      patientId: string,
      doctor: SessionUser,
      treatmentId: string,
      amountMinor: number,
      day: number,
      note: string
    ) => database.recordPayment(
      patientId,
      doctor.id,
      amountMinor,
      localDate(day),
      note,
      [{ treatmentId, amountMinor }],
      assistant
    )

    // Nadia: three compatible visual acts on tooth 36 demonstrate stacking.
    const nadiaRoot = createToothTreatment({ patientId: patients.nadia, doctor: lina, procedure: procedures.rootCanal, toothCode: '36', startedDay: -70, diagnosis: 'Pulpite irréversible' })
    addProgress({ patientId: patients.nadia, treatmentId: nadiaRoot, doctor: lina, day: -62, notes: 'Mise en forme et obturation canalaire terminées.', statusAfter: 'completed' })
    const nadiaPost = createToothTreatment({ patientId: patients.nadia, doctor: lina, procedure: procedures.postCore, toothCode: '36', startedDay: -45 })
    addProgress({ patientId: patients.nadia, treatmentId: nadiaPost, doctor: lina, day: -38, notes: 'Tenon posé, reconstitution du faux-moignon terminée.', statusAfter: 'completed' })
    const nadiaCrown = createToothTreatment({ patientId: patients.nadia, doctor: lina, procedure: procedures.crown, toothCode: '36', startedDay: -20 })
    addProgress({ patientId: patients.nadia, treatmentId: nadiaCrown, doctor: lina, day: -14, notes: 'Préparation périphérique et empreinte numérique réalisées.', statusAfter: 'in_progress', nextAppointment: { day: 7, time: '09:15', duration: 45, reason: 'Pose de la couronne 36' } })
    pay(patients.nadia, lina, nadiaRoot, 600_000, -60, 'Premier acompte endodontie')
    pay(patients.nadia, lina, nadiaRoot, 600_000, -48, 'Solde endodontie')
    pay(patients.nadia, lina, nadiaPost, 200_000, -36, 'Acompte tenon')
    pay(patients.nadia, lina, nadiaPost, 200_000, -22, 'Deuxième acompte tenon')

    const nadiaToday = makeAppointment({ patientId: patients.nadia, doctor: lina, day: 0, time: '09:15', duration: 45, reason: 'Essayage couronne 36', status: 'confirmed' })
    void nadiaToday

    // Mourad: a completed appointment linked to a completed global treatment.
    const mouradTreatment = createGlobalTreatment({ patientId: patients.mourad, doctor: chief, procedure: procedures.scaling, startedDay: 0, diagnosis: 'Tartre supra-gingival généralisé' })
    const mouradAppointment = makeAppointment({ patientId: patients.mourad, doctor: chief, day: 0, time: '08:30', duration: 45, reason: 'Détartrage complet', status: 'confirmed' })
    addProgress({ patientId: patients.mourad, treatmentId: mouradTreatment, doctor: chief, day: 0, notes: 'Détartrage ultrasonique et polissage terminés.', statusAfter: 'completed', appointmentId: mouradAppointment })
    pay(patients.mourad, chief, mouradTreatment, 400_000, 0, 'Règlement intégral')

    // Samira: implant in progress with a substantial outstanding balance.
    const samiraImplant = createToothTreatment({ patientId: patients.samira, doctor: chief, procedure: procedures.implant, toothCode: '46', startedDay: -90, diagnosis: 'Édentement unitaire 46' })
    addProgress({ patientId: patients.samira, treatmentId: samiraImplant, doctor: chief, day: -75, notes: 'Implant posé, stabilité primaire satisfaisante.', statusAfter: 'in_progress' })
    addProgress({ patientId: patients.samira, treatmentId: samiraImplant, doctor: chief, day: -30, notes: 'Contrôle d’ostéointégration favorable.', statusAfter: 'in_progress' })
    pay(patients.samira, chief, samiraImplant, 1_000_000, -89, 'Acompte implant')
    pay(patients.samira, chief, samiraImplant, 1_000_000, -60, 'Deuxième versement implant')
    pay(patients.samira, chief, samiraImplant, 1_000_000, -30, 'Troisième versement implant')
    makeAppointment({ patientId: patients.samira, doctor: chief, day: 0, time: '09:30', duration: 30, reason: 'Contrôle implant 46', status: 'confirmed' })

    const walidExtraction = createToothTreatment({ patientId: patients.walid, doctor: karim, procedure: procedures.extraction, toothCode: '18', startedDay: -28, diagnosis: 'Dent de sagesse enclavée' })
    const walidPastAppointment = makeAppointment({ patientId: patients.walid, doctor: karim, day: -28, time: '11:00', duration: 45, reason: 'Extraction 18', status: 'confirmed' })
    addProgress({ patientId: patients.walid, treatmentId: walidExtraction, doctor: karim, day: -28, notes: 'Extraction réalisée sans complication.', statusAfter: 'completed', appointmentId: walidPastAppointment })
    pay(patients.walid, karim, walidExtraction, 500_000, -28, 'Règlement extraction')

    const leilaComposite = createToothTreatment({ patientId: patients.leila, doctor: lina, procedure: procedures.composite, toothCode: '11', startedDay: -12, diagnosis: 'Carie proximale débutante' })
    addProgress({ patientId: patients.leila, treatmentId: leilaComposite, doctor: lina, day: -12, notes: 'Éviction carieuse et restauration composite.', statusAfter: 'completed' })
    pay(patients.leila, lina, leilaComposite, 200_000, -12, 'Premier versement composite')
    pay(patients.leila, lina, leilaComposite, 200_000, -5, 'Deuxième versement composite')
    makeAppointment({ patientId: patients.leila, doctor: lina, day: 0, time: '10:30', duration: 30, reason: 'Contrôle composite 11' })

    const youcefWhitening = createGlobalTreatment({ patientId: patients.youcef, doctor: karim, procedure: procedures.whitening, startedDay: -8, diagnosis: '' })
    addProgress({ patientId: patients.youcef, treatmentId: youcefWhitening, doctor: karim, day: -8, notes: 'Première séance réalisée, teinte initiale documentée.', statusAfter: 'in_progress' })
    pay(patients.youcef, karim, youcefWhitening, 500_000, -8, 'Acompte blanchiment')
    pay(patients.youcef, karim, youcefWhitening, 500_000, -2, 'Deuxième versement blanchiment')
    makeAppointment({ patientId: patients.youcef, doctor: karim, day: 0, time: '10:30', duration: 45, reason: 'Deuxième séance de blanchiment', status: 'confirmed' })

    const inesOrtho = createToothTreatment({ patientId: patients.ines, doctor: chief, procedure: procedures.orthodontic, toothCode: '13', startedDay: -40, diagnosis: 'Encombrement antérieur léger' })
    addProgress({ patientId: patients.ines, treatmentId: inesOrtho, doctor: chief, day: -35, notes: 'Bracket posé et arc initial installé.', statusAfter: 'in_progress' })
    pay(patients.ines, chief, inesOrtho, 300_000, -35, 'Acompte orthodontie')
    makeAppointment({ patientId: patients.ines, doctor: chief, day: 0, time: '15:00', duration: 30, reason: 'Activation orthodontique', status: 'confirmed' })

    const lynaBridge = createToothTreatment({ patientId: patients.lyna, doctor: lina, procedure: procedures.bridge, toothCode: '24', startedDay: -55, diagnosis: 'Édentement secteur 24' })
    const lynaPastAppointment = makeAppointment({ patientId: patients.lyna, doctor: lina, day: -14, time: '16:00', duration: 60, reason: 'Pose bridge secteur 24', status: 'confirmed' })
    addProgress({ patientId: patients.lyna, treatmentId: lynaBridge, doctor: lina, day: -14, notes: 'Bridge essayé, ajusté puis scellé.', statusAfter: 'completed', appointmentId: lynaPastAppointment })
    pay(patients.lyna, lina, lynaBridge, 1_000_000, -50, 'Acompte bridge')
    pay(patients.lyna, lina, lynaBridge, 1_000_000, -30, 'Deuxième versement bridge')
    pay(patients.lyna, lina, lynaBridge, 1_500_000, -14, 'Solde bridge')
    makeAppointment({ patientId: patients.lyna, doctor: lina, day: 0, time: '16:00', duration: 30, reason: 'Contrôle du bridge 24' })

    const sofiaVeneer = createToothTreatment({ patientId: patients.sofia, doctor: karim, procedure: procedures.veneer, toothCode: '21', startedDay: -6, diagnosis: 'Dyschromie de 21' })
    addProgress({ patientId: patients.sofia, treatmentId: sofiaVeneer, doctor: karim, day: -6, notes: 'Préparation minimale et empreinte réalisées.', statusAfter: 'in_progress' })
    makeAppointment({ patientId: patients.sofia, doctor: karim, day: 0, time: '16:00', duration: 45, reason: 'Essayage facette 21' })

    makeAppointment({ patientId: patients.amina, doctor: chief, day: 0, time: '11:00', duration: 30, reason: 'Douleur molaire', status: 'missed' })
    makeAppointment({ patientId: patients.mehdi, doctor: lina, day: 0, time: '13:30', duration: 30, reason: 'Consultation', status: 'cancelled' })
    makeAppointment({ patientId: patients.farid, doctor: chief, day: 1, time: '09:00', duration: 30, reason: 'Bilan dentaire', status: 'confirmed' })
    makeAppointment({ patientId: patients.karimPatient, doctor: lina, day: 1, time: '09:00', duration: 30, reason: 'Sensibilité au froid' })
    makeAppointment({ patientId: patients.sofia, doctor: karim, day: 2, time: '14:15', duration: 45, reason: 'Pose facette 21', status: 'confirmed' })

    // Creating an appointment without selecting an existing record creates the
    // provisional patient used to demonstrate the "record to complete" workflow.
    database.saveAppointment({
      doctorId: karim.id,
      patientId: null,
      guestFirstName: 'Riad',
      guestLastName: 'Kaci',
      guestPhone: '0550 00 00 14',
      startAt: at(0, '14:00'),
      durationMinutes: 30,
      reason: '',
      notes: 'Premier contact — compléter le dossier à l’arrivée.'
    }, assistant)

    database.checkpoint()
    const allPatients = database.listPatients('', false, chief)
    const payments = database.getPaymentHistory(chief)
    const appointments = database.listAppointments(
      `${localDate(-120)}T00:00`,
      `${localDate(30)}T23:59`,
      chief
    )
    const dashboard = database.dashboard(chief)

    process.stdout.write(`${JSON.stringify({
      ok: true,
      dataDirectory,
      recoveryArchive: archiveDirectory,
      preservedClinic: database.getSettings().clinicName,
      preservedChief: chief.displayName,
      demoPassword: DEMO_PASSWORD,
      demoAccounts: [lina.displayName, karim.displayName, assistant.displayName],
      counts: {
        users: database.listUsers().length,
        patients: allPatients.length,
        incompletePatients: allPatients.filter((item) => item.isIncomplete).length,
        appointments: appointments.length,
        todayAppointments: dashboard.appointments.length,
        payments: payments.payments.length,
        procedures: database.listProcedures().length
      }
    }, null, 2)}\n`)
  } finally {
    database.close()
  }
}

app.whenReady()
  .then(seed)
  .then(() => app.quit())
  .catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.stack || error.message : String(error)}\n`)
    app.exit(1)
  })
