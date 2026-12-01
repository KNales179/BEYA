// Colours for Settings → Appearance, as in FiCo: a suggested colour or any colour from the wheel.
// From one colour BEYA works out the whole set of theme colours for light and dark, tinting the page
// with the colour's hue and making sure every kind of text stays readable (WCAG AA, 4.5:1).

export const HEX_RE = /^#[0-9a-f]{6}$/i

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))

/** Hue 0–360, saturation and lightness 0–1. */
export function hslToHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(clamp(c) * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = rgb(hex).map((v) => v / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (!d) return { h: 0, s: 0, l }
  const s = d / (1 - Math.abs(2 * l - 1))
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h = (h * 60 + 360) % 360
  return { h, s, l }
}

/** On the colour wheel: hue around it, from white in the centre to the full colour at the edge. */
export const wheelColor = (hue: number, sat: number): string => hslToHex(hue, 1, 1 - sat / 2)

/** Where a colour sits on the wheel (the reverse of wheelColor, near enough). */
export function wheelPosition(hex: string): { hue: number; sat: number } {
  const [r, g, b] = rgb(hex).map((v) => v / 255)
  const d = Math.max(r, g, b) - Math.min(r, g, b)
  return { hue: hexToHsl(hex).h, sat: Math.min(1, d) }
}

/** Relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const x = luminance(a)
  const y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** `amount` of the way from `a` towards `b`. */
export function mix(a: string, b: string, amount: number): string {
  const x = rgb(a)
  const y = rgb(b)
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * amount).toString(16).padStart(2, '0')).join('')}`
}

const AA = 4.6 // a hair over 4.5, so rounding never drops a colour below it

/** The colour, made darker or lighter step by step until it reads on every background given. */
function readable(start: string, backgrounds: string[], direction: 'darker' | 'lighter'): string {
  const { h, s } = hexToHsl(start)
  let { l } = hexToHsl(start)
  let colour = start
  for (let i = 0; i < 60 && !backgrounds.every((bg) => contrast(colour, bg) >= AA); i++) {
    l = clamp(direction === 'darker' ? l - 0.02 : l + 0.02)
    colour = hslToHex(h, s, l)
  }
  return colour
}

/** Text for a button of this colour: a deep shade of the same hue when it reads, else white or black. */
function inkOn(brand: string): string {
  const { h, s } = hexToHsl(brand)
  for (const ink of [hslToHex(h, Math.min(0.75, s), 0.13), '#ffffff']) if (contrast(ink, brand) >= AA) return ink
  return contrast('#000000', brand) >= contrast('#ffffff', brand) ? '#000000' : '#ffffff'
}

export interface Tokens {
  bg: string
  surface: string
  surface2: string
  line: string
  ink: string
  muted: string
  brand: string
  brandInk: string
  brandText: string
  brandSoft: string
  hi: string
  hiInk: string
}

/** Every theme colour for light and dark, worked out from one colour. */
export function accentTokens(hex: string): { light: Tokens; dark: Tokens } {
  const { h, s } = hexToHsl(hex)
  const cap = (max: number) => Math.min(s, max)

  // Very light colours get a touch deeper on the light page, very dark ones lighter on the dark page.
  const brandL = luminance(hex) > 0.72 ? mix(hex, '#000000', 0.22) : hex
  const bgL = hslToHex(h, cap(0.7), 0.985)
  const surfaceL = '#ffffff'
  const light: Tokens = {
    bg: bgL,
    surface: surfaceL,
    surface2: hslToHex(h, cap(0.6), 0.95),
    line: hslToHex(h, cap(0.42), 0.875),
    ink: hslToHex(h, cap(0.4), 0.14),
    muted: hslToHex(h, cap(0.16), 0.4),
    brand: brandL,
    brandInk: inkOn(brandL),
    brandText: readable(brandL, [bgL, surfaceL], 'darker'),
    brandSoft: hslToHex(h, cap(0.75), 0.93),
    hi: '#e0a458',
    hiInk: '#3a2300',
  }

  const brandD = luminance(hex) < 0.12 ? mix(hex, '#ffffff', 0.4) : hex
  const bgD = hslToHex(h, cap(0.32), 0.085)
  const surfaceD = hslToHex(h, cap(0.26), 0.12)
  const dark: Tokens = {
    bg: bgD,
    surface: surfaceD,
    surface2: hslToHex(h, cap(0.22), 0.155),
    line: hslToHex(h, cap(0.2), 0.24),
    ink: hslToHex(h, cap(0.6), 0.955),
    muted: hslToHex(h, cap(0.22), 0.74),
    brand: brandD,
    brandInk: inkOn(brandD),
    brandText: readable(brandD, [bgD, surfaceD], 'lighter'),
    brandSoft: hslToHex(h, cap(0.45), 0.23),
    hi: '#f0b97a',
    hiInk: '#3a2300',
  }
  return { light, dark }
}

const css = (k: Tokens, field: string) =>
  `--bg:${k.bg};--surface:${k.surface};--surface-2:${k.surface2};--line:${k.line};--ink:${k.ink};--muted:${k.muted};` +
  `--brand:${k.brand};--brand-ink:${k.brandInk};--brand-text:${k.brandText};--brand-soft:${k.brandSoft};--hi:${k.hi};--hi-ink:${k.hiInk};--field:${field};`

/** The CSS for data-palette="custom", for the device's light and dark settings and the manual switch. */
export function accentCss(hex: string): string {
  const { light, dark } = accentTokens(hex)
  const d = css(dark, dark.bg)
  return (
    `:root[data-palette="custom"]{${css(light, '#ffffff')}}` +
    `@media (prefers-color-scheme: dark){:root[data-palette="custom"]:not([data-theme="light"]){${d}}}` +
    `:root[data-palette="custom"][data-theme="dark"]{${d}}`
  )
}
