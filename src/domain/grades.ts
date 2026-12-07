import { computeGrade, type GradeResult, type ScoreEntry } from '../lib/grading/engine'
import type { GradingSetup, Learner, TaskInfo, Workspace } from '../data/types'
import { lockId, scoreId } from '../data/types'
import { gradeDecimals, isPassing } from './systems'

export type ParsedScore = { ok: true; value: number | null } | { ok: false; reason: 'nan' | 'negative' | 'over' }

/**
 * Reads what a teacher typed into a score box. Empty means the score is missing (not zero). A comma
 * works as the decimal point too.
 */
export function parseScore(text: string, max: number): ParsedScore {
  const clean = text.trim().replace(',', '.')
  if (clean === '') return { ok: true, value: null }
  if (!/^-?\d+(\.\d+)?$/.test(clean)) return { ok: false, reason: 'nan' }
  const value = Number(clean)
  if (value < 0) return { ok: false, reason: 'negative' }
  if (value > max) return { ok: false, reason: 'over' }
  return { ok: true, value }
}

/** Male learners first, then female, each by last name then first name, as on the DepEd class record. */
export function sortLearners(learners: Learner[]): Learner[] {
  return [...learners].sort(
    (a, b) =>
      (a.sex === b.sex ? 0 : a.sex === 'M' ? -1 : 1) ||
      a.lastName.localeCompare(b.lastName) ||
      a.firstName.localeCompare(b.firstName),
  )
}

export function learnersOfClass(ws: Workspace, classId: string): Learner[] {
  const cls = ws.classes.find((c) => c.id === classId)
  return cls ? sortLearners(ws.learners.filter((l) => l.sectionId === cls.sectionId)) : []
}

/** How far the scoring of one task has got: learners with a score or an exemption, out of the class. */
export function taskProgress(ws: Workspace, task: TaskInfo): { done: number; total: number } {
  const ids = learnersOfClass(ws, task.classId).map((l) => l.id)
  return { done: ids.filter((id) => ws.scores[scoreId(task.id, id)]).length, total: ids.length }
}

/** A class's tasks for one quarter, oldest first. */
export function classTasks(ws: Workspace, classId: string, period: number): TaskInfo[] {
  return ws.tasks
    .filter((t) => t.classId === classId && t.period === period)
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name))
}

/** One learner's results on the given tasks, in the shape the grading engine reads. */
export function scoreEntries(ws: Workspace, tasks: TaskInfo[], learnerId: string): Record<string, ScoreEntry> {
  const out: Record<string, ScoreEntry> = {}
  for (const t of tasks) {
    const s = ws.scores[scoreId(t.id, learnerId)]
    if (s) out[t.id] = { value: s.value, exempt: s.exempt }
  }
  return out
}

export interface LearnerGrade {
  learner: Learner
  result: GradeResult
}

/** Every learner's grade in a class for one quarter, worked out by the grading engine. */
export function classGrades(ws: Workspace, classId: string, period: number): LearnerGrade[] {
  const setup = setupFor(ws, classId, period)
  if (!setup) return []
  const tasks = classTasks(ws, classId, period)
  return learnersOfClass(ws, classId).map((learner) => ({
    learner,
    result: computeGrade(setup.categories, tasks, scoreEntries(ws, tasks, learner.id), setup),
  }))
}

/** The setup a period's grades are worked out with: the one kept when it was locked, else the class's. */
export function setupFor(ws: Workspace, classId: string, period: number): GradingSetup | undefined {
  return ws.locks?.[lockId(classId, period)]?.setup ?? ws.classes.find((c) => c.id === classId)?.setup
}

export interface GradeView {
  value: number | null
  /** True while scores are missing or a category has nothing scored yet. */
  provisional: boolean
  /** Decimals to show: transmuted grades are whole numbers, college grades have two. */
  decimals: number
}

/** The grade to show: the quarterly grade when complete, otherwise the provisional one. */
export function gradeOf(result: GradeResult, setup: GradingSetup): GradeView {
  const decimals = gradeDecimals(setup)
  return result.complete
    ? { value: result.quarterly, provisional: false, decimals }
    : { value: result.provisionalQuarterly, provisional: true, decimals }
}

export function formatNumber(value: number | null, decimals: number): string {
  return value == null ? '–' : value.toFixed(decimals)
}

export interface ClassStats {
  /** The average of the grades shown (provisional ones included), or null when there are none. */
  average: number | null
  below: number
  missing: number
}

/** True when a grade is shown and doesn't pass on the class's scale. */
export function isFailing(view: GradeView, setup: GradingSetup): boolean {
  return view.value != null && !isPassing(view.value, setup)
}

export function classStats(rows: LearnerGrade[], setup?: GradingSetup): ClassStats {
  const values = rows
    .map((r) => (setup ? gradeOf(r.result, setup).value : r.result.complete ? r.result.quarterly : r.result.provisionalQuarterly))
    .filter((v): v is number => v != null)
  const passes = (v: number) => (setup ? isPassing(v, setup) : v >= 75)
  return {
    average: values.length ? values.reduce((s, v) => s + v, 0) / values.length : null,
    below: values.filter((v) => !passes(v)).length,
    missing: rows.reduce((s, r) => s + r.result.missing.length, 0),
  }
}
