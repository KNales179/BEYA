import { describe, expect, it } from 'vitest'
import { DEFAULT_APPEARANCE, themeColors } from './appearance'
import { accentTokens } from './color'

describe('themeColors (the colours the switch covers the page with)', () => {
  it('uses the hand-made tokens for the designed pinks', () => {
    expect(themeColors(DEFAULT_APPEARANCE, true)).toEqual({ bg: '#1E1116', line: '#4C2D3B' })
    expect(themeColors(DEFAULT_APPEARANCE, false)).toEqual({ bg: '#FFF7FA', line: '#F6D7E3' })
    expect(themeColors({ ...DEFAULT_APPEARANCE, color: 'hotpink' }, true)).toEqual({ bg: '#1B0711', line: '#4D1C3A' })
  })

  it('works out the colours for a suggested or custom colour', () => {
    const blue = accentTokens('#2563EB')
    expect(themeColors({ ...DEFAULT_APPEARANCE, color: 'blue' }, true)).toEqual({ bg: blue.dark.bg, line: blue.dark.line })
    const custom = accentTokens('#123456')
    expect(themeColors({ ...DEFAULT_APPEARANCE, color: 'custom', customColor: '#123456' }, false)).toEqual({ bg: custom.light.bg, line: custom.light.line })
  })
})
