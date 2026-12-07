import { describe, expect, it } from 'vitest'
import { tinyWorkspace } from '../data/fixture.test-helpers'
import { withAttendance, withExempt, withScore } from '../data/mutations'
import { COLLEGE_SCALE } from '../lib/grading/engine'
import { buildDemo } from '../sample/demo'
import { attentionItems } from './attention'
import { attendanceSummary, meetingDates } from './attendance'
import { classGrades, classStats, gradeOf, parseScore, taskProgress } from './grades'
import { currentPeriod, weekOfPeriod } from './periods'
import { meetingsOn, nextMeeting } from './schedule'

describe('currentPeriod and weekOfPeriod', () => {
  const sy = tinyWorkspace().schoolYear
  it('finds the quarter a date falls in', () => {
    expect(currentPeriod(sy, '2026-11-20').index).toBe(2)
  })
  it('uses the first quarter before the year starts and the last after it ends', () => {
    expect(currentPeriod(sy, '2026-06-01').index).toBe(1)
    expect(currentPeriod(sy, '2027-07-01').index).toBe(4)
  })
  it('counts weeks from the start of the quarter', () => {
    const q2 = sy.periods[1]
    expect(weekOfPeriod(q2, '2026-11-02')).toBe(1)
    expect(weekOfPeriod(q2, '2026-11-08')).toBe(1)
    expect(weekOfPeriod(q2, '2026-11-09')).toBe(2)
  })
})

describe('parseScore', () => {
  it('accepts a score from zero to the highest possible', () => {
    expect(parseScore('17', 20)).toEqual({ ok: true, value: 17 })
    expect(parseScore(' 0 ', 20)).toEqual({ ok: true, value: 0 })
    expect(parseScore('20', 20)).toEqual({ ok: true, value: 20 })
    expect(parseScore('17.5', 20)).toEqual({ ok: true, value: 17.5 })
    expect(parseScore('17,5', 20)).toEqual({ ok: true, value: 17.5 })
  })
  it('treats an empty box as a missing score', () => {
    expect(parseScore('', 20)).toEqual({ ok: true, value: null })
    expect(parseScore('   ', 20)).toEqual({ ok: true, value: null })
  })
  it('rejects text that is not a score', () => {
    expect(parseScore('abc', 20)).toEqual({ ok: false, reason: 'nan' })
    expect(parseScore('17/20', 20)).toEqual({ ok: false, reason: 'nan' })
    expect(parseScore('-2', 20)).toEqual({ ok: false, reason: 'negative' })
    expect(parseScore('21', 20)).toEqual({ ok: false, reason: 'over' })
  })
})

describe('classGrades', () => {
  const ws = tinyWorkspace()
  const rows = classGrades(ws, 'cls1', 2)

  it('lists male learners first, then female, each by last name', () => {
    expect(rows.map((r) => r.learner.id)).toEqual(['c', 'a', 'b'])
  })

  it('works out each learner with the grading engine', () => {
    const paolo = rows.find((r) => r.learner.id === 'a')!
    // Written Works only so far: 38 / 45 = 84.44%, transmuted to 90.
    expect(paolo.result.provisionalInitial).toBe(84.44)
    expect(gradeOf(paolo.result, ws.classes[0].setup)).toEqual({ value: 90, provisional: true, decimals: 0 })
  })

  it('counts the missing scores', () => {
    expect(rows.map((r) => r.result.missing.length)).toEqual([2, 0, 2])
    expect(classStats(rows)).toEqual({ average: 90, below: 0, missing: 4 })
  })

  it('counts failing college grades (5.00) as below passing', () => {
    const college = { ...ws.classes[0].setup, system: 'ched' as const, scale: 'college' as const, bands: COLLEGE_SCALE }
    const low = withScore(withScore({ ...ws, classes: [{ ...ws.classes[0], setup: college }] }, 'q1', 'c', 5), 'q2', 'c', 6)
    const rows = classGrades(low, 'cls1', 2)
    expect(gradeOf(rows.find((r) => r.learner.id === 'a')!.result, college)).toEqual({ value: 2.25, provisional: true, decimals: 2 })
    expect(classStats(rows, college).below).toBe(1)
  })

  it('counts learners below 75 so far', () => {
    const low = withScore(withScore(ws, 'q1', 'c', 5), 'q2', 'c', 6)
    expect(classStats(classGrades(low, 'cls1', 2)).below).toBe(1)
  })

  it('shows the initial grade with the teacher’s decimals when transmutation is off', () => {
    const setup = { ...ws.classes[0].setup, scale: 'none' as const, decimals: 1 }
    const paolo = classGrades({ ...ws, classes: [{ ...ws.classes[0], setup }] }, 'cls1', 2).find((r) => r.learner.id === 'a')!
    expect(gradeOf(paolo.result, setup)).toEqual({ value: 84.4, provisional: true, decimals: 1 })
  })
})

describe('meetingsOn and nextMeeting', () => {
  const wednesday = new Date(2026, 11, 2, 10, 15)
  const ws = buildDemo(wednesday)

  it('marks each of today’s classes done, now, next or later', () => {
    expect(meetingsOn(ws, '2026-12-02', wednesday).map((m) => [m.cls.id, m.status])).toEqual([
      ['cls-kam', 'done'],
      ['cls-nar', 'now'],
      ['cls-aca', 'next'],
      ['cls-mol', 'later'],
    ])
  })

  it('has no classes on a Saturday', () => {
    expect(meetingsOn(ws, '2026-12-05', new Date(2026, 11, 5, 9, 0))).toEqual([])
  })

  it('finds the class happening now, or the next one', () => {
    expect(nextMeeting(ws, wednesday)?.item.cls.id).toBe('cls-nar')
    expect(nextMeeting(ws, new Date(2026, 11, 2, 10, 50))?.item.cls.id).toBe('cls-aca')
  })

  it('looks ahead to Monday after the last Friday class', () => {
    const next = nextMeeting(ws, new Date(2026, 11, 4, 16, 0))
    expect(next?.date).toBe('2026-12-07')
    expect(next?.item.cls.id).toBe('cls-kam')
  })
})

describe('attendance helpers', () => {
  const cls = tinyWorkspace().classes[0]

  it('lists the dates a class meets', () => {
    expect(meetingDates(cls, '2026-11-02', '2026-11-16')).toEqual(['2026-11-02', '2026-11-09', '2026-11-16'])
  })

  it('counts a learner’s attendance in a quarter', () => {
    let ws = withAttendance(tinyWorkspace(), 'cls1', '2026-11-02', 'a', { status: 'late', note: '' })
    ws = withAttendance(ws, 'cls1', '2026-11-09', 'a', { status: 'absent', note: 'Sick' })
    ws = withAttendance(ws, 'cls1', '2026-11-16', 'b', { status: 'absent', note: '' })
    expect(attendanceSummary(ws, 'cls1', ws.schoolYear.periods[1], 'a')).toEqual({ present: 1, late: 1, absent: 1 })
  })
})

describe('attentionItems', () => {
  it('flags missing scores, learners below 75 and attendance not taken', () => {
    const ws = withScore(withScore(tinyWorkspace(), 'q1', 'c', 5), 'q2', 'c', 6)
    // Monday 9 November, 8:00: the 7:30 class has started, and 2 November was never taken.
    const items = attentionItems(ws, new Date(2026, 10, 9, 8, 0))
    expect(items).toContainEqual({ kind: 'missing', classId: 'cls1', taskId: 'q1', count: 1 })
    expect(items).toContainEqual({ kind: 'missing', classId: 'cls1', taskId: 'q2', count: 1 })
    expect(items).toContainEqual({ kind: 'below', classId: 'cls1', learnerIds: ['c'] })
    expect(items.filter((i) => i.kind === 'attendance')).toEqual([
      { kind: 'attendance', classId: 'cls1', date: '2026-11-09', start: '07:30' },
      { kind: 'attendance', classId: 'cls1', date: '2026-11-02', start: '07:30' },
    ])
  })

  it('does not flag a class that hasn’t started yet', () => {
    const items = attentionItems(tinyWorkspace(), new Date(2026, 10, 2, 7, 0))
    expect(items.filter((i) => i.kind === 'attendance')).toEqual([])
  })
})

describe('taskProgress', () => {
  it('counts the learners with a score or an exemption for one task, out of the class', () => {
    let ws = tinyWorkspace() // Quiz 1: only Paolo (a) has a score
    const quiz1 = ws.tasks[0]
    expect(taskProgress(ws, quiz1)).toEqual({ done: 1, total: 3 })
    ws = withExempt(withScore(ws, 'q1', 'b', 15), 'q1', 'c', true)
    expect(taskProgress(ws, quiz1)).toEqual({ done: 3, total: 3 })
    expect(taskProgress(withScore(ws, 'q1', 'b', null), quiz1)).toEqual({ done: 2, total: 3 })
  })
})

describe('attendance reminders for a class added mid-quarter', () => {
  it('only asks about meetings from the day the class was added', () => {
    const ws = tinyWorkspace() // cls1 meets on Mondays
    const now = new Date(2026, 10, 25, 12, 0)
    const before = attentionItems(ws, now).filter((i) => i.kind === 'attendance').length
    const added = { ...ws, classes: [{ ...ws.classes[0], createdAt: '2026-11-20' }] }
    const after = attentionItems(added, now).filter((i) => i.kind === 'attendance')
    expect(before).toBeGreaterThan(1)
    expect(after.map((i) => (i as { date: string }).date)).toEqual(['2026-11-23'])
  })
})
