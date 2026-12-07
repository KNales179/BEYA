import { lockId, type Workspace } from '../data/types'
import { classGrades, gradeOf, setupFor } from './grades'
import { newId } from './setup'

// Locking a finished grading period (Plan/01 §6.9). While a period is locked its tasks and scores can't
// change, and its grades are worked out with the setup kept at the time (see setupFor).

export function isLocked(ws: Workspace, classId: string, period: number): boolean {
  return !!ws.locks[lockId(classId, period)]
}

/** Whether the period a task belongs to is locked. */
export function taskLocked(ws: Workspace, taskId: string): boolean {
  const task = ws.tasks.find((t) => t.id === taskId)
  return !!task && isLocked(ws, task.classId, task.period)
}

export function withLock(ws: Workspace, classId: string, period: number, at: string): Workspace {
  const setup = setupFor(ws, classId, period)
  if (!setup || isLocked(ws, classId, period)) return ws
  const grades = Object.fromEntries(classGrades(ws, classId, period).map((r) => [r.learner.id, gradeOf(r.result, setup).value]))
  const id = lockId(classId, period)
  return {
    ...ws,
    locks: { ...ws.locks, [id]: { id, classId, period, lockedAt: at, setup: structuredClone(setup), grades } },
    audit: [...ws.audit, { id: newId('log'), at, classId, period, action: 'lock', reason: '' }],
  }
}

/** Unlocks a period. A reason is required, and it is kept in the audit log. */
export function withUnlock(ws: Workspace, classId: string, period: number, reason: string, at: string): Workspace {
  if (!reason.trim()) throw new Error('Unlocking needs a reason.')
  const id = lockId(classId, period)
  if (!ws.locks[id]) return ws
  const locks = { ...ws.locks }
  delete locks[id]
  return { ...ws, locks, audit: [...ws.audit, { id: newId('log'), at, classId, period, action: 'unlock', reason: reason.trim() }] }
}
