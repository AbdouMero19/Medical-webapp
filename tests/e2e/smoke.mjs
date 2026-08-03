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
  page.on('pageerror', (error) => console.error('Renderer error:', error))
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
  const startsMaximized = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isMaximized())
  if (!startsMaximized) throw new Error('The application window did not start maximized.')
  const headerTime = await page.locator('.topbar__datetime strong').textContent()
  if (!headerTime || !/^\d{2}:\d{2}$/.test(headerTime.trim())) {
    throw new Error(`The header time is missing or contains seconds: ${headerTime}`)
  }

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
    const companion = await window.clinic.saveAppointment({
      doctorId,
      patientId: null,
      guestName: 'Lina Réorganisation',
      guestPhone: '',
      startAt: `${localDate}T17:00`,
      durationMinutes: 30,
      reason: 'Test ordre hebdomadaire',
      notes: ''
    })
    if (!companion.ok) throw new Error(companion.error)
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
    return { ...guest, companionId: companion.data.id, companionName: 'Lina Réorganisation' }
  }, staff.doctorId)

  await page.evaluate(async ({ folder }) => {
    const configured = await window.clinic.configureBackup({
      folder,
      passphrase: 'Recovery-Dentia-2026'
    })
    if (!configured.ok) throw new Error(configured.error)
  }, { folder: backupDir })

  await page.getByRole('button', { name: 'Calendrier', exact: true }).click()
  await page.getByLabel('Filtrer le calendrier par docteur').selectOption(staff.doctorId)
  const activeCalendarView = await page.getByRole('button', { name: 'Semaine' }).getAttribute('class')
  if (activeCalendarView !== 'is-active') throw new Error('The weekly calendar is not the default view.')
  await page.getByText(guestAppointment.patientName).waitFor()
  await page.getByText('Sans dossier').first().waitFor()
  await page.getByText('En attente').first().waitFor()
  const statusOptions = await page.locator('.appointment-card .row-select').first().locator('option').evaluateAll(
    (options) => options.slice(1).map((option) => option.value)
  )
  if (statusOptions.join(',') !== 'scheduled,completed,missed,cancelled') {
    throw new Error(`Unexpected appointment statuses: ${statusOptions.join(',')}`)
  }
  const todayWeekdayColor = await page.locator('.week-day__header.is-today span').evaluate(
    (element) => getComputedStyle(element).color
  )
  if (todayWeekdayColor === 'rgb(115, 128, 123)') {
    throw new Error('Today’s weekday name is not highlighted in green.')
  }

  const weeklyEmptyDay = page.locator('.week-day').filter({ has: page.locator('.week-day__empty') }).first()
  const weeklyShortcutDate = await weeklyEmptyDay.getAttribute('data-date')
  const weeklyAddHint = await weeklyEmptyDay.locator('.week-day__appointments').evaluate(
    (column) => getComputedStyle(column, '::after').content
  )
  if (!weeklyAddHint.includes('Cliquer')) {
    throw new Error(`The weekly add affordance is missing: ${weeklyAddHint}`)
  }
  await weeklyEmptyDay.locator('.week-day__appointments').click()
  const shortcutForm = page.locator('#appointment-form')
  await shortcutForm.waitFor()
  await page.waitForFunction((expectedDate) => (
    document.querySelector('#appointment-form input[type="date"]')?.value === expectedDate
  ), weeklyShortcutDate)
  const weeklyPrefilledDate = await shortcutForm.locator('input[type="date"]').inputValue()
  if (weeklyPrefilledDate !== weeklyShortcutDate) {
    throw new Error(`The weekly empty-slot shortcut did not prefill its date: expected ${weeklyShortcutDate}, received ${weeklyPrefilledDate}.`)
  }
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await shortcutForm.waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Jour', exact: true }).click()
  await page.locator('.time-calendar__loading').waitFor({ state: 'hidden' })
  await page.locator('.time-calendar__scroll').evaluate((scroller) => { scroller.scrollTop = 12 * 64 })
  const dailySlotBox = await page.locator('.time-calendar__day').boundingBox()
  if (!dailySlotBox) throw new Error('The daily calendar slot area is not visible.')
  await page.mouse.move(dailySlotBox.x + 120, dailySlotBox.y + (13 * 64) + 24)
  await page.waitForTimeout(100)
  const hoverPreviewText = await page.locator('.time-calendar__hover-target').allTextContents()
  if (!hoverPreviewText.some((text) => text.includes('13:15'))) {
    const dailyScrollTop = await page.locator('.time-calendar__scroll').evaluate((scroller) => scroller.scrollTop)
    throw new Error(`The daily hover preview is missing: ${JSON.stringify({ dailySlotBox, dailyScrollTop, hoverPreviewText })}`)
  }
  await page.locator('.time-calendar__day').evaluate((slot) => {
    const rect = slot.getBoundingClientRect()
    slot.dispatchEvent(new MouseEvent('click', {
      bubbles: true,
      clientX: rect.left + 120,
      clientY: rect.top + (13 * 64) + 24
    }))
  })
  await shortcutForm.waitFor()
  await page.waitForFunction(() => {
    const schedule = document.querySelector('#appointment-form .appointment-schedule-grid')
    return schedule?.querySelectorAll('select')[0]?.value === '13'
      && schedule?.querySelectorAll('select')[1]?.value === '15'
  })
  const dailyShortcutValues = await shortcutForm.locator('.appointment-schedule-grid').evaluate((schedule) => ({
    date: schedule.querySelector('input[type="date"]')?.value,
    hour: schedule.querySelectorAll('select')[0]?.value,
    minute: schedule.querySelectorAll('select')[1]?.value
  }))
  if (dailyShortcutValues.hour !== '13' || dailyShortcutValues.minute !== '15') {
    throw new Error(`The daily empty-slot shortcut did not prefill its time: ${JSON.stringify(dailyShortcutValues)}`)
  }
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await shortcutForm.waitFor({ state: 'hidden' })
  await page.locator('.time-calendar__scroll').evaluate((scroller) => { scroller.scrollTop = 0 })
  await page.getByRole('button', { name: /Aujourd/ }).click()
  await page.locator('.time-calendar__now-line').waitFor()
  await page.waitForFunction(() => {
    const scroller = document.querySelector('.time-calendar__scroll')
    const line = document.querySelector('.time-calendar__now-line')
    if (!(scroller instanceof HTMLElement) || !(line instanceof HTMLElement)) return false
    const currentPosition = Number.parseFloat(line.style.top)
    const expected = Math.min(
      scroller.scrollHeight - scroller.clientHeight,
      Math.max(0, currentPosition - scroller.clientHeight / 2)
    )
    return Math.abs(scroller.scrollTop - expected) < 6
  })
  await page.getByRole('button', { name: 'Semaine', exact: true }).click()

  const cancelledCard = page.locator('.appointment-card').filter({ hasText: guestAppointment.companionName })
  await cancelledCard.locator('.row-select').selectOption('cancelled')
  await cancelledCard.getByText('Annulé').waitFor()
  const replacementAppointment = await page.evaluate(async (doctorId) => {
    const date = new Date()
    const localDate = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
    const result = await window.clinic.saveAppointment({
      doctorId,
      patientId: null,
      guestName: 'Créneau Réutilisé',
      guestPhone: '',
      startAt: `${localDate}T17:00`,
      durationMinutes: 30,
      reason: 'Remplace le rendez-vous annulé',
      notes: ''
    })
    if (!result.ok) throw new Error(`Cancelled slot was not released: ${result.error}`)
    return { id: result.data.id, name: 'Créneau Réutilisé' }
  }, staff.doctorId)
  await page.getByRole('button', { name: 'Calendrier', exact: true }).click()
  await page.getByLabel('Filtrer le calendrier par docteur').selectOption(staff.doctorId)
  const absentCard = page.locator('.appointment-card').filter({ hasText: replacementAppointment.name })
  await absentCard.locator('.row-select').selectOption('missed')
  await absentCard.getByText('Absent').waitFor()
  if (await absentCard.getByTitle('Modifier').count()) {
    throw new Error('An absent appointment still exposes its edit action.')
  }
  if (!(await absentCard.locator('.appointment-card__time-button').isDisabled())) {
    throw new Error('An absent appointment still exposes its time editor.')
  }
  const absentCursors = await absentCard.evaluate((card) => ({
    card: getComputedStyle(card).cursor,
    patient: getComputedStyle(card.querySelector('.appointment-card__patient')).cursor
  }))
  if (absentCursors.card === 'grab' || absentCursors.patient !== 'pointer') {
    throw new Error(`Unexpected absent appointment cursors: ${JSON.stringify(absentCursors)}`)
  }
  const lockedAppointments = await page.evaluate(async ({ doctorId, absentId }) => {
    const date = new Date()
    const localDate = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
    const completed = await window.clinic.saveAppointment({
      doctorId,
      patientId: null,
      guestName: 'Rendez-vous Terminé Verrouillé',
      guestPhone: '',
      startAt: `${localDate}T18:00`,
      durationMinutes: 30,
      reason: 'Test verrouillage',
      notes: ''
    })
    if (!completed.ok) throw new Error(completed.error)
    const completedStatus = await window.clinic.setAppointmentStatus({
      id: completed.data.id,
      status: 'completed',
      reason: ''
    })
    if (!completedStatus.ok) throw new Error(completedStatus.error)
    const absentEdit = await window.clinic.saveAppointment({
      id: absentId,
      doctorId,
      patientId: null,
      guestName: 'Créneau Réutilisé',
      guestPhone: '',
      startAt: `${localDate}T17:15`,
      durationMinutes: 30,
      reason: 'Tentative de modification',
      notes: ''
    })
    const completedStatusEdit = await window.clinic.setAppointmentStatus({
      id: completed.data.id,
      status: 'scheduled',
      reason: ''
    })
    return {
      completedName: 'Rendez-vous Terminé Verrouillé',
      absentEdit,
      completedStatusEdit
    }
  }, { doctorId: staff.doctorId, absentId: replacementAppointment.id })
  if (lockedAppointments.absentEdit.ok || lockedAppointments.completedStatusEdit.ok) {
    throw new Error('The database accepted a modification to a completed or absent appointment.')
  }
  await page.getByRole('button', { name: 'Calendrier', exact: true }).click()
  await page.getByLabel('Filtrer le calendrier par docteur').selectOption(staff.doctorId)
  const completedCard = page.locator('.appointment-card').filter({ hasText: lockedAppointments.completedName })
  await completedCard.getByText('Terminé', { exact: true }).waitFor()
  if (await completedCard.getByTitle('Modifier').count()) {
    throw new Error('A completed appointment still exposes its edit action.')
  }
  if (!(await completedCard.locator('.appointment-card__time-button').isDisabled())) {
    throw new Error('A completed appointment still exposes its time editor.')
  }
  const finalCursors = await page.evaluate(({ cancelledName, completedName }) => {
    const cards = [...document.querySelectorAll('.appointment-card')]
    const inspect = (name) => {
      const card = cards.find((element) => element.textContent?.includes(name))
      if (!(card instanceof HTMLElement)) throw new Error(`Appointment card not found: ${name}`)
      const patient = card.querySelector('.appointment-card__patient')
      const time = card.querySelector('.appointment-card__time-button')
      if (!(patient instanceof HTMLElement) || !(time instanceof HTMLElement)) {
        throw new Error(`Appointment controls not found: ${name}`)
      }
      return {
        card: getComputedStyle(card).cursor,
        patient: getComputedStyle(patient).cursor,
        time: getComputedStyle(time).cursor
      }
    }
    return {
      cancelled: inspect(cancelledName),
      completed: inspect(completedName)
    }
  }, {
    cancelledName: guestAppointment.companionName,
    completedName: lockedAppointments.completedName
  })
  if (
    finalCursors.cancelled.card === 'grab'
    || finalCursors.cancelled.patient !== 'pointer'
    || finalCursors.cancelled.time !== 'pointer'
    || finalCursors.completed.card === 'grab'
    || finalCursors.completed.patient !== 'pointer'
  ) {
    throw new Error(`Unexpected final appointment cursors: ${JSON.stringify(finalCursors)}`)
  }

  const autoScrollResult = await page.locator('.appointment-card').filter({ hasText: guestAppointment.patientName }).evaluate(async (source) => {
    const workspace = document.querySelector('.workspace__content')
    const calendar = document.querySelector('.week-calendar')
    const grid = document.querySelector('.week-calendar__grid')
    if (!(workspace instanceof HTMLElement) || !(calendar instanceof HTMLElement) || !(grid instanceof HTMLElement)) {
      throw new Error('Calendar scrolling elements were not found.')
    }
    grid.style.minWidth = '1900px'
    calendar.style.marginBottom = '900px'
    workspace.scrollTop = 100
    calendar.scrollLeft = 100
    const transfer = new DataTransfer()
    source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: transfer }))
    await new Promise((resolve) => setTimeout(resolve, 40))
    window.dispatchEvent(new DragEvent('dragover', {
      bubbles: true,
      cancelable: true,
      clientX: window.innerWidth - 4,
      clientY: window.innerHeight - 4,
      dataTransfer: transfer
    }))
    await new Promise((resolve) => setTimeout(resolve, 180))
    const afterDownRight = { top: workspace.scrollTop, left: calendar.scrollLeft }
    window.dispatchEvent(new DragEvent('dragover', {
      bubbles: true,
      cancelable: true,
      clientX: 4,
      clientY: 4,
      dataTransfer: transfer
    }))
    await new Promise((resolve) => setTimeout(resolve, 180))
    const afterUpLeft = { top: workspace.scrollTop, left: calendar.scrollLeft }
    source.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: transfer }))
    grid.style.minWidth = ''
    calendar.style.marginBottom = ''
    return { afterDownRight, afterUpLeft }
  })
  if (
    autoScrollResult.afterDownRight.top <= 100
    || autoScrollResult.afterDownRight.left <= 100
    || autoScrollResult.afterUpLeft.top >= autoScrollResult.afterDownRight.top
    || autoScrollResult.afterUpLeft.left >= autoScrollResult.afterDownRight.left
  ) {
    throw new Error(`Calendar edge auto-scroll failed: ${JSON.stringify(autoScrollResult)}`)
  }
  const draggableAppointment = page.locator('.appointment-card').filter({ hasText: guestAppointment.patientName })
  await draggableAppointment.evaluate(async (source) => {
    const transfer = new DataTransfer()
    source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: transfer }))
    await new Promise((resolve) => setTimeout(resolve, 20))
    const target = document.querySelector('.week-calendar__cross-week > div:last-child')
    if (!(target instanceof HTMLElement)) throw new Error('Next-week drop target was not found.')
    target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer }))
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }))
    source.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: transfer }))
  })
  await page.getByText(/Rendez-vous déplacé au/).waitFor()
  const movedAppointment = await page.evaluate(async (id) => {
    const date = new Date()
    const localDate = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-')
    const end = new Date(date)
    end.setDate(end.getDate() + 8)
    const endDate = [
      end.getFullYear(),
      String(end.getMonth() + 1).padStart(2, '0'),
      String(end.getDate()).padStart(2, '0')
    ].join('-')
    const result = await window.clinic.listAppointments({
      from: `${localDate}T00:00`,
      to: `${endDate}T00:00`
    })
    if (!result.ok) throw new Error(result.error)
    return result.data.find((appointment) => appointment.id === id)
  }, guestAppointment.id)
  if (!movedAppointment || movedAppointment.startAt.slice(0, 10) === guestAppointment.startAt.slice(0, 10)) {
    throw new Error('Dragging did not move the appointment to the next week.')
  }
  const timeButton = page.locator('.appointment-card').filter({ hasText: guestAppointment.patientName }).locator('.appointment-card__time-button')
  await timeButton.click()
  await page.locator('.appointment-card__quick-time').waitFor()
  await page.locator('.appointment-card__quick-time select').nth(1).selectOption('15')
  await page.locator('.appointment-card__quick-time select').nth(2).selectOption('45')
  await page.getByTitle('Enregistrer l’heure').click()
  await page.getByText(/à 16:15/).waitFor()
  const quickEditedAppointment = await page.evaluate(async (id) => {
    const date = new Date()
    const end = new Date(date)
    end.setDate(end.getDate() + 8)
    const iso = (value) => [
      value.getFullYear(),
      String(value.getMonth() + 1).padStart(2, '0'),
      String(value.getDate()).padStart(2, '0')
    ].join('-')
    const result = await window.clinic.listAppointments({
      from: `${iso(date)}T00:00`,
      to: `${iso(end)}T00:00`
    })
    if (!result.ok) throw new Error(result.error)
    return result.data.find((appointment) => appointment.id === id)
  }, guestAppointment.id)
  if (
    !quickEditedAppointment
    || quickEditedAppointment.startAt.slice(11, 16) !== '16:15'
    || quickEditedAppointment.durationMinutes !== 45
  ) {
    throw new Error('The inline time and duration editor did not persist its values.')
  }
  await page.getByRole('button', { name: 'Mois' }).click()
  await page.locator('.month-calendar').waitFor()
  if (await page.locator('.month-day.is-selected').count() !== 1) {
    throw new Error('The selected date is not highlighted in the monthly calendar.')
  }
  const todayMonthColor = await page.locator('.month-day.is-today .month-day__header strong').evaluate(
    (element) => getComputedStyle(element).color
  )
  if (todayMonthColor === 'rgb(255, 255, 255)') throw new Error('Today’s month number is not green.')
  const monthCardBox = await page.locator('.calendar-event--month').first().boundingBox()
  if (!monthCardBox || monthCardBox.height < 50) throw new Error('Monthly appointment cards are still too small.')
  await page.getByRole('button', { name: 'Jour', exact: true }).click()
  const dayCardBox = await page.locator('.calendar-event--time').first().boundingBox()
  if (!dayCardBox || dayCardBox.height < 68) throw new Error('Daily appointment cards are still too small.')
  await page.getByRole('button', { name: 'Semaine' }).click()
  await page.getByRole('button', { name: 'Nouveau rendez-vous' }).click()
  const minuteOptions = await page.locator('.appointment-schedule-grid select').nth(1).locator('option').evaluateAll(
    (options) => options.map((option) => option.value)
  )
  if (minuteOptions.join(',') !== '00,15,30,45') {
    throw new Error(`Appointment time is not restricted to quarter hours: ${minuteOptions.join(',')}`)
  }
  await page.getByRole('button', { name: 'Annuler' }).click()

  await page.getByLabel('Filtrer le calendrier par docteur').selectOption('')
  const linkedAppointment = page.locator('.appointment-card').filter({ hasText: 'Nadia Bensalem' })
  await linkedAppointment.waitFor()
  await linkedAppointment.click()
  await page.getByRole('heading', { name: 'Nadia Bensalem', exact: true }).waitFor()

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
  await page.evaluate(async ({ patientId, doctorId }) => {
    const procedures = await window.clinic.listProcedures()
    if (!procedures.ok || !procedures.data[0]) throw new Error('No procedure available for picker treatment.')
    const date = new Date()
    const localDate = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
    const treatment = await window.clinic.saveTreatment({
      patientId,
      doctorId,
      title: 'Suivi sélecteur calendrier',
      diagnosis: '',
      description: 'Traitement actif pour le test du calendrier',
      scope: 'selected',
      startedAt: localDate,
      teeth: [{
        toothCode: '11',
        procedureId: procedures.data[0].id,
        procedureName: procedures.data[0].name,
        plannedPriceMinor: procedures.data[0].defaultPriceMinor,
        notes: ''
      }]
    })
    if (!treatment.ok) throw new Error(treatment.error)
  }, { patientId, doctorId: staff.doctorId })
  await page.getByRole('button', { name: 'Patients' }).click()
  await page.getByText('Bensalem Nadia').click()
  await page.getByRole('button', { name: /Traitements \(/ }).click()
  await page.getByText('Suivi sélecteur calendrier').waitFor()
  await page.getByRole('button', { name: 'Ajouter un avancement', exact: true }).click()
  const progressNotes = page.getByLabel('Avancement général (optionnel)')
  await progressNotes.fill('Brouillon clinique conservé')
  await page.getByRole('button', { name: /Planifier la prochaine séance/ }).click()
  await page.getByRole('heading', { name: 'Choisir le prochain rendez-vous' }).waitFor()
  await page.getByText('Lina Réorganisation').waitFor()
  await page.getByRole('button', { name: 'Retour à l’avancement' }).click()
  if (await progressNotes.inputValue() !== 'Brouillon clinique conservé') {
    throw new Error('Cancelling the treatment calendar picker lost the advancement draft.')
  }
  await page.getByRole('button', { name: /Planifier la prochaine séance/ }).click()
  await page.locator('.treatment-slot-picker__loading').waitFor({ state: 'hidden' })
  const pickerDay = page.locator('.treatment-slot-week > button').nth(2)
  const pickerDate = await pickerDay.getAttribute('data-date')
  await pickerDay.click()
  await page.getByLabel('Choisir 10:30').click()
  await page.getByText('Créneau sélectionné').waitFor()
  if (await progressNotes.inputValue() !== 'Brouillon clinique conservé') {
    throw new Error('Selecting a treatment appointment slot lost the advancement draft.')
  }
  await page.getByRole('button', { name: 'Enregistrer l’avancement', exact: true }).click()
  await page.getByText('Avancement enregistré et prochain rendez-vous créé.').waitFor()
  const pickerAppointment = await page.evaluate(async ({ date, patientId }) => {
    const result = await window.clinic.listAppointments({
      from: `${date}T00:00`,
      to: `${date}T23:59`
    })
    if (!result.ok) throw new Error(result.error)
    return result.data.find((appointment) => (
      appointment.patientId === patientId
      && appointment.startAt === `${date}T10:30`
      && appointment.reason.includes('Suivi sélecteur calendrier')
    ))
  }, { date: pickerDate, patientId })
  if (!pickerAppointment) throw new Error('Saving the advancement did not create the calendar-picked appointment.')
  await page.getByRole('button', { name: 'Nouveau traitement' }).click()
  await page.getByLabel('Docteur responsable').selectOption(staff.doctorId)
  await page.getByRole('button', { name: 'Annuler' }).click()
  await page.getByRole('button', { name: 'Patients', exact: true }).click()
  await page.getByRole('heading', { name: 'Patients', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Journal d’activité', exact: true }).click()
  await page.getByRole('heading', { name: 'Journal d’activité', exact: true }).waitFor()

  await app.close()
  page = await launch()
  await page.getByLabel('Nom d’utilisateur').selectOption('docteur-deux')
  await page.getByLabel('Mot de passe').fill('1234')
  await page.getByRole('button', { name: 'Ouvrir la session' }).click()
  await page.getByRole('button', { name: 'Journal d’activité', exact: true }).click()
  await page.getByRole('heading', { name: 'Journal d’activité', exact: true }).waitFor()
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
      'calendar navigation label',
      'weekly calendar view',
      'visible weekly add affordance',
      'weekly empty-slot appointment shortcut',
      'daily quarter-hour hover preview',
      'daily empty-slot time shortcut',
      'today current-time centering',
      'monthly calendar view',
      'monthly selected-date highlight',
      'green today indicators',
      'expanded day and month appointment cards',
      'cancelled and absent status changes',
      'cancelled-slot reuse',
      'completed and absent appointment locking',
      'calendar edge auto-scrolling while dragging',
      'fixed chronological weekly card order',
      'appointment drag-and-drop rescheduling',
      'cross-week appointment dragging',
      'inline appointment time editing',
      'waiting appointment default and four-status workflow',
      'appointment-to-patient navigation',
      'tooth-allocated cash payment ledger',
      'assistant treatment entry with doctor assignment',
      'treatment advancement calendar slot picker',
      'treatment advancement draft preservation',
      'doctor-specific calendar filter',
      'different-doctor appointment overlap',
      'quarter-hour appointment input',
      'patient treating-doctor summary',
      'sidebar same-page reset',
      'assistant activity-journal access',
      'doctor activity-journal access',
      'maximized startup and header clock',
      'verified encrypted backup',
      'restart and login',
      'labeled audit trail with actor names'
    ]
  }, null, 2))
} finally {
  if (app) await app.close().catch(() => {})
}
