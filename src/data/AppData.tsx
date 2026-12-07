import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as db from '../db/database'
import { ApiError, auth, workspaceApi, type ApiUser } from './api'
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
import { sendToGradebook, withAssessment, withoutAssessment, withResponse } from '../domain/assessments'
import { withoutLessonPlan, withLessonPlan } from '../domain/lessons'
import { isLocked, taskLocked, withLock, withUnlock } from '../domain/locks'
import { blankWorkspace, withClass, withLearners, withoutClass, withoutLearner, withSchoolYear, withTeacher } from '../domain/setup'
import { EMPTY_EXTRAS, attendanceId, scoreId, type Assessment, type AssessmentResponse, type AttendanceRecord, type ClassInfo, type LessonPlan, type GradingSetup, type Learner, type SchoolYear, type Section, type TaskInfo, type Teacher, type Workspace } from './types'

// The app's data layer for Prototype 1 (Plan/02 §4.2). The workspace lives in memory while the app is
// open and every change is written straight to IndexedDB, so a reload or a closed tab loses nothing.
// In Prototype 2 the same actions will call the API instead.

export type Status = 'loading' | 'signedOut' | 'ready'

/** Where the account's work stands against the server. 'local' when there is no account (demo, this device only). */
export type SyncStatus = 'local' | 'saved' | 'saving' | 'offline' | 'conflict' | 'expired' | 'error'

export interface SignUpInput {
  honorific: string
  firstName: string
  lastName: string
  school: string
  email: string
  password: string
  inviteCode: string
  schoolYear: SchoolYear
}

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
  saveTeacher: (teacher: Teacher) => void
  saveSchoolYear: (schoolYear: SchoolYear) => void
  saveClass: (cls: ClassInfo, section: Section) => void
  deleteClass: (classId: string) => void
  saveLearners: (learners: Learner[]) => void
  deleteLearner: (learnerId: string) => void
  /** Replaces everything with a backup. */
  restore: (ws: Workspace) => void
  lockPeriod: (classId: string, period: number) => void
  /** Unlocking needs a reason; it is kept in the audit log. */
  unlockPeriod: (classId: string, period: number, reason: string) => void
  saveAssessment: (a: Assessment) => void
  deleteAssessment: (id: string) => void
  saveResponse: (r: AssessmentResponse) => void
  /** Puts the assessment's checked scores in the gradebook. False when its period is locked. */
  sendAssessment: (id: string) => boolean
  saveLessonPlan: (plan: LessonPlan) => void
  deleteLessonPlan: (id: string) => void
}

interface AppValue {
  status: Status
  ws: Workspace | null
  actions: Actions
  signInDemo: () => Promise<void>
  /** Starts the teacher's own, empty workspace on this device. */
  startFresh: (teacher: Omit<Teacher, 'id'>, schoolYear: SchoolYear) => Promise<void>
  /** True while the sample workspace is open. */
  demo: boolean
  /** The signed-in BEYA account, or null for the demo and this-device-only workspaces. */
  account: { email: string; emailVerified: boolean } | null
  sync: SyncStatus
  /** 'setup' when the account has no workspace yet (finishSetup makes one). */
  signInAccount: (email: string, password: string) => Promise<'ready' | 'setup'>
  signUpAccount: (input: SignUpInput) => Promise<void>
  finishSetup: (teacher: Omit<Teacher, 'id'>, schoolYear: SchoolYear) => Promise<void>
  /** Sends unsent changes now (after coming back online, or from the sync chip). */
  syncNow: () => void
  setEmailVerified: () => void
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

/** A workspace from the server or an older save, with the newer parts filled in. */
function normalize(w: Workspace): Workspace {
  return { ...EMPTY_EXTRAS(), ...w, note: w.note ?? '' }
}

function report(error: unknown) {
  console.error('BEYA could not save this change on the device.', error)
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [ws, setWs] = useState<Workspace | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [demo, setDemo] = useState(false)
  const wsRef = useRef<Workspace | null>(null)
  const [account, setAccount] = useState<{ email: string; emailVerified: boolean } | null>(null)
  const [sync, setSync] = useState<SyncStatus>('local')
  const accountRef = useRef<{ email: string; revision: number; pending: boolean } | null>(null)
  const signedInUser = useRef<ApiUser | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const pushing = useRef(false)
  const pushRef = useRef<() => Promise<void>>(async () => {})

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
          const sample = await seedDemo()
          if (!cancelled) {
            setDemo(true)
            load(sample)
          }
          return
        }
        const saved = session ? await db.loadWorkspace() : null
        if (!cancelled) {
          setDemo(!!session?.demo)
          if (session?.account && saved) {
            accountRef.current = { ...session.account }
            setAccount({ email: session.account.email, emailVerified: false })
            setSync(session.account.pending ? 'saving' : 'saved')
          }
          load(saved)
          if (session?.account && saved) void connectRef.current()
        }
      } catch (error) {
        console.error('BEYA could not open its saved data.', error)
        if (!cancelled) load(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [load])

  /** Keeps the account's revision and unsent-changes flag on the device, so a reload carries on. */
  const remember = useCallback(async () => {
    const a = accountRef.current
    const w = wsRef.current
    if (a && w) await db.setSession({ teacherId: w.teacher.id, demo: false, signedInAt: new Date().toISOString(), account: { ...a } })
  }, [])

  /** Sends the workspace to the server on top of the revision it came from (Plan/02 §5). */
  const push = useCallback(async () => {
    const a = accountRef.current
    const sent = wsRef.current
    if (!a || !sent || pushing.current) return
    pushing.current = true
    setSync('saving')
    try {
      const r = await workspaceApi.save(a.revision, sent)
      a.revision = r.revision
      a.pending = wsRef.current !== sent
      setSync(a.pending ? 'saving' : 'saved')
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        // Another device saved first: its copy wins, and the teacher is told.
        const latest = error.data as { revision: number; workspace: Workspace }
        a.revision = latest.revision
        a.pending = false
        const next = normalize(latest.workspace)
        wsRef.current = next
        setWs(next)
        await db.saveWorkspace(next)
        setSync('conflict')
      } else if (error instanceof ApiError && error.code === 'OFFLINE') setSync('offline')
      else if (error instanceof ApiError && error.status === 401) setSync('expired')
      else {
        console.error('BEYA could not save to the server.', error)
        setSync('error')
      }
    } finally {
      pushing.current = false
      await remember().catch(report)
    }
    if (a.pending && accountRef.current === a) window.setTimeout(() => void pushRef.current(), 300)
  }, [remember])
  useEffect(() => {
    pushRef.current = push
  }, [push])

  /** After a change: send it a moment later (several quick changes go as one). */
  const schedule = useCallback(() => {
    const a = accountRef.current
    if (!a) return
    a.pending = true
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void pushRef.current(), 1200)
  }, [])

  // Unsent changes go when the connection comes back, and are retried every half minute.
  useEffect(() => {
    const retry = () => {
      if (accountRef.current?.pending) void pushRef.current()
    }
    window.addEventListener('online', retry)
    const every = window.setInterval(retry, 30_000)
    return () => {
      window.removeEventListener('online', retry)
      window.clearInterval(every)
    }
  }, [])

  /** Applies a change in memory now, then saves the changed records (and, with an account, sends them). */
  const apply = useCallback(
    (change: (w: Workspace) => Workspace, save: (next: Workspace, prev: Workspace) => Promise<unknown>) => {
      const prev = wsRef.current
      if (!prev) return
      const next = change(prev)
      wsRef.current = next
      setWs(next)
      save(next, prev).catch(report)
      schedule()
    },
    [schedule],
  )

  const locked = useCallback(() => {
    console.warn('That grading period is locked. Unlock it in the gradebook to change it.')
  }, [])
  /** False (and nothing changes) when the task's grading period is locked. */
  const guard = useCallback(
    (taskId: string) => {
      const w = wsRef.current
      if (w && taskLocked(w, taskId)) {
        locked()
        return false
      }
      return true
    },
    [locked],
  )

  const actions = useMemo<Actions>(
    () => ({
      setScore: (taskId, learnerId, value) =>
        guard(taskId) &&
        apply(
          (w) => withScore(w, taskId, learnerId, value),
          (next) => {
            const s = next.scores[scoreId(taskId, learnerId)]
            return s ? db.putScore(s) : db.deleteScores([scoreId(taskId, learnerId)])
          },
        ),
      setExempt: (taskId, learnerId, exempt) =>
        guard(taskId) &&
        apply(
          (w) => withExempt(w, taskId, learnerId, exempt),
          (next) => {
            const s = next.scores[scoreId(taskId, learnerId)]
            return s ? db.putScore(s) : db.deleteScores([scoreId(taskId, learnerId)])
          },
        ),
      saveTask: (task) => {
        const w = wsRef.current
        if (w && (isLocked(w, task.classId, task.period) || taskLocked(w, task.id))) return locked()
        apply((x) => withTask(x, task), () => db.putTask(task))
      },
      deleteTask: (taskId) =>
        guard(taskId) &&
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
      // Setup changes touch several stores, so they save the whole workspace (small for one teacher).
      saveTeacher: (teacher) => apply((w) => withTeacher(w, teacher), db.saveWorkspace),
      saveSchoolYear: (schoolYear) => apply((w) => withSchoolYear(w, schoolYear), db.saveWorkspace),
      saveClass: (cls, section) => apply((w) => withClass(w, cls, section), db.saveWorkspace),
      deleteClass: (classId) => apply((w) => withoutClass(w, classId), db.saveWorkspace),
      saveLearners: (learners) => apply((w) => withLearners(w, learners), db.saveWorkspace),
      deleteLearner: (learnerId) => apply((w) => withoutLearner(w, learnerId), db.saveWorkspace),
      lockPeriod: (classId, period) =>
        apply(
          (w) => withLock(w, classId, period, new Date().toISOString()),
          (next) => Promise.all([db.putExtra('locks', next.locks), db.putExtra('audit', next.audit)]),
        ),
      unlockPeriod: (classId, period, reason) =>
        apply(
          (w) => withUnlock(w, classId, period, reason, new Date().toISOString()),
          (next) => Promise.all([db.putExtra('locks', next.locks), db.putExtra('audit', next.audit)]),
        ),
      saveAssessment: (a) => apply((w) => withAssessment(w, a), (next) => db.putExtra('assessments', next.assessments)),
      deleteAssessment: (id) =>
        apply(
          (w) => withoutAssessment(w, id),
          (next) => Promise.all([db.putExtra('assessments', next.assessments), db.putExtra('responses', next.responses)]),
        ),
      saveResponse: (r) => apply((w) => withResponse(w, r), (next) => db.putExtra('responses', next.responses)),
      sendAssessment: (id) => {
        const w = wsRef.current
        const a = w?.assessments.find((x) => x.id === id)
        if (!w || !a || isLocked(w, a.classId, a.period)) return false
        apply((x) => sendToGradebook(x, a), db.saveWorkspace)
        return true
      },
      saveLessonPlan: (plan) => apply((w) => withLessonPlan(w, plan), (next) => db.putExtra('lessons', next.lessons)),
      deleteLessonPlan: (id) => apply((w) => withoutLessonPlan(w, id), (next) => db.putExtra('lessons', next.lessons)),
      restore: (ws) => {
        setDemo(false)
        apply(
          () => ws,
          async (next) => {
            await db.saveWorkspace(next)
            if (accountRef.current) await remember()
            else await db.setSession({ teacherId: next.teacher.id, demo: false, signedInAt: new Date().toISOString() })
          },
        )
      },
    }),
    [apply, guard, locked, remember],
  )

  /** With an account: sign in again from the cookie, then bring in a newer server copy or send unsent work. */
  const connectRef = useRef<() => Promise<void>>(async () => {})
  const connect = useCallback(async () => {
    try {
      const { user } = await auth.refresh()
      signedInUser.current = user
      setAccount({ email: user.email, emailVerified: user.emailVerified })
      const a = accountRef.current
      if (!a) return
      if (a.pending) return void (await pushRef.current())
      const server = await workspaceApi.get()
      if (server.workspace && server.revision > a.revision) {
        a.revision = server.revision
        const next = normalize(server.workspace)
        wsRef.current = next
        setWs(next)
        await db.saveWorkspace(next)
        await remember()
      } else if (!server.workspace) {
        a.revision = 0
        return void (await pushRef.current())
      }
      setSync('saved')
    } catch (error) {
      if (error instanceof ApiError && error.code === 'OFFLINE') setSync('offline')
      else if (error instanceof ApiError && error.status === 401) {
        // The session is over (Plan/01 §6.1). Unsent work is kept until the teacher signs in again.
        if (accountRef.current?.pending) setSync('expired')
        else {
          accountRef.current = null
          setAccount(null)
          setSync('local')
          await db.wipeDevice()
          load(null)
        }
      } else setSync('error')
    }
  }, [load, remember])
  useEffect(() => {
    connectRef.current = connect
  }, [connect])

  /** Puts an account's workspace on this device and opens it. */
  const openAccount = useCallback(
    async (user: ApiUser, revision: number, workspace: Workspace) => {
      await db.wipeDevice()
      await db.saveWorkspace(workspace)
      accountRef.current = { email: user.email, revision, pending: false }
      wsRef.current = workspace
      await remember()
      setAccount({ email: user.email, emailVerified: user.emailVerified })
      setSync('saved')
      setDemo(false)
      setDrafts({})
      load(workspace)
    },
    [load, remember],
  )

  const signInAccount = useCallback(
    async (email: string, password: string): Promise<'ready' | 'setup'> => {
      const { user } = await auth.login(email, password)
      signedInUser.current = user
      const server = await workspaceApi.get()
      if (!server.workspace) return 'setup'
      await openAccount(user, server.revision, normalize(server.workspace))
      return 'ready'
    },
    [openAccount],
  )

  const finishSetup = useCallback(
    async (teacher: Omit<Teacher, 'id'>, schoolYear: SchoolYear) => {
      const user = signedInUser.current
      if (!user) throw new Error('Sign in first.')
      const workspace = blankWorkspace(teacher, schoolYear)
      const r = await workspaceApi.save(0, workspace)
      await openAccount(user, r.revision, workspace)
    },
    [openAccount],
  )

  const signUpAccount = useCallback(
    async (input: SignUpInput) => {
      const { user } = await auth.register({ firstName: input.firstName, lastName: input.lastName, email: input.email, password: input.password, inviteCode: input.inviteCode })
      signedInUser.current = user
      const workspace = blankWorkspace({ honorific: input.honorific, firstName: input.firstName, lastName: input.lastName, school: input.school }, input.schoolYear)
      const r = await workspaceApi.save(0, workspace)
      await openAccount(user, r.revision, workspace)
    },
    [openAccount],
  )

  const syncNow = useCallback(() => {
    if (accountRef.current?.pending) void pushRef.current()
    else void connectRef.current()
  }, [])
  const setEmailVerified = useCallback(() => setAccount((a) => (a ? { ...a, emailVerified: true } : a)), [])

  const signInDemo = useCallback(async () => {
    accountRef.current = null
    setAccount(null)
    setSync('local')
    const sample = await seedDemo()
    setDrafts({})
    setDemo(true)
    load(sample)
  }, [load])

  const startFresh = useCallback(
    async (teacher: Omit<Teacher, 'id'>, schoolYear: SchoolYear) => {
      accountRef.current = null
      setAccount(null)
      setSync('local')
      const ws = blankWorkspace(teacher, schoolYear)
      await db.wipeDevice()
      await db.saveWorkspace(ws)
      await db.setSession({ teacherId: ws.teacher.id, demo: false, signedInAt: new Date().toISOString() })
      setDrafts({})
      setDemo(false)
      load(ws)
    },
    [load],
  )

  const signOut = useCallback(async () => {
    if (accountRef.current) {
      window.clearTimeout(timer.current)
      if (accountRef.current.pending) await pushRef.current().catch(report)
      await auth.logout()
      accountRef.current = null
      signedInUser.current = null
      setAccount(null)
      setSync('local')
    }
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
    () => ({ status, ws, actions, signInDemo, startFresh, demo, account, sync, signInAccount, signUpAccount, finishSetup, syncNow, setEmailVerified, signOut, resetDemo, drafts, setDraft }),
    [status, ws, actions, signInDemo, startFresh, demo, account, sync, signInAccount, signUpAccount, finishSetup, syncNow, setEmailVerified, signOut, resetDemo, drafts, setDraft],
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
