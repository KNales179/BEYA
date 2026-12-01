import { describe, expect, it } from 'vitest'
import { labelStep, shownLabels } from './axis'

// Which points along the bottom of a chart get a label.
describe('x-axis labels', () => {
  it('labels every point when they fit', () => {
    expect(shownLabels(5, 7)).toEqual([0, 1, 2, 3, 4])
  })

  it('spaces labels evenly back from the last point, so the last never crowds its neighbour', () => {
    expect(labelStep(20, 7)).toBe(3)
    expect(shownLabels(20, 7)).toEqual([1, 4, 7, 10, 13, 16, 19])
  })
})
