# Dentia Cabinet — 10–15 minute client presentation

All names, phone numbers and clinical details in this scenario are fictional demonstration data.

## Before the meeting

- Launch the application and sign in as **Dr Meridja** using the existing chief-doctor password.
- Keep the application on today’s date. The seeded calendar is generated relative to the day the seed is run.
- The additional demonstration accounts all use password **1234**:
  - **Dr. Lina Bensalem** — doctor
  - **Dr. Karim Mansouri** — doctor
  - **Amel Accueil** — assistant
- The starting database contains 14 patients, 17 appointments, 17 payments and one provisional patient record.
- The live actions below modify only fictional demo data. Rerun the seed afterward if you want the original presentation state again.

## 0:00–1:00 — Introduce the application

**Show:** Login screen, clinic logo and the dashboard after signing in.

**Say:**

> “This is a completely local desktop application for a dental clinic. It works without an internet connection, keeps the active database encrypted on the computer, and supports separate chief-doctor, doctor and assistant permissions.”

Briefly point out the clinic branding, French/English switch, current date and clock.

## 1:00–2:30 — Today’s dashboard

**Show:** The dashboard summary and “Planning du jour”.

Point out:

- 11 appointments scheduled today.
- Four confirmed appointments.
- Waiting, completed and missed statuses.
- The final appointment ends at 16:45.
- Each card shows its start and end time and can open the patient record or its time editor.
- Backup status is visible without opening settings.

**Say:**

> “The first screen answers the most useful question at reception: what is happening today, who is confirmed, and when does the working day finish?”

## 2:30–4:30 — Calendar and doctor schedules

Open **Calendrier**. It starts in weekly view.

1. Switch between all doctors, Dr. Lina Bensalem and Dr. Karim Mansouri.
2. Point out that different doctors can have appointments at the same time. Leila Saadi and Youcef Bouzid both have appointments at 10:30 with different doctors.
3. Click an appointment body to open its patient record.
4. Click its time to show the quick time and duration editor.
5. Hover over an empty slot to show that a new appointment can be created directly from the calendar.
6. Mention daily, weekly and monthly views and the double-click navigation between them.
7. If useful, drag a waiting appointment to another day to demonstrate rescheduling.

**Say:**

> “The calendar is doctor-aware. Conflicts are prevented for the same doctor, while two different doctors can naturally work at the same time.”

## 4:30–7:00 — Patient search and clinical record

Open **Patients**.

1. Show that the list has pagination and displays the last treating doctor and next appointment.
2. Search for **Nadia Bensalem** by name, phone number or patient ID.
3. Open Nadia’s record and show the medical alert for penicillin, hypertension, medication and care team.
4. Open **Plan général**. It initially displays all recorded dental work without preselecting a tooth.
5. Select tooth **36**. Explain the stacked visuals:
   - Root-canal treatment completed.
   - Post and core completed.
   - Ceramic crown currently in progress.
6. Click one of these treatments from the general plan to open that exact treatment.
7. Show the treatment’s invoice, paid amount and outstanding balance.
8. Use the status and payment filters in the treatment list.

Then return to the patient list and briefly open **Riad Kaci**. Point out the “record to complete” indicator created automatically from an appointment made without an existing patient file.

**Say:**

> “The general plan provides a visual summary, while each treatment keeps its own doctor, tooth, clinical progress, invoice and payment balance.”

## 7:00–9:30 — Treatment progress connected to an appointment

Open **Samira Cherif**, then the **Implant dentaire — dent 46** treatment.

Show the existing implant-placement and osseointegration progress entries. Explain that the treatment spans several appointments while remaining one continuous treatment.

For a live demonstration:

1. Choose **Ajouter un avancement**.
2. Associate today’s “Contrôle implant 46” appointment.
3. Enter a short general note such as `Contrôle satisfaisant, cicatrisation normale`.
4. Keep the treatment “En cours”.
5. Use **Planifier la prochaine séance** to open the calendar, choose an available date and time, then return to the form.
6. Save the progress.

After saving, explain that the associated appointment is automatically marked completed and the next appointment is already scheduled.

**Say:**

> “Appointments describe when the patient comes in. Treatments describe the complete clinical course. Connecting the two prevents repeated data entry and preserves a clear history.”

## 9:30–11:30 — Payments and balances

Open **Paiements**.

1. Show total invoiced, total paid and outstanding amounts.
2. As chief doctor, switch between all doctors and a specific doctor.
3. Click Nadia’s patient ID. The ID is copied into the search field and filters her payment history.
4. Click a patient name to return to the patient record.
5. Click a treatment name to open that exact treatment.
6. Point out the indicator on treatments that are not fully paid.
7. Explain that recorded payments cannot be edited or deleted.

Optionally record a new **5,000 DZD** payment for Samira’s implant and show the outstanding balance update immediately.

**Say:**

> “Every payment is assigned to a treatment and a doctor. The clinic can always explain what was invoiced, what was paid, and what remains—without allowing the cash history to be rewritten afterward.”

## 11:30–12:30 — Roles and activity history

Open **Paramètres → Utilisateurs** and show the three roles.

- Chief doctor: all clinical data, all doctors, users, backups and configuration.
- Doctor: only their own treatments, appointments and payment history.
- Assistant: appointments, treatment entry and payment collection with doctor assignment, but no access to the full payment-history menu.

Open **Journal d’activité** and show that it focuses on meaningful events: logins, logouts, appointments, treatments and payments. Point out the user name attached to each event.

## 12:30–14:00 — Branding, reliability and backups

Open **Paramètres → Cabinet**.

1. Show the clinic name and logo configuration.
2. Show the logo crop/reset tools and offline background removal.
3. Move the color-contrast slider and point out the expanded input/select/notes preview.
4. Explain that semantic colors such as success and warning remain consistent.

Then open **Sauvegardes**.

1. Explain that the local backup folder is required.
2. Explain that a cloud-synced folder, such as Google Drive, is optional and acts as a second copy.
3. Mention that restoration verifies the selected backup and requires a chief doctor’s password from that backup.
4. Do not perform a restoration during the presentation.

**Say:**

> “The clinic can work offline. The local backup does not depend on the internet, and an optional synchronized folder provides an additional off-computer copy.”

## 14:00–15:00 — Close the presentation

Return to the dashboard.

**Closing statement:**

> “The application brings planning, patient history, treatments and cash tracking into one consistent workflow. It is designed for the clinic’s current single-computer setup, while protecting data through encryption, permissions, auditability and verified backups.”

Invite the client to choose one workflow—appointment creation, treatment progress or payment collection—and perform it themselves.
