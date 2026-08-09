import { useMemo, useState } from 'react'
import { Globe2, Stethoscope } from 'lucide-react'
import type { PatientDetail, Treatment } from '../../../../shared/types'
import { formatDate, formatMoney, treatmentStatusLabels } from '../../lib/format'
import { DentalChart } from './DentalChart'
import { odontogramEffectLabels } from './odontogramEffects'
import { treatmentDisplayLabel, treatmentReferenceLabel } from '../../lib/treatments'

type ToothTreatment = {
  treatment: Treatment
  toothCode: string
  procedureName: string
  odontogramEffect: Treatment['teeth'][number]['odontogramEffect']
  toothStatus: Treatment['teeth'][number]['status']
}

export function GeneralPlan({
  patient,
  onOpenTreatment
}: {
  patient: PatientDetail
  onOpenTreatment: (treatmentId: string) => void
}) {
  const toothTreatments = useMemo(() => patient.treatments
    .filter((treatment) => treatment.scope === 'selected')
    .flatMap((treatment) => treatment.teeth.map((tooth): ToothTreatment => ({
      treatment,
      toothCode: tooth.toothCode,
      procedureName: tooth.procedureName || treatment.title,
      odontogramEffect: tooth.odontogramEffect,
      toothStatus: tooth.status
    })))
    .sort((a, b) => b.treatment.createdAt.localeCompare(a.treatment.createdAt)), [patient.treatments])
  const globalTreatments = useMemo(() => patient.treatments
    .filter((treatment) => treatment.scope === 'all')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [patient.treatments])
  const treatedCodes = useMemo(
    () => new Set(toothTreatments.map((entry) => entry.toothCode)),
    [toothTreatments]
  )
  const effectsByCode = useMemo(() => {
    const effects = new Map<string, Array<{
      effect: Treatment['teeth'][number]['odontogramEffect']
      status: Treatment['teeth'][number]['status']
    }>>()
    for (const entry of toothTreatments) {
      if (entry.treatment.status === 'cancelled' || entry.odontogramEffect === 'none') continue
      const current = effects.get(entry.toothCode) || []
      current.push({ effect: entry.odontogramEffect, status: entry.toothStatus })
      effects.set(entry.toothCode, current)
    }
    return effects
  }, [toothTreatments])
  const [focusedCode, setFocusedCode] = useState<string | null>(null)
  const visibleToothTreatments = focusedCode
    ? toothTreatments.filter((entry) => entry.toothCode === focusedCode)
    : toothTreatments

  return (
    <section className="panel general-plan">
      <header className="panel__header">
        <div>
          <h2>Plan général</h2>
          <p>Vue d’ensemble des dents traitées et des actes globaux du patient</p>
        </div>
        <span className="general-plan__count">{treatedCodes.size} dent(s) traitée(s)</span>
      </header>

      <div className="general-plan__layout">
        <div className="general-plan__chart">
          <div className="general-plan__legend">
            <span><i /> Dent avec historique ou modification visuelle</span>
            <small>Les actes compatibles sont superposés. Cliquez sur une dent pour afficher son historique.</small>
          </div>
          <DentalChart
            selectedCodes={treatedCodes}
            focusedCode={focusedCode}
            effectsByCode={effectsByCode}
            onToggle={(code) => {
              if (treatedCodes.has(code)) setFocusedCode((current) => current === code ? null : code)
            }}
          />
        </div>

        <aside className="general-plan__history">
          <section>
            <h3><Globe2 size={15} /> Traitements globaux</h3>
            {globalTreatments.length ? globalTreatments.map((treatment) => (
              <TreatmentHistoryCard
                key={treatment.id}
                treatment={treatment}
                onOpen={() => onOpenTreatment(treatment.id)}
              />
            )) : <p className="muted-copy">Aucun traitement global enregistré.</p>}
          </section>

          <section>
            <h3><Stethoscope size={15} /> {focusedCode ? `Historique de la dent ${focusedCode}` : 'Traitements par dent'}</h3>
            {visibleToothTreatments.length ? visibleToothTreatments.map((entry) => (
              <button
                type="button"
                className="general-plan__treatment-card"
                key={`${entry.treatment.id}-${entry.toothCode}`}
                onClick={() => onOpenTreatment(entry.treatment.id)}
              >
                <span className="general-plan__tooth-code">{entry.toothCode}</span>
                <span>
                  <strong>{treatmentReferenceLabel(entry.procedureName, entry.toothCode)}</strong>
                  <small>
                    Dr. {entry.treatment.doctorName} · {formatDate(entry.treatment.startedAt)}
                    {entry.odontogramEffect !== 'none' ? ` · ${odontogramEffectLabels[entry.odontogramEffect]}` : ''}
                  </small>
                </span>
                <span className="general-plan__finance">
                  <em data-status={entry.treatment.status}>{treatmentStatusLabels[entry.treatment.status]}</em>
                  <small>Facturé {formatMoney(entry.treatment.chargedMinor)}</small>
                  <small className={entry.treatment.balanceMinor > 0 ? 'is-due' : 'is-paid'}>
                    {entry.treatment.balanceMinor > 0
                      ? `Reste ${formatMoney(entry.treatment.balanceMinor)}`
                      : 'Payé intégralement'}
                  </small>
                </span>
              </button>
            )) : <p className="muted-copy">Aucun traitement enregistré sur une dent.</p>}
          </section>
        </aside>
      </div>
    </section>
  )
}

function TreatmentHistoryCard({
  treatment,
  onOpen
}: {
  treatment: Treatment
  onOpen: () => void
}) {
  return (
    <button type="button" className="general-plan__global-card" onClick={onOpen}>
      <span><Globe2 size={15} /></span>
      <div>
        <strong>{treatmentDisplayLabel(treatment)}</strong>
        <small>Dr. {treatment.doctorName} · {formatDate(treatment.startedAt)}</small>
      </div>
      <div>
        <em data-status={treatment.status}>{treatmentStatusLabels[treatment.status]}</em>
        <small>Facturé {formatMoney(treatment.chargedMinor)}</small>
        <small className={treatment.balanceMinor > 0 ? 'is-due' : 'is-paid'}>
          {treatment.balanceMinor > 0
            ? `Reste ${formatMoney(treatment.balanceMinor)}`
            : 'Payé intégralement'}
        </small>
      </div>
    </button>
  )
}
