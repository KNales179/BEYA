import {
  attendanceId,
  scoreId,
  type AttendanceRecord,
  type GradingSetup,
  type TaskInfo,
  type Workspace,
} from './types'

// Every change to the workspace is one of these pure functions: they return a new workspace and never
// touch the old one. The app applies them in memory and then saves the changed records.

/** Records a score. An empty value (null) makes the score missing again; it never becomes zero. */
export function withScore(ws: Workspace, taskId: string, learnerId: string, value: number | null): Workspace {
  const id = scoreId(taskId, learnerId)
  const scores = { ...ws.scores }
  if (value === null) delete scores[id]
  else scores[id] = { id, taskId, learnerId, value, exempt: false }
  return { ...ws, scores }
}

/** Exempts a learner from a task, or ends the exemption (the score is then missing). */
export function withExempt(ws: Workspace, taskId: string, learnerId: string, exempt: boolean): Workspace {
  const id = scoreId(taskId, learnerId)
  const scores = { ...ws.scores }
  if (exempt) scores[id] = { id, taskId, learnerId, value: null, exempt: true }
  else delete scores[id]
  return { ...ws, scores }
}

/** Adds a task, or replaces the one with the same id. */
export function withTask(ws: Workspace, task: TaskInfo): Workspace {
  const found = ws.tasks.some((t) => t.id === task.id)
  return { ...ws, tasks: found ? ws.tasks.map((t) => (t.id === task.id ? task : t)) : [...ws.tasks, task] }
}

/** The ids of every score recorded for a task. */
export function scoreIdsOfTask(ws: Workspace, taskId: string): string[] {
  return Object.values(ws.scores)
    .filter((s) => s.taskId === taskId)
    .map((s) => s.id)
}

/** Deletes a task and every score recorded for it. */
export function withoutTask(ws: Workspace, taskId: string): Workspace {
  const scores = { ...ws.scores }
  for (const id of scoreIdsOfTask(ws, taskId)) delete scores[id]
  return { ...ws, tasks: ws.tasks.filter((t) => t.id !== taskId), scores }
}

export function withSetup(ws: Workspace, classId: string, setup: GradingSetup): Workspace {
  return { ...ws, classes: ws.classes.map((c) => (c.id === classId ? { ...c, setup } : c)) }
}

/** Sets how many decimals every class rounds its grades to (Settings). */
export function withDecimals(ws: Workspace, decimals: number): Workspace {
  return { ...ws, classes: ws.classes.map((c) => ({ ...c, setup: { ...c.setup, decimals } })) }
}

/** The learners of a class's section, by id. */
export function learnerIdsOfClass(ws: Workspace, classId: string): string[] {
  const cls = ws.classes.find((c) => c.id === classId)
  return cls ? ws.learners.filter((l) => l.sectionId === cls.sectionId).map((l) => l.id) : []
}

function everyonePresent(ws: Workspace, classId: string): Record<string, AttendanceRecord> {
  return Object.fromEntries(learnerIdsOfClass(ws, classId).map((id) => [id, { status: 'present' as const, note: '' }]))
}

/**
 * Sets one learner's attendance for a meeting. On a meeting not taken yet, everyone else starts as
 * present, because most of the class usually is.
 */
export function withAttendance(ws: Workspace, classId: string, date: string, learnerId: string, record: AttendanceRecord): Workspace {
  const id = attendanceId(classId, date)
  const records = { ...(ws.attendance[id]?.records ?? everyonePresent(ws, classId)), [learnerId]: record }
  return { ...ws, attendance: { ...ws.attendance, [id]: { id, classId, date, records } } }
}

/** Marks the whole class present for a meeting. */
export function withAllPresent(ws: Workspace, classId: string, date: string): Workspace {
  const id = attendanceId(classId, date)
  return { ...ws, attendance: { ...ws.attendance, [id]: { id, classId, date, records: everyonePresent(ws, classId) } } }
}

export function withNote(ws: Workspace, note: string): Workspace {
  return { ...ws, note }
}
