# Dentia Cabinet

Dentia Cabinet is a local-first Windows desktop application for a dental practice.
It is built with Electron, React, TypeScript and SQLite compiled to WebAssembly.

## Included in this MVP

- Chief doctor, doctor and assistant accounts with enforced permissions
- Doctor-owned scheduling with an hourly day view, weekly cards, monthly view, patient-record links, edge auto-scrolling, cross-week dragging and quick time editing
- Waiting, completed, cancelled and absent appointment tracking
- Patient search, medical history and soft archives
- Doctor-assigned treatment plans that assistants can record, with per-tooth procedures or one-price global care
- Patient care-team summaries showing previous and active treating doctors
- Treatment progress, completion status and optional follow-up scheduling
- Cash-payment ledger with per-treatment or per-tooth allocation
- Append-only activity log for consultation and modification events
- Configurable clinic details, procedures and DZD prices
- Encrypted local SQLite persistence
- Encrypted, integrity-checked backups and full-PC migration exports
- Restore flow with a pre-restore emergency copy
- Maximized startup with a live date and minute-precision clock in the header

The interface is currently in French and the data model is prepared for future
localization.

## Project structure

```text
src/
├── main/
│   ├── ipc/                 # Validated Electron IPC handlers and permissions
│   └── services/            # SQLite, encryption, authentication and backup logic
├── preload/                 # Small allowlisted renderer API
├── renderer/
│   └── src/
│       ├── components/      # Reusable layout and UI components
│       ├── features/        # Appointment, patient, treatment and settings modules
│       ├── lib/             # Formatting and API helpers
│       ├── pages/           # Main application screens
│       └── styles/          # Shared design system
└── shared/                  # Types shared across process boundaries

tests/
├── unit/                    # Security primitive tests
└── e2e/                     # Full packaged Electron smoke test
```

The renderer cannot access Node.js, the filesystem or SQLite directly. All privileged
operations pass through explicit preload methods, validated IPC schemas and role checks
in the main process.

## Development

Requirements:

- Windows 10 or 11
- Node.js 22 or newer
- npm

```powershell
npm install
npm run dev
```

Production checks:

```powershell
npm test
npm run typecheck
npm run test:smoke
npm audit --omit=dev
```

Create the Windows installer:

```powershell
npm run package
```

The generated installer is placed in `release/`.

## Data protection

The main database is serialized as SQLite and encrypted at rest using AES-256-GCM.
Its random database key is protected by the Windows secure-storage facility. Writes use
a staged file and a previous generation so a partially written replacement does not
silently destroy the last usable state.

Backup packages use a separate recovery passphrase, scrypt key derivation and
AES-256-GCM authenticated encryption. A backup is opened and checked with SQLite
`integrity_check` immediately after creation.

The doctor must keep the recovery passphrase outside the computer. Losing both the
computer and that passphrase makes encrypted backups unrecoverable.

This technical design supports data protection but does not replace the clinic's
administrative obligations, retention policy, staff training or ANPDP documentation.
