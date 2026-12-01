import { describe, expect, it } from 'vitest'
import { computeGrade, type ScoreEntry } from '../lib/grading/engine'
import { toISODate } from '../lib/dates'
import { buildDemo } from './demo'

// A Wednesday in the middle of the morning, and a Saturday.
const WEDNESDAY = new Date(2026, 11, 2, 10, 15)
const SATURDAY = new Date(2026, 11, 5, 9, 0)

describe("Ma'am Bea's demo workspace", () => {
  const ws = buildDemo(WEDNESDAY)
  const today = toISODate(WEDNESDAY)
  const q2 = ws.schoolYear.periods[1]

  it("belongs to Ma'am Bea", () => {
    expect(ws.teacher.honorific).toBe("Ma'am")
    expect(ws.teacher.firstName).toBe('Bea')
  })

  it('grades three classes by DepEd and one with its own task weights', () => {
    expect(ws.classes.map((c) => c.setup.system)).toEqual(['deped', 'deped', 'deped', 'custom'])
    expect(ws.classes.every((c) => c.setup.scale === 'deped')).toBe(true)
  })

  it('puts today inside Quarter 2', () => {
    expect(q2.start <= today && today <= q2.end).toBe(true)
    expect(buildDemo(SATURDAY).schoolYear.periods[1].start <= toISODate(SATURDAY)).toBe(true)
  })

  it('has four classes, each with a section of learners', () => {
    expect(ws.classes).toHaveLength(4)
    for (const c of ws.classes) {
      expect(ws.learners.filter((l) => l.sectionId === c.sectionId).length).toBeGreaterThanOrEqual(25)
    }
  })

  it('gives every learner a 12-digit LRN', () => {
    expect(ws.learners.every((l) => /^\d{12}$/.test(l.lrn))).toBe(true)
  })

  it('scores every Quarter 1 task for every learner', () => {
    for (const task of ws.tasks.filter((t) => t.period === 1)) {
      const cls = ws.classes.find((c) => c.id === task.classId)!
      for (const l of ws.learners.filter((x) => x.sectionId === cls.sectionId)) {
        expect(ws.scores[`${task.id}:${l.id}`]?.value, `${task.name} for ${l.lastName}`).toBeTypeOf('number')
      }
    }
  })

  it('dates every task on or before today', () => {
    expect(ws.tasks.every((t) => t.date <= today)).toBe(true)
  })

  it('leaves some Quarter 2 scores missing', () => {
    let missing = 0
    for (const task of ws.tasks.filter((t) => t.period === 2)) {
      const cls = ws.classes.find((c) => c.id === task.classId)!
      for (const l of ws.learners.filter((x) => x.sectionId === cls.sectionId)) {
        if (!ws.scores[`${task.id}:${l.id}`]) missing++
      }
    }
    expect(missing).toBeGreaterThan(0)
  })

  it('has one exemption', () => {
    expect(Object.values(ws.scores).filter((s) => s.exempt)).toHaveLength(1)
  })

  it('has learners below 75 so far in Quarter 2', () => {
    let below = 0
    for (const cls of ws.classes) {
      const tasks = ws.tasks.filter((t) => t.classId === cls.id && t.period === 2)
      for (const l of ws.learners.filter((x) => x.sectionId === cls.sectionId)) {
        const scores: Record<string, ScoreEntry> = {}
        for (const t of tasks) {
          const s = ws.scores[`${t.id}:${l.id}`]
          if (s) scores[t.id] = s
        }
        const r = computeGrade(cls.setup.categories, tasks, scores, cls.setup)
        if (r.provisionalQuarterly != null && r.provisionalQuarterly < 75) below++
      }
    }
    expect(below).toBeGreaterThan(0)
  })

  it('took attendance for every past meeting but one', () => {
    let untaken = 0
    for (const cls of ws.classes) {
      for (let d = new Date(2026, 7, 1); toISODate(d) < today; d.setDate(d.getDate() + 1)) {
        const iso = toISODate(d)
        const weekday = d.getDay()
        if (iso < ws.schoolYear.start || !cls.schedule.some((m) => m.day === weekday)) continue
        if (!ws.attendance[`${cls.id}:${iso}`]) untaken++
      }
    }
    expect(untaken).toBe(1)
  })

  it('took attendance today only for classes that have ended', () => {
    expect(ws.attendance[`cls-kam:${today}`], '7:30–8:30, ended').toBeDefined()
    expect(ws.attendance[`cls-nar:${today}`], '9:45–10:45, in progress').toBeUndefined()
    expect(ws.attendance[`cls-aca:${today}`], '1:00 PM, later').toBeUndefined()
  })

  it('is the same every time for the same day', () => {
    expect(buildDemo(WEDNESDAY)).toEqual(ws)
  })
})
