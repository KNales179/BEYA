import { describe, expect, it } from 'vitest'
import { tinyWorkspace } from '../data/fixture.test-helpers'
import { withAttendance, withExempt, withScore, withSetup } from '../data/mutations'
import { classGrades } from './grades'
import { isLocked, taskLocked, withLock, withUnlock } from './locks'
import { classRecord, finalGrade, finalOf, learnerReport, monthlyAttendance } from './reports'

describe('locking a grading period', () => {
  const ws = withLock(tinyWorkspace(), 'cls1', 2, '2026-12-07T08:00:00.000Z')

  it('locks the period, keeps the setup and grades as they were, and logs it', () => {
    expect(isLocked(ws, 'cls1', 2)).toBe(true)
    expect(isLocked(ws, 'cls1', 3)).toBe(false)
    expect(taskLocked(ws, 'q1')).toBe(true)
    const lock = Object.values(ws.locks)[0]
    expect(lock.setup).toEqual(ws.classes[0].setup)
    expect(Object.keys(lock.grades).sort()).toEqual(['a', 'b', 'c'])
    expect(ws.audit.map((e) => e.action)).toEqual(['lock'])
  })

  it('works the locked period out with the kept setup, even after the class setup changes', () => {
    const before = classGrades(ws, 'cls1', 2).map((r) => r.result.provisionalInitial)
    const changed = withSetup(ws, 'cls1', { ...ws.classes[0].setup, categories: [{ id: 'ww', name: 'WW', weight: 100 }] })
    expect(classGrades(changed, 'cls1', 2).map((r) => r.result.provisionalInitial)).toEqual(before)
  })

  it('needs a reason to unlock, and logs the reason', () => {
    expect(() => withUnlock(ws, 'cls1', 2, '  ', '2026-12-08T08:00:00.000Z')).toThrow()
    const open = withUnlock(ws, 'cls1', 2, 'Late project from Kevin', '2026-12-08T08:00:00.000Z')
    expect(isLocked(open, 'cls1', 2)).toBe(false)
    expect(open.audit.map((e) => [e.action, e.reason])).toEqual([
      ['lock', ''],
      ['unlock', 'Late project from Kevin'],
    ])
  })
})

describe('the class record', () => {
  let ws = withScore(tinyWorkspace(), 'q1', 'c', 10)
  ws = withExempt(ws, 'q2', 'c', true)
  const rec = classRecord(ws, 'cls1', 2)

  it('groups tasks by category with the highest possible total', () => {
    expect(rec.categories.map((c) => [c.id, c.tasks.map((t) => t.id), c.highest])).toEqual([
      ['ww', ['q1', 'q2'], 45],
      ['pt', [], 0],
      ['qa', [], 0],
    ])
  })

  it('lists boys then girls with their scores, totals and percentage scores', () => {
    expect(rec.male.map((r) => r.learner.id)).toEqual(['c', 'a'])
    expect(rec.female.map((r) => r.learner.id)).toEqual(['b'])
    const a = rec.male[1]
    expect(a.scores).toEqual({ q1: '18', q2: '20' })
    expect(a.totals.ww).toBe(38)
    expect(a.ps.ww).toBeCloseTo(84.44, 2)
    const c = rec.male[0]
    expect(c.scores).toEqual({ q1: '10', q2: 'Ex' })
    expect(rec.female[0].scores).toEqual({ q1: '', q2: '' })
    expect(rec.female[0].totals.ww).toBeNull()
  })
})

describe('final grades and the learner report', () => {
  it('has no final grade until all four quarters have one', () => {
    const f = finalGrade(tinyWorkspace(), 'cls1', 'a')
    expect(f.quarters.map((q) => q.period)).toEqual([1, 2, 3, 4])
    expect(f.final).toBeNull()
  })

  it('averages the four quarterly grades, rounded like the quarterly grades', () => {
    const setup = tinyWorkspace().classes[0].setup
    expect(finalOf([80, 85, 88, 90], setup)).toBe(86) // 85.75 → 86
    expect(finalOf([80, null, 88, 90], setup)).toBeNull()
    expect(finalOf([1.25, 1.5, 1.75, 2], { ...setup, scale: 'college' })).toBe(1.63) // 1.625 → 1.63
  })

  it('reports a learner across the teacher’s classes, with attendance by month', () => {
    let ws = withAttendance(tinyWorkspace(), 'cls1', '2026-11-09', 'a', { status: 'late', note: '' })
    ws = withAttendance(ws, 'cls1', '2026-11-16', 'a', { status: 'absent', note: '' })
    ws = withAttendance(ws, 'cls1', '2026-12-07', 'b', { status: 'absent', note: '' })
    const r = learnerReport(ws, 'a')
    expect(r.subjects.map((s) => s.cls.subject)).toEqual(['Mathematics'])
    expect(r.attendance).toEqual([
      { month: '2026-11', days: 2, present: 1, late: 1, absent: 1 },
      { month: '2026-12', days: 1, present: 1, late: 0, absent: 0 },
    ])
  })
})

describe('the monthly attendance sheet', () => {
  it('lists each meeting day of the month with every learner’s mark', () => {
    // cls1 meets on Mondays: 2, 9, 16, 23 and 30 November 2026.
    const ws = withAttendance(tinyWorkspace(), 'cls1', '2026-11-09', 'b', { status: 'absent', note: '' })
    const sheet = monthlyAttendance(ws, 'cls1', '2026-11', '2026-11-20')
    expect(sheet.dates).toEqual(['2026-11-02', '2026-11-09', '2026-11-16'])
    const b = sheet.rows.find((r) => r.learner.id === 'b')!
    expect(b.marks).toEqual(['', 'A', ''])
    expect(b.absent).toBe(1)
  })
})
