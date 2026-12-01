import { describe, expect, it } from 'vitest'
import { COLLEGE_SCALE } from '../lib/grading/engine'
import { chedSetup, depedSetup, gradeDecimals, guessTarget, isPassing, matchesPreset, periodName, periodShort } from './systems'

describe('the built-in grading systems', () => {
  it('DepEd: Written Works, Performance Tasks and Quarterly Assessment, weighted by subject group', () => {
    const s = depedSetup('languages')
    expect(s.system).toBe('deped')
    expect(s.scale).toBe('deped')
    expect(s.method).toBe('raw')
    expect(s.categories.map((c) => [c.id, c.weight])).toEqual([
      ['ww', 30],
      ['pt', 50],
      ['qa', 20],
    ])
    expect(depedSetup('mapeh-tle').categories.map((c) => c.weight)).toEqual([20, 60, 20])
  })

  it('CHED: class standing and the major exam, on the college 1.00–5.00 table', () => {
    const s = chedSetup()
    expect(s.system).toBe('ched')
    expect(s.scale).toBe('college')
    expect(s.categories.map((c) => [c.id, c.weight])).toEqual([
      ['cs', 60],
      ['exam', 40],
    ])
    expect(s.bands).toEqual(COLLEGE_SCALE)
  })

  it('names the grading periods the way each system does', () => {
    expect(periodName(depedSetup('languages'), 2)).toBe('Quarter 2')
    expect(periodShort(depedSetup('languages'), 3)).toBe('Q3')
    expect(periodName(chedSetup(), 2)).toBe('Midterm')
    expect(periodShort(chedSetup(), 1)).toBe('Prelim')
  })

  it('knows what passes on each scale', () => {
    expect(isPassing(75, depedSetup('languages'))).toBe(true)
    expect(isPassing(74, depedSetup('languages'))).toBe(false)
    expect(isPassing(3, chedSetup())).toBe(true)
    expect(isPassing(5, chedSetup())).toBe(false)
    expect(isPassing(74.5, { ...depedSetup('languages'), scale: 'none' })).toBe(false)
  })

  it('shows transmuted grades whole, college grades with two decimals, and percentages as the teacher chose', () => {
    expect(gradeDecimals(depedSetup('languages'))).toBe(0)
    expect(gradeDecimals(chedSetup())).toBe(2)
    expect(gradeDecimals({ ...depedSetup('languages'), scale: 'none', decimals: 1 })).toBe(1)
  })

  it('tells whether a setup is still exactly its built-in system', () => {
    expect(matchesPreset(depedSetup('math-science'), 'math-science')).toBe(true)
    expect(matchesPreset({ ...depedSetup('math-science'), method: 'weighted' }, 'math-science')).toBe(false)
    expect(matchesPreset(chedSetup(), 'math-science')).toBe(true)
  })

  it('guesses where a category’s tasks go when the system changes', () => {
    expect(guessTarget('ww', chedSetup().categories)).toBe('cs')
    expect(guessTarget('pt', chedSetup().categories)).toBe('cs')
    expect(guessTarget('qa', chedSetup().categories)).toBe('exam')
    expect(guessTarget('exam', depedSetup('languages').categories)).toBe('qa')
    expect(guessTarget('mystery', depedSetup('languages').categories)).toBe('ww')
  })
})
