import { useEffect, useMemo, useState } from 'react'
import { NoClasses } from '../components/setup/NoClasses'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { LearnerPanel } from '../components/grades/LearnerPanel'
import { LockBar } from '../components/grades/LockBar'
import { MissingDialog } from '../components/grades/MissingDialog'
import { ScoreEntryDialog } from '../components/grades/ScoreEntryDialog'
import { ScoreGrid } from '../components/grades/ScoreGrid'
import { SetupDialog } from '../components/grades/SetupDialog'
import { TaskDialog } from '../components/grades/TaskDialog'
import { IconAlert, IconPencil, IconPlus, IconSliders } from '../components/ui/icons'
import { PageHeader } from '../components/ui/PageHeader'
import { useWorkspace } from '../data/AppData'
import { learnerName } from '../data/format'
import { sectionLabel, sectionOf, sortedClasses, useCurrentPeriod } from '../data/hooks'
import type { TaskInfo } from '../data/types'
import { classGrades, classStats, classTasks, formatNumber, gradeOf, isFailing } from '../domain/grades'
import { periodName, periodShort } from '../domain/systems'
import { isLocked } from '../domain/locks'
import { scaleOf } from '../lib/grading/engine'
import { t } from '../lib/i18n'
import { useMediaQuery, WIDE } from '../lib/useMediaQuery'

const LAST_CLASS = 'beya.lastClass'

function rememberClass(id: string) {
  try {
    localStorage.setItem(LAST_CLASS, id)
  } catch {
    // Only a convenience.
  }
}

function lastClass(): string | null {
  try {
    return localStorage.getItem(LAST_CLASS)
  } catch {
    return null
  }
}

type Open =
  | { kind: 'learner'; id: string }
  | { kind: 'task'; task?: TaskInfo }
  | { kind: 'setup' }
  | { kind: 'missing' }
  | { kind: 'entry' }
  | null

/** The gradebook for one class and quarter (Plan/01 §6.6–6.8). */
export default function Gradebook() {
  const { ws } = useWorkspace()
  const { classId } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const current = useCurrentPeriod()
  const wide = useMediaQuery(WIDE)
  const [open, setOpen] = useState<Open>(null)
  const classes = sortedClasses(ws)
  const cls = ws.classes.find((c) => c.id === classId)
  const periodIndex = Number(params.get('q')) || current.index
  const period = ws.schoolYear.periods.find((p) => p.index === periodIndex) ?? current

  const tasks = useMemo(() => (cls ? classTasks(ws, cls.id, period.index) : []), [ws, cls, period.index])
  const rows = useMemo(() => (cls ? classGrades(ws, cls.id, period.index) : []), [ws, cls, period.index])
  useEffect(() => {
    if (cls) rememberClass(cls.id)
  }, [cls])

  if (!cls) {
    const fallback = classes.find((c) => c.id === lastClass()) ?? classes[0]
    return fallback ? <Navigate to={`/gradebook/${fallback.id}`} replace /> : <NoClasses />
  }

  const setup = cls.setup
  const stats = classStats(rows, setup)
  // A task opened from the Timeline (?score=…) shows its list of learners, on a laptop as well as a phone.
  const scoreTask = tasks.find((x) => x.id === params.get('score'))
  const closeScore = () => {
    const next = new URLSearchParams(params)
    next.delete('score')
    setParams(next, { replace: true })
  }
  const invalid = rows[0] ? !rows[0].result.valid : false
  const section = sectionOf(ws, cls)
  const close = () => setOpen(null)
  const locked = isLocked(ws, cls.id, period.index)

  return (
    <div>
      <PageHeader
        eyebrow={`${sectionLabel(section)} · ${cls.subject} · ${periodName(cls.setup, period.index)}`}
        title={t.gradebook.title}
        actions={
          <>
            <button type="button" className="btn" onClick={() => setOpen({ kind: 'setup' })}>
              <IconSliders size={16} />
              {t.gradebook.setup}
            </button>
            <button type="button" className="btn btn-primary" disabled={locked} title={locked ? t.lock.lockedHint : undefined} onClick={() => setOpen({ kind: 'task' })}>
              <IconPlus size={16} />
              {t.gradebook.addTask}
            </button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="w-full min-w-0 sm:w-auto">
          <span className="sr-only">{t.gradebook.class}</span>
          <select
            id="gradebook-class"
            className="select font-semibold sm:w-80"
            value={cls.id}
            onChange={(e) => navigate(`/gradebook/${e.target.value}${params.get('q') ? `?q=${params.get('q')}` : ''}`)}
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {sectionLabel(sectionOf(ws, c))} · {c.subject}
              </option>
            ))}
          </select>
        </label>
        <div className="seg" role="group" aria-label={t.gradebook.quarter}>
          {ws.schoolYear.periods.map((p) => (
            <button
              key={p.index}
              type="button"
              aria-pressed={p.index === period.index}
              onClick={() => setParams(p.index === current.index ? {} : { q: String(p.index) }, { replace: true })}
            >
              {periodShort(cls.setup, p.index)}
            </button>
          ))}
        </div>
      </div>

      <LockBar cls={cls} period={period} />

      <div className="mb-4 flex flex-wrap gap-1.5">
        <span className="chip chip-hi">{t.gradebook.system[setup.system]}</span>
        <span className="chip chip-pink">{setup.method === 'raw' ? t.gradebook.methodRaw : t.gradebook.methodWeighted}</span>
        <span className="chip chip-pink">{t.gradebook.scale[scaleOf(setup)]}</span>
        <span className="chip chip-pink">{t.gradebook.decimals(setup.decimals)}</span>
        {setup.categories.map((c) => (
          <span key={c.id} className="chip">
            {c.name} {c.weight}%
          </span>
        ))}
      </div>

      <dl className="mb-4 grid grid-cols-3 gap-3">
        {[
          [t.roster.stats.average, formatNumber(stats.average, setup.decimals), ''],
          [t.roster.stats.below, String(stats.below), stats.below ? 'text-bad' : ''],
          [t.roster.stats.missing, String(stats.missing), stats.missing ? 'text-warn' : ''],
        ].map(([label, value, tone]) => (
          <div key={label} className="card px-4 py-3">
            <dt className="text-xs font-semibold text-muted">{label}</dt>
            <dd className={`tnum font-display text-2xl font-extrabold ${tone}`}>{value}</dd>
          </div>
        ))}
      </dl>

      {invalid && (
        <p className="mb-4 flex items-start gap-2 rounded-2xl bg-[color-mix(in_srgb,var(--warn)_12%,transparent)] p-3 text-sm font-semibold text-warn">
          <IconAlert size={18} className="mt-0.5 flex-none" />
          {t.gradebook.setupWarning}
        </p>
      )}
      {stats.missing > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--warn)_35%,transparent)] bg-[color-mix(in_srgb,var(--warn)_8%,transparent)] px-4 py-3">
          <p className="text-sm font-semibold text-warn">{t.gradebook.missingBanner(stats.missing)}</p>
          <button type="button" className="btn btn-sm" onClick={() => setOpen({ kind: 'missing' })}>
            {t.gradebook.reviewMissing}
          </button>
        </div>
      )}

      {tasks.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
          <p className="max-w-md text-muted">{t.gradebook.emptyQuarter}</p>
          <button type="button" className="btn btn-primary" disabled={locked} title={locked ? t.lock.lockedHint : undefined} onClick={() => setOpen({ kind: 'task' })}>
            <IconPlus size={16} />
            {t.gradebook.addTask}
          </button>
        </div>
      ) : wide ? (
        <ScoreGrid cls={cls} tasks={tasks} rows={rows} onOpenLearner={(id) => setOpen({ kind: 'learner', id })} onEditTask={(task) => setOpen({ kind: 'task', task })} />
      ) : (
        <>
          <button type="button" className="btn btn-primary mb-3 w-full" onClick={() => setOpen({ kind: 'entry' })}>
            <IconPencil size={16} />
            {t.gradebook.enterScores}
          </button>
          <ul className="card divide-y divide-line overflow-hidden">
            {rows.map((row, i) => {
              const view = gradeOf(row.result, setup)
              const low = isFailing(view, setup)
              return (
                <li key={row.learner.id}>
                  <button type="button" onClick={() => setOpen({ kind: 'learner', id: row.learner.id })} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2">
                    <span className="tnum w-6 text-right text-xs text-muted">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{learnerName(row.learner)}</span>
                    {row.result.missing.length > 0 && <span className="chip chip-warn">{t.classes.missing(row.result.missing.length)}</span>}
                    <span className={`tnum w-12 text-right font-display text-lg font-extrabold ${view.provisional ? 'italic opacity-80' : ''} ${low ? 'text-bad' : ''}`}>
                      {formatNumber(view.value, view.decimals)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="mt-2 text-xs text-muted">{t.gradebook.provisionalHint}</p>
        </>
      )}

      {open?.kind === 'learner' && <LearnerPanel classId={cls.id} learnerId={open.id} period={period.index} onClose={close} />}
      {open?.kind === 'task' && <TaskDialog cls={cls} period={period} task={open.task} onClose={close} />}
      {open?.kind === 'setup' && <SetupDialog cls={cls} onClose={close} />}
      {open?.kind === 'missing' && <MissingDialog cls={cls} period={period.index} onClose={close} />}
      {open?.kind === 'entry' && <ScoreEntryDialog cls={cls} tasks={tasks} onClose={close} />}
      {scoreTask && !open && <ScoreEntryDialog cls={cls} tasks={tasks} initialTaskId={scoreTask.id} onClose={closeScore} />}
    </div>
  )
}
