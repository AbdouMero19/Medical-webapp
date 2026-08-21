import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (value: string) => Buffer.from(value, 'utf8'),
    decryptString: (value: Buffer) => value.toString('utf8')
  }
}))

import type { SessionUser } from '../../src/shared/types'
import { ClinicDatabase } from '../../src/main/services/database'
import { DEFAULT_BRAND_THEME } from '../../src/shared/branding'
import { EncryptedSqlite } from '../../src/main/services/encryptedSqlite'
import { hashPassword } from '../../src/main/services/security'

describe('doctor ownership and role visibility', () => {
  let directory: string
  let database: ClinicDatabase
  let chief: SessionUser
  let doctorA: SessionUser
  let doctorB: SessionUser
  let assistant: SessionUser

  beforeEach(async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dentia-role-test-'))
    database = new ClinicDatabase(directory)
    await database.open()
    expect(database.hasDeveloperAccess()).toBe(false)
    expect(() => database.setup({
      clinicName: 'Cabinet bloqué',
      doctorName: 'Chef bloqué',
      password: '1234'
    })).toThrow(/code d’accès développeur/i)
    database.grantDeveloperAccess()
    expect(database.hasDeveloperAccess()).toBe(true)
    chief = database.setup({
      clinicName: 'Cabinet test',
      doctorName: 'Chef Test',
      password: '1234'
    })
    expect(database.getSettings().clinicName).toBe('Cabinet test')

    const doctorAId = database.createUser({
      displayName: 'Docteur A',
      password: '1234',
      role: 'doctor'
    }, chief.id)
    const doctorBId = database.createUser({
      displayName: 'Docteur B',
      password: '1234',
      role: 'doctor'
    }, chief.id)
    const assistantId = database.createUser({
      displayName: 'Assistante Test',
      password: '1234',
      role: 'assistant'
    }, chief.id)

    doctorA = { id: doctorAId, displayName: 'Docteur A', phone: '', role: 'doctor' }
    doctorB = { id: doctorBId, displayName: 'Docteur B', phone: '', role: 'doctor' }
    assistant = { id: assistantId, displayName: 'Assistante Test', phone: '', role: 'assistant' }
  })

  afterEach(() => {
    database.close()
    fs.rmSync(directory, { recursive: true, force: true })
  })

  it('stores configurable clinic branding inside the encrypted database', async () => {
    const logoDataUrl = 'data:image/png;base64,AA=='
    database.updateSettings({
      clinicName: 'Cabinet personnalisé',
      logoDataUrl,
      useLogoColors: true,
      brandTheme: { ...DEFAULT_BRAND_THEME, brand: '#335577', colorContrast: 119 }
    }, chief.id)
    expect(database.getSettings()).toMatchObject({
      clinicName: 'Cabinet personnalisé',
      logoDataUrl,
      useLogoColors: true,
      brandTheme: { brand: '#335577', colorContrast: 119 }
    })
    database.updateSettings({ clinicName: 'Meridja Dental Center' }, chief.id)
    const localBackupFolder = path.join(directory, 'backups-local')
    const cloudBackupFolder = path.join(directory, 'backups-cloud')
    database.configureBackup(localBackupFolder, cloudBackupFolder, 'protected-secret', chief.id)
    await database.reopen()
    expect(database.getSettings()).toMatchObject({
      clinicName: 'Meridja Dental Center',
      backupFolder: localBackupFolder,
      cloudBackupFolder
    })
  })

  it('uses unique staff names without exposing usernames', () => {
    expect(database.listUsers()[0]).not.toHaveProperty('username')
    expect(database.listPublicUsers()[0]).not.toHaveProperty('username')
    expect(() => database.createUser({
      displayName: 'docteur a',
      password: '1234',
      role: 'doctor'
    }, chief.id)).toThrow(/utilise déjà ce nom/i)

    const updated = database.updateOwnProfile(chief.id, {
      displayName: 'Chef Test Modifié',
      phone: '0550 11 22 33'
    })
    expect(updated).toMatchObject({
      id: chief.id,
      displayName: 'Chef Test Modifié',
      phone: '0550112233'
    })
    expect(database.authenticate(chief.id, '1234')).toMatchObject({
      displayName: 'Chef Test Modifié',
      phone: '0550112233'
    })
  })

  it('clears operational data while retaining clinic configuration and the primary chief', () => {
    database.updateSettings({ clinicName: 'Cabinet à conserver' }, chief.id)
    database.createPatient({
      firstName: 'Patient',
      lastName: 'À supprimer',
      phone: '0550'
    }, chief)

    const result = database.resetOperationalDataKeepingPrimaryChief()

    expect(result).toMatchObject({ chiefId: chief.id, chiefName: chief.displayName, removedUsers: 3 })
    expect(database.getSettings().clinicName).toBe('Cabinet à conserver')
    expect(database.listUsers()).toEqual([expect.objectContaining({
      id: chief.id,
      displayName: chief.displayName,
      role: 'chief_doctor',
      isActive: true,
      lastLoginAt: null
    })])
    expect(database.listPatients('', false, chief)).toEqual([])
    expect(database.listAudit()).toEqual([])
    expect(database.listBackups()).toEqual([])
    expect(database.authenticate(chief.id, '1234')).toMatchObject({ id: chief.id })
  })

  it('stores configurable odontogram effects and snapshots them on tooth treatments', () => {
    expect(database.listProcedures().find((procedure) => procedure.name === 'Traitement canalaire')?.odontogramEffect)
      .toBe('root_canal')
    const implantProcedureId = database.saveProcedure({
      name: 'Implant',
      defaultPriceMinor: 3000000,
      odontogramEffect: 'implant'
    }, chief.id)
    const patientId = database.createPatient({
      firstName: 'Patient',
      lastName: 'Implant',
      phone: ''
    }, chief)
    const treatmentId = database.saveTreatment({
      patientId,
      diagnosis: '',
      scope: 'selected',
      startedAt: '2026-08-04',
      teeth: [{
        toothCode: '11',
        procedureId: implantProcedureId,
        procedureName: 'Implant',
        plannedPriceMinor: 3000000
      }]
    }, chief)
    database.saveProcedure({
      id: implantProcedureId,
      name: 'Implant renommé',
      defaultPriceMinor: 3200000,
      odontogramEffect: 'crown'
    }, chief.id)
    database.saveTreatment({
      id: treatmentId,
      patientId,
      diagnosis: '',
      description: 'Note modifiée après la configuration de l’acte',
      scope: 'selected',
      startedAt: '2026-08-04',
      teeth: [{
        toothCode: '11',
        procedureId: implantProcedureId,
        procedureName: 'Implant renommé',
        plannedPriceMinor: 3200000
      }]
    }, chief)

    expect(database.getPatient(patientId, chief).treatments[0].teeth[0].odontogramEffect)
      .toBe('implant')
  })

  it('replaces an account password without retaining or exposing the previous password', () => {
    expect(database.verifyUserPassword(doctorA.id, '1234')).toBe(true)
    database.changeUserPassword(doctorA.id, '5678', chief.id)
    expect(database.verifyUserPassword(doctorA.id, '1234')).toBe(false)
    expect(database.verifyUserPassword(doctorA.id, '5678')).toBe(true)
    expect(database.authenticate(doctorA.id, '1234')).toBeNull()
    expect(database.authenticate(doctorA.id, '5678')).toMatchObject({ id: doctorA.id })
  })

  it('assigns activity to doctors and scopes regular doctors to their own records', () => {
    expect(chief.role).toBe('chief_doctor')
    expect(database.listDoctors().map((doctor) => doctor.id)).toEqual([
      chief.id,
      doctorA.id,
      doctorB.id
    ])

    const patientId = database.createPatient({
      firstName: 'Nadia',
      lastName: 'Bensalem',
      phone: '0550 00 00 00'
    }, chief)

    const doctorAAppointmentId = database.saveAppointment({
      doctorId: doctorA.id,
      patientId,
      startAt: '2026-08-10T09:00',
      durationMinutes: 30,
      reason: 'Consultation'
    }, assistant)

    database.saveAppointment({
      doctorId: doctorB.id,
      patientId,
      startAt: '2026-08-10T09:00',
      durationMinutes: 30,
      reason: 'Deuxième avis'
    }, assistant)

    expect(() => database.saveAppointment({
      doctorId: doctorA.id,
      patientId,
      startAt: '2026-08-10T09:15',
      durationMinutes: 30,
      reason: 'Chevauchement même docteur'
    }, assistant)).toThrow('chevauche')

    expect(database.listAppointments('2026-08-10T00:00', '2026-08-11T00:00', doctorA)).toHaveLength(1)
    expect(database.listAppointments('2026-08-10T00:00', '2026-08-11T00:00', doctorB)).toHaveLength(1)
    expect(database.listAppointments('2026-08-10T00:00', '2026-08-11T00:00', chief)).toHaveLength(2)
    expect(database.listAppointments(
      '2026-08-10T00:00',
      '2026-08-11T00:00',
      assistant,
      doctorA.id
    )).toHaveLength(1)
    expect(database.listAppointments(
      '2026-08-10T00:00',
      '2026-08-11T00:00',
      chief,
      doctorB.id
    )[0].doctorId).toBe(doctorB.id)
    expect(database.listAppointments(
      '2026-08-10T00:00',
      '2026-08-11T00:00',
      doctorA,
      doctorB.id
    )[0].doctorId).toBe(doctorB.id)

    const treatmentId = database.saveTreatment({
      patientId,
      title: 'Traitement carie 16',
      diagnosis: 'Carie',
      scope: 'selected',
      startedAt: '2026-08-10',
      teeth: [{
        toothCode: '16',
        procedureName: 'Composite',
        plannedPriceMinor: 200000
      }]
    }, doctorA)
    const treatmentToothId = database.getPatient(patientId, doctorA).treatments[0].teeth[0].id
    database.addTreatmentProgress({
      treatmentId,
      appointmentId: doctorAAppointmentId,
      progressDate: '2026-08-10',
      generalNotes: 'Première séance',
      statusAfter: 'in_progress',
      teeth: [{
        treatmentToothId,
        toothCode: '16',
        notes: 'Préparation terminée',
        statusAfter: 'completed'
      }],
      nextAppointment: {
        startAt: '2026-08-17T10:00',
        durationMinutes: 30,
        reason: 'Contrôle'
      }
    }, doctorA)

    database.recordPayment(
      patientId,
      doctorA.id,
      100000,
      '2026-08-10',
      'Espèces',
      [{ treatmentId, toothCode: null, amountMinor: 100000 }],
      assistant
    )

    const doctorAView = database.getPatient(patientId, doctorA)
    const doctorBView = database.getPatient(patientId, doctorB)
    const chiefView = database.getPatient(patientId, chief)
    const assistantView = database.getPatient(patientId, assistant)

    expect(doctorAView.treatments).toHaveLength(1)
    expect(doctorAView.treatments[0].status).toBe('completed')
    expect(doctorAView.appointments.find((appointment) => appointment.id === doctorAAppointmentId)?.status)
      .toBe('completed')
    expect(doctorAView.treatments[0].lastProgressAt).toBe('2026-08-10')
    expect(doctorAView.payments).toHaveLength(1)
    expect(doctorAView.treatments[0]).toMatchObject({
      title: 'Composite',
      chargedMinor: 200000,
      paidMinor: 100000,
      balanceMinor: 100000
    })
    expect(doctorAView.treatments[0].teeth[0]).toMatchObject({
      toothCode: '16',
      status: 'completed',
      chargedMinor: 200000
    })
    expect(doctorAView.payments[0].allocations[0]).toMatchObject({
      treatmentId,
      toothCode: '16',
      amountMinor: 100000
    })
    expect(doctorBView.treatments).toHaveLength(0)
    expect(doctorBView.payments).toHaveLength(0)
    expect(chiefView.treatments[0].doctorName).toBe('Docteur A')
    expect(chiefView.payments[0].doctorName).toBe('Docteur A')
    expect(assistantView.treatments[0].progress).toHaveLength(1)
    expect(assistantView.treatments[0].diagnosis).toBe('Carie')
    expect(assistantView.careTeam[0]).toMatchObject({
      id: doctorA.id,
      displayName: 'Docteur A',
      treatmentCount: 1
    })
    expect(assistantView.payments).toHaveLength(1)

    const doctorPayments = database.getPaymentHistory(doctorA)
    expect(doctorPayments).toMatchObject({
      estimatedTotalMinor: 200000,
      paidTotalMinor: 100000,
      remainingTotalMinor: 100000
    })
    expect(doctorPayments.payments).toHaveLength(1)

    const paymentStats = database.getPaymentStats(chief)
    expect(paymentStats.all.totalPaidMinor).toBe(100000)
    expect(paymentStats.all.paymentCount).toBe(1)
    expect(paymentStats.all.doctorBreakdown.find((d) => d.doctorId === doctorA.id)?.totalPaidMinor).toBe(100000)

    const doctorAStats = database.getPaymentStats(doctorA)
    expect(doctorAStats.all.totalPaidMinor).toBe(100000)
    expect(() => database.getPaymentStats(assistant)).toThrow('Les statistiques financières sont réservées aux docteurs.')
    expect(doctorPayments.payments[0]).toMatchObject({
      patientId,
      patientName: 'Nadia Bensalem',
      doctorId: doctorA.id,
      amountMinor: 100000
    })
    expect(doctorPayments.payments[0].allocations[0]).toMatchObject({
      treatmentId,
      treatmentBalanceMinor: 100000
    })
    expect(database.getPaymentHistory(doctorB).payments).toHaveLength(0)
    expect(database.getPaymentHistory(chief).payments).toHaveLength(1)
    expect(database.getPaymentHistory(chief, doctorB.id).payments).toHaveLength(0)
    expect(database.getPaymentHistory(assistant).payments).toHaveLength(1)

    const auditActions = database.listAudit().map((event) => event.action)
    expect(auditActions).toContain('appointment.create')
    expect(auditActions).toContain('appointment.status')
    expect(auditActions).toContain('treatment.create')
    expect(auditActions).toContain('treatment.progress')
    expect(auditActions).toContain('payment.create')
    expect(auditActions.some((action) => action.startsWith('patient.'))).toBe(false)
    expect(auditActions.some((action) => action.startsWith('user.'))).toBe(false)
  })

  it('supports multiple chief doctors and creates provisional patient records from appointments', () => {
    const secondChiefId = database.createUser({
      displayName: 'Chef Deux',
      password: '1234',
      role: 'chief_doctor'
    }, chief.id)
    expect(database.listUsers().filter((user) => user.role === 'chief_doctor').map((user) => user.id))
      .toEqual(expect.arrayContaining([chief.id, secondChiefId]))

    const appointmentId = database.saveAppointment({
      doctorId: doctorA.id,
      patientId: null,
      guestFirstName: 'Samir',
      guestLastName: 'Haddad',
      guestPhone: '0770 44 55 66',
      startAt: '2026-08-12T09:00',
      durationMinutes: 30,
      reason: ''
    }, assistant)
    const appointment = database.listAppointments(
      '2026-08-12T00:00',
      '2026-08-13T00:00',
      assistant,
      doctorA.id
    ).find((item) => item.id === appointmentId)

    expect(appointment).toMatchObject({
      patientName: 'Samir Haddad',
      phone: '0770445566',
      patientIncomplete: true
    })
    expect(appointment?.patientId).toBeTruthy()
    const provisionalPatient = database.getPatient(appointment!.patientId!, chief)
    expect(provisionalPatient.isIncomplete).toBe(true)

    database.updatePatient(provisionalPatient.id, {
      firstName: provisionalPatient.firstName,
      lastName: provisionalPatient.lastName,
      phone: provisionalPatient.phone,
      address: 'Alger',
      isComplete: false
    }, chief)
    expect(database.getPatient(provisionalPatient.id, chief).isIncomplete).toBe(true)

    database.updatePatient(provisionalPatient.id, {
      firstName: provisionalPatient.firstName,
      lastName: provisionalPatient.lastName,
      phone: provisionalPatient.phone,
      address: 'Alger',
      isComplete: true
    }, chief)
    expect(database.getPatient(provisionalPatient.id, chief).isIncomplete).toBe(false)

    const directPatientId = database.createPatient({
      firstName: 'Direct',
      lastName: 'Complet',
      phone: ''
    }, chief)
    expect(database.getPatient(directPatientId, chief).isIncomplete).toBe(false)
  })

  it('lets assistants record doctor-owned treatments, progress and payments', () => {
    const patientId = database.createPatient({
      firstName: 'Patient',
      lastName: 'Assistante',
      phone: ''
    }, assistant)
    const treatmentId = database.saveTreatment({
      patientId,
      doctorId: doctorB.id,
      title: 'Composite 26',
      diagnosis: 'Carie occlusale',
      description: 'Restauration planifiée',
      scope: 'selected',
      startedAt: '2026-08-12',
      teeth: [{
        toothCode: '26',
        procedureName: 'Composite',
        plannedPriceMinor: 150000,
        notes: 'Face occlusale'
      }]
    }, assistant)
    let detail = database.getPatient(patientId, assistant)
    expect(detail.treatments[0]).toMatchObject({
      id: treatmentId,
      doctorId: doctorB.id,
      doctorName: 'Docteur B',
      diagnosis: 'Carie occlusale'
    })
    expect(detail.careTeam).toEqual([expect.objectContaining({
      id: doctorB.id,
      treatmentCount: 1,
      activeTreatmentCount: 1
    })])

    const treatmentToothId = detail.treatments[0].teeth[0].id
    database.addTreatmentProgress({
      treatmentId,
      progressDate: '2026-08-12',
      generalNotes: 'Soin saisi par l’assistante',
      statusAfter: 'completed',
      teeth: [{
        treatmentToothId,
        toothCode: '26',
        notes: 'Composite posé',
        statusAfter: 'completed'
      }]
    }, assistant)
    database.recordPayment(
      patientId,
      doctorB.id,
      50000,
      '2026-08-12',
      'Espèces',
      [{ treatmentId, toothCode: null, amountMinor: 50000 }],
      assistant
    )

    detail = database.getPatient(patientId, assistant)
    expect(detail.treatments[0].progress[0]).toMatchObject({
      doctorId: doctorB.id,
      doctorName: 'Docteur B',
      generalNotes: 'Soin saisi par l’assistante'
    })
    expect(detail.payments[0]).toMatchObject({
      doctorId: doctorB.id,
      createdByName: 'Assistante Test'
    })
    expect(detail.careTeam[0]).toMatchObject({
      id: doctorB.id,
      activeTreatmentCount: 0,
      lastTreatmentAt: '2026-08-12'
    })
    expect(database.listPatients('', false, assistant)[0].lastDoctorName).toBe('Docteur B')
    const progressAudit = database.listAudit().find((event) => event.action === 'treatment.progress')
    expect(progressAudit?.actorName).toBe('Assistante Test')
  })

  it('supports cancelled and absent statuses and releases cancelled time slots', () => {
    const patientId = database.createPatient({
      firstName: 'Créneau',
      lastName: 'Libéré',
      phone: ''
    }, chief)
    const cancelledId = database.saveAppointment({
      doctorId: doctorA.id,
      patientId,
      startAt: '2026-09-01T11:00',
      durationMinutes: 30,
      reason: 'À annuler'
    }, assistant)
    database.setAppointmentStatus(cancelledId, 'cancelled', '', assistant)

    const replacementId = database.saveAppointment({
      doctorId: doctorA.id,
      patientId,
      startAt: '2026-09-01T11:00',
      durationMinutes: 30,
      reason: 'Créneau réutilisé'
    }, assistant)
    database.setAppointmentStatus(replacementId, 'missed', '', assistant)

    const statuses = database.listAppointments(
      '2026-09-01T00:00',
      '2026-09-02T00:00',
      assistant,
      doctorA.id
    ).map((appointment) => appointment.status)
    expect(statuses).toEqual(['cancelled', 'missed'])
  })

  it('allows completed and absent appointments to be edited and moved', () => {
    const patientId = database.createPatient({
      firstName: 'Rendez-vous',
      lastName: 'Verrouille',
      phone: ''
    }, chief)
    const absentId = database.saveAppointment({
      doctorId: doctorA.id,
      patientId,
      startAt: '2026-09-02T09:00',
      durationMinutes: 30,
      reason: 'Rendez-vous absent'
    }, assistant)
    const completedId = database.saveAppointment({
      doctorId: doctorA.id,
      patientId,
      startAt: '2026-09-02T10:00',
      durationMinutes: 30,
      reason: 'Rendez-vous termine'
    }, assistant)
    database.setAppointmentStatus(absentId, 'missed', '', assistant)
    database.setAppointmentStatus(completedId, 'completed', '', assistant)

    for (const [id, startAt] of [[absentId, '2026-09-02T09:15'], [completedId, '2026-09-02T10:15']]) {
      expect(() => database.saveAppointment({
        id,
        doctorId: doctorA.id,
        patientId,
        startAt,
        durationMinutes: 45,
        reason: 'Tentative de modification'
      }, assistant)).not.toThrow()
      expect(() => database.setAppointmentStatus(
        id,
        'scheduled',
        '',
        assistant
      )).not.toThrow()
    }

    const edited = database.listAppointments(
      '2026-09-02T00:00',
      '2026-09-03T00:00',
      assistant,
      doctorA.id
    )
    expect(edited.map((appointment) => ({
      startAt: appointment.startAt,
      durationMinutes: appointment.durationMinutes,
      status: appointment.status
    }))).toEqual([
      { startAt: '2026-09-02T09:15', durationMinutes: 45, status: 'scheduled' },
      { startAt: '2026-09-02T10:15', durationMinutes: 45, status: 'scheduled' }
    ])
  })

  it('tracks confirmed appointments and the final dashboard end time', () => {
    const now = new Date()
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0')
    ].join('-')
    const patientId = database.createPatient({
      firstName: 'Planning',
      lastName: 'Dashboard',
      phone: ''
    }, chief)
    database.saveAppointment({
      doctorId: doctorA.id,
      patientId,
      startAt: `${today}T09:00`,
      durationMinutes: 30,
      reason: 'En attente'
    }, assistant)
    const confirmedId = database.saveAppointment({
      doctorId: doctorA.id,
      patientId,
      startAt: `${today}T10:00`,
      durationMinutes: 45,
      reason: 'Confirmé'
    }, assistant)
    const cancelledId = database.saveAppointment({
      doctorId: doctorA.id,
      patientId,
      startAt: `${today}T18:00`,
      durationMinutes: 60,
      reason: 'Annulé'
    }, assistant)
    database.setAppointmentStatus(confirmedId, 'confirmed', '', assistant)
    database.setAppointmentStatus(cancelledId, 'cancelled', '', assistant)
    const tomorrowDate = new Date(now)
    tomorrowDate.setDate(tomorrowDate.getDate() + 1)
    const tomorrow = [
      tomorrowDate.getFullYear(),
      String(tomorrowDate.getMonth() + 1).padStart(2, '0'),
      String(tomorrowDate.getDate()).padStart(2, '0')
    ].join('-')
    const confirmedPatientId = database.createPatient({
      firstName: 'Confirmé',
      lastName: 'À venir',
      phone: ''
    }, chief)
    const futureConfirmedId = database.saveAppointment({
      doctorId: doctorA.id,
      patientId: confirmedPatientId,
      startAt: `${tomorrow}T09:00`,
      durationMinutes: 30,
      reason: 'Confirmé à venir'
    }, assistant)
    database.setAppointmentStatus(futureConfirmedId, 'confirmed', '', assistant)

    expect(database.dashboard(assistant).counts).toMatchObject({
      today: 3,
      waiting: 1,
      confirmed: 1,
      completed: 0,
      missed: 0,
      lastAppointmentEndTime: '10:45'
    })
    expect(database.listPatients('', false, assistant).find((patient) => patient.id === confirmedPatientId)?.nextAppointment)
      .toBe(`${tomorrow}T09:00`)
  })

  it('sets the initial treatment state, schedules follow-up and soft-deletes treatments while retaining history', () => {
    const patientId = database.createPatient({
      firstName: 'Parcours',
      lastName: 'Traitement',
      phone: ''
    }, chief)
    const inProgressId = database.saveTreatment({
      patientId,
      doctorId: doctorA.id,
      diagnosis: '',
      scope: 'selected',
      startedAt: '2026-10-01',
      status: 'in_progress',
      nextAppointment: {
        startAt: '2026-10-08T10:15',
        durationMinutes: 45,
        reason: 'Suite du traitement'
      },
      teeth: [{
        toothCode: '24',
        procedureName: 'Composite',
        plannedPriceMinor: 180000
      }]
    }, assistant)

    let detail = database.getPatient(patientId, chief)
    expect(detail.treatments.find((item) => item.id === inProgressId)).toMatchObject({
      status: 'in_progress',
      chargedMinor: 180000,
      balanceMinor: 180000
    })
    expect(detail.appointments).toEqual(expect.arrayContaining([expect.objectContaining({
      doctorId: doctorA.id,
      startAt: '2026-10-08T10:15',
      reason: 'Suite du traitement'
    })]))

    const inProgressTooth = detail.treatments
      .find((item) => item.id === inProgressId)?.teeth[0]
    expect(inProgressTooth).toBeDefined()
    database.addTreatmentProgress({
      treatmentId: inProgressId,
      progressDate: '2026-10-02',
      generalNotes: 'Première séance enregistrée',
      statusAfter: 'in_progress',
      teeth: [{
        treatmentToothId: inProgressTooth!.id,
        statusAfter: 'in_progress',
        notes: ''
      }]
    }, assistant)

    const completedId = database.saveTreatment({
      patientId,
      doctorId: doctorA.id,
      diagnosis: '',
      scope: 'selected',
      startedAt: '2026-10-01',
      status: 'completed',
      teeth: [{
        toothCode: '25',
        procedureName: 'Extraction',
        plannedPriceMinor: 90000
      }]
    }, assistant)
    detail = database.getPatient(patientId, chief)
    expect(detail.treatments.find((item) => item.id === completedId)).toMatchObject({
      status: 'completed',
      chargedMinor: 90000,
      teeth: [expect.objectContaining({ status: 'completed' })]
    })

    database.deleteTreatment(inProgressId, assistant)
    detail = database.getPatient(patientId, chief)
    expect(detail.treatments.some((item) => item.id === inProgressId)).toBe(false)
    expect(detail.charges.find((charge) => charge.description.includes('Dent 24'))?.voidedAt).toBeNull()
    expect(database.listAudit().find((event) => event.action === 'treatment.delete')?.actorName)
      .toBe('Assistante Test')

    database.recordPayment(
      patientId,
      doctorA.id,
      10000,
      '2026-10-01',
      'Acompte',
      [{ treatmentId: completedId, amountMinor: 10000 }],
      assistant
    )
    database.deleteTreatment(completedId, assistant)
    detail = database.getPatient(patientId, chief)
    expect(detail.treatments.some((item) => item.id === completedId)).toBe(false)
    expect(detail.payments[0].allocations[0]).toMatchObject({
      treatmentId: completedId,
      amountMinor: 10000
    })
  })

  it('supports one-price global treatments and treatment-level payments', () => {
    const patientId = database.createPatient({
      firstName: 'Global',
      lastName: 'Treatment',
      phone: ''
    }, chief)
    const treatmentId = database.saveTreatment({
      patientId,
      title: 'Blanchiment',
      diagnosis: '',
      scope: 'all',
      procedureName: 'Blanchiment complet',
      plannedPriceMinor: 320000,
      startedAt: '2026-08-11',
      teeth: []
    }, doctorA)
    const beforeCompletion = database.getPatient(patientId, doctorA).treatments[0]
    expect(beforeCompletion.status).toBe('in_progress')
    expect(beforeCompletion.chargedMinor).toBe(320000)
    expect(beforeCompletion.balanceMinor).toBe(320000)
    database.recordPayment(
      patientId,
      doctorA.id,
      10000,
      '2026-08-11',
      'Acompte avant la fin du traitement',
      [{ treatmentId, toothCode: null, amountMinor: 10000 }],
      doctorA
    )
    expect(database.getPatient(patientId, doctorA).treatments[0]).toMatchObject({
      status: 'in_progress',
      paidMinor: 10000,
      balanceMinor: 310000
    })
    database.addTreatmentProgress({
      treatmentId,
      progressDate: '2026-08-11',
      generalNotes: 'Traitement global terminé',
      statusAfter: 'completed',
      teeth: []
    }, doctorA)
    database.recordPayment(
      patientId,
      doctorA.id,
      50000,
      '2026-08-11',
      'Acompte traitement',
      [{ treatmentId, toothCode: null, amountMinor: 50000 }],
      doctorA
    )
    database.recordPayment(
      patientId,
      doctorA.id,
      10000,
      '2026-08-12',
      'Paiement global patient',
      [],
      doctorA
    )

    const detail = database.getPatient(patientId, doctorA)
    expect(detail.treatments[0].scope).toBe('all')
    expect(detail.treatments[0].title).toBe('Blanchiment complet')
    expect(detail.treatments[0].procedureName).toBe('Blanchiment complet')
    expect(detail.treatments[0].estimatedTotalMinor).toBe(320000)
    expect(detail.treatments[0].teeth).toHaveLength(0)
    expect(detail.treatments[0].chargedMinor).toBe(320000)
    expect(detail.treatments[0].paidMinor).toBe(60000)
    expect(detail.treatments[0].balanceMinor).toBe(260000)
    const treatmentPayment = detail.payments.find((payment) => payment.allocations.length > 0)
    expect(treatmentPayment?.allocations[0]).toMatchObject({
      treatmentId,
      toothCode: null,
      amountMinor: 50000
    })
    expect(detail.payments.some((payment) => payment.allocations.length === 0)).toBe(true)

    expect(() => database.saveTreatment({
      patientId,
      diagnosis: '',
      scope: 'selected',
      startedAt: '2026-08-13',
      teeth: [
        { toothCode: '11', procedureName: 'Composite', plannedPriceMinor: 100000 },
        { toothCode: '12', procedureName: 'Composite', plannedPriceMinor: 100000 }
      ]
    }, doctorA)).toThrow('exactement une dent')

    const selectedTreatmentId = database.saveTreatment({
      patientId,
      diagnosis: '',
      scope: 'selected',
      startedAt: '2026-08-13',
      teeth: [
        { toothCode: '11', procedureName: 'Composite', plannedPriceMinor: 100000 }
      ]
    }, doctorA)
    database.addTreatmentProgress({
      treatmentId: selectedTreatmentId,
      progressDate: '2026-08-13',
      statusAfter: 'completed',
      teeth: []
    }, doctorA)

    const refreshed = database.getPatient(patientId, doctorA)
    const selectedTreatment = refreshed.treatments.find((item) => item.id === selectedTreatmentId)
    expect(refreshed.treatments[0].id).toBe(selectedTreatmentId)
    expect(refreshed.treatments.at(-1)?.id).toBe(treatmentId)
    expect(selectedTreatment?.status).toBe('completed')
    expect(selectedTreatment?.title).toBe('Composite')
    expect(selectedTreatment?.teeth.every((tooth) => tooth.status === 'completed')).toBe(true)
  })

  it('manages inventory items, stock levels, warning thresholds and total valuation', () => {
    // 1. Create items
    const gantsId = database.saveInventoryItem({
      name: 'Gants latex M',
      category: 'Consommable',
      sku: 'GNT-M',
      quantity: 10,
      unit: 'boîte',
      unitPriceMinor: 120000,
      warningThreshold: 5,
      location: 'Armoire 1',
      supplier: 'PharmaPro'
    }, chief.id).id

    const anesthesieId = database.saveInventoryItem({
      name: 'Anesthésique Articaine',
      category: 'Médicament',
      sku: 'MED-ART',
      quantity: 3,
      unit: 'flacon',
      unitPriceMinor: 350000,
      warningThreshold: 5,
      location: 'Réfrigérateur',
      supplier: 'PharmaPro',
      expiryDate: '2027-12-31'
    }, doctorA.id).id

    const fraiseId = database.saveInventoryItem({
      name: 'Fraise diamantée',
      category: 'Matériel & Instrument',
      sku: 'FR-01',
      quantity: 0,
      unit: 'unité',
      unitPriceMinor: 50000,
      warningThreshold: 2,
      location: 'Tiroir B'
    }, assistant.id).id

    // 2. Check overview and stats
    const overview = database.getInventoryOverview()
    expect(overview.stats.totalItemsCount).toBe(3)
    expect(overview.stats.totalQuantity).toBe(13)
    // Total value: (10 * 120000) + (3 * 350000) + (0 * 50000) = 1200000 + 1050000 = 2250000
    expect(overview.stats.totalValueMinor).toBe(2250000)
    expect(overview.stats.lowStockCount).toBe(1) // anesthesie: 3 <= 5
    expect(overview.stats.outOfStockCount).toBe(1) // fraise: 0

    const gantsItem = overview.items.find((i) => i.id === gantsId)
    expect(gantsItem?.status).toBe('in_stock')
    expect(gantsItem?.totalValueMinor).toBe(1200000)

    const anesthesieItem = overview.items.find((i) => i.id === anesthesieId)
    expect(anesthesieItem?.status).toBe('low_stock')

    const fraiseItem = overview.items.find((i) => i.id === fraiseId)
    expect(fraiseItem?.status).toBe('out_of_stock')

    // 3. Search and filter
    const searchRes = database.getInventoryOverview({ query: 'gants' })
    expect(searchRes.items).toHaveLength(1)
    expect(searchRes.items[0].id).toBe(gantsId)

    const catRes = database.getInventoryOverview({ category: 'Médicament' })
    expect(catRes.items).toHaveLength(1)
    expect(catRes.items[0].id).toBe(anesthesieId)

    const lowStockRes = database.getInventoryOverview({ status: 'low_stock' })
    expect(lowStockRes.items).toHaveLength(1)
    expect(lowStockRes.items[0].id).toBe(anesthesieId)

    // 4. Quick adjustment
    database.adjustInventoryQuantity(anesthesieId, 5, 'Réception fournisseur', assistant.id)
    const updatedOverview = database.getInventoryOverview()
    const anesthesieUpdated = updatedOverview.items.find((i) => i.id === anesthesieId)
    expect(anesthesieUpdated?.quantity).toBe(8)
    expect(anesthesieUpdated?.status).toBe('in_stock')
    expect(updatedOverview.stats.lowStockCount).toBe(0)

    // 5. Deduct beyond 0
    database.adjustInventoryQuantity(gantsId, -20, 'Utilisation massive', doctorB.id)
    const gantsAfterDeduct = database.getInventoryOverview().items.find((i) => i.id === gantsId)
    expect(gantsAfterDeduct?.quantity).toBe(0)
    expect(gantsAfterDeduct?.status).toBe('out_of_stock')

    // 6. Update item details
    database.saveInventoryItem({
      id: gantsId,
      name: 'Gants nitrile Bleu M',
      category: 'Consommable',
      sku: 'GNT-NIT-M',
      quantity: 50,
      unit: 'boîte',
      unitPriceMinor: 150000,
      warningThreshold: 10,
      location: 'Armoire Principale'
    }, chief.id)
    const gantsEdited = database.getInventoryOverview().items.find((i) => i.id === gantsId)
    expect(gantsEdited?.name).toBe('Gants nitrile Bleu M')
    expect(gantsEdited?.quantity).toBe(50)
    expect(gantsEdited?.unitPriceMinor).toBe(150000)
    expect(gantsEdited?.totalValueMinor).toBe(50 * 150000)

    // 7. Delete item
    database.deleteInventoryItem(fraiseId, chief.id)
    expect(database.getInventoryOverview().items.find((i) => i.id === fraiseId)).toBeUndefined()
    expect(database.getInventoryOverview().stats.totalItemsCount).toBe(2)

    // 8. Operational reset clears inventory
    database.resetOperationalDataKeepingPrimaryChief()
    expect(database.getInventoryOverview().stats.totalItemsCount).toBe(0)
  })
})

describe('role ownership migration', () => {
  it('promotes the original doctor and preserves legacy clinical activity', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dentia-migration-test-'))
    const databasePath = path.join(directory, 'dentia.sqlite')
    const keyPath = path.join(directory, 'dentia.key')
    const key = '11'.repeat(32)
    const legacy = await EncryptedSqlite.create(databasePath, key)
    legacy.exec(`
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT INTO meta (key, value) VALUES ('schema_version', '3');

      CREATE TABLE users (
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

      CREATE TABLE patients (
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

      CREATE TABLE appointments (
        id TEXT PRIMARY KEY,
        patient_id TEXT REFERENCES patients(id),
        guest_name TEXT,
        guest_phone TEXT,
        start_at TEXT NOT NULL,
        duration_minutes INTEGER NOT NULL,
        reason TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL,
        cancellation_reason TEXT,
        created_by TEXT NOT NULL REFERENCES users(id),
        updated_by TEXT NOT NULL REFERENCES users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE visits (
        id TEXT PRIMARY KEY,
        patient_id TEXT NOT NULL REFERENCES patients(id),
        appointment_id TEXT REFERENCES appointments(id),
        visit_date TEXT NOT NULL,
        symptoms TEXT NOT NULL DEFAULT '',
        diagnosis TEXT NOT NULL DEFAULT '',
        clinical_notes TEXT NOT NULL DEFAULT '',
        follow_up_date TEXT,
        follow_up_appointment_id TEXT REFERENCES appointments(id),
        status TEXT NOT NULL,
        created_by TEXT NOT NULL REFERENCES users(id),
        updated_by TEXT NOT NULL REFERENCES users(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE payments (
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
    `)
    legacy.prepare(`
      INSERT INTO users (
        id, username, display_name, role, password_hash,
        is_active, created_at, updated_at
      ) VALUES (?, ?, ?, 'doctor', ?, 1, ?, ?)
    `).run('legacy-doctor', 'legacy', 'Docteur Historique', hashPassword('1234'), '2025-01-01', '2025-01-01')
    legacy.prepare(`
      INSERT INTO patients (
        id, patient_number, first_name, last_name, phone, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run('legacy-patient', 'P-00001', 'Patient', 'Historique', '0550', 'legacy-doctor', '2025-01-01', '2025-01-01')
    legacy.prepare(`
      INSERT INTO appointments (
        id, patient_id, start_at, duration_minutes, reason, notes, status,
        created_by, updated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, '', 'scheduled', ?, ?, ?, ?)
    `).run('legacy-appointment', 'legacy-patient', '2026-08-20T09:00', 30, 'Ancien rendez-vous', 'legacy-doctor', 'legacy-doctor', '2025-01-01', '2025-01-01')
    legacy.prepare(`
      INSERT INTO visits (
        id, patient_id, appointment_id, visit_date, diagnosis, status,
        created_by, updated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?)
    `).run('legacy-visit', 'legacy-patient', 'legacy-appointment', '2025-01-01', 'Ancien diagnostic', 'legacy-doctor', 'legacy-doctor', '2025-01-01', '2025-01-01')
    legacy.prepare(`
      INSERT INTO payments (
        id, patient_id, amount_minor, paid_at, receipt_number, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run('legacy-payment', 'legacy-patient', 100000, '2025-01-01', 'REC-2025-00001', 'legacy-doctor', '2025-01-01')
    legacy.close()
    fs.writeFileSync(keyPath, Buffer.from(key, 'utf8'))

    const upgraded = new ClinicDatabase(directory)
    try {
      await upgraded.open()
      const chief = upgraded.authenticate('legacy-doctor', '1234')
      expect(chief?.role).toBe('chief_doctor')
      expect(upgraded.listAppointments(
        '2026-08-20T00:00',
        '2026-08-21T00:00',
        chief as SessionUser
      )[0].doctorName).toBe('Docteur Historique')
      const patient = upgraded.getPatient('legacy-patient', chief as SessionUser)
      expect(patient.treatments[0].doctorName).toBe('Docteur Historique')
      expect(patient.treatments[0].progress).toHaveLength(1)
      expect(patient.payments[0].doctorName).toBe('Docteur Historique')
    } finally {
      upgraded.close()
      fs.rmSync(directory, { recursive: true, force: true })
    }
  })
})

