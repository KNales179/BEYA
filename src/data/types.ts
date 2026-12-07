import type { Category, GradeBand, Scale, Task } from '../lib/grading/engine'

// The teacher's workspace (Plan/02 §7, as the frontend holds it). In Prototype 1 it is the demo, saved
// in IndexedDB; in Prototype 2 the same shapes come from the API. Dates are local 'YYYY-MM-DD' strings
// and times are 'HH:MM'.

export type Sex = 'M' | 'F'
export type SubjectGroup = 'languages' | 'math-science' | 'mapeh-tle'
export type AttendanceStatus = 'present' | 'late' | 'absent'

export interface Teacher {
  id: string
  honorific: string
  firstName: string
  lastName: string
  school: string
}

export interface Period {
  /** 1 to 4. */
  index: number
  start: string
  end: string
}

export interface SchoolYear {
  id: string
  /** e.g. "2026–2027" */
  label: string
  start: string
  end: string
  periods: Period[]
}

export interface Section {
  id: string
  gradeLevel: number
  /** e.g. "Kamagong" */
  name: string
}

export interface Learner {
  id: string
  sectionId: string
  /** DepEd Learner Reference Number, 12 digits. */
  lrn: string
  lastName: string
  firstName: string
  middleName: string
  suffix: string
  sex: Sex
  birthDate: string
  guardianName: string
  guardianContact: string
  /** The school's own ID number, if it uses one. */
  schoolIdNumber: string
}

export interface Meeting {
  /** 1 = Monday … 5 = Friday. */
  day: number
  start: string
  end: string
  room: string
}

/** Which built-in system a class follows (Plan/01 §6.6), or its own. */
export type GradingSystem = 'deped' | 'ched' | 'custom'

export interface GradingSetup {
  system: GradingSystem
  method: 'raw' | 'weighted'
  /** DepEd transmutation, a college 1.00–5.00 table, or the percentage itself. */
  scale: Scale
  decimals: number
  categories: Category[]
  /** The college table, when the scale is 'college'. Schools differ, so it can be edited. */
  bands?: GradeBand[]
}

/** One subject taught to one section in one school year. */
export interface ClassInfo {
  id: string
  sectionId: string
  subject: string
  subjectGroup: SubjectGroup
  schedule: Meeting[]
  setup: GradingSetup
  /** The day the class was added in BEYA; attendance reminders start then. Absent on older classes. */
  createdAt?: string
}

export interface TaskInfo extends Task {
  classId: string
  /** The quarter it belongs to, 1 to 4. */
  period: number
  date: string
}

/** A recorded result. No record at all means the score is missing. */
export interface ScoreInfo {
  id: string
  taskId: string
  learnerId: string
  value: number | null
  exempt: boolean
}

export interface AttendanceRecord {
  status: AttendanceStatus
  note: string
}

/** One class meeting's attendance. Its existence means attendance was taken. */
export interface AttendanceDay {
  id: string
  classId: string
  date: string
  records: Record<string, AttendanceRecord>
}

export interface Workspace {
  teacher: Teacher
  schoolYear: SchoolYear
  sections: Section[]
  learners: Learner[]
  classes: ClassInfo[]
  tasks: TaskInfo[]
  /** By score id (see scoreId). */
  scores: Record<string, ScoreInfo>
  /** By attendance id (see attendanceId). */
  attendance: Record<string, AttendanceDay>
  /** The dashboard's note to self. */
  note: string
  /** Locked grading periods, by lock id (see lockId). */
  locks: Record<string, PeriodLock>
  /** Every lock and unlock, newest last. */
  audit: AuditEntry[]
  assessments: Assessment[]
  /** Each learner's answers to an assessment, by response id (see responseId). */
  responses: Record<string, AssessmentResponse>
  lessons: LessonPlan[]
}

/** A finished grading period (Plan/01 §6.9): its tasks and scores can't change while it is locked. */
export interface PeriodLock {
  id: string
  classId: string
  period: number
  lockedAt: string
  /** The grading setup the grades were worked out with, kept exactly as it was. */
  setup: GradingSetup
  /** Each learner's grade when the period was locked. */
  grades: Record<string, number | null>
}

export interface AuditEntry {
  id: string
  at: string
  classId: string
  period: number
  action: 'lock' | 'unlock'
  reason: string
}

export type QuestionKind = 'choice' | 'truefalse' | 'identification' | 'essay'

export interface Question {
  id: string
  kind: QuestionKind
  prompt: string
  /** The options of a multiple-choice question, in order (A, B, C …). */
  choices: string[]
  /** The key: a letter for multiple choice, "T"/"F", the expected words for identification; empty for essay. */
  answer: string
  points: number
}

/** A quiz or test (Stage 2): questions with an answer key, checked against each learner's answers. */
export interface Assessment {
  id: string
  classId: string
  period: number
  title: string
  date: string
  instructions: string
  /** The gradebook category its scores go into. */
  categoryId: string
  /** The gradebook task it writes scores to, once sent. */
  taskId: string | null
  questions: Question[]
}

export interface AssessmentResponse {
  id: string
  assessmentId: string
  learnerId: string
  /** By question id. */
  answers: Record<string, string>
  /** Points the teacher gave for essays, by question id. */
  essayPoints: Record<string, number>
}

/** One lesson found in a module or textbook, and how many meetings it gets. */
export interface LessonUnit {
  id: string
  title: string
  /** The lesson's text, or the start of it. */
  text: string
  /** Pages in the source, e.g. "12–18", when known. */
  pages: string
  meetings: number
}

export interface LessonPlanEntry {
  date: string
  unitId: string
  /** Which meeting of the unit this is (1-based), of `parts`. */
  part: number
  parts: number
  done: boolean
  notes: string
}

/** A module or textbook spread over a class's meetings between two dates (Plan/01 §12). */
export interface LessonPlan {
  id: string
  classId: string
  title: string
  /** The uploaded file's name, or "Pasted text". */
  source: string
  start: string
  end: string
  /** Days to skip, such as holidays and exams. */
  skip: string[]
  units: LessonUnit[]
  entries: LessonPlanEntry[]
  createdAt: string
}

export const scoreId = (taskId: string, learnerId: string) => `${taskId}:${learnerId}`
export const attendanceId = (classId: string, date: string) => `${classId}:${date}`
export const lockId = (classId: string, period: number) => `${classId}:${period}`
export const responseId = (assessmentId: string, learnerId: string) => `${assessmentId}:${learnerId}`

/** The parts added after Prototype 1's first release, empty; older saved data and backups get these. */
export const EMPTY_EXTRAS = (): Pick<Workspace, 'locks' | 'audit' | 'assessments' | 'responses' | 'lessons'> => ({
  locks: {},
  audit: [],
  assessments: [],
  responses: {},
  lessons: [],
})
