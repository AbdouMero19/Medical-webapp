import { ImagePlus, Palette, RotateCcw, Sparkles } from 'lucide-react'
import { useRef, useState } from 'react'
import type { BrandTheme } from '../../../../shared/types'
import { DEFAULT_BRAND_THEME } from '../../../../shared/branding'
import { brandThemeStyle, extractBrandTheme, resolveBrandTheme } from '../../lib/branding'
import { Button } from '../ui/Button'
import { useToast } from '../ui/Toast'
import { ClinicBrand } from './ClinicBrand'
import { LogoCropModal } from './LogoCropModal'

export interface BrandingValue {
  logoDataUrl: string | null
  useLogoColors: boolean
  brandTheme: BrandTheme | null
}

export function BrandingConfigurator({
  clinicName,
  value,
  onChange
}: {
  clinicName: string
  value: BrandingValue
  onChange: (value: BrandingValue) => void
}) {
  const notify = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [cropSource, setCropSource] = useState<string | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const previewTheme = value.logoDataUrl && value.useLogoColors && value.brandTheme
    ? value.brandTheme
    : DEFAULT_BRAND_THEME
  const displayTheme = resolveBrandTheme(previewTheme)
  const colorContrast = value.brandTheme?.colorContrast ?? 100

  const selectFile = (file: File | undefined) => {
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      notify('Utilisez une image PNG, JPEG ou WebP.', 'error')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      notify('Le fichier doit faire moins de 8 Mo.', 'error')
      return
    }
    const reader = new FileReader()
    reader.onload = () => setCropSource(String(reader.result))
    reader.onerror = () => notify('Impossible de lire cette image.', 'error')
    reader.readAsDataURL(file)
  }

  const acceptCrop = async (logoDataUrl: string) => {
    setCropSource(null)
    try {
      setAnalyzing(true)
      const brandTheme = await extractBrandTheme(logoDataUrl)
      onChange({ logoDataUrl, brandTheme, useLogoColors: true })
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Analyse des couleurs impossible.', 'error')
      onChange({ logoDataUrl, brandTheme: null, useLogoColors: false })
    } finally {
      setAnalyzing(false)
    }
  }

  const removeLogo = () => {
    onChange({ logoDataUrl: null, useLogoColors: false, brandTheme: null })
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <section className="branding-configurator">
      <div className="branding-configurator__heading">
        <div>
          <h3>Logo et couleurs</h3>
          <p>Le recadrage et l’analyse des couleurs restent entièrement sur cet ordinateur.</p>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(event) => selectFile(event.target.files?.[0])}
        />
        <Button type="button" variant="secondary" icon={<ImagePlus size={16} />} onClick={() => fileRef.current?.click()} loading={analyzing}>
          {value.logoDataUrl ? 'Changer le logo' : 'Importer un logo'}
        </Button>
      </div>

      <div className="branding-preview" style={brandThemeStyle(previewTheme)}>
        <div className="branding-preview__sidebar">
          <ClinicBrand
            clinic={value.logoDataUrl ? { clinicName: clinicName || 'Votre cabinet', logoDataUrl: value.logoDataUrl } : null}
            showName={false}
          />
          <span className="branding-preview__active"><i /> Aperçu du menu</span>
        </div>
        <div className="branding-preview__content">
          <div className="branding-preview__header">
            <span>
              <small>Aperçu du thème</small>
              <strong>{value.logoDataUrl ? clinicName || 'Votre cabinet' : 'DentalVision'}</strong>
            </span>
            <button type="button">Bouton principal</button>
          </div>
          <div className="branding-preview__fields">
            <label>
              <span>Champ de texte</span>
              <input value="Nadia Bensalem" readOnly />
              <small>Texte d’aide et information secondaire</small>
            </label>
            <label>
              <span>Liste de sélection</span>
              <select defaultValue="confirmed">
                <option value="confirmed">Confirmé</option>
              </select>
            </label>
            <label>
              <span>Zone de notes</span>
              <textarea placeholder="Observation clinique…" readOnly />
            </label>
            <label>
              <span>Champ désactivé</span>
              <input placeholder="Information non modifiable" disabled readOnly />
            </label>
          </div>
          <div className="branding-preview__swatches">
            {[displayTheme.brand, displayTheme.brandDark, displayTheme.accent, displayTheme.brandSoft].map((color) => <i key={color} style={{ background: color }} />)}
          </div>
        </div>
      </div>

      {value.logoDataUrl && (
        <label className={`branding-contrast ${value.useLogoColors ? '' : 'is-disabled'}`}>
          <span className="branding-contrast__heading">
            <span>
              <strong>Contraste des couleurs</strong>
              <small>Renforcez les couleurs de marque si certains textes ou éléments sont trop clairs.</small>
            </span>
            <output>{colorContrast}%</output>
          </span>
          <input
            type="range"
            aria-label="Contraste des couleurs"
            min="75"
            max="125"
            step="1"
            value={colorContrast}
            disabled={!value.useLogoColors || !value.brandTheme}
            onChange={(event) => value.brandTheme && onChange({
              ...value,
              brandTheme: { ...value.brandTheme, colorContrast: Number(event.target.value) }
            })}
          />
          <span className="branding-contrast__scale"><small>Plus doux</small><small>Équilibré</small><small>Plus contrasté</small></span>
        </label>
      )}

      {value.logoDataUrl && (
        <div className="branding-color-choice" role="group" aria-label="Choix des couleurs de l’application">
          <button
            type="button"
            className={value.useLogoColors ? 'active' : ''}
            onClick={() => onChange({ ...value, useLogoColors: true })}
          >
            <Sparkles size={18} />
            <span><strong>Adapter au logo</strong><small>Utiliser automatiquement les couleurs extraites.</small></span>
          </button>
          <button
            type="button"
            className={!value.useLogoColors ? 'active' : ''}
            onClick={() => onChange({ ...value, useLogoColors: false })}
          >
            <Palette size={18} />
            <span><strong>Garder les couleurs DentalVision</strong><small>Changer uniquement le logo et le nom.</small></span>
          </button>
          <Button type="button" variant="ghost" size="sm" icon={<RotateCcw size={15} />} onClick={removeLogo}>Revenir à DentalVision</Button>
        </div>
      )}

      {!value.logoDataUrl && (
        <p className="branding-configurator__fallback">Sans logo personnalisé, DentalVision et son thème vert restent utilisés.</p>
      )}
      <LogoCropModal source={cropSource} onCancel={() => setCropSource(null)} onConfirm={acceptCrop} />
    </section>
  )
}
