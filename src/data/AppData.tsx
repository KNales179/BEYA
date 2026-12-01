import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as db from '../db/database'
import { buildDemo, DEMO_VERSION } from '../sample/demo'
import {
  scoreIdsOfTask,
  withAllPresent,
  withAttendance,
  withDecimals,
  withExempt,
  withNote,
  withoutTask,
  withScore,
  withSetup,
  withTask,
} from './mutations'
import { attendanceId, scoreId, type AttendanceRecord, type GradingSetup, type TaskInfo, type Workspace } from './types'

// The app's data layer for Prototype 1 (Plan/02 §4.2). The workspace lives in memory while the app is
// open and every change is written straight to IndexedDB, so a reload or a closed tab loses nothing.
// In Prototype 2 the same actions will call the API instead.

export type Status = 'loading' | 'signedOut' | 'ready'

export interface Actions {
  setScore: (taskId: string, learnerId: string, value: number | null) => void
  setExempt: (taskId: string, learnerId: string, exempt: boolean) => void
  saveTask: (task: TaskInfo) => void
  deleteTask: (taskId: string) => void
  saveSetup: (classId: string, setup: GradingSetup) => void
  setAllDecimals: (decimals: number) => void
  setAttendance: (classId: string, date: string, learnerId: string, record: AttendanceRecord) => void
  markAllPresent: (classId: string, date: string) => void
  saveNote: (note: string) => void
}

interface AppValue {
  status: Status
  ws: Workspace | null
  actions: Actions
  signInDemo: () => Promise<void>
  signOut: () => Promise<void>
  resetDemo: () => Promise<void>
  /** Text typed into a score box that isn't a valid score yet, kept so it survives moving between pages. */
  drafts: Record<string, string>
  setDraft: (key: string, text: string | null) => void
}

const AppContext = createContext<AppValue | null>(null)

/** Puts a fresh copy of the demo on this device and signs in to it. */
async function seedDemo(): Promise<Workspace> {
  const demo = buildDemo(new Date())
  await db.wipeDevice()
  await db.saveWorkspace(demo)
  await db.setSession({ teacherId: demo.teacher.id, demo: true, signedInAt: new Date().toISOString(), demoVersion: DEMO_VERSION })
  return demo
}

function report(error: unknown) {
  console.error('BEYA could not save this change on the device.', error)
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [ws, setWs] = useState<Workspace | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const wsRef = useRef<Workspace | null>(null)

  const load = useCallback((next: Workspace | null) => {
    wsRef.current = next
    setWs(next)
    setStatus(next ? 'ready' : 'signedOut')
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const session = await db.getSession()
        // An older demo (from before the sample workspace changed) is replaced with the current one.
        if (session?.demo && session.demoVersion !== DEMO_VERSION) {
          const demo = await seedDemo()
          if (!cancelled) load(demo)
          return
        }
        const saved = session ? await db.loadWorkspace() : null
        if (!cancelled) load(saved)
      } catch (error) {
        console.error('BEYA could not open its saved data.', error)
        if (!cancelled) load(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [load])

  /** Applies a change in memory now, then saves the changed records. */
  const apply = useCallback((change: (w: Workspace) => Workspace, save: (next: Workspace, prev: Workspace) => Promise<unknown>) => {
    const prev = wsRef.current
    if (!prev) return
    const next = change(prev)
    wsRef.current = next
    setWs(next)
    save(next, prev).catch(report)
  }, [])

  const actions = useMemo<Actions>(
    () => ({
      setScore: (taskId, learnerId, value) =>
        apply(
          (w) => withScore(w, taskId, learnerId, value),
          (next) => {
            const s = next.scores[scoreId(taskId, learnerId)]
            return s ? db.putScore(s) : db.deleteScores([scoreId(taskId, learnerId)])
          },
        ),
      setExempt: (taskId, learnerId, exempt) =>
        apply(
          (w) => withExempt(w, taskId, learnerId, exempt),
          (next) => {
            const s = next.scores[scoreId(taskId, learnerId)]
            return s ? db.putScore(s) : db.deleteScores([scoreId(taskId, learnerId)])
          },
        ),
      saveTask: (task) => apply((w) => withTask(w, task), () => db.putTask(task)),
      deleteTask: (taskId) =>
        apply(
          (w) => withoutTask(w, taskId),
          (_next, prev) => Promise.all([db.deleteTask(taskId), db.deleteScores(scoreIdsOfTask(prev, taskId))]),
        ),
      saveSetup: (classId, setup) =>
        apply(
          (w) => withSetup(w, classId, setup),
          (next) => db.putClass(next.classes.find((c) => c.id === classId)!),
        ),
      setAllDecimals: (decimals) =>
        apply(
          (w) => withDecimals(w, decimals),
          (next) => Promise.all(next.classes.map((c) => db.putClass(c))),
        ),
      setAttendance: (classId, date, learnerId, record) =>
        apply(
          (w) => withAttendance(w, classId, date, learnerId, record),
          (next) => db.putAttendance(next.attendance[attendanceId(classId, date)]),
        ),
      markAllPresent: (classId, date) =>
        apply(
          (w) => withAllPresent(w, classId, date),
          (next) => db.putAttendance(next.attendance[attendanceId(classId, date)]),
        ),
      saveNote: (note) => apply((w) => withNote(w, note), () => db.putNote(note)),
    }),
    [apply],
  )

  const signInDemo = useCallback(async () => {
    const demo = await seedDemo()
    setDrafts({})
    load(demo)
  }, [load])

  const signOut = useCallback(async () => {
    await db.wipeDevice()
    setDrafts({})
    load(null)
  }, [load])

  const resetDemo = signInDemo

  const setDraft = useCallback((key: string, text: string | null) => {
    setDrafts((d) => {
      if (text === null) {
        if (!(key in d)) return d
        const next = { ...d }
        delete next[key]
        return next
      }
      return d[key] === text ? d : { ...d, [key]: text }
    })
  }, [])

  const value = useMemo(
    () => ({ status, ws, actions, signInDemo, signOut, resetDemo, drafts, setDraft }),
    [status, ws, actions, signInDemo, signOut, resetDemo, drafts, setDraft],
  )
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppValue {
  const value = useContext(AppContext)
  if (!value) throw new Error('useApp needs <AppDataProvider> around it.')
  return value
}

/** The signed-in workspace and its actions. Only for pages inside the signed-in routes. */
export function useWorkspace(): { ws: Workspace } & Actions {
  const { ws, actions } = useApp()
  if (!ws) throw new Error('useWorkspace is only for signed-in pages.')
  return { ws, ...actions }
}
