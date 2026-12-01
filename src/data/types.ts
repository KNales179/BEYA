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
}

export const scoreId = (taskId: string, learnerId: string) => `${taskId}:${learnerId}`
export const attendanceId = (classId: string, date: string) => `${classId}:${date}`
