import { responseId, scoreId, type Assessment, type AssessmentResponse, type Question, type ScoreInfo, type Workspace } from '../data/types'
import { isLocked } from './locks'
import { newId } from './setup'

// Assessments (Stage 2, first part): a quiz or test with an answer key, each learner's answers checked
// against it, and the scores sent to the gradebook as a task. Pure functions, like the rest of domain/.

export const LETTERS = 'ABCDEFGHIJ'

export const assessmentMax = (a: Assessment) => a.questions.reduce((n, q) => n + q.points, 0)

/** "  The Hypotenuse. " → "the hypotenuse": what counts when short answers are compared. */
function normal(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function trueFalse(text: string): 'T' | 'F' | '' {
  const t = normal(text)
  if (['t', 'true', 'tama', 'oo', 'yes'].includes(t)) return 'T'
  if (['f', 'false', 'mali', 'hindi', 'no'].includes(t)) return 'F'
  return ''
}

/** Right, wrong, or null for an essay (the teacher gives its points) and for no answer at all. */
export function checkAnswer(q: Question, given: string | undefined): boolean | null {
  if (q.kind === 'essay' || given == null || !given.trim()) return null
  if (q.kind === 'choice') return given.trim().toUpperCase() === q.answer.trim().toUpperCase()
  if (q.kind === 'truefalse') return trueFalse(given) === trueFalse(q.answer)
  const key = q.answer.split(/[|;/]/).map(normal).filter(Boolean)
  return key.includes(normal(given))
}

export interface ResponseScore {
  points: number
  max: number
  /** Essays answered but not marked yet. */
  pending: number
  /** By question id: right, wrong, or null (essay or no answer). */
  correct: Record<string, boolean | null>
}

export function scoreResponse(a: Assessment, r: AssessmentResponse | undefined): ResponseScore {
  let points = 0
  let pending = 0
  const correct: Record<string, boolean | null> = {}
  for (const q of a.questions) {
    if (q.kind === 'essay') {
      const given = r?.essayPoints[q.id]
      if (given != null) points += Math.max(0, Math.min(q.points, given))
      else if (r?.answers[q.id]?.trim()) pending++
      correct[q.id] = null
      continue
    }
    const ok = checkAnswer(q, r?.answers[q.id])
    correct[q.id] = ok
    if (ok) points += q.points
  }
  return { points, max: assessmentMax(a), pending, correct }
}

/**
 * Quick entry: a line of letters ("BCA TF" or "B,C,A,T,F") read in order into the multiple-choice and
 * true-or-false questions. Short answers and essays are typed in their own boxes.
 */
export function parseAnswerLine(a: Assessment, line: string): Record<string, string> {
  const tokens = line.includes(',') ? line.split(',').map((x) => x.trim()) : [...line.replace(/\s+/g, '')]
  const out: Record<string, string> = {}
  a.questions
    .filter((q) => q.kind === 'choice' || q.kind === 'truefalse')
    .forEach((q, i) => {
      const tk = tokens[i]?.toUpperCase()
      if (tk) out[q.id] = tk
    })
  return out
}

export interface ItemStat {
  question: Question
  /** Learners who answered it, and how many of them got it right. */
  answered: number
  right: number
}

/** How each question went across the class: the hardest items show up at once. */
export function itemAnalysis(a: Assessment, responses: AssessmentResponse[]): ItemStat[] {
  return a.questions.map((question) => {
    let answered = 0
    let right = 0
    for (const r of responses) {
      const ok = checkAnswer(question, r.answers[question.id])
      if (ok == null) continue
      answered++
      if (ok) right++
    }
    return { question, answered, right }
  })
}

export function responsesOf(ws: Workspace, assessmentId: string): AssessmentResponse[] {
  return Object.values(ws.responses).filter((r) => r.assessmentId === assessmentId)
}

export function withAssessment(ws: Workspace, a: Assessment): Workspace {
  const found = ws.assessments.some((x) => x.id === a.id)
  return { ...ws, assessments: found ? ws.assessments.map((x) => (x.id === a.id ? a : x)) : [...ws.assessments, a] }
}

/** Deletes an assessment and the answers recorded for it. Its gradebook task, if sent, stays. */
export function withoutAssessment(ws: Workspace, id: string): Workspace {
  return {
    ...ws,
    assessments: ws.assessments.filter((a) => a.id !== id),
    responses: Object.fromEntries(Object.entries(ws.responses).filter(([, r]) => r.assessmentId !== id)),
  }
}

export function withResponse(ws: Workspace, r: AssessmentResponse): Workspace {
  return { ...ws, responses: { ...ws.responses, [responseId(r.assessmentId, r.learnerId)]: r } }
}

/**
 * Puts the assessment in the gradebook as a task (or updates the task it went to before) and records
 * the score of every learner whose paper is fully checked. Unchecked essays leave the score missing, so
 * the gradebook keeps reminding the teacher.
 */
export function sendToGradebook(ws: Workspace, a: Assessment): Workspace {
  if (isLocked(ws, a.classId, a.period)) throw new Error('This grading period is locked.')
  const taskId = a.taskId && ws.tasks.some((t) => t.id === a.taskId) ? a.taskId : newId('task')
  const task = { id: taskId, classId: a.classId, period: a.period, categoryId: a.categoryId, name: a.title, max: assessmentMax(a), date: a.date }
  const tasks = ws.tasks.some((t) => t.id === taskId) ? ws.tasks.map((t) => (t.id === taskId ? { ...t, ...task } : t)) : [...ws.tasks, task]
  const scores: Record<string, ScoreInfo> = { ...ws.scores }
  for (const r of responsesOf(ws, a.id)) {
    const s = scoreResponse(a, r)
    if (s.pending) continue
    const id = scoreId(taskId, r.learnerId)
    scores[id] = { id, taskId, learnerId: r.learnerId, value: s.points, exempt: false }
  }
  return { ...withAssessment(ws, { ...a, taskId }), tasks, scores }
}
