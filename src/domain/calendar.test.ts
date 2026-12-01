import { describe, expect, it } from 'vitest'
import { buildDemo } from '../sample/demo'
import { dayItems, hourRange, monthGrid, shiftDate, tasksOn, weekDays } from './calendar'

// Wednesday 2 December 2026, 10:15: Kamagong (7:30) is done, Narra (9:45) is on, Acacia is next.
const WEDNESDAY = new Date(2026, 11, 2, 10, 15)

describe('calendar layout', () => {
  it('lists a week from Sunday to Saturday', () => {
    expect(weekDays('2026-12-02')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'])
    expect(weekDays('2026-11-29')[0]).toBe('2026-11-29')
    expect(weekDays('2026-12-05')[0]).toBe('2026-11-29')
  })

  it('lays a month out as six weeks starting on a Sunday', () => {
    const grid = monthGrid('2026-12-15')
    expect(grid).toHaveLength(42)
    expect(grid[0]).toBe('2026-11-29')
    expect(grid).toContain('2026-12-01')
    expect(grid).toContain('2026-12-31')
  })

  it('moves by a day, a week or a month', () => {
    expect(shiftDate('2026-12-02', 'day', 1)).toBe('2026-12-03')
    expect(shiftDate('2026-12-02', 'day', -1)).toBe('2026-12-01')
    expect(shiftDate('2026-12-02', 'week', -1)).toBe('2026-11-25')
    expect(shiftDate('2026-12-31', 'month', 1)).toBe('2027-01-31')
    expect(shiftDate('2027-01-31', 'month', 1)).toBe('2027-02-28')
    expect(shiftDate('2027-03-31', 'month', -1)).toBe('2027-02-28')
  })
})

describe('what happens on a day', () => {
  const ws = buildDemo(WEDNESDAY)

  it('shows today’s classes with their attendance', () => {
    expect(dayItems(ws, '2026-12-02', WEDNESDAY).map((i) => [i.cls.id, i.status, i.attendance])).toEqual([
      ['cls-kam', 'done', 'taken'],
      ['cls-nar', 'now', 'missing'],
      ['cls-aca', 'next', 'upcoming'],
      ['cls-mol', 'later', 'upcoming'],
    ])
  })

  it('shows a past day as done, with the meeting whose attendance was never taken', () => {
    expect(dayItems(ws, '2026-12-01', WEDNESDAY).map((i) => [i.cls.id, i.status, i.attendance])).toEqual([
      ['cls-kam', 'done', 'taken'],
      ['cls-nar', 'done', 'taken'],
      ['cls-aca', 'done', 'missing'],
      ['cls-mol', 'done', 'taken'],
    ])
  })

  it('shows a future day as upcoming', () => {
    expect(dayItems(ws, '2026-12-03', WEDNESDAY).every((i) => i.status === 'later' && i.attendance === 'upcoming')).toBe(true)
  })

  it('has no classes outside the school year or on a weekend', () => {
    expect(dayItems(ws, '2026-06-01', WEDNESDAY)).toEqual([])
    expect(dayItems(ws, '2026-12-05', WEDNESDAY)).toEqual([])
  })

  it('lists the tasks given on a day', () => {
    expect(tasksOn(ws, '2026-11-05').map((x) => x.id)).toEqual(['kam-q2-1', 'nar-q2-1'])
  })

  it('fits the week grid around the timetable', () => {
    expect(hourRange(ws)).toEqual([7, 15])
  })
})
