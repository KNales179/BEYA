import { describe, expect, it } from 'vitest'
import { anchorAt, tipAnchor } from './tip'

// On a phone a centred tooltip over the first or last column runs off the screen, so near an edge
// the tooltip opens towards the middle of the chart instead.
describe('tipAnchor', () => {
  it('opens to the right of a point near the left edge', () => {
    expect(tipAnchor(0, 5)).toBe('start')
    expect(tipAnchor(5, 20)).toBe('start')
  })

  it('opens to the left of a point near the right edge', () => {
    expect(tipAnchor(4, 5)).toBe('end')
    expect(tipAnchor(14, 20)).toBe('end')
  })

  it('centres on a point in the middle', () => {
    expect(tipAnchor(2, 5)).toBe('center')
    expect(tipAnchor(9, 20)).toBe('center')
  })

  it('centres a lone point', () => {
    expect(tipAnchor(0, 1)).toBe('center')
  })

  it('works from a position across the chart too (a scatter dot)', () => {
    expect([0, 0.2, 0.5, 0.8, 1].map(anchorAt)).toEqual(['start', 'start', 'center', 'end', 'end'])
  })
})
