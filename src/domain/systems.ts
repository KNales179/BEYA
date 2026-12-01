import { COLLEGE_SCALE, scaleOf, type Category } from '../lib/grading/engine'
import type { GradingSetup, SubjectGroup } from '../data/types'
import { t } from '../lib/i18n'

// The built-in grading systems (Plan/01 §6.6).
//
//   DepEd (Basic Education, K–12)  DepEd Order No. 8, s. 2015: Written Works, Performance Tasks and
//     Quarterly Assessment weighted by subject group, raw scores, the transmutation table, pass at 75.
//   CHED (Higher Education)  CHED sets no single national table, so this is the common college
//     pattern: each period is 60% class standing and 40% the period's major exam, graded 1.00–5.00
//     with 3.00 passing. The table is editable, because schools draw the lines differently.

export const DEPED_WEIGHTS: Record<SubjectGroup, [number, number, number]> = {
  languages: [30, 50, 20],
  'math-science': [40, 40, 20],
  'mapeh-tle': [20, 60, 20],
}

export function depedCategories(group: SubjectGroup): Category[] {
  const [ww, pt, qa] = DEPED_WEIGHTS[group]
  return [
    { id: 'ww', name: t.systems.categories.ww, weight: ww },
    { id: 'pt', name: t.systems.categories.pt, weight: pt },
    { id: 'qa', name: t.systems.categories.qa, weight: qa },
  ]
}

export function depedSetup(group: SubjectGroup, decimals = 2): GradingSetup {
  return { system: 'deped', method: 'raw', scale: 'deped', decimals, categories: depedCategories(group) }
}

export function chedCategories(): Category[] {
  return [
    { id: 'cs', name: t.systems.categories.cs, weight: 60 },
    { id: 'exam', name: t.systems.categories.exam, weight: 40 },
  ]
}

export function chedSetup(decimals = 2): GradingSetup {
  return {
    system: 'ched',
    method: 'raw',
    scale: 'college',
    decimals,
    categories: chedCategories(),
    bands: COLLEGE_SCALE.map((b) => ({ ...b })),
  }
}

/** True when the class still follows the college terms (Prelim, Midterm, Semi-final, Final). */
function collegeTerms(setup: GradingSetup): boolean {
  return setup.system === 'ched' || scaleOf(setup) === 'college'
}

/** "Quarter 2", or "Midterm" for a college class. */
export function periodName(setup: GradingSetup | undefined, index: number): string {
  return setup && collegeTerms(setup) ? (t.periods.college[index - 1] ?? t.periods.quarter(index)) : t.periods.quarter(index)
}

/** "Q2", or "Midterm" for a college class. */
export function periodShort(setup: GradingSetup | undefined, index: number): string {
  return setup && collegeTerms(setup) ? (t.periods.college[index - 1] ?? t.periods.q(index)) : t.periods.q(index)
}

/** DepEd and percentages pass at 75; on a college table, 3.00 or better (lower is better). */
export function isPassing(value: number, setup: GradingSetup): boolean {
  return scaleOf(setup) === 'college' ? value <= 3 : value >= 75
}

/** Transmuted grades are whole numbers, college grades have two decimals, percentages use the teacher's. */
export function gradeDecimals(setup: GradingSetup): number {
  const scale = scaleOf(setup)
  return scale === 'deped' ? 0 : scale === 'college' ? 2 : setup.decimals
}

const sameCategories = (a: Category[], b: Category[]) =>
  a.length === b.length && a.every((c, i) => c.id === b[i].id && c.weight === b[i].weight)

/** Whether a setup is still exactly its built-in system (names may be reworded). */
export function matchesPreset(setup: GradingSetup, group: SubjectGroup): boolean {
  if (setup.system === 'deped') {
    return setup.method === 'raw' && setup.scale === 'deped' && sameCategories(setup.categories, depedCategories(group))
  }
  if (setup.system === 'ched') {
    return setup.method === 'raw' && setup.scale === 'college' && sameCategories(setup.categories, chedCategories())
  }
  return true
}

/** Where a category's tasks most likely belong in another system. */
const ROLE: Record<string, string[]> = {
  ww: ['cs'],
  pt: ['cs'],
  qa: ['exam'],
  cs: ['ww', 'pt'],
  exam: ['qa'],
}

export function guessTarget(fromId: string, categories: Category[]): string {
  for (const id of ROLE[fromId] ?? []) if (categories.some((c) => c.id === id)) return id
  return categories[0]?.id ?? fromId
}
