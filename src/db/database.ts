import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { EMPTY_EXTRAS, type AttendanceDay, type ClassInfo, type Learner, type SchoolYear, type ScoreInfo, type Section, type TaskInfo, type Teacher, type Workspace } from '../data/types'

// BEYA's database on the device (IndexedDB). In Prototype 1 it holds the demo workspace; from
// Prototype 2 it holds the read-only offline copy (Plan/02 §4). Signing out deletes all of it, because
// teachers share devices.

export interface Session {
  teacherId: string
  demo: boolean
  signedInAt: string
  /** For the demo: which version of the sample workspace was saved (see DEMO_VERSION). */
  demoVersion?: number
  /** Signed in with a BEYA account (Prototype 2): the server copy's revision, and unsent changes. */
  account?: { email: string; revision: number; pending: boolean }
}

interface BeyaDB extends DBSchema {
  meta: { key: string; value: unknown }
  sections: { key: string; value: Section }
  learners: { key: string; value: Learner }
  classes: { key: string; value: ClassInfo }
  tasks: { key: string; value: TaskInfo }
  scores: { key: string; value: ScoreInfo }
  attendance: { key: string; value: AttendanceDay }
}

const NAME = 'beya'
const VERSION = 1
const RECORD_STORES = ['sections', 'learners', 'classes', 'tasks', 'scores', 'attendance'] as const

let connection: Promise<IDBPDatabase<BeyaDB>> | null = null

function db(): Promise<IDBPDatabase<BeyaDB>> {
  if (!connection) {
    connection = openDB<BeyaDB>(NAME, VERSION, {
      upgrade(database) {
        database.createObjectStore('meta')
        for (const store of RECORD_STORES) database.createObjectStore(store, { keyPath: 'id' })
      },
      // Another tab is deleting the database (sign-out): let go so it can.
      blocking() {
        void close()
      },
    })
  }
  return connection
}

async function close() {
  const open = connection
  connection = null
  if (open) (await open).close()
}

/** Replaces everything on the device with this workspace. */
export async function saveWorkspace(ws: Workspace): Promise<void> {
  const database = await db()
  const tx = database.transaction(['meta', ...RECORD_STORES], 'readwrite')
  const meta = tx.objectStore('meta')
  const sections = tx.objectStore('sections')
  const learners = tx.objectStore('learners')
  const classes = tx.objectStore('classes')
  const tasks = tx.objectStore('tasks')
  const scores = tx.objectStore('scores')
  const attendance = tx.objectStore('attendance')
  const writes: Promise<unknown>[] = [
    sections.clear(),
    learners.clear(),
    classes.clear(),
    tasks.clear(),
    scores.clear(),
    attendance.clear(),
    meta.put(ws.teacher, 'teacher'),
    meta.put(ws.schoolYear, 'schoolYear'),
    meta.put(ws.note, 'note'),
    ...EXTRA_KEYS.map((k) => meta.put(ws[k], k)),
  ]
  ws.sections.forEach((x) => writes.push(sections.put(x)))
  ws.learners.forEach((x) => writes.push(learners.put(x)))
  ws.classes.forEach((x) => writes.push(classes.put(x)))
  ws.tasks.forEach((x) => writes.push(tasks.put(x)))
  Object.values(ws.scores).forEach((x) => writes.push(scores.put(x)))
  Object.values(ws.attendance).forEach((x) => writes.push(attendance.put(x)))
  await Promise.all([...writes, tx.done])
}

/** The parts of the workspace kept whole under one key each (added after the first release). */
const EXTRA_KEYS = ['locks', 'audit', 'assessments', 'responses', 'lessons'] as const
type ExtraKey = (typeof EXTRA_KEYS)[number]

/** Saves one of the whole-value parts (locks, assessments …). */
export async function putExtra<K extends ExtraKey>(key: K, value: Workspace[K]): Promise<void> {
  await (await db()).put('meta', value, key)
}

/** The workspace saved on this device, or null when there is none. */
export async function loadWorkspace(): Promise<Workspace | null> {
  const database = await db()
  const teacher = (await database.get('meta', 'teacher')) as Teacher | undefined
  if (!teacher) return null
  const [schoolYear, note, sections, learners, classes, tasks, scores, attendance] = await Promise.all([
    database.get('meta', 'schoolYear') as Promise<SchoolYear>,
    database.get('meta', 'note') as Promise<string | undefined>,
    database.getAll('sections'),
    database.getAll('learners'),
    database.getAll('classes'),
    database.getAll('tasks'),
    database.getAll('scores'),
    database.getAll('attendance'),
  ])
  const extras = EMPTY_EXTRAS()
  for (const k of EXTRA_KEYS) {
    const v = await database.get('meta', k)
    if (v !== undefined) (extras as Record<string, unknown>)[k] = v
  }
  return {
    ...extras,
    teacher,
    schoolYear,
    sections,
    learners,
    classes,
    tasks,
    scores: Object.fromEntries(scores.map((s) => [s.id, s])),
    attendance: Object.fromEntries(attendance.map((a) => [a.id, a])),
    note: note ?? '',
  }
}

export async function putScore(score: ScoreInfo): Promise<void> {
  await (await db()).put('scores', score)
}

export async function deleteScores(ids: string[]): Promise<void> {
  const tx = (await db()).transaction('scores', 'readwrite')
  await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done])
}

export async function putTask(task: TaskInfo): Promise<void> {
  await (await db()).put('tasks', task)
}

export async function deleteTask(id: string): Promise<void> {
  await (await db()).delete('tasks', id)
}

export async function putClass(cls: ClassInfo): Promise<void> {
  await (await db()).put('classes', cls)
}

export async function putAttendance(day: AttendanceDay): Promise<void> {
  await (await db()).put('attendance', day)
}

export async function putNote(note: string): Promise<void> {
  await (await db()).put('meta', note, 'note')
}

export async function getSession(): Promise<Session | null> {
  return ((await (await db()).get('meta', 'session')) as Session | undefined) ?? null
}

export async function setSession(session: Session): Promise<void> {
  await (await db()).put('meta', session, 'session')
}

/** Deletes BEYA's whole database from this device (sign-out, reset). */
export async function wipeDevice(): Promise<void> {
  await close()
  await deleteDB(NAME)
}
