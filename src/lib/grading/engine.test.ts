import { describe, expect, it } from 'vitest'
import { collegeGrade, computeGrade, roundTo, transmute, type Category, type Task } from './engine'

// DepEd Order No. 8, s. 2015: Science and Mathematics use Written Works 40%, Performance Tasks 40%,
// Quarterly Assessment 20%.
const SCIENCE: Category[] = [
  { id: 'ww', name: 'Written Works', weight: 40 },
  { id: 'pt', name: 'Performance Tasks', weight: 40 },
  { id: 'qa', name: 'Quarterly Assessment', weight: 20 },
]
const TASKS: Task[] = [
  { id: 'ww1', categoryId: 'ww', name: 'Quiz 1', max: 20 },
  { id: 'ww2', categoryId: 'ww', name: 'Quiz 2', max: 25 },
  { id: 'ww3', categoryId: 'ww', name: 'Quiz 3', max: 15 },
  { id: 'pt1', categoryId: 'pt', name: 'Lab report', max: 50 },
  { id: 'pt2', categoryId: 'pt', name: 'Model', max: 50 },
  { id: 'qa1', categoryId: 'qa', name: 'Quarterly exam', max: 40 },
]
const FULL = { ww1: { value: 17 }, ww2: { value: 21 }, ww3: { value: 12 }, pt1: { value: 42 }, pt2: { value: 44 }, qa1: { value: 33 } }
const OPTS = { method: 'raw' as const, decimals: 2, transmute: true }

describe('transmute (DepEd transmutation table)', () => {
  it.each([
    [100, 100], [99.99, 99], [98.4, 99], [98.39, 98], [84.23, 90], [76, 85], [75.99, 84],
    [61.6, 76], [61.59, 75], [60, 75], [59.99, 74], [56, 74], [55.99, 73], [4, 61], [3.99, 60], [0, 60],
  ])('initial %d becomes %d', (initial, quarterly) => {
    expect(transmute(initial)).toBe(quarterly)
  })
})

describe('roundTo', () => {
  it('rounds halves up without binary surprises', () => {
    expect(roundTo(1.005, 2)).toBe(1.01)
    expect(roundTo(2.675, 2)).toBe(2.68)
    expect(roundTo(84.2333, 0)).toBe(84)
  })
})

describe('computeGrade, DepEd raw-score method', () => {
  it('works out the percentage, weighted scores, initial and quarterly grade', () => {
    const g = computeGrade(SCIENCE, TASKS, FULL, OPTS)
    expect(g.complete).toBe(true)
    expect(g.categories.map((c) => c.ps)).toEqual([83.33, 86, 82.5])
    expect(g.categories.map((c) => c.ws)).toEqual([33.33, 34.4, 16.5])
    expect(g.initial).toBe(84.23)
    expect(g.quarterly).toBe(90)
    expect(g.issues).toEqual([])
  })

  it('treats an empty score as missing: no final grade, a provisional one without it', () => {
    const g = computeGrade(SCIENCE, TASKS, { ...FULL, ww3: { value: null } }, OPTS)
    expect(g.complete).toBe(false)
    expect(g.missing).toEqual(['ww3'])
    expect(g.initial).toBeNull()
    expect(g.quarterly).toBeNull()
    // Written Works from the two scored quizzes only: 38 / 45.
    expect(g.categories[0].ps).toBe(84.44)
    expect(g.provisionalInitial).toBe(84.68)
  })

  it('leaves an exempted task out completely', () => {
    const g = computeGrade(SCIENCE, TASKS, { ...FULL, ww3: { value: null, exempt: true } }, OPTS)
    expect(g.complete).toBe(true)
    expect(g.missing).toEqual([])
    expect(g.categories[0].ps).toBe(84.44)
    expect(g.categories[0].exempt).toEqual(['ww3'])
  })

  it('counts a zero as a score, not as missing', () => {
    const g = computeGrade(SCIENCE, TASKS, { ...FULL, ww3: { value: 0 } }, OPTS)
    expect(g.complete).toBe(true)
    expect(g.categories[0].ps).toBe(63.33)
  })

  it('is incomplete when a component has no tasks yet', () => {
    const g = computeGrade(SCIENCE, TASKS.filter((t) => t.categoryId !== 'qa'), FULL, OPTS)
    expect(g.complete).toBe(false)
    expect(g.quarterly).toBeNull()
    expect(g.issues).toContain('Quarterly Assessment has no tasks yet.')
    // Provisional: Written Works and Performance Tasks only, each now half of the grade.
    expect(g.provisionalInitial).toBe(84.67)
  })

  it('has no grade at all without any scores', () => {
    const g = computeGrade(SCIENCE, TASKS, {}, OPTS)
    expect(g.provisionalInitial).toBeNull()
    expect(g.missing).toHaveLength(6)
  })

  it('rounds to the decimals the teacher picked, but transmutes from two decimals', () => {
    const g = computeGrade(SCIENCE, TASKS, FULL, { ...OPTS, decimals: 0 })
    expect(g.categories.map((c) => c.ps)).toEqual([83, 86, 83])
    expect(g.initial).toBe(84)
    expect(g.quarterly).toBe(90)
  })

  it('can skip transmutation and report the initial grade as the result', () => {
    const g = computeGrade(SCIENCE, TASKS, FULL, { ...OPTS, transmute: false })
    expect(g.quarterly).toBe(84.23)
  })

  it('flags category weights that do not add up to 100% and still gives a preview', () => {
    const odd = SCIENCE.map((c) => (c.id === 'qa' ? { ...c, weight: 15 } : c))
    const g = computeGrade(odd, TASKS, FULL, OPTS)
    expect(g.issues).toContain('The category weights add up to 95%, not 100%.')
    expect(g.valid).toBe(false)
    expect(g.initial).not.toBeNull()
  })
})

describe('computeGrade, per-task weights', () => {
  const ONE: Category[] = [{ id: 'ww', name: 'Written Works', weight: 100 }]
  const W = { method: 'weighted' as const, decimals: 2, transmute: false }

  it('splits what is left equally between tasks without a weight', () => {
    const tasks: Task[] = [
      { id: 'a', categoryId: 'ww', name: 'A', max: 20, weight: 50 },
      { id: 'b', categoryId: 'ww', name: 'B', max: 20 },
      { id: 'c', categoryId: 'ww', name: 'C', max: 10 },
    ]
    const g = computeGrade(ONE, tasks, { a: { value: 10 }, b: { value: 20 }, c: { value: 0 } }, W)
    // A 50% of 50, B 100% of 25, C 0% of 25.
    expect(g.categories[0].ps).toBe(50)
    expect(g.categories[0].taskWeights).toEqual({ a: 50, b: 25, c: 25 })
  })

  it('flags task weights over 100% and shares the grade in proportion', () => {
    const tasks: Task[] = [
      { id: 'a', categoryId: 'ww', name: 'A', max: 10, weight: 70 },
      { id: 'b', categoryId: 'ww', name: 'B', max: 10, weight: 50 },
    ]
    const g = computeGrade(ONE, tasks, { a: { value: 10 }, b: { value: 0 } }, W)
    expect(g.issues).toContain('The task weights in Written Works add up to 120%, more than 100%.')
    expect(g.categories[0].ps).toBe(58.33)
  })

  it('shares an exempted task’s weight among the others', () => {
    const tasks: Task[] = [
      { id: 'a', categoryId: 'ww', name: 'A', max: 10, weight: 60 },
      { id: 'b', categoryId: 'ww', name: 'B', max: 10, weight: 40 },
    ]
    const g = computeGrade(ONE, tasks, { a: { value: 5 }, b: { value: null, exempt: true } }, W)
    expect(g.categories[0].ps).toBe(50)
    expect(g.complete).toBe(true)
  })
})

describe('collegeGrade (a common 1.00–5.00 college scale)', () => {
  it.each([
    [100, 1], [97, 1], [96.5, 1], [96.4, 1.25], [94, 1.25], [93, 1.5], [91, 1.5], [90, 1.75], [88, 1.75],
    [87, 2], [85, 2], [84, 2.25], [82, 2.25], [81, 2.5], [79, 2.5], [78, 2.75], [76, 2.75], [75, 3], [74.5, 3], [74.4, 5], [0, 5],
  ])('%s percent becomes %s', (percent, grade) => {
    expect(collegeGrade(percent)).toBe(grade)
  })

  it('follows a school’s own table instead', () => {
    const school = [{ min: 97, grade: 1 }, { min: 93, grade: 1.25 }, { min: 75, grade: 3 }, { min: 0, grade: 5 }]
    expect(collegeGrade(93, school)).toBe(1.25)
    expect(collegeGrade(92, school)).toBe(3)
  })
})

describe('computeGrade, grade conversion', () => {
  it('converts to the college scale', () => {
    const g = computeGrade(SCIENCE, TASKS, FULL, { method: 'raw', decimals: 2, scale: 'college' })
    expect(g.initial).toBe(84.23)
    // 84.23% rounds to 84%, which is 2.25 (82–84).
    expect(g.quarterly).toBe(2.25)
  })

  it('uses the DepEd table for the DepEd scale', () => {
    expect(computeGrade(SCIENCE, TASKS, FULL, { method: 'raw', decimals: 2, scale: 'deped' }).quarterly).toBe(90)
  })

  it('can keep the percentage as the grade', () => {
    expect(computeGrade(SCIENCE, TASKS, FULL, { method: 'raw', decimals: 2, scale: 'none' }).quarterly).toBe(84.23)
  })
})
