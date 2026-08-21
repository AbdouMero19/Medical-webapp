import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { _electron as electron } from 'playwright'

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dentia-smoke-'))
const backupDir = path.join(dataDir, 'backups')
const cloudBackupDir = path.join(dataDir, 'cloud-backups')
const unavailableCloudTarget = path.join(dataDir, 'unavailable-cloud-target')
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
  const language = await page.evaluate(() => window.localStorage.getItem('dentia-ui-language'))
  if (language !== 'fr') {
    await page.evaluate(() => window.localStorage.setItem('dentia-ui-language', 'fr'))
    await page.reload({ waitUntil: 'domcontentloaded' })
  }
  return page
}

try {
  let page = await launch()
  await page.getByLabel('Code d’accès').fill('11111')
  await page.getByRole('button', { name: 'Autoriser et continuer' }).click()
  await page.getByText('Code d’accès développeur incorrect.').waitFor()
  if (await page.getByLabel('Nom du cabinet').count()) {
    throw new Error('The initial clinic configuration was accessible without the developer code.')
  }
  await page.getByLabel('Code d’accès').fill('85207')
  await page.getByRole('button', { name: 'Autoriser et continuer' }).click()
  await page.getByLabel('Nom du cabinet').waitFor()
  await page.getByLabel('Nom du cabinet').fill('Cabinet Dentaire El Amal')
  await page.getByLabel('Nom du docteur').fill('Dr. Amel Benali')
  await page.getByLabel('Téléphone').fill('0550 12 34 56')
  await page.locator('.branding-configurator input[type="file"]').setInputFiles(path.join(process.cwd(), 'build', 'icon.png'))
  await page.getByRole('heading', { name: 'Recadrer le logo' }).waitFor()
  await page.getByLabel('Zoom').fill('1.62')
  await page.getByRole('button', { name: 'Réinitialiser l’image', exact: true }).click()
  if (await page.getByLabel('Zoom').inputValue() !== '1') {
    throw new Error('The logo reset button did not restore the original zoom.')
  }
  await page.getByLabel('Zoom').fill('1.24')
  const cropCanvas = page.locator('.logo-cropper canvas')
  const cropBox = await cropCanvas.boundingBox()
  if (!cropBox) throw new Error('The draggable logo crop area is unavailable.')
  await page.mouse.move(cropBox.x + cropBox.width / 2, cropBox.y + cropBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(cropBox.x + cropBox.width / 2 + 28, cropBox.y + cropBox.height / 2 - 20, { steps: 4 })
  await page.mouse.up()
  const rightCropHandle = page.getByRole('button', { name: 'Redimensionner depuis le côté droit' })
  const rightHandleBox = await rightCropHandle.boundingBox()
  if (!rightHandleBox) throw new Error('The free-form crop handles are unavailable.')
  await page.mouse.move(rightHandleBox.x + rightHandleBox.width / 2, rightHandleBox.y + rightHandleBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(rightHandleBox.x + rightHandleBox.width / 2 + 30, rightHandleBox.y + rightHandleBox.height / 2, { steps: 4 })
  await page.mouse.up()
  if (!(await page.getByLabel(/Retirer automatiquement/).isChecked())) {
    throw new Error('Local background removal is not enabled by default.')
  }
  if (await page.getByText('Horizontal', { exact: true }).count() || await page.getByText('Vertical', { exact: true }).count()) {
    throw new Error('The old position sliders are still visible in the logo cropper.')
  }
  await page.getByRole('button', { name: 'Utiliser ce cadrage' }).click()
  await page.getByRole('button', { name: /Garder les couleurs (DentalVision|Dentia)/ }).waitFor()
  const croppedLogo = await page.locator('.branding-preview img').evaluate(async (element) => {
    const image = element
    if (!image.complete) await new Promise((resolve) => image.addEventListener('load', resolve, { once: true }))
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')
    context.drawImage(image, 0, 0)
    return {
      width: image.naturalWidth,
      height: image.naturalHeight,
      cornerAlpha: context.getImageData(0, 0, 1, 1).data[3]
    }
  })
  if (croppedLogo.width === croppedLogo.height) throw new Error('The logo crop is still forced to a square.')
  if (croppedLogo.cornerAlpha > 20) throw new Error('The uniform logo background was not removed locally.')
  await page.getByRole('button', { name: /Garder les couleurs (DentalVision|Dentia)/ }).click()
  await page.getByRole('button', { name: 'Continuer' }).click()
  if (await page.getByLabel('Nom d’utilisateur').count()) {
    throw new Error('The first-run setup still requests a username.')
  }
  await page.getByLabel('Mot de passe').fill('1234')
  await page.getByRole('button', { name: 'Créer le cabinet' }).click()
  await page.getByRole('heading', { name: /voici votre journée/i }).waitFor()
  await page.getByTitle('Modifier mes informations').click()
  await page.getByRole('heading', { name: 'Mes informations', exact: true }).waitFor()
  await page.getByLabel('Téléphone').fill('0770 11 22 33')
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await page.getByText('Vos informations ont été mises à jour.').waitFor()
  await page.locator('.user-card').getByText('0770112233', { exact: true }).waitFor()
  await page.locator('.clinic-brand--sidebar img[alt="Logo Cabinet Dentaire El Amal"]').waitFor()
  await page.getByText('Cabinet Dentaire El Amal', { exact: true }).first().waitFor()
  const initialBranding = await page.evaluate(async () => {
    const settings = await window.clinic.getSettings()
    if (!settings.ok) throw new Error(settings.error)
    return settings.data
  })
  if (!initialBranding.logoDataUrl || initialBranding.useLogoColors || !initialBranding.brandTheme) {
    throw new Error('The cropped logo or the keep-Dentia-colors choice was not persisted.')
  }
  const startsMaximized = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isMaximized())
  if (!startsMaximized) throw new Error('The application window did not start maximized.')
  const headerTime = await page.locator('.topbar__datetime strong').textContent()
  if (!headerTime || !/^\d{2}:\d{2}$/.test(headerTime.trim())) {
    throw new Error(`The header time is missing or contains seconds: ${headerTime}`)
  }
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.getByRole('button', { name: 'Overview', exact: true }).waitFor()
  await page.getByText('Encrypted local data', { exact: true }).waitFor()
  if (await page.locator('html').getAttribute('lang') !== 'en') {
    throw new Error('The English language switch did not update the document locale.')
  }
  await page.getByRole('button', { name: 'FR', exact: true }).click()
  await page.getByRole('button', { name: 'Vue d’ensemble', exact: true }).waitFor()

  const staff = await page.evaluate(async () => {
    const doctor = await window.clinic.createUser({
      displayName: 'Dr. Samir Test',
      password: '1234',
      role: 'doctor'
    })
    if (!doctor.ok) throw new Error(doctor.error)
    const assistant = await window.clinic.createUser({
      displayName: 'Assistante Test',
      password: '1234',
      role: 'assistant'
    })
    if (!assistant.ok) throw new Error(assistant.error)
    const secondChief = await window.clinic.createUser({
      displayName: 'Dr. Chef Deux',
      password: '1234',
      role: 'chief_doctor'
    })
    if (!secondChief.ok) throw new Error(secondChief.error)
    return { doctorId: doctor.data.id, assistantId: assistant.data.id, secondChiefId: secondChief.data.id }
  })
  const chiefAccounts = await page.evaluate(async () => {
    const users = await window.clinic.listUsers()
    if (!users.ok) throw new Error(users.error)
    return users.data.filter((user) => user.role === 'chief_doctor').map((user) => user.id)
  })
  if (!chiefAccounts.includes(staff.secondChiefId) || chiefAccounts.length < 2) {
    throw new Error('A chief doctor could not create another chief doctor account.')
  }
  await page.getByRole('button', { name: 'Paramètres', exact: true }).click()
  await page.getByLabel('Nom du cabinet').waitFor()
  await page.getByLabel('Nom du cabinet').fill('Meridja Dental Center')
  await page.getByRole('button', { name: /Adapter au logo/ }).click()
  const colorContrast = page.getByRole('slider', { name: 'Contraste des couleurs' })
  await colorContrast.fill('118')
  await page.getByText('118%', { exact: true }).waitFor()
  if (await page.locator('.branding-preview__fields input').count() < 2
    || await page.locator('.branding-preview__fields select').count() !== 1
    || await page.locator('.branding-preview__fields textarea').count() !== 1) {
    throw new Error('The branding preview does not show the representative form fields.')
  }
  await page.getByRole('button', { name: 'Enregistrer les modifications' }).click()
  await page.getByText('Informations du cabinet enregistrées.').waitFor()
  const automaticBranding = await page.evaluate(async () => {
    const settings = await window.clinic.getSettings()
    if (!settings.ok) throw new Error(settings.error)
    return settings.data
  })
  if (!automaticBranding.useLogoColors || !automaticBranding.brandTheme
    || automaticBranding.brandTheme.colorContrast !== 118) {
    throw new Error('The automatically extracted logo theme was not enabled.')
  }
  await page.getByRole('button', { name: /Sauvegardes/ }).click()
  await page.getByRole('heading', { name: 'Sauvegarde et transfert', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Configurer', exact: true }).click()
  await page.getByLabel('Dossier local').waitFor()
  await page.getByLabel('Dossier cloud').waitFor()
  if ((await page.getByLabel('Dossier local').getAttribute('required')) === null) {
    throw new Error('The local backup destination is not required in the configuration form.')
  }
  if (await page.getByLabel('Dossier cloud').getAttribute('required')) {
    throw new Error('The cloud backup destination is incorrectly required.')
  }
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await page.getByRole('button', { name: /Actes et prix/ }).click()
  await page.getByRole('button', { name: 'Nouvel acte' }).click()
  if (await page.getByLabel('Code', { exact: true }).count()) {
    throw new Error('The procedure form still exposes an obsolete procedure code.')
  }
  const visualEffectOptions = page.getByRole('radio')
  if (await visualEffectOptions.count() !== 14) {
    throw new Error('The procedure form does not show every visual effect as a preview option.')
  }
  const visualOptionTexts = await visualEffectOptions.allTextContents()
  if (!visualOptionTexts.includes('Aucun changement visuel') || !visualOptionTexts.includes('Couronne provisoire')) {
    throw new Error('The procedure visual selector does not display its effect names.')
  }
  const implantEffectOption = page.getByRole('radio', { name: /Implant/ })
  await implantEffectOption.click()
  if (await implantEffectOption.getAttribute('aria-checked') !== 'true') {
    throw new Error('The procedure visual-effect preview could not be selected.')
  }
  const implantPreview = await implantEffectOption.locator('img').evaluate((image) => {
    const source = image.getAttribute('src') || ''
    const svg = source.startsWith('data:image/svg+xml')
      ? decodeURIComponent(source.slice(source.indexOf(',') + 1))
      : ''
    const implant = svg.match(/<[^>]+\bid="implant"[^>]*>/)
    const tooth = svg.match(/<[^>]+\bid="tooth"[^>]*>/)
    return Boolean(
      implant && !/display\s*:\s*none/i.test(implant[0])
      && tooth && /display\s*:\s*none/i.test(tooth[0])
    )
  })
  if (!implantPreview) throw new Error('The implant option does not contain its rendered tooth preview.')

  const extractionEffectOption = page.getByRole('radio', { name: /Extraction/ })
  await extractionEffectOption.click()
  const extractionPreview = await extractionEffectOption.locator('img').evaluate((image) => {
    const source = image.getAttribute('src') || ''
    const svg = source.startsWith('data:image/svg+xml')
      ? decodeURIComponent(source.slice(source.indexOf(',') + 1))
      : ''
    const isVisible = (id) => {
      const element = svg.match(new RegExp(`<[^>]+\\bid="${id}"[^>]*>`))
      return Boolean(element && !/display\s*:\s*none/i.test(element[0]))
    }
    return {
      tooth: isVisible('tooth'),
      redX: isVisible('extraction-plan'),
      removedTooth: isVisible('no-tooth-after-extraction')
    }
  })
  if (!extractionPreview.tooth || !extractionPreview.redX || extractionPreview.removedTooth) {
    throw new Error(`Extraction is not shown as a red X over the retained tooth: ${JSON.stringify(extractionPreview)}`)
  }

  const previewSvg = async (option) => option.locator('img').evaluate((image) => {
    const source = image.getAttribute('src') || ''
    return source.startsWith('data:image/svg+xml')
      ? decodeURIComponent(source.slice(source.indexOf(',') + 1))
      : ''
  })
  const crownSvg = await previewSvg(page.getByRole('radio', { name: 'Couronne', exact: true }))
  const veneerSvg = await previewSvg(page.getByRole('radio', { name: /Facette/ }))
  if (!crownSvg.includes('#feffbf') || !veneerSvg.includes('#d9f2fb')) {
    throw new Error('Crown and veneer previews do not use clearly distinct materials.')
  }
  const rootCanalSvg = await previewSvg(page.getByRole('radio', { name: /Traitement canalaire/ }))
  const postCoreSvg = await previewSvg(page.getByRole('radio', { name: /Tenon et faux-moignon/ }))
  if (!rootCanalSvg.includes('#388aca') || !postCoreSvg.includes('#aab5bd')) {
    throw new Error('Root-canal and post/core previews do not use clearly distinct materials.')
  }
  const addedEffectLayers = [
    ['Obturation composite', 'filling-composite-occlusal'],
    ['Obturation amalgame', 'filling-amalgam-occlusal'],
    ['Inlay / Onlay', 'zircon-inlay'],
    ['Appareil orthodontique', 'ortho-bracket'],
    ['Bridge', 'zircon-bridge-connector'],
    ['Couronne provisoire', 'temporary-crown']
  ]
  for (const [optionName, layerId] of addedEffectLayers) {
    const svg = await previewSvg(page.getByRole('radio', { name: optionName, exact: true }))
    const layer = svg.match(new RegExp(`<[^>]+\\bid="${layerId}"[^>]*>`))
    if (!layer || /display\s*:\s*none/i.test(layer[0])) {
      throw new Error(`The added ${optionName} visual does not show its ${layerId} layer.`)
    }
  }
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  const procedureRows = page.locator('.settings-row--procedure')
  if (!await procedureRows.count() || await procedureRows.locator('.procedure-list-preview img').count() !== await procedureRows.count()) {
    throw new Error('Procedure catalogue rows do not all contain their visual preview.')
  }
  await page.getByRole('button', { name: /Utilisateurs/ }).click()
  await page.getByRole('button', { name: 'Nouveau compte', exact: true }).click()
  if (await page.getByLabel('Nom d’utilisateur').count()) {
    throw new Error('The staff account form still exposes a username.')
  }
  await page.getByLabel('Nom').waitFor()
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  const doctorUserRow = page.locator('.settings-row').filter({ hasText: 'Dr. Samir Test' })
  await doctorUserRow.getByTitle('Définir un nouveau mot de passe').click()
  await page.getByLabel(/^Nouveau mot de passe/).fill('5678')
  await page.getByLabel(/^Confirmer le nouveau mot de passe/).fill('5678')
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await page.getByText('Mot de passe de Dr. Samir Test modifié.').waitFor()
  await page.getByRole('button', { name: 'Vue d’ensemble', exact: true }).click()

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
        toothCode: null,
        amountMinor: 100000
      }]
    })
    if (!payment.ok) throw new Error(payment.error)

    const visualProcedures = [
      { name: 'Endodontie visuelle', odontogramEffect: 'root_canal' },
      { name: 'Tenon visuel', odontogramEffect: 'post_core' },
      { name: 'Couronne visuelle', odontogramEffect: 'crown' }
    ]
    for (const visualProcedure of visualProcedures) {
      const savedProcedure = await window.clinic.saveProcedure({
        ...visualProcedure,
        defaultPriceMinor: 0
      })
      if (!savedProcedure.ok) throw new Error(savedProcedure.error)
      const visualTreatment = await window.clinic.saveTreatment({
        patientId: id,
        title: visualProcedure.name,
        diagnosis: '',
        description: 'Contrôle du plan dentaire superposé',
        scope: 'selected',
        startedAt: localDate,
        teeth: [{
          toothCode: '16',
          procedureId: savedProcedure.data.id,
          procedureName: visualProcedure.name,
          plannedPriceMinor: 0,
          notes: ''
        }]
      })
      if (!visualTreatment.ok) throw new Error(visualTreatment.error)
      const updatedDetail = await window.clinic.getPatient(id)
      if (!updatedDetail.ok) throw new Error(updatedDetail.error)
      const visualTooth = updatedDetail.data.treatments
        .find((item) => item.id === visualTreatment.data.id)?.teeth[0]
      if (!visualTooth) throw new Error('Visual treatment tooth was not created.')
      const visualProgress = await window.clinic.addTreatmentProgress({
        treatmentId: visualTreatment.data.id,
        progressDate: localDate,
        generalNotes: '',
        statusAfter: 'completed',
        teeth: [{
          treatmentToothId: visualTooth.id,
          toothCode: '16',
          notes: '',
          statusAfter: 'completed'
        }]
      })
      if (!visualProgress.ok) throw new Error(visualProgress.error)
    }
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
      guestFirstName: 'Samir',
      guestLastName: 'Haddad',
      guestPhone: '0770 44 55 66',
      startAt: `${localDate}T16:00`,
      durationMinutes: 30,
      reason: 'Première consultation',
      notes: 'Patient sans dossier'
    })
    if (!saved.ok) throw new Error(saved.error)
    const simultaneous = await window.clinic.saveAppointment({
      patientId: null,
      guestFirstName: 'Rendez-vous',
      guestLastName: 'simultané',
      guestPhone: '0770 00 00 01',
      startAt: `${localDate}T16:00`,
      durationMinutes: 30,
      reason: 'Créneau d’un autre docteur',
      notes: ''
    })
    if (!simultaneous.ok) throw new Error(simultaneous.error)
    const companion = await window.clinic.saveAppointment({
      doctorId,
      patientId: null,
      guestFirstName: 'Lina',
      guestLastName: 'Réorganisation',
      guestPhone: '0770 00 00 02',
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
    if (!guest || !guest.patientId || !guest.patientIncomplete || guest.patientName !== 'Samir Haddad') {
      throw new Error('The provisional patient record was not created and linked correctly.')
    }
    if (!appointments.data.some((appointment) => appointment.id === simultaneous.data.id)) {
      throw new Error('Different doctors could not share the same appointment time.')
    }
    return { ...guest, companionId: companion.data.id, companionName: 'Lina Réorganisation' }
  }, staff.doctorId)

  const dashboardAppointment = await page.evaluate(async ({ doctorId, patientId }) => {
    const date = new Date()
    const localDate = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
    const result = await window.clinic.saveAppointment({
      doctorId,
      patientId,
      startAt: `${localDate}T15:00`,
      durationMinutes: 30,
      reason: 'Contrôle tableau de bord',
      notes: ''
    })
    if (!result.ok) throw new Error(result.error)
    return { id: result.data.id, name: 'Nadia Bensalem' }
  }, { doctorId: staff.doctorId, patientId })

  fs.writeFileSync(unavailableCloudTarget, 'This file intentionally blocks creation of a cloud directory.')
  await page.evaluate(async ({ localFolder, cloudFolder, validCloudFolder }) => {
    const rejected = await window.clinic.configureBackup({
      localFolder,
      cloudFolder: null,
      password: '9999'
    })
    if (rejected.ok) throw new Error('Backup settings accepted a password other than the signed-in chief password.')

    const localOnlyResult = await window.clinic.configureBackup({
      localFolder,
      cloudFolder,
      password: '1234'
    })
    if (!localOnlyResult.ok) throw new Error(localOnlyResult.error)
    if (localOnlyResult.data.status !== 'success' || localOnlyResult.data.cloudCopyStatus !== 'failed') {
      throw new Error('An unavailable cloud folder incorrectly invalidated the verified local backup.')
    }

    const configured = await window.clinic.configureBackup({
      localFolder,
      cloudFolder: validCloudFolder,
      password: '1234'
    })
    if (!configured.ok) throw new Error(configured.error)
    if (configured.data.status !== 'success' || configured.data.cloudCopyStatus !== 'success') {
      throw new Error('The local and cloud backup copies were not both verified.')
    }
  }, { localFolder: backupDir, cloudFolder: unavailableCloudTarget, validCloudFolder: cloudBackupDir })

  const financialOverview = await page.evaluate(async () => {
    if (typeof window.clinic.voidPayment !== 'undefined') {
      throw new Error('The renderer still exposes a payment deletion or cancellation API.')
    }
    const result = await window.clinic.getPaymentHistory()
    if (!result.ok) throw new Error(result.error)
    return result.data
  })
  if (
    financialOverview.estimatedTotalMinor <= 0
    || financialOverview.paidTotalMinor !== 100000
    || financialOverview.remainingTotalMinor !== financialOverview.estimatedTotalMinor - 100000
  ) {
    throw new Error(`Unexpected payment dashboard totals: ${JSON.stringify(financialOverview)}`)
  }
  await page.locator('.sidebar').getByRole('button', { name: 'Paiements', exact: true }).click()
  await page.getByRole('heading', { name: 'Paiements', exact: true }).waitFor()
  await page.locator('.payments-toolbar .search-box').waitFor()
  let paymentHistoryRow = page.locator('.payment-history-row').filter({ hasText: 'Nadia Bensalem' })
  await paymentHistoryRow.getByText(/^À solder/).waitFor()
  await paymentHistoryRow.getByRole('button', { name: 'P-00001', exact: true }).click()
  if (await page.locator('.payments-toolbar .search-box input').inputValue() !== 'P-00001') {
    throw new Error('Clicking the patient ID did not filter the payment history by that ID.')
  }
  await page.locator('.payments-clear-search').click()
  if (await page.locator('.payments-toolbar .search-box input').inputValue() !== '') {
    throw new Error('Clear button did not clear the search box.')
  }
  const sampleDateBtn = page.locator('.payment-history-row .payment-history-date').first()
  await sampleDateBtn.click()
  const activeDateVal = await page.locator('.payments-date-filter input').inputValue()
  if (!activeDateVal) {
    throw new Error('Clicking date on payment row did not filter by date.')
  }
  await page.locator('.payments-clear-search').click()
  if (await page.locator('.payments-date-filter input').inputValue() !== '') {
    throw new Error('Clear button did not reset the date filter.')
  }
  await paymentHistoryRow.getByRole('button', { name: 'P-00001', exact: true }).click()
  await paymentHistoryRow.getByRole('button', { name: 'Nadia Bensalem', exact: true }).click()
  await page.getByRole('heading', { name: 'Nadia Bensalem', exact: true }).waitFor()
  await page.locator('.detail-tabs').getByRole('button', { name: 'Paiements', exact: true }).click()
  await page.getByRole('heading', { name: 'Paiements', exact: true }).waitFor()
  if (await page.locator('.payments-toolbar .search-box input').inputValue() !== 'P-00001') {
    throw new Error('Patient payment navigation did not prefill the unique patient number.')
  }
  await page.locator('.sidebar').getByRole('button', { name: 'Paiements', exact: true }).click()
  paymentHistoryRow = page.locator('.payment-history-row').filter({ hasText: 'Nadia Bensalem' })
  const paidTreatmentTitle = financialOverview.payments[0].allocations[0].treatmentTitle
  const paidTreatmentTooth = financialOverview.payments[0].allocations[0].toothCode
  if (!paidTreatmentTitle) throw new Error('The payment history has no linked treatment title.')
  if (!paidTreatmentTooth) throw new Error('The payment history has no linked treatment tooth number.')
  await paymentHistoryRow.getByRole('button', { name: `${paidTreatmentTitle} · Dent ${paidTreatmentTooth}`, exact: true }).click()
  await page.getByRole('heading', { name: 'Traitements', exact: true }).waitFor()
  await page.locator('.treatment-card.is-expanded').filter({ hasText: paidTreatmentTitle }).waitFor()
  await page.locator('.sidebar').getByRole('button', { name: 'Paiements', exact: true }).click()
  await page.getByLabel('Filtrer par docteur').selectOption(staff.doctorId)
  await page.getByText('Aucun paiement enregistré', { exact: true }).waitFor()
  await page.getByLabel('Filtrer par docteur').selectOption('')
  await page.locator('.payment-history-row').filter({ hasText: 'Nadia Bensalem' }).waitFor()

  await page.getByRole('button', { name: 'Vue d’ensemble', exact: true }).click()
  let dashboardRow = page.locator('.schedule-row').filter({ hasText: dashboardAppointment.name })
  await dashboardRow.waitFor()
  const initialDashboardRange = await dashboardRow.locator('.schedule-row__time strong').textContent()
  if (!initialDashboardRange || !/^15:00\s*[^\d\s]\s*15:30$/.test(initialDashboardRange.trim())) {
    throw new Error(`The dashboard does not display appointment start and end values: ${initialDashboardRange}`)
  }
  await dashboardRow.locator('.schedule-row__time').click()
  await dashboardRow.locator('.schedule-row__quick-time select').nth(1).selectOption('15')
  await dashboardRow.getByTitle('Enregistrer l’heure').click()
  await page.getByText(/Rendez-vous déplacé à 15:15/).waitFor()
  dashboardRow = page.locator('.schedule-row').filter({ hasText: dashboardAppointment.name })
  await dashboardRow.getByTitle('Modifier', { exact: true }).click()
  await page.getByRole('heading', { name: 'Modifier le rendez-vous' }).waitFor()
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  dashboardRow = page.locator('.schedule-row').filter({ hasText: dashboardAppointment.name })
  const editedDashboardRange = await dashboardRow.locator('.schedule-row__time strong').textContent()
  if (!editedDashboardRange || !/^15:15\s*[^\d\s]\s*15:45$/.test(editedDashboardRange.trim())) {
    throw new Error(`Dashboard inline rescheduling did not update the time range: ${editedDashboardRange}`)
  }
  if (await dashboardRow.getAttribute('draggable') !== null || await page.locator('.schedule-drop-tray').count()) {
    throw new Error('Dashboard appointments still expose drag-and-drop rescheduling.')
  }
  await dashboardRow.locator('.schedule-row__patient').click()
  await page.getByRole('heading', { name: 'Nadia Bensalem', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Vue d’ensemble', exact: true }).click()
  const guestDashboardRow = page.locator('.schedule-row').filter({ hasText: guestAppointment.patientName })
  await guestDashboardRow.locator('.row-select').selectOption('confirmed')
  await guestDashboardRow.locator('.status').getByText('Confirmé', { exact: true }).waitFor()
  const confirmedMetric = page.locator('.metric-card').filter({ hasText: 'Rendez-vous confirmés' })
  if (await confirmedMetric.locator('strong').textContent() !== '1') {
    throw new Error('The dashboard confirmed-appointment metric was not updated.')
  }
  const finalTimeMetric = page.locator('.metric-card').filter({ hasText: 'Fin du dernier traitement' })
  if (await finalTimeMetric.locator('strong').textContent() !== '17:30') {
    throw new Error('The dashboard final-treatment time is incorrect.')
  }

  await page.getByRole('button', { name: 'Calendrier', exact: true }).click()
  await page.getByLabel('Filtrer le calendrier par docteur').selectOption(staff.doctorId)
  const activeCalendarView = await page.getByRole('button', { name: 'Semaine' }).getAttribute('class')
  if (activeCalendarView !== 'is-active') throw new Error('The weekly calendar is not the default view.')
  await page.getByText(guestAppointment.patientName).waitFor()
  await page.getByText('À compléter').first().waitFor()
  await page.getByText('En attente').first().waitFor()
  const statusOptions = await page.locator('.appointment-card .row-select').first().locator('option').evaluateAll(
    (options) => options.slice(1).map((option) => option.value)
  )
  if (statusOptions.join(',') !== 'scheduled,confirmed,completed,missed,cancelled') {
    throw new Error(`Unexpected appointment statuses: ${statusOptions.join(',')}`)
  }
  const todayWeekdayColor = await page.locator('.week-day__header.is-today span').evaluate(
    (element) => getComputedStyle(element).color
  )
  if (todayWeekdayColor === 'rgb(115, 128, 123)') {
    throw new Error('Today’s weekday name is not highlighted in green.')
  }

  const selectedWeekdayBackground = await page.locator('.week-day.is-selected .week-day__header').evaluate(
    (element) => getComputedStyle(element).backgroundColor
  )
  if (selectedWeekdayBackground === 'rgb(255, 255, 255)') {
    throw new Error('The selected weekly day header is not highlighted.')
  }

  const selectedWeekDate = await page.locator('.week-day.is-selected').getAttribute('data-date')
  await page.locator('.week-day.is-selected .week-day__header').dblclick()
  if (await page.getByRole('button', { name: 'Jour', exact: true }).getAttribute('class') !== 'is-active') {
    throw new Error('Double-clicking a weekly day header did not open the daily view.')
  }
  if (await page.locator('.date-navigator input[type="date"]').inputValue() !== selectedWeekDate) {
    throw new Error('The daily drill-down did not preserve the selected weekly date.')
  }
  await page.getByRole('button', { name: 'Semaine', exact: true }).click()

  const provisionalCard = page.locator('.appointment-card').filter({ hasText: guestAppointment.patientName })
  await provisionalCard.locator('.appointment-card__patient').click()
  await page.getByRole('heading', { name: 'Samir Haddad', exact: true }).waitFor()
  await page.getByText('Dossier patient à compléter', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Compléter maintenant', exact: true }).click()
  const provisionalCompletionSwitch = page.getByRole('switch', { name: 'Dossier patient complet' })
  if (await provisionalCompletionSwitch.getAttribute('aria-checked') !== 'false') {
    throw new Error('A provisional patient form does not start with its completion switch off.')
  }
  await provisionalCompletionSwitch.click()
  if (await provisionalCompletionSwitch.getAttribute('aria-checked') !== 'true') {
    throw new Error('The patient completion switch cannot be enabled.')
  }
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await page.getByRole('button', { name: 'Patients', exact: true }).click()
  const provisionalPatientRow = page.locator('.data-table__row').filter({ hasText: 'Haddad Samir' })
  await provisionalPatientRow.getByText('À compléter', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Nouveau patient', exact: true }).click()
  const directCompletionSwitch = page.getByRole('switch', { name: 'Dossier patient complet' })
  if (await directCompletionSwitch.getAttribute('aria-checked') !== 'true') {
    throw new Error('A directly created patient does not start with its completion switch on.')
  }
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await page.getByRole('button', { name: 'Calendrier', exact: true }).click()
  await page.getByLabel('Filtrer le calendrier par docteur').selectOption(staff.doctorId)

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
  await page.locator('.time-calendar__scroll').evaluate((scroller) => { scroller.scrollTop = 12 * 88 })
  const dailySlotBox = await page.locator('.time-calendar__day').boundingBox()
  if (!dailySlotBox) throw new Error('The daily calendar slot area is not visible.')
  await page.mouse.move(dailySlotBox.x + 120, dailySlotBox.y + (13 * 88) + 33)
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
      clientY: rect.top + (13 * 88) + 33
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
  await cancelledCard.locator('.status').getByText('Annulé', { exact: true }).waitFor()
  const replacementAppointment = await page.evaluate(async (doctorId) => {
    const date = new Date()
    const localDate = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
    const result = await window.clinic.saveAppointment({
      doctorId,
      patientId: null,
      guestFirstName: 'Créneau',
      guestLastName: 'Réutilisé',
      guestPhone: '0770 00 00 03',
      startAt: `${localDate}T17:00`,
      durationMinutes: 30,
      reason: 'Remplace le rendez-vous annulé',
      notes: ''
    })
    if (!result.ok) throw new Error(`Cancelled slot was not released: ${result.error}`)
    const listed = await window.clinic.listAppointments({
      from: `${localDate}T00:00`,
      to: `${localDate}T23:59`,
      doctorId
    })
    if (!listed.ok) throw new Error(listed.error)
    const appointment = listed.data.find((item) => item.id === result.data.id)
    if (!appointment?.patientId) throw new Error('Replacement provisional patient was not linked.')
    return { id: result.data.id, patientId: appointment.patientId, name: 'Créneau Réutilisé' }
  }, staff.doctorId)
  await page.getByRole('button', { name: 'Calendrier', exact: true }).click()
  await page.getByLabel('Filtrer le calendrier par docteur').selectOption(staff.doctorId)
  const absentCard = page.locator('.appointment-card').filter({ hasText: replacementAppointment.name })
  await absentCard.locator('.row-select').selectOption('missed')
  await absentCard.locator('.status').getByText('Absent', { exact: true }).waitFor()
  if (!(await absentCard.getByTitle('Modifier').count())) {
    throw new Error('An absent appointment does not expose its edit action.')
  }
  if (await absentCard.locator('.appointment-card__time-button').isDisabled()) {
    throw new Error('An absent appointment does not expose its time editor.')
  }
  if (await absentCard.getAttribute('draggable') !== 'true') {
    throw new Error('An absent appointment is not draggable.')
  }
  const editableAppointments = await page.evaluate(async ({ doctorId, absentId, absentPatientId }) => {
    const date = new Date()
    const localDate = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
    const completed = await window.clinic.saveAppointment({
      doctorId,
      patientId: null,
      guestFirstName: 'Rendez-vous',
      guestLastName: 'Terminé Modifiable',
      guestPhone: '0770 00 00 04',
      startAt: `${localDate}T18:00`,
      durationMinutes: 30,
      reason: 'Test modification',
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
      patientId: absentPatientId,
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
    const completedStatusRestore = completedStatusEdit.ok
      ? await window.clinic.setAppointmentStatus({
          id: completed.data.id,
          status: 'completed',
          reason: ''
        })
      : completedStatusEdit
    return {
      completedName: 'Rendez-vous Terminé Modifiable',
      absentEdit,
      completedStatusEdit,
      completedStatusRestore
    }
  }, {
    doctorId: staff.doctorId,
    absentId: replacementAppointment.id,
    absentPatientId: replacementAppointment.patientId
  })
  if (
    !editableAppointments.absentEdit.ok
    || !editableAppointments.completedStatusEdit.ok
    || !editableAppointments.completedStatusRestore.ok
  ) {
    throw new Error(`The database rejected an all-status appointment edit: ${JSON.stringify(editableAppointments)}`)
  }
  await page.getByRole('button', { name: 'Calendrier', exact: true }).click()
  await page.getByLabel('Filtrer le calendrier par docteur').selectOption(staff.doctorId)
  const completedCard = page.locator('.appointment-card').filter({ hasText: editableAppointments.completedName })
  await completedCard.locator('.status').getByText('Terminé', { exact: true }).waitFor()
  if (!(await completedCard.getByTitle('Modifier').count())) {
    throw new Error('A completed appointment does not expose its edit action.')
  }
  if (await completedCard.locator('.appointment-card__time-button').isDisabled()) {
    throw new Error('A completed appointment does not expose its time editor.')
  }
  const allStatusControls = await page.evaluate(({ cancelledName, completedName, absentName }) => {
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
        draggable: card.getAttribute('draggable'),
        patient: getComputedStyle(patient).cursor,
        time: getComputedStyle(time).cursor,
        hasStatusSelect: Boolean(card.querySelector('.row-select')),
        hasEdit: Boolean(card.querySelector('button[title="Modifier"]'))
      }
    }
    return {
      cancelled: inspect(cancelledName),
      completed: inspect(completedName),
      absent: inspect(absentName)
    }
  }, {
    cancelledName: guestAppointment.companionName,
    completedName: editableAppointments.completedName,
    absentName: replacementAppointment.name
  })
  for (const [status, controls] of Object.entries(allStatusControls)) {
    if (
      controls.draggable !== 'true'
      || controls.patient !== 'pointer'
      || controls.time !== 'pointer'
      || !controls.hasStatusSelect
      || !controls.hasEdit
    ) {
      throw new Error(`Appointment controls are restricted for ${status}: ${JSON.stringify(controls)}`)
    }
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
  const monthCardTime = await page.locator('.calendar-event--month .calendar-event__time').first().textContent()
  if (!monthCardTime || !/\d{2}:\d{2}\s*·\s*\d+ min/.test(monthCardTime)) {
    throw new Error(`The monthly appointment card does not display its duration: ${monthCardTime}`)
  }
  const displayedMonth = (await page.locator('.date-navigator input[type="date"]').inputValue()).slice(0, 7)
  await page.locator('.calendar-toolbar__title').dblclick()
  await page.locator('.week-calendar').waitFor()
  if (await page.getByRole('button', { name: 'Semaine', exact: true }).getAttribute('class') !== 'is-active') {
    throw new Error('Double-clicking the month did not open the weekly view.')
  }
  if (await page.locator('.date-navigator input[type="date"]').inputValue() !== `${displayedMonth}-01`) {
    throw new Error('The monthly drill-down did not open at the first week of the month.')
  }
  await page.getByRole('button', { name: 'Mois', exact: true }).click()
  await page.getByRole('button', { name: /Aujourd/ }).click()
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
  const reasonInput = page.getByLabel('Motif de la visite (optionnel)')
  if (await reasonInput.getAttribute('required') !== null) {
    throw new Error('The appointment reason is still required.')
  }
  const patientSearch = page.getByPlaceholder('Rechercher par prénom, nom ou téléphone…')
  for (const term of ['Nadia', 'Bensalem', '0661']) {
    await patientSearch.fill(term)
    await page.getByRole('option', { name: /Bensalem Nadia/ }).waitFor()
  }
  await page.getByRole('option', { name: /Bensalem Nadia/ }).click()
  if (!await patientSearch.inputValue().then((value) => value.includes('Bensalem Nadia'))) {
    throw new Error('Selecting a live patient search result did not link it in the appointment form.')
  }
  const compactHelpSize = Number.parseFloat(await page.locator('.patient-mode__options small').first().evaluate(
    (element) => window.getComputedStyle(element).fontSize
  ))
  if (compactHelpSize < 11) throw new Error(`Compact helper text is still too small: ${compactHelpSize}px`)
  await page.getByRole('button', { name: /Patient sans dossier/ }).click()
  for (const [label, placeholder] of [
    ['Prénom', 'Ex. Amine'],
    ['Nom', 'Ex. Benali'],
    ['Téléphone', 'Ex. 0550 00 00 00']
  ]) {
    const field = page.getByPlaceholder(placeholder, { exact: true })
    if (await field.getAttribute('required') === null) {
      throw new Error(`The provisional patient field is not required: ${label}`)
    }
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
  if (!fs.readdirSync(cloudBackupDir).some((file) => file.endsWith('.dentalbackup'))) {
    throw new Error('No encrypted copy was created in the optional cloud-synced folder.')
  }

  await app.close()
  page = await launch()
  if (await page.getByLabel('Code d’accès').count()) {
    throw new Error('The developer code was requested again after the first installation.')
  }
  const restartedBootstrap = await page.evaluate(() => window.clinic.bootstrap())
  if (!restartedBootstrap.ok || restartedBootstrap.data.clinic?.clinicName !== 'Meridja Dental Center') {
    throw new Error('The configured clinic name did not survive an application restart.')
  }
  await page.getByLabel('Nom').selectOption({ label: 'Assistante Test · Assistant(e)' })
  await page.getByLabel('Mot de passe').fill('1234')
  await page.getByRole('button', { name: 'Ouvrir la session' }).click()
  if (!(await page.getByRole('button', { name: 'Paiements', exact: true }).count())) {
    throw new Error('The payments menu is not visible to an assistant.')
  }
  const assistantPaymentHistory = await page.evaluate(() => window.clinic.getPaymentHistory())
  if (!assistantPaymentHistory.ok) throw new Error('An assistant could not access the payment history API.')
  const pickerTreatmentName = await page.evaluate(async ({ patientId, doctorId }) => {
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
    return procedures.data[0].name
  }, { patientId, doctorId: staff.doctorId })
  await page.getByRole('button', { name: 'Patients' }).click()
  await page.getByText('Bensalem Nadia').click()
  await page.getByRole('button', { name: 'Plan général' }).click()
  await page.getByRole('heading', { name: 'Plan général' }).waitFor()
  await page.getByText('Traitements par dent', { exact: true }).waitFor()
  if (await page.locator('.general-plan .dental-tooth.is-focused').count()) {
    throw new Error('The general plan focused a tooth by default instead of showing all treatments.')
  }
  const generalPlanFinance = page.locator('.general-plan__finance').first()
  await generalPlanFinance.waitFor()
  if (!/Facturé/.test(await generalPlanFinance.innerText()) || !/Reste|Payé intégralement/.test(await generalPlanFinance.innerText())) {
    throw new Error('The general plan treatment item does not show its invoice and remaining payment status.')
  }
  const stackedToothLayers = await page
    .getByRole('button', { name: 'Dent 16, sélectionnée' })
    .locator('img')
    .evaluate((image) => {
      const source = image.getAttribute('src') || ''
      const svg = source.startsWith('data:image/svg+xml')
        ? decodeURIComponent(source.slice(source.indexOf(',') + 1))
        : ''
      const isVisible = (id) => {
        const match = svg.match(new RegExp(`<[^>]+\\bid="${id}"[^>]*>`))
        return Boolean(match && !/display\s*:\s*none/i.test(match[0]))
      }
      return {
        generated: Boolean(svg),
        rootCanal: isVisible('endo-filling'),
        postCore: isVisible('endo-metal-pin'),
        crown: isVisible('zircon-crown')
      }
    })
  if (!Object.values(stackedToothLayers).every(Boolean)) {
    throw new Error(`Compatible odontogram effects did not stack: ${JSON.stringify(stackedToothLayers)}`)
  }
  await page.getByRole('button', { name: 'Dent 16, sélectionnée' }).click()
  await page.locator('.general-plan__treatment-card').filter({ hasText: '16' }).first().click()
  await page.getByRole('heading', { name: 'Traitements', exact: true }).waitFor()
  await page.locator('.treatment-card.is-expanded').filter({ hasText: 'Dent 16' }).waitFor()
  await page.locator('.treatment-card.is-expanded').getByRole('button', { name: 'Supprimer', exact: true }).waitFor()
  const pickerTreatmentCard = page.locator('.treatment-card').filter({ hasText: 'Dent 11' }).first()
  await pickerTreatmentCard.getByText(pickerTreatmentName).first().waitFor()
  await pickerTreatmentCard.locator('.treatment-card__summary').click()
  await pickerTreatmentCard.getByRole('button', { name: 'Ajouter un avancement', exact: true }).click()
  await page.getByText('Dent concernée', { exact: true }).waitFor()
  if (await page.locator('.progress-tooth-picker, .progress-tooth-updates').count()) {
    throw new Error('The advancement form still exposes per-tooth selection or per-tooth fields.')
  }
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
  const pickerAppointment = await page.evaluate(async ({ date, patientId, pickerTreatmentName }) => {
    const result = await window.clinic.listAppointments({
      from: `${date}T00:00`,
      to: `${date}T23:59`
    })
    if (!result.ok) throw new Error(result.error)
    return result.data.find((appointment) => (
      appointment.patientId === patientId
      && appointment.startAt === `${date}T10:30`
      && appointment.reason.includes(pickerTreatmentName)
    ))
  }, { date: pickerDate, patientId, pickerTreatmentName })
  if (!pickerAppointment) throw new Error('Saving the advancement did not create the calendar-picked appointment.')
  await page.getByRole('button', { name: 'Nouveau traitement' }).click()
  await page.getByLabel('Docteur responsable').selectOption(staff.doctorId)
  if (await page.getByLabel('État initial du traitement').inputValue() !== 'in_progress') {
    throw new Error('A new treatment does not default to the in-progress state.')
  }
  await page.getByRole('button', { name: /Planifier un rendez-vous/ }).waitFor()
  await page.getByLabel('État initial du traitement').selectOption('completed')
  if (await page.getByRole('button', { name: /Planifier un rendez-vous/ }).count()) {
    throw new Error('The appointment planner remains visible for a completed treatment.')
  }
  await page.getByLabel('État initial du traitement').selectOption('in_progress')
  if (await page.getByLabel('Titre').count()) {
    throw new Error('The obsolete treatment title field is still visible.')
  }
  await page.getByRole('button', { name: 'Dent 11', exact: true }).click()
  await page.getByRole('button', { name: 'Dent 12', exact: true }).click()
  if (
    await page.getByRole('button', { name: 'Dent 11', exact: true }).getAttribute('aria-pressed') !== 'false'
    || await page.getByRole('button', { name: 'Dent 12, sélectionnée', exact: true }).getAttribute('aria-pressed') !== 'true'
  ) {
    throw new Error('The treatment form did not limit the selection to one tooth.')
  }
  const treatmentDialog = page.locator('.modal').filter({
    has: page.getByRole('heading', { name: 'Nouveau traitement', exact: true })
  })
  await treatmentDialog.locator('.treatment-tooth-plan select').selectOption({ label: 'Endodontie visuelle' })
  const treatmentPreview = await treatmentDialog.locator('.treatment-tooth-plan__preview img').evaluate((image) => {
    const source = image.getAttribute('src') || ''
    const svg = source.startsWith('data:image/svg+xml')
      ? decodeURIComponent(source.slice(source.indexOf(',') + 1))
      : ''
    const layer = svg.match(/<[^>]+\bid="endo-filling-incomplete"[^>]*>/)
    return Boolean(layer && !/display\s*:\s*none/i.test(layer[0]))
  })
  if (!treatmentPreview) {
    throw new Error('Selecting a visual procedure did not update the treatment-form tooth preview.')
  }
  await page.getByRole('button', { name: 'Annuler' }).click()
  await page.getByRole('button', { name: 'Patients', exact: true }).click()
  await page.getByRole('heading', { name: 'Patients', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Journal d’activité', exact: true }).click()
  await page.getByRole('heading', { name: 'Journal d’activité', exact: true }).waitFor()

  await app.close()
  page = await launch()
  await page.getByLabel('Nom').selectOption({ label: 'Dr. Samir Test · Docteur' })
  await page.getByLabel('Mot de passe').fill('5678')
  await page.getByRole('button', { name: 'Ouvrir la session' }).click()
  await page.getByRole('button', { name: 'Paiements', exact: true }).waitFor()
  const doctorPaymentHistory = await page.evaluate(() => window.clinic.getPaymentHistory())
  if (!doctorPaymentHistory.ok || doctorPaymentHistory.data.payments.some((payment) => payment.doctorName !== 'Dr. Samir Test')) {
    throw new Error('A doctor received payment history belonging to another doctor.')
  }
  await page.getByRole('button', { name: 'Journal d’activité', exact: true }).click()
  await page.getByRole('heading', { name: 'Journal d’activité', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Patients' }).click()
  await page.getByText('Bensalem Nadia').waitFor()
  const audit = await page.evaluate(() => window.clinic.listAudit({ limit: 50 }))
  if (!audit.ok || !audit.data.some((event) => event.action === 'treatment.progress')) {
    throw new Error('Clinical audit event was not persisted.')
  }

  await app.close()
  page = await launch()
  await page.getByLabel('Nom').selectOption({ label: 'Dr. Amel Benali · Chef docteur' })
  await page.getByLabel('Mot de passe').fill('1234')
  await page.getByRole('button', { name: 'Ouvrir la session' }).click()
  const chiefId = await page.evaluate(async () => {
    const users = await window.clinic.listUsers()
    if (!users.ok) throw new Error(users.error)
    const chief = users.data.find((user) => user.displayName === 'Dr. Amel Benali')
    if (!chief) throw new Error('Original chief doctor not found.')
    const changed = await window.clinic.changeUserPassword({ id: chief.id, newPassword: '2468' })
    if (!changed.ok) throw new Error(changed.error)
    return chief.id
  })
  if (!chiefId) throw new Error('Chief password could not be changed for restore separation test.')
  const backupFilePath = path.join(backupDir, fs.readdirSync(backupDir).find((file) => file.endsWith('.dentalbackup')))
  const separatedRestore = await page.evaluate(async (filePath) => {
    const denied = await window.clinic.restoreBackup({
      filePath,
      authorizationPassword: '9999',
      backupPassword: '1234'
    })
    if (denied.ok) throw new Error('Restore accepted an invalid current-session authorization password.')
    return window.clinic.restoreBackup({
      filePath,
      authorizationPassword: '2468',
      backupPassword: '1234'
    })
  }, backupFilePath)
  if (!separatedRestore.ok || !separatedRestore.data.restored) {
    throw new Error(separatedRestore.ok ? 'Restore did not complete.' : separatedRestore.error)
  }
  await page.reload()
  await page.getByLabel('Nom').selectOption({ label: 'Dr. Amel Benali · Chef docteur' })
  await page.getByLabel('Mot de passe').fill('1234')
  await page.getByRole('button', { name: 'Ouvrir la session' }).click()
  const restoredBranding = await page.evaluate(() => window.clinic.getSettings())
  if (!restoredBranding.ok || !restoredBranding.data.logoDataUrl || !restoredBranding.data.brandTheme) {
    throw new Error('The restored backup did not include the saved logo and theme.')
  }

  console.log(JSON.stringify({
    ok: true,
    dataDir,
    screenshotPath,
    checks: [
      'first-run setup',
      'name-only staff accounts and login',
      'self-service user name and phone editing',
      'one-time developer activation gate',
      'invalid developer-code rejection',
      'Dentia fallback branding',
      'local logo upload and cropping',
      'direct logo dragging with zoom-only slider',
      'free-form side and corner logo cropping',
      'logo crop reset',
      'offline uniform-background removal',
      'automatic logo-derived theme with Dentia-color override',
      'persistent adjustable logo-theme contrast',
      'expanded form-control branding preview',
      'clinic-name persistence across restart',
      'name-only procedure configuration',
      'per-effect procedure tooth previews',
      'distinct crown, veneer, root-canal, and post/core materials',
      'red-X extraction visual with retained tooth',
      'procedure-list tooth previews',
      'separate restore authorization and backup passwords',
      'branding included in backup restoration',
      'encrypted SQLite persistence',
      'patient treatment with per-tooth procedure',
      'treatment progress and follow-up appointment',
      'four-character account password',
      'chief-doctor password replacement without password disclosure',
      'multiple chief-doctor accounts',
      'provisional patient creation from appointment',
      'provisional record markers and navigation',
      'explicit patient completion switch defaults',
      'dashboard appointment record navigation',
      'dashboard inline appointment editing',
      'dashboard drag removal',
      'dashboard appointment start and end times',
      'confirmed appointment status and metric',
      'dashboard final-treatment end time',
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
      'weekly selected-day header highlight',
      'weekly-to-daily double-click drill-down',
      'monthly-to-first-week double-click drill-down',
      'expanded day and month appointment cards',
      'monthly appointment duration display',
      'cancelled and absent status changes',
      'cancelled-slot reuse',
      'all-status appointment editing and dragging',
      'calendar edge auto-scrolling while dragging',
      'fixed chronological weekly card order',
      'appointment drag-and-drop rescheduling',
      'cross-week appointment dragging',
      'inline appointment time editing',
      'waiting appointment default and five-status workflow',
      'appointment-to-patient navigation',
      'treatment-allocated cash payment ledger',
      'role-scoped read-only payment history page',
      'clickable patient-ID payment-history filtering',
      'payment dashboard totals and chief-doctor filter',
      'assistant payment-history denial',
      'outstanding-treatment payment indicator',
      'payment-to-patient and payment-to-treatment navigation',
      'patient-to-filtered-payment-history navigation',
      'single-tooth treatment selection',
      'act-derived treatment title',
      'procedure-driven treatment-form tooth preview',
      'patient general dental plan',
      'all-teeth default general-plan history',
      'general-plan treatment payment status',
      'tooth-aware treatment labels across cards, selectors and payments',
      'stacked root-canal, post/core, and crown graphics',
      'general-plan exact-treatment navigation',
      'assistant treatment entry with doctor assignment',
      'initial treatment status and appointment option',
      'confirmed treatment deletion control',
      'history-preserving deletion of paid and advanced treatments',
      'treatment advancement calendar slot picker',
      'single-tooth automatic advancement association',
      'treatment advancement draft preservation',
      'doctor-specific calendar filter',
      'different-doctor appointment overlap',
      'quarter-hour appointment input',
      'appointment patient search by first name, last name and phone',
      'improved compact-text readability',
      'six additional labeled odontogram choices',
      'persistent French and English interface switch',
      'optional appointment reason',
      'separate provisional patient identity fields',
      'patient treating-doctor summary',
      'sidebar same-page reset',
      'assistant activity-journal access',
      'doctor activity-journal access',
      'maximized startup and header clock',
      'verified encrypted backup',
      'signed-in chief password backup authorization',
      'required local and optional cloud backup destinations',
      'local backup survival when cloud is unavailable',
      'verified duplicate backup in a cloud-synced folder',
      'restart and login',
      'labeled audit trail with actor names'
    ]
  }, null, 2))
} finally {
  if (app) await app.close().catch(() => {})
}
