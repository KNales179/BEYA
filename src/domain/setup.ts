import { EMPTY_EXTRAS, type ClassInfo, type Learner, type SchoolYear, type Section, type Sex, type Teacher, type Workspace } from '../data/types'
import { addDaysISO, parseISODate } from '../lib/dates'

// Setting up a teacher's own workspace: the school year, classes and learners (Plan/01 §6.2–6.5).
// Like the mutations, every change here is a pure function that returns a new workspace.

export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`

const DAY = 86_400_000

/** A school year from its first to its last day, split into four quarters of about the same length. */
export function makeSchoolYear(start: string, end: string): SchoolYear {
  if (!start || !end || end <= start) throw new Error('The school year must end after it starts.')
  const days = Math.round((parseISODate(end).getTime() - parseISODate(start).getTime()) / DAY) + 1
  const startOf = (i: number) => addDaysISO(start, Math.round((days * i) / 4))
  const periods = [0, 1, 2, 3].map((i) => ({ index: i + 1, start: startOf(i), end: i === 3 ? end : addDaysISO(startOf(i + 1), -1) }))
  return { id: newId('sy'), label: `${start.slice(0, 4)}–${end.slice(0, 4)}`, start, end, periods }
}

export function blankWorkspace(teacher: Omit<Teacher, 'id'>, schoolYear: SchoolYear): Workspace {
  return {
    teacher: { id: newId('t'), ...teacher },
    schoolYear,
    sections: [],
    learners: [],
    classes: [],
    tasks: [],
    scores: {},
    attendance: {},
    note: '',
    ...EMPTY_EXTRAS(),
  }
}

export function withTeacher(ws: Workspace, teacher: Teacher): Workspace {
  return { ...ws, teacher }
}

export function withSchoolYear(ws: Workspace, schoolYear: SchoolYear): Workspace {
  return { ...ws, schoolYear }
}

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]
}

/** Adds a class, or saves changes to one, together with its section. */
export function withClass(ws: Workspace, cls: ClassInfo, section: Section): Workspace {
  return { ...ws, sections: upsert(ws.sections, section), classes: upsert(ws.classes, cls) }
}

/**
 * Deletes a class with its tasks, scores and attendance. When no other class uses its section, the
 * section and its learners go too.
 */
export function withoutClass(ws: Workspace, classId: string): Workspace {
  const cls = ws.classes.find((c) => c.id === classId)
  if (!cls) return ws
  const taskIds = new Set(ws.tasks.filter((t) => t.classId === classId).map((t) => t.id))
  const classes = ws.classes.filter((c) => c.id !== classId)
  const sectionUsed = classes.some((c) => c.sectionId === cls.sectionId)
  const learners = sectionUsed ? ws.learners : ws.learners.filter((l) => l.sectionId !== cls.sectionId)
  return {
    ...ws,
    classes,
    sections: sectionUsed ? ws.sections : ws.sections.filter((s) => s.id !== cls.sectionId),
    learners,
    tasks: ws.tasks.filter((t) => !taskIds.has(t.id)),
    scores: Object.fromEntries(Object.entries(ws.scores).filter(([, s]) => !taskIds.has(s.taskId))),
    attendance: Object.fromEntries(Object.entries(ws.attendance).filter(([, a]) => a.classId !== classId)),
  }
}

export function withLearner(ws: Workspace, learner: Learner): Workspace {
  return { ...ws, learners: upsert(ws.learners, learner) }
}

export function withLearners(ws: Workspace, learners: Learner[]): Workspace {
  return learners.reduce(withLearner, ws)
}

/** Removes a learner with their scores and attendance marks. */
export function withoutLearner(ws: Workspace, learnerId: string): Workspace {
  const attendance = Object.fromEntries(
    Object.entries(ws.attendance).map(([id, day]) => {
      const records = { ...day.records }
      delete records[learnerId]
      return [id, { ...day, records }]
    }),
  )
  return {
    ...ws,
    learners: ws.learners.filter((l) => l.id !== learnerId),
    scores: Object.fromEntries(Object.entries(ws.scores).filter(([, s]) => s.learnerId !== learnerId)),
    attendance,
  }
}

export function emptyLearner(sectionId: string): Learner {
  return {
    id: newId('l'),
    sectionId,
    lrn: '',
    lastName: '',
    firstName: '',
    middleName: '',
    suffix: '',
    sex: 'M',
    birthDate: '',
    guardianName: '',
    guardianContact: '',
    schoolIdNumber: '',
  }
}

/** "DELA CRUZ" → "Dela Cruz"; names already in mixed case are kept as typed. */
function tidy(name: string): string {
  const n = name.trim().replace(/\s+/g, ' ')
  return n === n.toUpperCase() ? n.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase()) : n
}

const HEADING = /^(male|female|boys?|girls?)\s*:?$/i
const SEX = /^(m|f|male|female|boy|girl)$/i
const sexOf = (word: string): Sex => (/^(f|female|girl)/i.test(word) ? 'F' : 'M')

/**
 * Reads a class list pasted from Excel or a document: one learner per line, "LAST, First Middle" (or
 * "First Last"), with an optional 12-digit LRN and sex in other columns. "MALE" and "FEMALE" lines set
 * the sex of the names under them, as on a DepEd list.
 */
export function parseLearnerList(text: string, sectionId: string): { learners: Learner[]; unknownSex: number } {
  const learners: Learner[] = []
  let unknownSex = 0
  let current: Sex | null = null
  for (const raw of text.split(/\r?\n/)) {
    const cells = raw
      .split('\t')
      .map((c) => c.trim().replace(/^\d{1,3}[.)]\s+/, ''))
      .filter(Boolean)
    if (!cells.length) continue
    if (cells.length === 1 && HEADING.test(cells[0])) {
      current = sexOf(cells[0])
      continue
    }
    const lrn = cells.find((c) => /^\d{12}$/.test(c)) ?? ''
    const sexCell = cells.find((c) => SEX.test(c))
    const name = cells.filter((c) => c !== lrn && c !== sexCell && /\p{L}/u.test(c)).sort((a, b) => b.length - a.length)[0]
    if (!name) continue
    let lastName: string
    let firstName: string
    let middleName = ''
    if (name.includes(',')) {
      const [last, rest] = [name.slice(0, name.indexOf(',')), name.slice(name.indexOf(',') + 1)]
      const words = rest.trim().split(/\s+/).filter(Boolean)
      lastName = last
      if (words.length > 1) {
        middleName = words.pop()!.replace(/\.$/, '')
      }
      firstName = words.join(' ')
    } else {
      const words = name.split(/\s+/)
      lastName = words.pop() ?? ''
      firstName = words.join(' ')
    }
    const sex = sexCell ? sexOf(sexCell) : current
    if (!sex) unknownSex++
    learners.push({ ...emptyLearner(sectionId), lrn, lastName: tidy(lastName), firstName: tidy(firstName), middleName: tidy(middleName), sex: sex ?? 'M' })
  }
  return { learners, unknownSex }
}

/** A backup file: the whole workspace, as JSON. */
export function makeBackup(ws: Workspace): string {
  return JSON.stringify({ app: 'beya', version: 1, savedAt: new Date().toISOString(), workspace: ws }, null, 1)
}

/** Reads a backup file, or throws if it isn't one. */
export function readBackup(text: string): Workspace {
  const data = JSON.parse(text)
  const ws = data?.workspace
  const ok =
    data?.app === 'beya' &&
    ws?.teacher &&
    Array.isArray(ws.schoolYear?.periods) &&
    ['sections', 'learners', 'classes', 'tasks'].every((k) => Array.isArray(ws[k])) &&
    typeof ws.scores === 'object' &&
    typeof ws.attendance === 'object'
  if (!ok) throw new Error('This is not a BEYA backup file.')
  return { note: '', ...EMPTY_EXTRAS(), ...ws } as Workspace
}
