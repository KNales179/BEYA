import { addDaysISO, toISODate, weekdayOf } from '../lib/dates'
import { scaleOf } from '../lib/grading/engine'
import {
  scoreId,
  type AttendanceStatus,
  type ClassInfo,
  type GradingSetup,
  type Learner,
  type Period,
  type SchoolYear,
  type Section,
  type TaskInfo,
  type Workspace,
} from '../data/types'
import { classGrades, classTasks, gradeOf, type GradeView, type LearnerGrade } from './grades'
import { isPassing } from './systems'

// Analytics (the Insights stage, early): figures worked out only from recorded scores, grades and
// attendance, so every number can be traced back to the gradebook and the attendance sheets.

/** Daily: the last 20 school days. Monthly: each month of the school year. Yearly: each grading period. */
export type Granularity = 'day' | 'month' | 'year'

export interface Bucket {
  key: string
  from: string
  to: string
}

const DAILY_DAYS = 20

/** The time slices of a trend chart, oldest first, up to today. */
export function buckets(sy: SchoolYear, granularity: Granularity, today: string): Bucket[] {
  const end = today < sy.end ? today : sy.end
  if (granularity === 'day') {
    const out: Bucket[] = []
    for (let d = end; out.length < DAILY_DAYS && d >= sy.start; d = addDaysISO(d, -1)) {
      const w = weekdayOf(d)
      if (w !== 0 && w !== 6) out.unshift({ key: d, from: d, to: d })
    }
    return out
  }
  if (granularity === 'month') {
    const out: Bucket[] = []
    let [y, m] = sy.start.split('-').map(Number)
    for (;;) {
      const first = `${y}-${String(m).padStart(2, '0')}-01`
      if (first > end) break
      const last = toISODate(new Date(y, m, 0))
      out.push({ key: first.slice(0, 7), from: first < sy.start ? sy.start : first, to: last < end ? last : end })
      m += 1
      if (m > 12) {
        m = 1
        y += 1
      }
    }
    return out
  }
  return [...sy.periods]
    .sort((a, b) => a.index - b.index)
    .filter((p) => p.start <= end)
    .map((p) => ({ key: String(p.index), from: p.start, to: p.end < end ? p.end : end }))
}

export interface Filter {
  classIds?: string[]
  learnerId?: string
}

export interface AttendanceStats {
  present: number
  late: number
  absent: number
  /** Share of marks that were present or late, 0–100; null with nothing recorded. */
  rate: number | null
}

type Tally = Omit<AttendanceStats, 'rate'>

/** Calls `fn` for every attendance mark from `from` to `to` that passes the filter. */
function eachMark(ws: Workspace, from: string, to: string, filter: Filter, fn: (date: string, learnerId: string, status: AttendanceStatus) => void) {
  for (const day of Object.values(ws.attendance)) {
    if (day.date < from || day.date > to) continue
    if (filter.classIds && !filter.classIds.includes(day.classId)) continue
    for (const [learnerId, rec] of Object.entries(day.records)) {
      if (filter.learnerId && learnerId !== filter.learnerId) continue
      fn(day.date, learnerId, rec.status)
    }
  }
}

function withRate(t: Tally): AttendanceStats {
  const total = t.present + t.late + t.absent
  return { ...t, rate: total ? ((t.present + t.late) / total) * 100 : null }
}

/** Adds each mark to the tally kept under `key` (made on first use). */
function count(tallies: Map<string, Tally>, key: string, status: AttendanceStatus) {
  let t = tallies.get(key)
  if (!t) tallies.set(key, (t = { present: 0, late: 0, absent: 0 }))
  t[status]++
}

export function attendanceStats(ws: Workspace, from: string, to: string, filter: Filter): AttendanceStats {
  const out: Tally = { present: 0, late: 0, absent: 0 }
  eachMark(ws, from, to, filter, (_date, _learner, status) => out[status]++)
  return withRate(out)
}

export interface DayAttendance extends AttendanceStats {
  date: string
}

/** Attendance added up day by day, oldest first: only the days with marks that pass the filter. */
export function attendanceByDay(ws: Workspace, from: string, to: string, filter: Filter): DayAttendance[] {
  const days = new Map<string, Tally>()
  eachMark(ws, from, to, filter, (date, _learner, status) => count(days, date, status))
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, t]) => ({ date, ...withRate(t) }))
}

export interface ScoreStats {
  /** Average of recorded scores as a percentage of the highest possible score; null with none. */
  average: number | null
  count: number
}

export function scoreStats(ws: Workspace, from: string, to: string, filter: Filter): ScoreStats {
  const tasks = new Map(ws.tasks.filter((t) => t.date >= from && t.date <= to && (!filter.classIds || filter.classIds.includes(t.classId))).map((t) => [t.id, t]))
  let sum = 0
  let count = 0
  for (const s of Object.values(ws.scores)) {
    const task = tasks.get(s.taskId)
    if (!task || s.exempt || s.value == null) continue
    if (filter.learnerId && s.learnerId !== filter.learnerId) continue
    sum += (s.value / task.max) * 100
    count++
  }
  return { average: count ? sum / count : null, count }
}

export function median(values: number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/** DepEd's descriptors for grades: Outstanding 90–100 … Did Not Meet Expectations below 75. */
export const BANDS = [
  { id: 'outstanding', min: 90 },
  { id: 'very', min: 85 },
  { id: 'satisfactory', min: 80 },
  { id: 'fair', min: 75 },
  { id: 'below', min: -Infinity },
] as const
export type BandId = (typeof BANDS)[number]['id']

export function distribution(values: number[]): Record<BandId, number> {
  const out: Record<BandId, number> = { outstanding: 0, very: 0, satisfactory: 0, fair: 0, below: 0 }
  for (const v of values) out[BANDS.find((b) => v >= b.min)!.id]++
  return out
}

export interface TaskStat {
  task: TaskInfo
  average: number | null
  highest: number | null
  lowest: number | null
  scored: number
  missing: number
}

/** How a class did on each task of a period (percentages), oldest first. */
export function taskStats(ws: Workspace, classId: string, period: number): TaskStat[] {
  const learners = classGrades(ws, classId, period).map((r) => r.learner.id)
  return classTasks(ws, classId, period).map((task) => {
    const pcts: number[] = []
    let missing = 0
    for (const id of learners) {
      const s = ws.scores[scoreId(task.id, id)]
      if (!s) missing++
      else if (!s.exempt && s.value != null) pcts.push((s.value / task.max) * 100)
    }
    return {
      task,
      average: pcts.length ? pcts.reduce((a, b) => a + b, 0) / pcts.length : null,
      highest: pcts.length ? Math.max(...pcts) : null,
      lowest: pcts.length ? Math.min(...pcts) : null,
      scored: pcts.length,
      missing,
    }
  })
}

export interface CategoryStat {
  id: string
  name: string
  weight: number
  /** The class's average percentage in the category; null with nothing scored. */
  average: number | null
}

function categoryStats(rows: LearnerGrade[], cls: ClassInfo): CategoryStat[] {
  return cls.setup.categories.map((c) => {
    const ps = rows.map((r) => r.result.categories.find((x) => x.id === c.id)?.ps).filter((v): v is number => v != null)
    return { id: c.id, name: c.name, weight: c.weight, average: ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : null }
  })
}

/** A grade on a 0–100 footing, for the bands and the scatter: the DepEd grade, or the percentage on other scales. */
function footing(r: LearnerGrade, setup: GradingSetup): number | null {
  if (scaleOf(setup) === 'deped') return gradeOf(r.result, setup).value
  return r.result.complete ? r.result.initial : r.result.provisionalInitial
}

const known = (v: number | null): v is number => v != null

export interface ClassAnalytics {
  cls: ClassInfo
  section: Section
  /** The grades shown for each learner who has one (provisional included), in the class's scale. */
  values: number[]
  /** Each learner with a grade, in roster order, beside the value the descriptor bands use (see `footing`). */
  banded: Array<{ learner: Learner; value: number }>
  /** The values the descriptor bands use: transmuted grades for DepEd, otherwise the percentage. */
  bandValues: number[]
  average: number | null
  median: number | null
  highest: number | null
  lowest: number | null
  passing: number
  below: number
  total: number
  missing: number
  attendance: AttendanceStats
  categories: CategoryStat[]
  tasks: TaskStat[]
  rows: LearnerGrade[]
}

export function classAnalytics(ws: Workspace, classId: string, period: Period, today: string): ClassAnalytics {
  const cls = ws.classes.find((c) => c.id === classId)!
  const section = ws.sections.find((s) => s.id === cls.sectionId)!
  const rows = classGrades(ws, classId, period.index)
  const views = rows.map((r) => gradeOf(r.result, cls.setup))
  const values = views.map((v) => v.value).filter(known)
  const banded = rows.flatMap((r) => {
    const value = footing(r, cls.setup)
    return value == null ? [] : [{ learner: r.learner, value }]
  })
  const passing = values.filter((v) => isPassing(v, cls.setup)).length
  const to = period.end < today ? period.end : today
  return {
    cls,
    section,
    values,
    banded,
    bandValues: banded.map((b) => b.value),
    average: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
    median: median(values),
    highest: values.length ? (scaleOf(cls.setup) === 'college' ? Math.min(...values) : Math.max(...values)) : null,
    lowest: values.length ? (scaleOf(cls.setup) === 'college' ? Math.max(...values) : Math.min(...values)) : null,
    passing,
    below: values.length - passing,
    total: rows.length,
    missing: rows.reduce((s, r) => s + r.result.missing.length, 0),
    attendance: attendanceStats(ws, period.start, to, { classIds: [classId] }),
    categories: categoryStats(rows, cls),
    tasks: taskStats(ws, classId, period.index),
    rows,
  }
}

export interface LearnerAnalytics {
  learner: Learner
  /** The grade in every grading period that has started. */
  periods: Array<{ period: Period; grade: GradeView }>
  categories: Array<{ id: string; name: string; learner: number | null; cls: number | null }>
  /** Every task of the school year so far: the learner's percentage beside the class average. */
  history: Array<{ task: TaskInfo; learner: number | null; cls: number | null; exempt: boolean }>
  attendance: AttendanceStats
  /** Tasks this period still without a score. */
  missing: TaskInfo[]
}

export function learnerAnalytics(ws: Workspace, classId: string, learnerId: string, period: Period, today: string): LearnerAnalytics {
  const cls = ws.classes.find((c) => c.id === classId)!
  const learner = ws.learners.find((l) => l.id === learnerId)!
  const started = [...ws.schoolYear.periods].sort((a, b) => a.index - b.index).filter((p) => p.start <= today)
  const periods = started.map((p) => {
    const row = classGrades(ws, classId, p.index).find((r) => r.learner.id === learnerId)!
    return { period: p, grade: gradeOf(row.result, cls.setup) }
  })
  const rows = classGrades(ws, classId, period.index)
  const mine = rows.find((r) => r.learner.id === learnerId)!
  const classCats = categoryStats(rows, cls)
  const categories = cls.setup.categories.map((c) => ({
    id: c.id,
    name: c.name,
    learner: mine.result.categories.find((x) => x.id === c.id)?.ps ?? null,
    cls: classCats.find((x) => x.id === c.id)?.average ?? null,
  }))
  const history = started.flatMap((p) =>
    taskStats(ws, classId, p.index).map((ts) => {
      const s = ws.scores[scoreId(ts.task.id, learnerId)]
      return {
        task: ts.task,
        learner: s && !s.exempt && s.value != null ? (s.value / ts.task.max) * 100 : null,
        cls: ts.average,
        exempt: !!s?.exempt,
      }
    }),
  )
  const firstStart = started[0]?.start ?? period.start
  return {
    learner,
    periods,
    categories,
    history,
    attendance: attendanceStats(ws, firstStart, today, { classIds: [classId], learnerId }),
    missing: mine.result.missing.map((id) => ws.tasks.find((x) => x.id === id)!).filter(Boolean),
  }
}

/** The subjects the teacher teaches, A to Z. */
export function subjects(ws: Workspace): string[] {
  return [...new Set(ws.classes.map((c) => c.subject))].sort((a, b) => a.localeCompare(b))
}

export interface SubjectAnalytics {
  classes: ClassAnalytics[]
  average: number | null
  passing: number
  graded: number
  total: number
  attendance: AttendanceStats
  /** Tasks by name across the subject's classes (classes that teach the same lesson plan share names). */
  tasks: Array<{ name: string; byClass: Record<string, number | null> }>
}

export function subjectAnalytics(ws: Workspace, subject: string, period: Period, today: string): SubjectAnalytics {
  const first = (c: ClassInfo) => Math.min(...c.schedule.map((m) => Number(m.start.replace(':', ''))))
  const classes = ws.classes
    .filter((c) => c.subject === subject)
    .sort((a, b) => first(a) - first(b))
    .map((c) => classAnalytics(ws, c.id, period, today))
  const values = classes.flatMap((c) => c.values)
  const names: string[] = []
  for (const c of classes) for (const ts of c.tasks) if (!names.includes(ts.task.name)) names.push(ts.task.name)
  const to = period.end < today ? period.end : today
  return {
    classes,
    average: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
    passing: classes.reduce((s, c) => s + c.passing, 0),
    graded: values.length,
    total: classes.reduce((s, c) => s + c.total, 0),
    attendance: attendanceStats(ws, period.start, to, { classIds: classes.map((c) => c.cls.id) }),
    tasks: names.map((name) => ({
      name,
      byClass: Object.fromEntries(classes.map((c) => [c.cls.id, c.tasks.find((ts) => ts.task.name === name)?.average ?? null])),
    })),
  }
}

export interface ScatterPoint {
  learner: Learner
  /** Share of this period's marks that were present or late; null before any were taken. */
  attendance: number | null
  /** The grade on a 0–100 footing (see `footing`); null before any score. */
  grade: number | null
  passing: boolean | null
}

/** Each learner's attendance this grading period beside their grade, for the attendance-and-grades scatter. */
export function attendanceVsGrade(ws: Workspace, classId: string, period: Period, today: string): ScatterPoint[] {
  const cls = ws.classes.find((c) => c.id === classId)!
  const to = period.end < today ? period.end : today
  const tallies = new Map<string, Tally>()
  eachMark(ws, period.start, to, { classIds: [classId] }, (_date, learnerId, status) => count(tallies, learnerId, status))
  return classGrades(ws, classId, period.index).map((r) => {
    const value = gradeOf(r.result, cls.setup).value
    const tally = tallies.get(r.learner.id)
    return {
      learner: r.learner,
      attendance: tally ? withRate(tally).rate : null,
      grade: footing(r, cls.setup),
      passing: value == null ? null : isPassing(value, cls.setup),
    }
  })
}

// Chart helpers.

export interface Domain {
  min: number
  max: number
  ticks: number[]
}

/**
 * A percentage axis that ends at 100 and starts at 80, 70, 60 or 0: the highest of those still clear of
 * the data, with round ticks (every 5, 10 or 25).
 */
export function niceDomain(values: Array<number | null>): Domain {
  const shown = values.filter(known)
  const low = shown.length ? Math.min(...shown) : 0
  const min = [80, 70, 60].find((m) => m <= low - 2) ?? 0
  const step = min === 80 ? 5 : min ? 10 : 25
  const ticks: number[] = []
  for (let v = min; v <= 100; v += step) ticks.push(v)
  return { min, max: 100, ticks }
}

/** How dark a day is on the attendance calendar: 4 when everyone came, down to 0 below 80%. */
export function heatStep(rate: number): 0 | 1 | 2 | 3 | 4 {
  return rate >= 100 ? 4 : rate >= 95 ? 3 : rate >= 90 ? 2 : rate >= 80 ? 1 : 0
}

export interface CalendarWeek {
  /** The week's Sunday. */
  start: string
  /** The dates of the shown weekdays, in order; null outside the range. */
  days: Array<string | null>
}

/** The Sunday-first weeks from `from` to `to`, each listing the given weekdays (0 = Sunday). */
export function calendarWeeks(from: string, to: string, weekdays: number[]): CalendarWeek[] {
  const out: CalendarWeek[] = []
  for (let start = addDaysISO(from, -weekdayOf(from)); start <= to; start = addDaysISO(start, 7)) {
    out.push({
      start,
      days: weekdays.map((w) => {
        const d = addDaysISO(start, w)
        return d < from || d > to ? null : d
      }),
    })
  }
  return out
}
