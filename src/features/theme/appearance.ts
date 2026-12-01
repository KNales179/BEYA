import { useSyncExternalStore } from 'react'
import { HEX_RE, accentCss, accentTokens } from './color'

// Appearance (Settings), set up like FiCo's: light or dark, a colour (suggested or any colour from the
// wheel), a font and a text size. Stored on this device only and applied as attributes on <html>,
// which index.css reads. index.html applies the saved choice before the first paint.

export type ThemeChoice = 'system' | 'light' | 'dark'
export type ColorId =
  | 'baby'
  | 'barbie'
  | 'bubblegum'
  | 'hotpink'
  | 'lilac'
  | 'violet'
  | 'blue'
  | 'sky'
  | 'teal'
  | 'green'
  | 'gold'
  | 'orange'
  | 'red'
  | 'slate'
  | 'custom'
export type TextSize = 'sm' | 'md' | 'lg'
export type FontChoice = 'beya' | 'lexend' | 'atkinson' | 'system'

export interface Appearance {
  theme: ThemeChoice
  color: ColorId
  /** The wheel's colour, for color 'custom' ("#rrggbb"). */
  customColor: string | null
  textSize: TextSize
  font: FontChoice
}

export const DEFAULT_APPEARANCE: Appearance = { theme: 'system', color: 'baby', customColor: null, textSize: 'md', font: 'beya' }

/** The four pinks from the round 2 board have hand-made colours in index.css; the rest are worked out. */
const DESIGNED: ColorId[] = ['baby', 'barbie', 'bubblegum', 'hotpink']

export const COLORS: { id: Exclude<ColorId, 'custom'>; swatch: string }[] = [
  { id: 'baby', swatch: '#F7A1C4' },
  { id: 'barbie', swatch: '#DB1A84' },
  { id: 'bubblegum', swatch: '#FF7EB6' },
  { id: 'hotpink', swatch: '#FF2E93' },
  { id: 'lilac', swatch: '#B794F4' },
  { id: 'violet', swatch: '#7C3AED' },
  { id: 'blue', swatch: '#2563EB' },
  { id: 'sky', swatch: '#0EA5E9' },
  { id: 'teal', swatch: '#0D9488' },
  { id: 'green', swatch: '#16A34A' },
  { id: 'gold', swatch: '#CA8A04' },
  { id: 'orange', swatch: '#EA580C' },
  { id: 'red', swatch: '#DC2626' },
  { id: 'slate', swatch: '#475569' },
]

export const FONTS: FontChoice[] = ['beya', 'lexend', 'atkinson', 'system']
export const FONT_STACK: Record<FontChoice, string> = {
  beya: "'Instrument Sans Variable', 'Segoe UI', system-ui, sans-serif",
  lexend: "'Lexend Variable', 'Segoe UI', system-ui, sans-serif",
  atkinson: "'Atkinson Hyperlegible Next Variable', 'Segoe UI', system-ui, sans-serif",
  system: "system-ui, 'Segoe UI', Roboto, sans-serif",
}

const KEY = 'beya.appearance'
const CSS_KEY = 'beya.accentCss'
const CHANGE = 'beya:appearance'
const STYLE_ID = 'beya-accent'

function readJSON(): Partial<Appearance> | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as Partial<Appearance>
    // Before this module, the theme and the pink were stored on their own.
    const theme = localStorage.getItem('beya.theme')
    const palette = localStorage.getItem('beya.palette')
    if (!theme && !palette) return null
    return {
      theme: theme === 'light' || theme === 'dark' ? theme : 'system',
      color: palette === 'barbie' || palette === 'bubblegum' || palette === 'hotpink' ? palette : 'baby',
    }
  } catch {
    return null
  }
}

let current: Appearance = { ...DEFAULT_APPEARANCE, ...(typeof window !== 'undefined' ? readJSON() : null) }

export function getAppearance(): Appearance {
  return current
}

/** The colour actually used: a suggestion's swatch, the wheel's colour, or nothing for the designed pinks. */
function derivedColor(a: Appearance): string | null {
  if (DESIGNED.includes(a.color)) return null
  if (a.color === 'custom') return a.customColor && HEX_RE.test(a.customColor) ? a.customColor : null
  return COLORS.find((c) => c.id === a.color)?.swatch ?? null
}

/** The page and hairline colours of the designed pinks (index.css), for the theme switch's cover. */
const DESIGNED_COLORS: Record<string, Record<'light' | 'dark', { bg: string; line: string }>> = {
  baby: { light: { bg: '#FFF7FA', line: '#F6D7E3' }, dark: { bg: '#1E1116', line: '#4C2D3B' } },
  barbie: { light: { bg: '#FFF4F9', line: '#F8CFE3' }, dark: { bg: '#1E0A15', line: '#4E2240' } },
  bubblegum: { light: { bg: '#FFF6FA', line: '#F9D3E4' }, dark: { bg: '#1F0D17', line: '#50283F' } },
  hotpink: { light: { bg: '#FFF3F8', line: '#FBC9DF' }, dark: { bg: '#1B0711', line: '#4D1C3A' } },
}

/** The page and line colours a theme will have, worked out without switching to it. */
export function themeColors(a: Appearance, dark: boolean): { bg: string; line: string } {
  const mode = dark ? 'dark' : 'light'
  const hex = derivedColor(a)
  if (hex) {
    const k = accentTokens(hex)[mode]
    return { bg: k.bg, line: k.line }
  }
  return (DESIGNED_COLORS[a.color] ?? DESIGNED_COLORS.baby)[mode]
}

/** Loads a reading font's files the first time it's chosen. */
function loadFont(font: FontChoice) {
  if (font === 'lexend') void import('@fontsource-variable/lexend')
  if (font === 'atkinson') void import('@fontsource-variable/atkinson-hyperlegible-next')
}

function syncThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]')
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
  if (meta && bg) meta.setAttribute('content', bg)
}

/** Stamps the choices onto <html> (and writes the worked-out colours), then tells the app. */
export function applyAppearance(a: Appearance = current) {
  const root = document.documentElement
  if (a.theme === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', a.theme)

  const hex = derivedColor(a)
  let style = document.getElementById(STYLE_ID)
  if (hex) {
    const sheet = accentCss(hex)
    if (!style) {
      style = document.createElement('style')
      style.id = STYLE_ID
      document.head.appendChild(style)
    }
    style.textContent = sheet
    root.setAttribute('data-palette', 'custom')
    try {
      localStorage.setItem(CSS_KEY, sheet)
    } catch {
      // Only affects the first paint of the next visit.
    }
  } else {
    style?.remove()
    if (a.color === 'baby' || a.color === 'custom') root.removeAttribute('data-palette')
    else root.setAttribute('data-palette', a.color)
  }

  if (a.textSize === 'md') root.removeAttribute('data-text-size')
  else root.setAttribute('data-text-size', a.textSize)
  if (a.font === 'beya') root.removeAttribute('data-font')
  else root.setAttribute('data-font', a.font)
  loadFont(a.font)
  syncThemeColor()
}

export function setAppearance(patch: Partial<Appearance>) {
  current = { ...current, ...patch }
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // Private browsing: the choice still applies for this visit.
  }
  applyAppearance(current)
  window.dispatchEvent(new Event(CHANGE))
}

export function setTheme(theme: ThemeChoice) {
  setAppearance({ theme })
}

function systemDark(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches
}

/** Whether the screen is dark right now ("device" resolved against the device's setting). */
export function isDark(): boolean {
  return current.theme === 'dark' || (current.theme === 'system' && systemDark())
}

function subscribe(cb: () => void) {
  const media = window.matchMedia?.('(prefers-color-scheme: dark)')
  const onMedia = () => {
    syncThemeColor()
    cb()
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return
    current = { ...DEFAULT_APPEARANCE, ...readJSON() }
    applyAppearance(current)
    cb()
  }
  window.addEventListener(CHANGE, cb)
  window.addEventListener('storage', onStorage)
  media?.addEventListener('change', onMedia)
  return () => {
    window.removeEventListener(CHANGE, cb)
    window.removeEventListener('storage', onStorage)
    media?.removeEventListener('change', onMedia)
  }
}

const snapshot = () => `${JSON.stringify(current)}|${isDark() ? 1 : 0}`

/** The appearance, re-rendering when it changes here, in another tab, or on the device. */
export function useAppearance() {
  const key = useSyncExternalStore(subscribe, snapshot, () => '')
  return { appearance: current, dark: key.endsWith('|1'), set: setAppearance, setTheme }
}

if (typeof window !== 'undefined') applyAppearance(current)
