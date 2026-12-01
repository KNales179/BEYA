import { describe, expect, it } from 'vitest'
import { tinyWorkspace } from './fixture.test-helpers'
import {
  withAllPresent,
  withAttendance,
  withDecimals,
  withExempt,
  withNote,
  withScore,
  withSetup,
  withTask,
  withoutTask,
} from './mutations'

describe('withScore', () => {
  it('records a score', () => {
    const ws = withScore(tinyWorkspace(), 'q1', 'b', 15)
    expect(ws.scores['q1:b']).toEqual({ id: 'q1:b', taskId: 'q1', learnerId: 'b', value: 15, exempt: false })
  })

  it('clearing a score makes it missing again, never zero', () => {
    const ws = withScore(tinyWorkspace(), 'q1', 'a', null)
    expect(ws.scores['q1:a']).toBeUndefined()
  })

  it('a zero is a real score', () => {
    const ws = withScore(tinyWorkspace(), 'q1', 'c', 0)
    expect(ws.scores['q1:c'].value).toBe(0)
  })

  it('entering a score ends an exemption', () => {
    const exempt = withExempt(tinyWorkspace(), 'q1', 'b', true)
    expect(withScore(exempt, 'q1', 'b', 12).scores['q1:b'].exempt).toBe(false)
  })

  it('leaves the original workspace untouched', () => {
    const before = tinyWorkspace()
    withScore(before, 'q1', 'b', 15)
    expect(before.scores['q1:b']).toBeUndefined()
  })
})

describe('withExempt', () => {
  it('exempts a learner from a task', () => {
    const ws = withExempt(tinyWorkspace(), 'q1', 'a', true)
    expect(ws.scores['q1:a']).toEqual({ id: 'q1:a', taskId: 'q1', learnerId: 'a', value: null, exempt: true })
  })

  it('removing the exemption makes the score missing', () => {
    const ws = withExempt(withExempt(tinyWorkspace(), 'q1', 'a', true), 'q1', 'a', false)
    expect(ws.scores['q1:a']).toBeUndefined()
  })
})

describe('tasks', () => {
  it('adds a task', () => {
    const ws = withTask(tinyWorkspace(), { id: 'q3', classId: 'cls1', period: 2, categoryId: 'pt', name: 'Model', max: 50, date: '2026-11-20' })
    expect(ws.tasks.map((t) => t.id)).toEqual(['q1', 'q2', 'q3'])
  })

  it('replaces a task with the same id', () => {
    const ws = withTask(tinyWorkspace(), { id: 'q1', classId: 'cls1', period: 2, categoryId: 'ww', name: 'Quiz 1 retake', max: 20, date: '2026-11-05' })
    expect(ws.tasks.find((t) => t.id === 'q1')?.name).toBe('Quiz 1 retake')
    expect(ws.tasks).toHaveLength(2)
  })

  it('deleting a task removes its scores too', () => {
    const ws = withoutTask(tinyWorkspace(), 'q1')
    expect(ws.tasks.map((t) => t.id)).toEqual(['q2'])
    expect(ws.scores['q1:a']).toBeUndefined()
    expect(ws.scores['q2:a']).toBeDefined()
  })
})

describe('grading setup', () => {
  it('replaces one class setup', () => {
    const setup = { ...tinyWorkspace().classes[0].setup, method: 'weighted' as const }
    expect(withSetup(tinyWorkspace(), 'cls1', setup).classes[0].setup.method).toBe('weighted')
  })

  it('sets the decimals of every class', () => {
    expect(withDecimals(tinyWorkspace(), 0).classes.every((c) => c.setup.decimals === 0)).toBe(true)
  })
})

describe('attendance', () => {
  it('the first status on an untaken day marks everyone else present', () => {
    const ws = withAttendance(tinyWorkspace(), 'cls1', '2026-11-09', 'c', { status: 'absent', note: 'Sick' })
    const day = ws.attendance['cls1:2026-11-09']
    expect(day.records).toEqual({
      a: { status: 'present', note: '' },
      b: { status: 'present', note: '' },
      c: { status: 'absent', note: 'Sick' },
    })
  })

  it('changes one learner on a day already taken', () => {
    const first = withAttendance(tinyWorkspace(), 'cls1', '2026-11-09', 'c', { status: 'absent', note: '' })
    const ws = withAttendance(first, 'cls1', '2026-11-09', 'a', { status: 'late', note: '' })
    expect(ws.attendance['cls1:2026-11-09'].records.a.status).toBe('late')
    expect(ws.attendance['cls1:2026-11-09'].records.c.status).toBe('absent')
  })

  it('marks everyone present', () => {
    const first = withAttendance(tinyWorkspace(), 'cls1', '2026-11-09', 'c', { status: 'absent', note: 'Sick' })
    const ws = withAllPresent(first, 'cls1', '2026-11-09')
    expect(Object.values(ws.attendance['cls1:2026-11-09'].records).every((r) => r.status === 'present')).toBe(true)
  })
})

describe('withNote', () => {
  it('keeps the note to self', () => {
    expect(withNote(tinyWorkspace(), 'Bring the protractors').note).toBe('Bring the protractors')
  })
})
