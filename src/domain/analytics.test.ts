import { describe, expect, it } from 'vitest'
import { tinyWorkspace } from '../data/fixture.test-helpers'
import { withAttendance, withScore } from '../data/mutations'
import { buildDemo } from '../sample/demo'
import {
  attendanceByDay,
  attendanceStats,
  attendanceVsGrade,
  buckets,
  calendarWeeks,
  classAnalytics,
  distribution,
  heatStep,
  learnerAnalytics,
  median,
  niceDomain,
  scoreStats,
  subjectAnalytics,
  subjects,
  taskStats,
} from './analytics'

describe('time buckets for the trend charts', () => {
  const sy = tinyWorkspace().schoolYear

  it('daily: the last 20 school days up to today', () => {
    const days = buckets(sy, 'day', '2026-12-02')
    expect(days).toHaveLength(20)
    expect(days[19]).toEqual({ key: '2026-12-02', from: '2026-12-02', to: '2026-12-02' })
    expect(days.every((b) => ![0, 6].includes(new Date(`${b.key}T00:00`).getDay()))).toBe(true)
  })

  it('monthly: each month of the school year so far', () => {
    expect(buckets(sy, 'month', '2026-12-02').map((b) => [b.key, b.from, b.to])).toEqual([
      ['2026-08', '2026-08-24', '2026-08-31'],
      ['2026-09', '2026-09-01', '2026-09-30'],
      ['2026-10', '2026-10-01', '2026-10-31'],
      ['2026-11', '2026-11-01', '2026-11-30'],
      ['2026-12', '2026-12-01', '2026-12-02'],
    ])
  })

  it('yearly: each grading period of the school year so far', () => {
    expect(buckets(sy, 'year', '2026-12-02').map((b) => [b.key, b.from, b.to])).toEqual([
      ['1', '2026-08-24', '2026-10-30'],
      ['2', '2026-11-02', '2026-12-02'],
    ])
  })
})

describe('attendance and score statistics', () => {
  let ws = tinyWorkspace()
  ws = withAttendance(ws, 'cls1', '2026-11-09', 'a', { status: 'late', note: '' })
  ws = withAttendance(ws, 'cls1', '2026-11-16', 'b', { status: 'absent', note: '' })

  it('counts attendance and the share of learners who came (late counts as came)', () => {
    expect(attendanceStats(ws, '2026-11-01', '2026-11-30', {})).toEqual({ present: 4, late: 1, absent: 1, rate: (5 / 6) * 100 })
    expect(attendanceStats(ws, '2026-11-01', '2026-11-30', { learnerId: 'b' })).toEqual({ present: 1, late: 0, absent: 1, rate: 50 })
    expect(attendanceStats(ws, '2026-12-01', '2026-12-31', {}).rate).toBeNull()
  })

  it('averages recorded scores as percentages of the highest possible score', () => {
    // a: Quiz 1 18/20 = 90%, Quiz 2 20/25 = 80%.
    expect(scoreStats(ws, '2026-11-01', '2026-11-30', {})).toEqual({ average: 85, count: 2 })
    expect(scoreStats(ws, '2026-11-01', '2026-11-08', {})).toEqual({ average: 90, count: 1 })
    expect(scoreStats(ws, '2026-11-01', '2026-11-30', { learnerId: 'b' })).toEqual({ average: null, count: 0 })
  })

  it('finds the middle value', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 3, 2])).toBe(2.5)
    expect(median([])).toBeNull()
  })

  it('sorts grades into the DepEd descriptor bands', () => {
    expect(distribution([95, 90, 88, 82, 77, 60])).toEqual({ outstanding: 2, very: 1, satisfactory: 1, fair: 1, below: 1 })
  })

  it('adds up attendance day by day, for everyone or one learner', () => {
    expect(attendanceByDay(ws, '2026-11-01', '2026-11-30', {})).toEqual([
      { date: '2026-11-09', present: 2, late: 1, absent: 0, rate: 100 },
      { date: '2026-11-16', present: 2, late: 0, absent: 1, rate: (2 / 3) * 100 },
    ])
    expect(attendanceByDay(ws, '2026-11-01', '2026-11-30', { learnerId: 'b' }).map((d) => [d.date, d.present, d.absent])).toEqual([
      ['2026-11-09', 1, 0],
      ['2026-11-16', 0, 1],
    ])
    expect(attendanceByDay(ws, '2026-12-01', '2026-12-31', {})).toEqual([])
  })
})

describe('chart helpers', () => {
  it('fits a percentage axis to the data, always ending at 100', () => {
    expect(niceDomain([92, 99, 100])).toEqual({ min: 80, max: 100, ticks: [80, 85, 90, 95, 100] })
    expect(niceDomain([81.8, 100])).toEqual({ min: 70, max: 100, ticks: [70, 80, 90, 100] })
    expect(niceDomain([70, null, 88])).toEqual({ min: 60, max: 100, ticks: [60, 70, 80, 90, 100] })
    expect(niceDomain([0, 50])).toEqual({ min: 0, max: 100, ticks: [0, 25, 50, 75, 100] })
    expect(niceDomain([])).toEqual({ min: 0, max: 100, ticks: [0, 25, 50, 75, 100] })
  })

  it('shades a day darker the more learners came', () => {
    expect([100, 96.9, 95, 93.8, 90, 87.5, 80, 60].map(heatStep)).toEqual([4, 3, 3, 2, 2, 1, 1, 0])
  })

  it('lays the days out in Sunday-first weeks, blank outside the range', () => {
    // 2026-11-04 is a Wednesday and 2026-11-17 a Tuesday; rows are Monday to Friday.
    expect(calendarWeeks('2026-11-04', '2026-11-17', [1, 2, 3, 4, 5])).toEqual([
      { start: '2026-11-01', days: [null, null, '2026-11-04', '2026-11-05', '2026-11-06'] },
      { start: '2026-11-08', days: ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'] },
      { start: '2026-11-15', days: ['2026-11-16', '2026-11-17', null, null, null] },
    ])
  })
})

describe('per task, class, subject and learner', () => {
  const ws = withScore(tinyWorkspace(), 'q1', 'c', 10)

  it('gives each task its average, highest, lowest and missing count', () => {
    const [quiz1, quiz2] = taskStats(ws, 'cls1', 2)
    expect(quiz1).toMatchObject({ average: 70, highest: 90, lowest: 50, scored: 2, missing: 1 })
    expect(quiz2).toMatchObject({ average: 80, highest: 80, lowest: 80, scored: 1, missing: 2 })
  })

  it('sums up a class', () => {
    const c = classAnalytics(ws, 'cls1', ws.schoolYear.periods[1], '2026-12-02')
    expect(c.total).toBe(3)
    expect(c.missing).toBe(3)
    expect(c.categories.map((x) => x.id)).toEqual(['ww', 'pt', 'qa'])
    expect(c.passing + c.below).toBe(c.values.length)
    // Each graded learner beside the value the bands use, so a chart can show who is in which band.
    expect(c.banded.map((b) => b.learner.id)).toEqual(['c', 'a']) // roster order; b has no score yet
    expect(c.banded.map((b) => b.value)).toEqual(c.bandValues)
  })

  it('follows one learner against the class', () => {
    const l = learnerAnalytics(ws, 'cls1', 'a', ws.schoolYear.periods[1], '2026-12-02')
    expect(l.history.map((h) => [h.task.id, h.learner, h.cls])).toEqual([
      ['q1', 90, 70],
      ['q2', 80, 80],
    ])
    expect(l.categories.find((c) => c.id === 'ww')).toMatchObject({ learner: 84.44 })
    expect(l.missing).toEqual([])
  })

  it('pairs each learner’s attendance with their grade', () => {
    let w = withAttendance(tinyWorkspace(), 'cls1', '2026-11-09', 'b', { status: 'absent', note: '' })
    w = withAttendance(w, 'cls1', '2026-11-16', 'a', { status: 'late', note: '' })
    const byId = Object.fromEntries(attendanceVsGrade(w, 'cls1', w.schoolYear.periods[1], '2026-12-02').map((p) => [p.learner.id, p]))
    expect(Object.keys(byId).sort()).toEqual(['a', 'b', 'c'])
    expect(byId.a.attendance).toBe(100) // late counts as came
    expect(byId.b.attendance).toBe(50)
    expect(byId.a.grade).toBeGreaterThan(75)
    expect(byId.a.passing).toBe(true)
    expect(byId.b).toMatchObject({ grade: null, passing: null }) // no score yet
  })

  it('groups classes by subject', () => {
    const demo = buildDemo(new Date(2026, 11, 2, 10, 15))
    expect(subjects(demo)).toEqual(['Mathematics', 'Science'])
    const math = subjectAnalytics(demo, 'Mathematics', demo.schoolYear.periods[1], '2026-12-02')
    expect(math.classes.map((c) => c.cls.id)).toEqual(['cls-kam', 'cls-nar'])
    expect(math.tasks[0].name).toBe('Quiz 1 · Polynomial functions')
    expect(Object.keys(math.tasks[0].byClass)).toEqual(['cls-kam', 'cls-nar'])
  })
})
