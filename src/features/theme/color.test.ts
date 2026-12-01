import { describe, expect, it } from 'vitest'
import { accentTokens, contrast, hexToHsl, wheelColor, wheelPosition } from './color'

const SAMPLES = ['#F7A1C4', '#DB1A84', '#2563EB', '#0D9488', '#FACC15', '#FFFFFF', '#000000', '#94A3B8', '#7C3AED', '#16A34A']

describe('accentTokens', () => {
  it.each(SAMPLES)('keeps every text readable with %s, in light and in dark', (hex) => {
    for (const k of [accentTokens(hex).light, accentTokens(hex).dark]) {
      expect(contrast(k.brandText, k.bg), 'coloured text on the page').toBeGreaterThanOrEqual(4.5)
      expect(contrast(k.brandText, k.surface), 'coloured text on a card').toBeGreaterThanOrEqual(4.5)
      expect(contrast(k.brandInk, k.brand), 'text on a button').toBeGreaterThanOrEqual(4.5)
      expect(contrast(k.ink, k.bg), 'body text').toBeGreaterThanOrEqual(7)
      expect(contrast(k.muted, k.surface), 'quiet text').toBeGreaterThanOrEqual(4.5)
      expect(contrast(k.hiInk, k.hi), 'text on the highlight').toBeGreaterThanOrEqual(4.5)
    }
  })

  it('tints the page with the colour’s own hue', () => {
    const blue = hexToHsl('#2563EB').h
    const { light, dark } = accentTokens('#2563EB')
    expect(Math.abs(hexToHsl(light.bg).h - blue)).toBeLessThan(12)
    expect(Math.abs(hexToHsl(dark.surface).h - blue)).toBeLessThan(12)
  })
})

describe('the colour wheel', () => {
  it('finds a colour it made', () => {
    const p = wheelPosition(wheelColor(200, 0.6))
    expect(p.hue).toBeCloseTo(200, 0)
    expect(p.sat).toBeCloseTo(0.6, 1)
  })
})
