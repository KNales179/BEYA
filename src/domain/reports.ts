import type { ClassInfo, GradingSetup, Learner, Section, TaskInfo, Workspace } from '../data/types'
import { scoreId } from '../data/types'
import { roundTo } from '../lib/grading/engine'
import { meetingDates } from './attendance'
import { classGrades, classTasks, gradeOf, learnersOfClass, setupFor } from './grades'
import { gradeDecimals, isPassing } from './systems'

// The numbers behind the printable reports (Plan/01 §6.11): the class record, the learner's report and
// the monthly attendance sheet. Pure functions over the workspace, so the printouts match the screens.

export interface RecordCategory {
  id: string
  name: string
  weight: number
  tasks: TaskInfo[]
  /** The highest possible total of the category's tasks. */
  highest: number
}

export interface RecordRow {
  learner: Learner
  /** By task id: the score, "Ex" for exempted, or "" when missing. */
  scores: Record<string, string>
  /** By category id: the sum of the scores entered; null with none. */
  totals: Record<string, number | null>
  ps: Record<string, number | null>
  ws: Record<string, number | null>
  initial: number | null
  quarterly: number | null
  provisional: boolean
}

export interface ClassRecord {
  cls: ClassInfo
  section: Section
  setup: GradingSetup
  categories: RecordCategory[]
  male: RecordRow[]
  female: RecordRow[]
}

/** One class's record for one grading period, laid out like the DepEd class record. */
export function classRecord(ws: Workspace, classId: string, period: number): ClassRecord {
  const cls = ws.classes.find((c) => c.id === classId)!
  const section = ws.sections.find((s) => s.id === cls.sectionId)!
  const setup = setupFor(ws, classId, period)!
  const tasks = classTasks(ws, classId, period)
  const categories = setup.categories.map((c) => {
    const own = tasks.filter((t) => t.categoryId === c.id)
    return { id: c.id, name: c.name, weight: c.weight, tasks: own, highest: own.reduce((n, t) => n + t.max, 0) }
  })
  const rows: RecordRow[] = classGrades(ws, classId, period).map(({ learner, result }) => {
    const scores: Record<string, string> = {}
    const totals: Record<string, number | null> = {}
    for (const c of categories) {
      let sum: number | null = null
      for (const t of c.tasks) {
        const s = ws.scores[scoreId(t.id, learner.id)]
        scores[t.id] = !s ? '' : s.exempt ? 'Ex' : String(s.value)
        if (s && !s.exempt && s.value != null) sum = (sum ?? 0) + s.value
      }
      totals[c.id] = sum
    }
    const view = gradeOf(result, setup)
    return {
      learner,
      scores,
      totals,
      ps: Object.fromEntries(result.categories.map((c) => [c.id, c.ps])),
      ws: Object.fromEntries(result.categories.map((c) => [c.id, c.ws])),
      initial: result.complete ? result.initial : result.provisionalInitial,
      quarterly: view.value,
      provisional: view.provisional,
    }
  })
  return { cls, section, setup, categories, male: rows.filter((r) => r.learner.sex === 'M'), female: rows.filter((r) => r.learner.sex === 'F') }
}

/**
 * The final grade: the average of the four period grades, rounded the way the class shows its grades
 * (whole numbers for DepEd). Null until every period has a grade. The rounding is to be confirmed
 * against the DepEd Excel (Plan/01 §6.8).
 */
export function finalOf(values: Array<number | null>, setup: GradingSetup): number | null {
  if (values.length < 4 || values.some((v) => v == null)) return null
  const avg = (values as number[]).reduce((a, b) => a + b, 0) / values.length
  return roundTo(avg, gradeDecimals(setup))
}

export interface FinalGrade {
  quarters: Array<{ period: number; value: number | null; provisional: boolean }>
  final: number | null
  passed: boolean | null
}

export function finalGrade(ws: Workspace, classId: string, learnerId: string): FinalGrade {
  const cls = ws.classes.find((c) => c.id === classId)!
  const quarters = [1, 2, 3, 4].map((period) => {
    const row = classGrades(ws, classId, period).find((r) => r.learner.id === learnerId)
    const setup = setupFor(ws, classId, period) ?? cls.setup
    const view = row ? gradeOf(row.result, setup) : { value: null, provisional: true }
    return { period, value: view.value, provisional: view.provisional }
  })
  const final = quarters.some((q) => q.provisional) ? null : finalOf(quarters.map((q) => q.value), cls.setup)
  return { quarters, final, passed: final == null ? null : isPassing(final, cls.setup) }
}

export interface MonthAttendance {
  month: string
  /** Days attendance was taken for the learner. */
  days: number
  present: number
  late: number
  absent: number
}

export interface LearnerReport {
  learner: Learner
  section: Section
  subjects: Array<{ cls: ClassInfo } & FinalGrade>
  /** The average of the final grades once every subject has one. */
  generalAverage: number | null
  attendance: MonthAttendance[]
}

/** A learner's grades in each of the teacher's classes for the section, and attendance by month. */
export function learnerReport(ws: Workspace, learnerId: string): LearnerReport {
  const learner = ws.learners.find((l) => l.id === learnerId)!
  const section = ws.sections.find((s) => s.id === learner.sectionId)!
  const classes = ws.classes.filter((c) => c.sectionId === learner.sectionId).sort((a, b) => a.subject.localeCompare(b.subject))
  const subjects = classes.map((cls) => ({ cls, ...finalGrade(ws, cls.id, learnerId) }))
  const finals = subjects.map((s) => s.final)
  const generalAverage = subjects.length && finals.every((f) => f != null) ? roundTo((finals as number[]).reduce((a, b) => a + b, 0) / finals.length, 0) : null
  // A day counts once even when the learner has more than one of the teacher's classes that day; the
  // worst mark of the day is the one that counts.
  const byDate = new Map<string, 'present' | 'late' | 'absent'>()
  const rank = { present: 0, late: 1, absent: 2 }
  for (const day of Object.values(ws.attendance)) {
    const rec = day.records[learnerId]
    if (!rec || !classes.some((c) => c.id === day.classId)) continue
    const prev = byDate.get(day.date)
    if (!prev || rank[rec.status] > rank[prev]) byDate.set(day.date, rec.status)
  }
  const months = new Map<string, MonthAttendance>()
  for (const [date, status] of [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const key = date.slice(0, 7)
    const m = months.get(key) ?? { month: key, days: 0, present: 0, late: 0, absent: 0 }
    m.days++
    if (status === 'absent') m.absent++
    else {
      m.present++
      if (status === 'late') m.late++
    }
    months.set(key, m)
  }
  return { learner, section, subjects, generalAverage, attendance: [...months.values()] }
}

export interface AttendanceSheet {
  cls: ClassInfo
  section: Section
  dates: string[]
  rows: Array<{ learner: Learner; marks: Array<'P' | 'L' | 'A' | ''>; absent: number; late: number }>
}

/** A class's meeting days in a month (up to today) with each learner's mark, like the DepEd SF2. */
export function monthlyAttendance(ws: Workspace, classId: string, month: string, today: string): AttendanceSheet {
  const cls = ws.classes.find((c) => c.id === classId)!
  const section = ws.sections.find((s) => s.id === cls.sectionId)!
  const [y, m] = month.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  const end = `${month}-${String(last).padStart(2, '0')}`
  const dates = meetingDates(cls, `${month}-01`, end < today ? end : today)
  const code = { present: 'P', late: 'L', absent: 'A' } as const
  const rows = learnersOfClass(ws, classId).map((learner) => {
    const marks = dates.map((d) => {
      const rec = ws.attendance[`${classId}:${d}`]?.records[learner.id]
      return rec ? code[rec.status] : ''
    })
    return { learner, marks, absent: marks.filter((x) => x === 'A').length, late: marks.filter((x) => x === 'L').length }
  })
  return { cls, section, dates, rows }
}
