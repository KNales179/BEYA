import { describe, expect, it } from 'vitest'
import { tinyWorkspace } from '../data/fixture.test-helpers'
import { responseId, type Assessment, type AssessmentResponse } from '../data/types'
import { withLock } from './locks'
import { checkAnswer, itemAnalysis, parseAnswerLine, scoreResponse, sendToGradebook, withAssessment, withoutAssessment, withResponse } from './assessments'

const quiz: Assessment = {
  id: 'as1',
  classId: 'cls1',
  period: 2,
  title: 'Quiz 3',
  date: '2026-11-20',
  instructions: '',
  categoryId: 'ww',
  taskId: null,
  questions: [
    { id: 'q1', kind: 'choice', prompt: '2 + 2?', choices: ['3', '4', '5'], answer: 'B', points: 1 },
    { id: 'q2', kind: 'truefalse', prompt: 'A square is a rectangle.', choices: [], answer: 'T', points: 1 },
    { id: 'q3', kind: 'identification', prompt: 'Longest side of a right triangle', choices: [], answer: 'hypotenuse | the hypotenuse', points: 2 },
    { id: 'q4', kind: 'essay', prompt: 'Explain the Pythagorean theorem.', choices: [], answer: '', points: 5 },
  ],
}
const response = (learnerId: string, answers: Record<string, string>, essayPoints: Record<string, number> = {}): AssessmentResponse => ({
  id: responseId('as1', learnerId),
  assessmentId: 'as1',
  learnerId,
  answers,
  essayPoints,
})

describe('checking answers', () => {
  it('checks letters, true or false (in English or Filipino) and short answers with alternatives', () => {
    expect(checkAnswer(quiz.questions[0], 'b')).toBe(true)
    expect(checkAnswer(quiz.questions[0], 'C')).toBe(false)
    expect(checkAnswer(quiz.questions[1], 'tama')).toBe(true)
    expect(checkAnswer(quiz.questions[1], 'False')).toBe(false)
    expect(checkAnswer(quiz.questions[2], '  The Hypotenuse. ')).toBe(true)
    expect(checkAnswer(quiz.questions[2], 'leg')).toBe(false)
    expect(checkAnswer(quiz.questions[3], 'anything')).toBeNull()
  })

  it('scores a response, leaving essays pending until the teacher gives points', () => {
    const r = response('a', { q1: 'B', q2: 'T', q3: 'hypotenuse', q4: 'Because…' })
    expect(scoreResponse(quiz, r)).toMatchObject({ points: 4, max: 9, pending: 1 })
    expect(scoreResponse(quiz, { ...r, essayPoints: { q4: 4 } })).toMatchObject({ points: 8, pending: 0 })
    // Essay points can't go over the question's points.
    expect(scoreResponse(quiz, { ...r, essayPoints: { q4: 9 } }).points).toBe(9)
  })

  it('reads a quick line of letters into the multiple-choice and true-or-false answers, in order', () => {
    expect(parseAnswerLine(quiz, 'b f')).toEqual({ q1: 'B', q2: 'F' })
    expect(parseAnswerLine(quiz, 'C,T')).toEqual({ q1: 'C', q2: 'T' })
  })

  it('works out how many got each item right', () => {
    const rs = [response('a', { q1: 'B', q2: 'F' }), response('b', { q1: 'B', q2: 'T' }), response('c', { q1: 'A' })]
    const items = itemAnalysis(quiz, rs)
    expect(items.map((i) => [i.question.id, i.right, i.answered])).toEqual([
      ['q1', 2, 3],
      ['q2', 1, 2],
      ['q3', 0, 0],
      ['q4', 0, 0],
    ])
  })
})

describe('assessments in the workspace', () => {
  it('saves and deletes an assessment with its responses', () => {
    let ws = withAssessment(tinyWorkspace(), quiz)
    ws = withResponse(ws, response('a', { q1: 'B' }))
    expect(ws.assessments).toHaveLength(1)
    ws = withoutAssessment(ws, 'as1')
    expect(ws.assessments).toEqual([])
    expect(ws.responses).toEqual({})
  })

  it('sends finished scores to the gradebook as a task, and updates the same task next time', () => {
    let ws = withAssessment(tinyWorkspace(), quiz)
    ws = withResponse(ws, response('a', { q1: 'B', q2: 'T', q3: 'hypotenuse' }, { q4: 3 }))
    ws = withResponse(ws, response('b', { q1: 'A', q4: 'essay' })) // essay not marked yet
    ws = sendToGradebook(ws, ws.assessments[0])
    const a = ws.assessments[0]
    const task = ws.tasks.find((t) => t.id === a.taskId)!
    expect(task).toMatchObject({ name: 'Quiz 3', max: 9, categoryId: 'ww', period: 2, date: '2026-11-20' })
    expect(ws.scores[`${task.id}:a`].value).toBe(7)
    expect(ws.scores[`${task.id}:b`]).toBeUndefined()
    ws = withResponse(ws, response('b', { q1: 'A', q4: 'essay' }, { q4: 2 }))
    ws = sendToGradebook(ws, ws.assessments[0])
    expect(ws.tasks.filter((t) => t.name === 'Quiz 3')).toHaveLength(1)
    expect(ws.scores[`${task.id}:b`].value).toBe(2)
  })

  it('refuses to send to a locked grading period', () => {
    const ws = withLock(withAssessment(tinyWorkspace(), quiz), 'cls1', 2, '2026-12-07T00:00:00.000Z')
    expect(() => sendToGradebook(ws, quiz)).toThrow()
  })
})
