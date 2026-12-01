// BEYA's grading engine: pure functions, no React, no storage, so the same rules can later run on
// the backend (which will be the official source of grades) and be checked against the same tests.
//
// Two ways to combine the tasks inside a category:
// - "raw" (DepEd Order No. 8, s. 2015): percentage score = total raw score / total highest
//   possible score x 100.
// - "weighted": each task has a weight (percent of its category). Tasks without a weight share
//   whatever is left equally. Weights that don't add up are flagged, and the grade is still worked
//   out in proportion so the teacher sees a preview.
// Category grades are then combined by the category weights into the initial grade, which the
// DepEd transmutation table turns into the quarterly grade.

export interface Category {
  id: string
  name: string
  /** Percent of the grade. */
  weight: number
}

export interface Task {
  id: string
  categoryId: string
  name: string
  /** Highest possible score. */
  max: number
  /** Percent of its category, used by the "weighted" method. Empty = shares what is left. */
  weight?: number | null
}

/** A student's result on one task. An empty value is a missing score, unless it is exempted. */
export interface ScoreEntry {
  value: number | null
  exempt?: boolean
}

/** How the initial grade (a percentage) becomes the grade: the DepEd transmutation table, a college
 *  1.00–5.00 table, or no conversion at all. */
export type Scale = 'deped' | 'college' | 'none'

/** A row of a college grade table: a percentage at or above `min` earns `grade`. */
export interface GradeBand {
  min: number
  grade: number
}

export interface GradingOptions {
  method: 'raw' | 'weighted'
  /** How many decimals the teacher wants grades shown with. */
  decimals: number
  /** How the grade is converted. Without it, `transmute` decides (older setups). */
  scale?: Scale
  /** Older setups: true means the DepEd table, false no conversion. */
  transmute?: boolean
  /** The school's own college table, for scale 'college'. */
  bands?: GradeBand[]
}

export interface CategoryResult {
  id: string
  name: string
  weight: number
  /** Percentage score, 0 to 100, or null when nothing in it is scored yet. */
  ps: number | null
  /** Weighted score: the percentage score times the category weight. */
  ws: number | null
  scored: string[]
  missing: string[]
  exempt: string[]
  /** The weight each task ended up with (weighted method only). */
  taskWeights?: Record<string, number>
}

export interface GradeResult {
  categories: CategoryResult[]
  /** The initial grade, once every task is scored (or exempted). */
  initial: number | null
  quarterly: number | null
  /** What the grade would be from the scores entered so far. */
  provisionalInitial: number | null
  provisionalQuarterly: number | null
  complete: boolean
  /** False when the weights don't add up; the numbers are then a preview. */
  valid: boolean
  missing: string[]
  issues: string[]
}

/** Rounds half up at the given decimals, avoiding binary floating-point surprises (1.005 -> 1.01). */
export function roundTo(x: number, decimals: number): number {
  return Number(Math.round(Number(`${x}e${decimals}`)) + `e-${decimals}`)
}

/** DepEd transmutation table (DO 8, s. 2015), worked out on hundredths so boundaries are exact. */
export function transmute(initial: number): number {
  const h = Math.round(roundTo(initial, 2) * 100)
  if (h >= 10000) return 100
  if (h >= 6000) return 75 + Math.floor((h - 6000) / 160)
  return 60 + Math.floor(Math.max(0, h) / 400)
}

/**
 * A common Philippine college table (1.00 is the highest, 3.00 passes, 5.00 fails). CHED does not set one
 * national table, and schools differ, so a class can carry its own (GradingOptions.bands).
 */
export const COLLEGE_SCALE: GradeBand[] = [
  { min: 97, grade: 1 },
  { min: 94, grade: 1.25 },
  { min: 91, grade: 1.5 },
  { min: 88, grade: 1.75 },
  { min: 85, grade: 2 },
  { min: 82, grade: 2.25 },
  { min: 79, grade: 2.5 },
  { min: 76, grade: 2.75 },
  { min: 75, grade: 3 },
  { min: 0, grade: 5 },
]

/** A percentage on a college table. The percentage is rounded to a whole number first (half up). */
export function collegeGrade(percent: number, bands: GradeBand[] = COLLEGE_SCALE): number {
  const whole = roundTo(percent, 0)
  const sorted = [...bands].sort((a, b) => b.min - a.min)
  for (const band of sorted) if (whole >= band.min) return band.grade
  return sorted[sorted.length - 1]?.grade ?? 5
}

export function scaleOf(opts: Pick<GradingOptions, 'scale' | 'transmute'>): Scale {
  return opts.scale ?? (opts.transmute ? 'deped' : 'none')
}

const pct = (n: number) => `${roundTo(n, 2)}%`

/** The weight each task gets in a category under the "weighted" method, plus any problem with them. */
function taskWeightsFor(category: Category, tasks: Task[]): { weights: Record<string, number>; issue: string | null } {
  const weights: Record<string, number> = {}
  const set = tasks.filter((t) => t.weight != null)
  const unset = tasks.filter((t) => t.weight == null)
  const total = set.reduce((s, t) => s + (t.weight as number), 0)
  set.forEach((t) => (weights[t.id] = t.weight as number))
  const left = Math.max(0, 100 - total)
  unset.forEach((t) => (weights[t.id] = unset.length ? left / unset.length : 0))
  let issue: string | null = null
  if (total > 100) issue = `The task weights in ${category.name} add up to ${pct(total)}, more than 100%.`
  else if (!unset.length && tasks.length && total < 100) issue = `The task weights in ${category.name} add up to ${pct(total)}, less than 100%.`
  return { weights, issue }
}

export function computeGrade(categories: Category[], tasks: Task[], scores: Record<string, ScoreEntry | undefined>, opts: GradingOptions): GradeResult {
  const issues: string[] = []
  const d = opts.decimals
  const totalWeight = categories.reduce((s, c) => s + c.weight, 0)
  if (Math.abs(totalWeight - 100) > 1e-9) issues.push(`The category weights add up to ${pct(totalWeight)}, not 100%.`)

  let complete = true
  const missingAll: string[] = []
  // Unrounded values, for combining.
  const raw: Array<{ c: Category; ps: number | null; hasTasks: boolean }> = []

  const results: CategoryResult[] = categories.map((c) => {
    const inCat = tasks.filter((t) => t.categoryId === c.id)
    const scored: string[] = []
    const missing: string[] = []
    const exempt: string[] = []
    inCat.forEach((t) => {
      const s = scores[t.id]
      if (s?.exempt) exempt.push(t.id)
      else if (s && s.value != null && Number.isFinite(s.value)) scored.push(t.id)
      else missing.push(t.id)
    })
    if (!inCat.length) {
      complete = false
      issues.push(`${c.name} has no tasks yet.`)
    }
    if (missing.length) complete = false
    missingAll.push(...missing)

    let ps: number | null = null
    let taskWeights: Record<string, number> | undefined
    const byId = (id: string) => inCat.find((t) => t.id === id) as Task
    if (opts.method === 'raw') {
      const max = scored.reduce((s, id) => s + byId(id).max, 0)
      const got = scored.reduce((s, id) => s + (scores[id]?.value as number), 0)
      ps = max > 0 ? (got / max) * 100 : null
    } else {
      const { weights, issue } = taskWeightsFor(c, inCat)
      if (issue) issues.push(issue)
      taskWeights = Object.fromEntries(Object.entries(weights).map(([k, v]) => [k, roundTo(v, 2)]))
      const w = scored.reduce((s, id) => s + weights[id], 0)
      const got = scored.reduce((s, id) => s + ((scores[id]?.value as number) / byId(id).max) * weights[id], 0)
      ps = w > 0 ? (got / w) * 100 : null
    }
    raw.push({ c, ps, hasTasks: inCat.length > 0 })
    return {
      id: c.id,
      name: c.name,
      weight: c.weight,
      ps: ps == null ? null : roundTo(ps, d),
      ws: ps == null ? null : roundTo((ps * c.weight) / 100, d),
      scored,
      missing,
      exempt,
      ...(taskWeights ? { taskWeights } : {}),
    }
  })

  // The provisional grade uses only the categories that have something scored, sharing the
  // grade between them in proportion to their weights.
  const counted = raw.filter((r) => r.ps != null)
  const countedWeight = counted.reduce((s, r) => s + r.c.weight, 0)
  const provisional = countedWeight > 0 ? counted.reduce((s, r) => s + (r.ps as number) * r.c.weight, 0) / countedWeight : null

  const scale = scaleOf(opts)
  const quarterlyOf = (initial: number | null) => {
    if (initial == null) return null
    if (scale === 'deped') return transmute(initial)
    if (scale === 'college') return collegeGrade(initial, opts.bands)
    return roundTo(initial, d)
  }
  const initial = complete ? provisional : null

  return {
    categories: results,
    initial: initial == null ? null : roundTo(initial, d),
    quarterly: quarterlyOf(initial),
    provisionalInitial: provisional == null ? null : roundTo(provisional, d),
    provisionalQuarterly: quarterlyOf(provisional),
    complete,
    valid: issues.every((i) => !i.includes('add up to')),
    missing: missingAll,
    issues,
  }
}
