import { describe, expect, it } from 'vitest'
import { tinyWorkspace } from '../data/fixture.test-helpers'
import { withAttendance, withScore } from '../data/mutations'
import { blankWorkspace, makeSchoolYear, parseLearnerList, readBackup, withClass, withLearner, withoutClass, withoutLearner, withSchoolYear } from './setup'

describe('makeSchoolYear', () => {
  it('splits the school year into four quarters that follow on from each other', () => {
    const sy = makeSchoolYear('2026-06-15', '2027-03-31')
    expect(sy.label).toBe('2026–2027')
    expect(sy.periods.map((p) => p.index)).toEqual([1, 2, 3, 4])
    expect(sy.periods[0].start).toBe('2026-06-15')
    expect(sy.periods[3].end).toBe('2027-03-31')
    for (let i = 1; i < 4; i++) expect(sy.periods[i].start > sy.periods[i - 1].end).toBe(true)
  })

  it('rejects an end date before the start', () => {
    expect(() => makeSchoolYear('2027-03-31', '2026-06-15')).toThrow()
  })
})

describe('a blank workspace', () => {
  it('has the teacher and school year and nothing else', () => {
    const ws = blankWorkspace({ honorific: 'Sir', firstName: 'Jun', lastName: 'Reyes', school: 'Test HS' }, makeSchoolYear('2026-06-15', '2027-03-31'))
    expect(ws.teacher.firstName).toBe('Jun')
    expect(ws.classes).toEqual([])
    expect(ws.learners).toEqual([])
  })
})

describe('classes and learners', () => {
  const base = tinyWorkspace()

  it('adds a class with a new section, and replaces it when saved again', () => {
    const section = { id: 'sec2', gradeLevel: 7, name: 'Rizal' }
    const cls = { ...base.classes[0], id: 'cls2', sectionId: 'sec2', subject: 'English' }
    let ws = withClass(base, cls, section)
    expect(ws.classes.map((c) => c.id)).toEqual(['cls1', 'cls2'])
    expect(ws.sections.map((s) => s.id)).toEqual(['sec1', 'sec2'])
    ws = withClass(ws, { ...cls, subject: 'Filipino' }, { ...section, name: 'Bonifacio' })
    expect(ws.classes.find((c) => c.id === 'cls2')!.subject).toBe('Filipino')
    expect(ws.sections.find((s) => s.id === 'sec2')!.name).toBe('Bonifacio')
    expect(ws.sections).toHaveLength(2)
  })

  it('deletes a class with its tasks, scores and attendance; the section goes when no class uses it', () => {
    let ws = withAttendance(base, 'cls1', '2026-11-09', 'a', { status: 'late', note: '' })
    ws = withoutClass(ws, 'cls1')
    expect(ws.classes).toEqual([])
    expect(ws.tasks).toEqual([])
    expect(ws.scores).toEqual({})
    expect(ws.attendance).toEqual({})
    expect(ws.sections).toEqual([])
    expect(ws.learners).toEqual([])
  })

  it('adds, edits and removes a learner; removing clears their scores and attendance marks', () => {
    const learner = { ...base.learners[0], id: 'd', lastName: 'Lim' }
    let ws = withLearner(base, learner)
    expect(ws.learners).toHaveLength(4)
    ws = withLearner(ws, { ...learner, firstName: 'Ana' })
    expect(ws.learners.find((l) => l.id === 'd')!.firstName).toBe('Ana')
    ws = withScore(ws, 'q1', 'd', 15)
    ws = withAttendance(ws, 'cls1', '2026-11-09', 'd', { status: 'absent', note: '' })
    ws = withoutLearner(ws, 'd')
    expect(ws.learners.some((l) => l.id === 'd')).toBe(false)
    expect(Object.keys(ws.scores).some((k) => k.endsWith(':d'))).toBe(false)
    expect(Object.values(ws.attendance)[0].records.d).toBeUndefined()
  })
})

describe('parseLearnerList', () => {
  it('reads a pasted DepEd-style list with MALE/FEMALE headings, LRNs and names', () => {
    const text = 'MALE\n305412150001\tDELA CRUZ, Juan Santos\nREYES, Paolo\n\nFEMALE\nSantos, Maria Clara\t305412150002\n'
    const { learners, unknownSex } = parseLearnerList(text, 'sec1')
    expect(learners.map((l) => [l.lastName, l.firstName, l.middleName, l.sex, l.lrn])).toEqual([
      ['Dela Cruz', 'Juan', 'Santos', 'M', '305412150001'],
      ['Reyes', 'Paolo', '', 'M', ''],
      ['Santos', 'Maria', 'Clara', 'F', '305412150002'],
    ])
    expect(learners.every((l) => l.sectionId === 'sec1' && l.id)).toBe(true)
    expect(unknownSex).toBe(0)
  })

  it('takes sex from a column, and counts names with no sex given', () => {
    const { learners, unknownSex } = parseLearnerList('Cruz, Ana\tF\nLim, Ben\tMale\nTan, Che', 'sec1')
    expect(learners.map((l) => l.sex)).toEqual(['F', 'M', 'M'])
    expect(unknownSex).toBe(1)
  })

  it('reads "First Last" when there is no comma', () => {
    expect(parseLearnerList('Ana Maria Cruz', 's').learners[0]).toMatchObject({ firstName: 'Ana Maria', lastName: 'Cruz' })
  })
})

describe('readBackup', () => {
  it('accepts a backup made from a workspace and rejects anything else', () => {
    const ws = tinyWorkspace()
    expect(readBackup(JSON.stringify({ app: 'beya', version: 1, workspace: ws }))).toEqual(ws)
    expect(() => readBackup('{"hello":1}')).toThrow()
    expect(() => readBackup('not json')).toThrow()
  })
})

describe('withSchoolYear', () => {
  it('replaces the school year', () => {
    const sy = makeSchoolYear('2027-06-14', '2028-03-31')
    expect(withSchoolYear(tinyWorkspace(), sy).schoolYear.label).toBe('2027–2028')
  })
})
