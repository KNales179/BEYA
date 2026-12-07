import { describe, expect, it } from 'vitest'
import { tinyWorkspace } from '../data/fixture.test-helpers'
import type { LessonUnit } from '../data/types'
import { fitToDates, lessonsOn, planDates, scheduleLessons, shiftRemaining, splitIntoLessons, withLessonPlan } from './lessons'

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ')

describe('finding lessons in a module', () => {
  it('splits on Module/Lesson/Week headings, keeps page numbers, and skips the table of contents', () => {
    const text = [
      '[[page 1]]',
      'Table of Contents',
      'Lesson 1: Polynomial Functions ........ 3',
      'Lesson 2: Circles ........ 9',
      '[[page 3]]',
      'Lesson 1: Polynomial Functions',
      words(500),
      '[[page 5]]',
      words(300),
      '[[page 9]]',
      'Lesson 2: Circles',
      words(200),
    ].join('\n')
    const units = splitIntoLessons(text)
    expect(units.map((u) => [u.title, u.pages])).toEqual([
      ['Lesson 1: Polynomial Functions', '3–5'],
      ['Lesson 2: Circles', '9'],
    ])
    expect(units[0].meetings).toBe(3) // 800 words, about 350 a meeting
    expect(units[1].meetings).toBe(1)
    expect(units[0].text).not.toContain('[[page')
  })

  it('reads Filipino headings (Aralin, Modyul) and a heading on its own line followed by its title', () => {
    const units = splitIntoLessons(`Aralin 1\nAng Pangngalan\n${words(50)}\nAralin 2\nAng Panghalip\n${words(50)}`)
    expect(units.map((u) => u.title)).toEqual(['Aralin 1: Ang Pangngalan', 'Aralin 2: Ang Panghalip'])
  })

  it('cuts text without headings into parts', () => {
    const units = splitIntoLessons(words(1000))
    expect(units.length).toBeGreaterThan(1)
    expect(units[0].title).toBe('Part 1')
  })
})

describe('spreading lessons over the dates', () => {
  const ws = tinyWorkspace() // cls1 meets on Mondays

  it('uses the class’s meeting days between the dates, minus days to skip', () => {
    expect(planDates(ws.classes[0], '2026-11-01', '2026-11-30', ['2026-11-16'])).toEqual(['2026-11-02', '2026-11-09', '2026-11-23', '2026-11-30'])
  })

  const units: LessonUnit[] = [
    { id: 'u1', title: 'One', text: '', pages: '', meetings: 2 },
    { id: 'u2', title: 'Two', text: '', pages: '', meetings: 1 },
  ]

  it('gives each lesson its meetings in order, and says what doesn’t fit', () => {
    const fit = scheduleLessons(units, ['d1', 'd2', 'd3', 'd4'])
    expect(fit.entries.map((e) => [e.date, e.unitId, e.part, e.parts])).toEqual([
      ['d1', 'u1', 1, 2],
      ['d2', 'u1', 2, 2],
      ['d3', 'u2', 1, 1],
    ])
    expect(fit.spare).toBe(1)
    expect(fit.overflow).toBe(0)
    expect(scheduleLessons(units, ['d1', 'd2']).overflow).toBe(1)
  })

  it('stretches or shrinks the meetings to fill the dates exactly, at least one each', () => {
    expect(fitToDates(units, 6).map((u) => u.meetings)).toEqual([4, 2])
    expect(fitToDates(units, 2).map((u) => u.meetings)).toEqual([1, 1])
  })

  it('finds the lesson planned for a class on a date', () => {
    const plan = { id: 'p1', classId: 'cls1', title: 'Module 1', source: 'Pasted text', start: '', end: '', skip: [], units, entries: scheduleLessons(units, ['2026-11-02', '2026-11-09']).entries, createdAt: '' }
    const w = withLessonPlan(ws, plan)
    expect(lessonsOn(w, 'cls1', '2026-11-09').map((l) => [l.unit.title, l.entry.part])).toEqual([['One', 2]])
  })
})

describe('moving lessons along after a suspension', () => {
  it('keeps what was taught and puts the rest on the next meeting days, in order', () => {
    const units: LessonUnit[] = [
      { id: 'u1', title: 'One', text: '', pages: '', meetings: 2 },
      { id: 'u2', title: 'Two', text: '', pages: '', meetings: 1 },
    ]
    const { entries } = scheduleLessons(units, ['d1', 'd2', 'd3'])
    entries[0].done = true
    const moved = shiftRemaining(entries, ['d5', 'd6', 'd7'])
    expect(moved.map((e) => [e.date, e.unitId, e.part, e.done])).toEqual([
      ['d1', 'u1', 1, true],
      ['d5', 'u1', 2, false],
      ['d6', 'u2', 1, false],
    ])
  })
})
