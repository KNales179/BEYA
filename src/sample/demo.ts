import { addDays, minutesOf, mondayOf, nowMinutes, toISODate } from '../lib/dates'
import { withAssessment, withResponse } from '../domain/assessments'
import { fitToDates, planDates, scheduleLessons, withLessonPlan } from '../domain/lessons'
import { withLock } from '../domain/locks'
import { depedSetup } from '../domain/systems'
import {
  EMPTY_EXTRAS,
  responseId,
  type Assessment,
  type LessonUnit,
  attendanceId,
  scoreId,
  type AttendanceDay,
  type AttendanceRecord,
  type ClassInfo,
  type Learner,
  type Period,
  type ScoreInfo,
  type Section,
  type TaskInfo,
  type Workspace,
} from '../data/types'
import { ABSENCE_NOTES, FEMALE_NAMES, MALE_NAMES, SURNAMES } from './names'

// Ma'am Bea's demo workspace (Plan/03 §3). It is built around today's date, so it always looks like a
// quarter in progress: today falls in week 5 of Quarter 2, Quarter 1 is finished and fully scored,
// Quarter 2 is scored up to today with a few scores still missing, and attendance was taken for every
// past meeting but one. The same day always gives the same workspace.

const SEED = 20261201
const LEARNERS_PER_SECTION = 32
const WEEKS_PER_QUARTER = 10

/** Bumped whenever the demo changes shape, so a saved older demo is rebuilt on the next start. */
export const DEMO_VERSION = 3

type Cat = 'ww' | 'pt' | 'qa'
interface TaskPlan {
  cat: Cat
  name: string
  max: number
  week: number
  /** 1 = Monday. */
  day: number
  weight?: number
}

const MATH_Q1: TaskPlan[] = [
  { cat: 'ww', name: 'Quiz 1 · Arithmetic sequences', max: 20, week: 1, day: 3 },
  { cat: 'pt', name: 'Pattern poster', max: 50, week: 2, day: 5 },
  { cat: 'ww', name: 'Quiz 2 · Geometric sequences', max: 25, week: 3, day: 3 },
  { cat: 'ww', name: 'Quiz 3 · Series', max: 15, week: 5, day: 3 },
  { cat: 'ww', name: 'Long quiz · Polynomials', max: 40, week: 8, day: 4 },
  { cat: 'pt', name: 'Problem-solving portfolio', max: 50, week: 9, day: 2 },
  { cat: 'qa', name: 'First quarterly exam', max: 50, week: 10, day: 3 },
]
const MATH_Q2: TaskPlan[] = [
  { cat: 'ww', name: 'Quiz 1 · Polynomial functions', max: 20, week: 1, day: 4 },
  { cat: 'pt', name: 'Graphing activity', max: 40, week: 2, day: 5 },
  { cat: 'ww', name: 'Quiz 2 · Arcs and angles', max: 25, week: 3, day: 2 },
  { cat: 'pt', name: 'Circle model', max: 50, week: 4, day: 4 },
  { cat: 'ww', name: 'Quiz 3 · Chords and secants', max: 20, week: 5, day: 1 },
]
const SCIENCE_Q1: TaskPlan[] = [
  { cat: 'ww', name: 'Quiz 1 · Respiratory system', max: 20, week: 1, day: 4 },
  { cat: 'pt', name: 'Lung model', max: 50, week: 2, day: 4 },
  { cat: 'ww', name: 'Quiz 2 · Circulatory system', max: 20, week: 3, day: 2 },
  { cat: 'ww', name: 'Quiz 3 · Non-Mendelian inheritance', max: 25, week: 6, day: 3 },
  { cat: 'pt', name: 'Lab report · Heart rate', max: 40, week: 7, day: 1 },
  { cat: 'ww', name: 'Long quiz · Biodiversity', max: 40, week: 8, day: 2 },
  { cat: 'qa', name: 'First quarterly exam', max: 50, week: 10, day: 2 },
]
const SCIENCE_Q2: TaskPlan[] = [
  { cat: 'ww', name: 'Quiz 1 · Electron configuration', max: 20, week: 1, day: 3 },
  { cat: 'pt', name: 'Molecule model', max: 50, week: 2, day: 4 },
  { cat: 'ww', name: 'Quiz 2 · Ionic bonding', max: 25, week: 3, day: 1 },
  { cat: 'ww', name: 'Quiz 3 · Covalent bonding', max: 20, week: 4, day: 4 },
  { cat: 'pt', name: 'Lab report · Conductivity', max: 40, week: 5, day: 1 },
]
/** Molave's teacher weights the big project more than the lab report (the task-weights method). */
const weighted = (plans: TaskPlan[], weights: Record<string, number>) => plans.map((p) => (p.name in weights ? { ...p, weight: weights[p.name] } : p))

interface ClassPlan {
  key: string
  gradeLevel: number
  section: string
  subject: string
  days: number[]
  start: string
  end: string
  room: string
  method: 'raw' | 'weighted'
  q1: TaskPlan[]
  q2: TaskPlan[]
  /** Share of learners whose newest Quarter 2 score isn't in yet. */
  recentMissing: number
  /** Older Quarter 2 scores still missing (absent, no make-up yet). */
  olderMissing: number
}

const PLANS: ClassPlan[] = [
  { key: 'kam', gradeLevel: 10, section: 'Kamagong', subject: 'Mathematics', days: [1, 2, 3, 4, 5], start: '07:30', end: '08:30', room: 'Room 204', method: 'raw', q1: MATH_Q1, q2: MATH_Q2, recentMissing: 0.15, olderMissing: 2 },
  { key: 'nar', gradeLevel: 10, section: 'Narra', subject: 'Mathematics', days: [1, 2, 3, 4, 5], start: '09:45', end: '10:45', room: 'Room 204', method: 'raw', q1: MATH_Q1, q2: MATH_Q2, recentMissing: 0, olderMissing: 1 },
  { key: 'aca', gradeLevel: 9, section: 'Acacia', subject: 'Science', days: [1, 2, 3, 4], start: '13:00', end: '14:00', room: 'Science Lab 2', method: 'raw', q1: SCIENCE_Q1, q2: SCIENCE_Q2, recentMissing: 0.35, olderMissing: 1 },
  {
    key: 'mol', gradeLevel: 9, section: 'Molave', subject: 'Science', days: [1, 2, 3, 4], start: '14:00', end: '15:00', room: 'Science Lab 2', method: 'weighted',
    q1: weighted(SCIENCE_Q1, { 'Lung model': 60 }), q2: weighted(SCIENCE_Q2, { 'Molecule model': 70 }), recentMissing: 0.1, olderMissing: 0,
  },
]
/** The class whose most recent past meeting has no attendance yet. */
const UNTAKEN_CLASS = 'aca'

/** A small seeded random number generator, so the demo is the same every time. */
function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let x = Math.imul(a ^ (a >>> 15), a | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

const pad = (n: number, width: number) => String(n).padStart(width, '0')
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

export function buildDemo(today: Date): Workspace {
  const rand = mulberry32(SEED)
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]
  const shuffled = <T,>(list: readonly T[]): T[] => {
    const out = [...list]
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }
  const todayIso = toISODate(today)

  // Quarters of ten weeks each, Monday to Friday, with today in week 5 of Quarter 2.
  const q2Start = addDays(mondayOf(today), -28)
  const quarterStart = (index: number) => addDays(q2Start, (index - 2) * WEEKS_PER_QUARTER * 7)
  const periods: Period[] = [1, 2, 3, 4].map((index) => ({
    index,
    start: toISODate(quarterStart(index)),
    end: toISODate(addDays(quarterStart(index), (WEEKS_PER_QUARTER - 1) * 7 + 4)),
  }))
  const syStart = quarterStart(1)
  const syStartYear = syStart.getFullYear()
  const syEndYear = addDays(quarterStart(4), (WEEKS_PER_QUARTER - 1) * 7 + 4).getFullYear()

  const sections: Section[] = []
  const learners: Learner[] = []
  const classes: ClassInfo[] = []
  const tasks: TaskInfo[] = []
  const scores: Record<string, ScoreInfo> = {}
  const attendance: Record<string, AttendanceDay> = {}
  let lrnSeq = 101

  for (const plan of PLANS) {
    const sectionId = `sec-${plan.key}`
    const classId = `cls-${plan.key}`
    sections.push({ id: sectionId, gradeLevel: plan.gradeLevel, name: plan.section })

    // Learners: male first, then female, as the DepEd class record lists them.
    const maleCount = 14 + Math.floor(rand() * 5)
    const firstNames = [...shuffled(MALE_NAMES).slice(0, maleCount), ...shuffled(FEMALE_NAMES).slice(0, LEARNERS_PER_SECTION - maleCount)]
    const roster: Learner[] = firstNames.map((firstName, i) => {
      const sex = i < maleCount ? ('M' as const) : ('F' as const)
      const lastName = pick(SURNAMES)
      let middleName = pick(SURNAMES)
      while (middleName === lastName) middleName = pick(SURNAMES)
      const birthYear = syStartYear - (plan.gradeLevel + 5) - (rand() < 0.3 ? 1 : 0)
      const guardianFirst = rand() < 0.8 ? pick(FEMALE_NAMES) : pick(MALE_NAMES)
      return {
        id: `${plan.key}-${pad(i + 1, 2)}`,
        sectionId,
        lrn: `305412${String(syStartYear - (plan.gradeLevel - 1)).slice(2)}${pad(lrnSeq++, 4)}`,
        lastName,
        firstName,
        middleName,
        suffix: sex === 'M' && rand() < 0.06 ? 'Jr.' : '',
        sex,
        birthDate: `${birthYear}-${pad(1 + Math.floor(rand() * 12), 2)}-${pad(1 + Math.floor(rand() * 28), 2)}`,
        guardianName: `${guardianFirst} ${lastName}`,
        guardianContact: `09${pick(['17', '18', '19', '20', '27', '45', '56', '77', '95', '98'])} ${pad(Math.floor(rand() * 1000), 3)} ${pad(Math.floor(rand() * 10000), 4)}`,
        schoolIdNumber: `${syStartYear - (plan.gradeLevel - 7)}-${pad(lrnSeq, 4)}`,
      }
    })
    learners.push(...roster)

    // How well each learner tends to do. Two learners per class are struggling.
    const struggling = new Set(shuffled(roster.map((l) => l.id)).slice(0, 2))
    const ability = new Map(
      roster.map((l) => [l.id, struggling.has(l.id) ? 0.42 + rand() * 0.1 : 0.6 + ((rand() + rand()) / 2) * 0.36]),
    )

    classes.push({
      id: classId,
      sectionId,
      subject: plan.subject,
      subjectGroup: 'math-science',
      schedule: plan.days.map((day) => ({ day, start: plan.start, end: plan.end, room: plan.room })),
      // DepEd Order No. 8, s. 2015: Mathematics and Science use 40 / 40 / 20. Molave keeps the DepEd
      // categories but weights its tasks, so it counts as its own (custom) setup.
      setup: plan.method === 'weighted' ? { ...depedSetup('math-science'), system: 'custom', method: 'weighted' } : depedSetup('math-science'),
    })

    const score = (task: TaskInfo, learnerId: string, ease: number) => {
      const bias = task.categoryId === 'pt' ? 0.06 : task.categoryId === 'qa' ? -0.04 : 0
      const p = clamp((ability.get(learnerId) ?? 0.75) + bias + ease + (rand() - 0.5) * 0.2, 0.08, 1)
      return Math.round(task.max * p)
    }
    const record = (taskId: string, learnerId: string, value: number | null, exempt = false) => {
      const id = scoreId(taskId, learnerId)
      scores[id] = { id, taskId, learnerId, value, exempt }
    }

    for (const [period, plans] of [[1, plan.q1], [2, plan.q2]] as const) {
      const made = plans.map((p, n): TaskInfo => ({
        id: `${plan.key}-q${period}-${n + 1}`,
        classId,
        period,
        categoryId: p.cat,
        name: p.name,
        max: p.max,
        date: toISODate(addDays(quarterStart(period), (p.week - 1) * 7 + (p.day - 1))),
        ...(p.weight != null ? { weight: p.weight } : {}),
      }))
      tasks.push(...made)
      const newest = made[made.length - 1]
      const olderMissing = new Set<string>()
      if (period === 2) {
        while (olderMissing.size < plan.olderMissing) olderMissing.add(scoreId(pick(made.slice(0, -1)).id, pick(roster).id))
      }
      for (const task of made) {
        const ease = (rand() - 0.5) * 0.1
        for (const l of roster) {
          const value = score(task, l.id, ease)
          if (period === 2 && task === newest && rand() < plan.recentMissing) continue
          if (olderMissing.has(scoreId(task.id, l.id))) continue
          record(task.id, l.id, value)
        }
      }
    }

    // One learner who didn't take a Quarter 1 quiz was marked zero, and one is exempt from a
    // Quarter 2 quiz (hospitalised that week).
    if (plan.key === 'kam') {
      const weakest = [...roster].sort((a, b) => (ability.get(a.id) ?? 0) - (ability.get(b.id) ?? 0))[0]
      record(`${plan.key}-q1-4`, weakest.id, 0)
      record(`${plan.key}-q2-1`, roster[4].id, null, true)
    }

    // Attendance for every meeting before today except the most recent one of one class, and for
    // today's meetings that have already ended (the class in progress is still to be taken).
    const meetingDates: string[] = []
    for (let d = syStart; toISODate(d) < todayIso; d = addDays(d, 1)) {
      if (plan.days.includes(d.getDay())) meetingDates.push(toISODate(d))
    }
    const skipped = plan.key === UNTAKEN_CLASS ? meetingDates[meetingDates.length - 1] : undefined
    const endedToday = plan.days.includes(today.getDay()) && minutesOf(plan.end) <= nowMinutes(today)
    for (const date of endedToday ? [...meetingDates, todayIso] : meetingDates) {
      const records: Record<string, AttendanceRecord> = {}
      for (const l of roster) {
        const r = rand()
        const absentChance = struggling.has(l.id) ? 0.12 : 0.03
        if (r < absentChance) records[l.id] = { status: 'absent', note: rand() < 0.4 ? pick(ABSENCE_NOTES) : '' }
        else if (r < absentChance + 0.04) records[l.id] = { status: 'late', note: '' }
        else records[l.id] = { status: 'present', note: '' }
      }
      if (date === skipped) continue
      const id = attendanceId(classId, date)
      attendance[id] = { id, classId, date, records }
    }
  }

  const base: Workspace = {
    teacher: { id: 't-bea', honorific: "Ma'am", firstName: 'Bea', lastName: 'Cruz', school: 'Rizal National High School' },
    schoolYear: { id: `sy-${syStartYear}`, label: `${syStartYear}–${syEndYear}`, start: toISODate(syStart), end: periods[3].end, periods },
    sections,
    learners,
    classes,
    tasks,
    scores,
    attendance,
    note: 'Bring the compasses for 10 – Narra’s circle model.',
    ...EMPTY_EXTRAS(),
  }
  return withDemoExtras(base, todayIso, rand)
}

/**
 * The Stage 2–5 parts of the demo: the finished first quarter locked, a quiz for Kamagong with every
 * learner's answers (not yet sent to the gradebook), and a lesson plan for Narra over the second quarter.
 */
function withDemoExtras(ws: Workspace, todayIso: string, rand: () => number): Workspace {
  const [q1, q2] = ws.schoolYear.periods
  let out = ws
  if (q1.end < todayIso) for (const c of ws.classes) out = withLock(out, c.id, 1, `${q1.end}T17:00:00.000Z`)
  // Fixed log ids, so the demo is the same every time it's built for the same day.
  out = { ...out, audit: out.audit.map((e) => ({ ...e, id: `log-${e.classId}-${e.period}` })) }

  const kam = ws.classes.find((c) => c.id === 'cls-kam')!
  const KEY = ['B', 'C', 'A', 'D', 'B', 'A', 'C', 'D']
  const prompts = [
    'A line that touches a circle at exactly one point is a…',
    'A chord that passes through the centre is the…',
    'Two chords equally far from the centre are…',
    'The perpendicular from the centre to a chord…',
    'The measure of an inscribed angle is ___ its intercepted arc.',
    'A segment from the centre to a point on the circle is a…',
    'A line that cuts a circle at two points is a…',
    'The longest chord of a circle is its…',
  ]
  const choices = [
    ['secant', 'tangent', 'chord', 'radius'],
    ['radius', 'secant', 'diameter', 'arc'],
    ['congruent', 'parallel', 'perpendicular', 'unequal'],
    ['doubles it', 'is a tangent', 'meets it at an end', 'bisects it'],
    ['twice', 'half', 'equal to', 'a third of'],
    ['radius', 'chord', 'tangent', 'secant'],
    ['tangent', 'radius', 'secant', 'diameter'],
    ['radius', 'arc', 'tangent', 'diameter'],
  ]
  const quiz: Assessment = {
    id: 'as-kam-q4',
    classId: kam.id,
    period: 2,
    title: 'Quiz 4 · Chords and secants',
    date: todayIso < q2.end ? todayIso : q2.end,
    instructions: 'Read each question carefully. Write the letter of the correct answer.',
    categoryId: 'ww',
    taskId: null,
    questions: [
      ...prompts.map((prompt, i) => ({ id: `q${i + 1}`, kind: 'choice' as const, prompt, choices: choices[i], answer: KEY[i], points: 1 })),
      { id: 'q9', kind: 'truefalse', prompt: 'Every diameter is a chord.', choices: [], answer: 'T', points: 1 },
      { id: 'q10', kind: 'truefalse', prompt: 'A tangent passes through the centre of the circle.', choices: [], answer: 'F', points: 1 },
    ],
  }
  out = withAssessment(out, quiz)
  for (const l of out.learners.filter((x) => x.sectionId === kam.sectionId)) {
    const skill = 0.55 + rand() * 0.4
    const answers: Record<string, string> = {}
    quiz.questions.forEach((q, i) => {
      const right = rand() < skill - (i === 3 ? 0.35 : 0)
      answers[q.id] = q.kind === 'truefalse' ? (right ? q.answer : q.answer === 'T' ? 'F' : 'T') : right ? q.answer : 'ABCD'[(LETTERS_INDEX(q.answer) + 1 + Math.floor(rand() * 3)) % 4]
    })
    out = withResponse(out, { id: responseId(quiz.id, l.id), assessmentId: quiz.id, learnerId: l.id, answers, essayPoints: {} })
  }

  const nar = ws.classes.find((c) => c.id === 'cls-nar')!
  const units: LessonUnit[] = [
    { id: 'u-arcs', title: 'Lesson 1: Arcs and central angles', text: 'Central angles, arcs and their measures; adding arcs.', pages: '1–8', meetings: 3 },
    { id: 'u-insc', title: 'Lesson 2: Inscribed angles', text: 'Inscribed angles and their intercepted arcs.', pages: '9–15', meetings: 3 },
    { id: 'u-chords', title: 'Lesson 3: Chords and their properties', text: 'Congruent chords, the perpendicular from the centre.', pages: '16–24', meetings: 4 },
    { id: 'u-tan', title: 'Lesson 4: Tangents and secants', text: 'Tangent lines, secant lines and the angles they form.', pages: '25–33', meetings: 4 },
    { id: 'u-prob', title: 'Lesson 5: Problems involving circles', text: 'Solving real-life problems with circle relationships.', pages: '34–40', meetings: 3 },
  ]
  const dates = planDates(nar, q2.start, q2.end, [])
  const entries = scheduleLessons(fitToDates(units, dates.length), dates).entries.map((e) => ({ ...e, done: e.date < todayIso }))
  out = withLessonPlan(out, {
    id: 'plan-nar-m3',
    classId: nar.id,
    title: 'Mathematics 10 · Quarter 2 Module 3: Circles',
    source: 'Math10_Q2_Module3.pdf',
    start: q2.start,
    end: q2.end,
    skip: [],
    units: fitToDates(units, dates.length),
    entries,
    createdAt: `${q2.start}T08:00:00.000Z`,
  })
  return out
}

const LETTERS_INDEX = (letter: string) => 'ABCD'.indexOf(letter)
