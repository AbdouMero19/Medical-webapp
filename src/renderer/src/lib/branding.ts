import type { CSSProperties } from 'react'
import { DEFAULT_BRAND_THEME, DEFAULT_PRODUCT_NAME } from '../../../shared/branding'
import type { BrandTheme, ClinicSettings } from '../../../shared/types'

type Rgb = { r: number; g: number; b: number }

function clamp(value: number, min = 0, max = 255): number {
  return Math.min(max, Math.max(min, value))
}

function hexToRgb(hex: string): Rgb {
  const value = hex.replace('#', '')
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16)
  }
}

function rgbToHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((value) => Math.round(clamp(value)).toString(16).padStart(2, '0')).join('')}`
}

function mix(color: string, target: string, amount: number): string {
  const from = hexToRgb(color)
  const to = hexToRgb(target)
  return rgbToHex({
    r: from.r + (to.r - from.r) * amount,
    g: from.g + (to.g - from.g) * amount,
    b: from.b + (to.b - from.b) * amount
  })
}

function rgbToHsl({ r, g, b }: Rgb): { h: number; s: number; l: number } {
  const red = r / 255
  const green = g / 255
  const blue = b / 255
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const delta = max - min
  let hue = 0
  if (delta) {
    if (max === red) hue = 60 * (((green - blue) / delta) % 6)
    else if (max === green) hue = 60 * ((blue - red) / delta + 2)
    else hue = 60 * ((red - green) / delta + 4)
  }
  if (hue < 0) hue += 360
  const lightness = (max + min) / 2
  const saturation = delta ? delta / (1 - Math.abs(2 * lightness - 1)) : 0
  return { h: hue, s: saturation, l: lightness }
}

function normalizePrimary(color: string): string {
  const rgb = hexToRgb(color)
  const hsl = rgbToHsl(rgb)
  if (hsl.l > 0.68) return mix(color, '#000000', 0.32)
  if (hsl.l < 0.24) return mix(color, '#ffffff', 0.16)
  if (hsl.s < 0.22) return mix(color, '#426c9b', 0.28)
  return color
}

export function createBrandTheme(primaryColor: string, accentColor: string): BrandTheme {
  const brand = normalizePrimary(primaryColor)
  const accent = normalizePrimary(accentColor)
  return {
    colorContrast: 100,
    brand,
    brandDark: mix(brand, '#06111f', 0.42),
    brandSoft: mix(brand, '#ffffff', 0.87),
    accent,
    sidebar: mix(brand, '#07111e', 0.56),
    sidebarDeep: mix(brand, '#030a12', 0.68),
    background: mix(brand, '#ffffff', 0.95),
    surfaceMuted: mix(brand, '#ffffff', 0.97),
    ink: mix(brand, '#111827', 0.78),
    muted: mix(brand, '#667085', 0.78),
    muted2: mix(brand, '#98a2b3', 0.82),
    line: mix(brand, '#ffffff', 0.88),
    lineStrong: mix(brand, '#ffffff', 0.82),
    tint: mix(brand, '#ffffff', 0.82),
    accentSoft: mix(accent, '#ffffff', 0.88)
  }
}

export function resolveBrandTheme(theme: BrandTheme): BrandTheme {
  const colorContrast = Math.round(clamp(theme.colorContrast ?? 100, 75, 125))
  if (colorContrast === 100) return { ...theme, colorContrast }

  const isStronger = colorContrast > 100
  const distance = Math.abs(colorContrast - 100)
  const target = isStronger ? '#06111f' : '#ffffff'
  const amount = isStronger ? distance / 100 : distance / 140
  return {
    ...createBrandTheme(
      mix(theme.brand, target, amount),
      mix(theme.accent, target, amount)
    ),
    colorContrast
  }
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Impossible de lire cette image.'))
    image.src = dataUrl
  })
}

export async function extractBrandTheme(dataUrl: string): Promise<BrandTheme> {
  const image = await loadImage(dataUrl)
  const canvas = document.createElement('canvas')
  const size = 128
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Analyse des couleurs indisponible.')
  context.clearRect(0, 0, size, size)
  context.drawImage(image, 0, 0, size, size)
  const pixels = context.getImageData(0, 0, size, size).data
  const buckets = new Map<string, { color: Rgb; count: number; score: number; saturation: number; hue: number }>()

  for (let index = 0; index < pixels.length; index += 16) {
    const alpha = pixels[index + 3]
    if (alpha < 150) continue
    const color = { r: pixels[index], g: pixels[index + 1], b: pixels[index + 2] }
    const hsl = rgbToHsl(color)
    if (hsl.l > 0.93 || hsl.l < 0.08 || hsl.s < 0.28) continue
    const quantized = {
      r: Math.round(color.r / 24) * 24,
      g: Math.round(color.g / 24) * 24,
      b: Math.round(color.b / 24) * 24
    }
    const key = `${quantized.r}-${quantized.g}-${quantized.b}`
    const existing = buckets.get(key)
    const weight = 0.45 + hsl.s * 1.5 + (1 - Math.abs(hsl.l - 0.48)) * 0.35
    buckets.set(key, {
      color: quantized,
      count: (existing?.count || 0) + 1,
      score: (existing?.score || 0) + weight,
      saturation: (existing?.saturation || 0) + hsl.s,
      hue: hsl.h
    })
  }

  const colorRank = (entry: { count: number; score: number; saturation: number }) => {
    const averageQuality = entry.score / entry.count
    const averageSaturation = entry.saturation / entry.count
    return averageQuality * (0.5 + averageSaturation * 3) * Math.log2(entry.count + 1)
  }
  const ranked = [...buckets.values()].sort((a, b) => colorRank(b) - colorRank(a))
  if (!ranked.length) return DEFAULT_BRAND_THEME
  const primary = ranked[0]
  const accent = ranked.find((entry) => {
    const hueDistance = Math.abs(entry.hue - primary.hue)
    return entry.count > 2 && Math.min(hueDistance, 360 - hueDistance) > 28
  }) || ranked[1] || primary
  return createBrandTheme(rgbToHex(primary.color), rgbToHex(accent.color))
}

export function activeBrandTheme(settings: ClinicSettings | null | undefined): BrandTheme {
  return settings?.logoDataUrl && settings.useLogoColors && settings.brandTheme
    ? settings.brandTheme
    : DEFAULT_BRAND_THEME
}

export function brandThemeStyle(theme: BrandTheme): CSSProperties {
  const resolved = resolveBrandTheme(theme)
  return {
    '--bg': resolved.background,
    '--surface-muted': resolved.surfaceMuted,
    '--ink': resolved.ink,
    '--muted': resolved.muted,
    '--muted-2': resolved.muted2,
    '--line': resolved.line,
    '--line-strong': resolved.lineStrong,
    '--brand': resolved.brand,
    '--brand-dark': resolved.brandDark,
    '--brand-soft': resolved.brandSoft,
    '--mint': resolved.tint,
    '--blue': resolved.accent,
    '--blue-soft': resolved.accentSoft,
    '--sidebar': resolved.sidebar,
    '--sidebar-deep': resolved.sidebarDeep
  } as CSSProperties
}

export function applyBranding(settings: ClinicSettings | null | undefined): void {
  const root = document.documentElement
  const style = brandThemeStyle(activeBrandTheme(settings)) as Record<string, string>
  for (const [property, value] of Object.entries(style)) root.style.setProperty(property, value)
  document.title = settings?.logoDataUrl && settings.clinicName
    ? settings.clinicName
    : DEFAULT_PRODUCT_NAME
}
