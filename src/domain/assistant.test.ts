import { describe, expect, it } from 'vitest'
import { buildDemo } from '../sample/demo'
import { answer } from './assistant'

// Ask BEYA, layer 1: questions answered from the teacher's own records, with no outside service.
const now = new Date(2026, 11, 2, 10, 15)
const ws = buildDemo(now)
const ask = (q: string) => answer(ws, q, now)

describe('Ask BEYA', () => {
  it('says what it can do', () => {
    expect(ask('hello').text).toMatch(/ask me/i)
  })

  it('lists learners below passing, for one class when named', () => {
    const all = ask('Who is failing?')
    expect(all.intent).toBe('below')
    expect(all.items!.length).toBeGreaterThan(0)
    const kam = ask('sino ang bagsak sa Kamagong?')
    expect(kam.intent).toBe('below')
    expect(kam.items!.every((i) => i.includes('Kamagong'))).toBe(true)
  })

  it('answers about one learner by name', () => {
    const r = ask('How is Renz Salazar doing?')
    expect(r.intent).toBe('learner')
    expect(r.text).toContain('Salazar, Renz')
  })

  it('counts missing scores', () => {
    expect(ask('missing scores in Narra').intent).toBe('missing')
  })

  it('answers about attendance and absences', () => {
    expect(ask('who was absent today?').intent).toBe('absent-today')
    expect(ask('attendance of Kamagong').intent).toBe('attendance')
  })

  it('gives a class average and the top learners', () => {
    expect(ask('average of Acacia').text).toMatch(/Acacia/)
    expect(ask('top learners in Narra').items!.length).toBeLessThanOrEqual(5)
  })

  it('tells what is on today and next', () => {
    expect(ask('what classes do I have today?').intent).toBe('schedule')
  })

  it('admits when it doesn’t understand', () => {
    expect(ask('what is the capital of France').intent).toBe('unknown')
  })
})
