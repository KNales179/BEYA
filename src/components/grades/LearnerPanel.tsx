import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useWorkspace } from '../../data/AppData'
import { learnerFullName, learnerName } from '../../data/format'
import { sectionLabel, sectionOf } from '../../data/hooks'
import { scoreId } from '../../data/types'
import { attendanceSummary } from '../../domain/attendance'
import { classGrades, classTasks, formatNumber, gradeOf, isFailing } from '../../domain/grades'
import { periodName } from '../../domain/systems'
import { scaleOf } from '../../lib/grading/engine'
import { formatFullDate, formatShortDate } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { Dialog } from '../ui/Dialog'
import { ScoreCell } from './ScoreCell'

interface LearnerPanelProps {
  classId: string
  learnerId: string
  period: number
  onClose: () => void
}

/**
 * One learner in one class: who they are, their scores for the quarter (with exemptions), and how
 * their grade was worked out, step by step, so the teacher can always explain it.
 */
export function LearnerPanel({ classId, learnerId, period, onClose }: LearnerPanelProps) {
  const { ws, setExempt } = useWorkspace()
  const cls = ws.classes.find((c) => c.id === classId)!
  const learner = ws.learners.find((l) => l.id === learnerId)!
  const setup = cls.setup
  const tasks = useMemo(() => classTasks(ws, classId, period), [ws, classId, period])
  const row = useMemo(() => classGrades(ws, classId, period).find((r) => r.learner.id === learnerId)!, [ws, classId, period, learnerId])
  const result = row.result
  const view = gradeOf(result, setup)
  const quarter = ws.schoolYear.periods.find((p) => p.index === period)!
  const att = attendanceSummary(ws, classId, quarter, learnerId)
  const d = setup.decimals
  let r = 0

  const facts: Array<[string, string]> = [
    [t.learner.lrn, learner.lrn],
    [t.learner.sex, learner.sex === 'M' ? t.common.male : t.common.female],
    [t.learner.birthday, formatFullDate(learner.birthDate)],
    [t.learner.guardian, learner.guardianName],
    [t.learner.contact, learner.guardianContact],
    [t.learner.schoolId, learner.schoolIdNumber || t.learner.none],
  ]

  return (
    <Dialog
      size="lg"
      title={learnerName(learner)}
      subtitle={`${sectionLabel(sectionOf(ws, cls))} · ${cls.subject} · ${learnerFullName(learner)}`}
      onClose={onClose}
    >
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-2xl bg-surface-2 p-4 text-sm sm:grid-cols-3">
        {facts.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs font-semibold text-muted">{k}</dt>
            <dd className="tnum truncate font-semibold">{v}</dd>
          </div>
        ))}
        <div className="col-span-2 sm:col-span-3">
          <dt className="text-xs font-semibold text-muted">{t.roster.attendance}</dt>
          <dd className="font-semibold">{t.attendance.counts(att.present, att.late, att.absent)}</dd>
        </div>
      </dl>

      <h3 className="mt-6 mb-2 text-lg font-bold">{t.learner.scores(periodName(setup, period))}</h3>
      <div className="flex flex-col gap-4" data-score-nav>
        {setup.categories.map((cat) => {
          const catTasks = tasks.filter((x) => x.categoryId === cat.id)
          return (
            <section key={cat.id}>
              <h4 className="mb-1 text-sm font-bold text-muted">
                {cat.name} · {cat.weight}%
              </h4>
              {catTasks.length === 0 ? (
                <p className="text-sm text-muted italic">{t.gradebook.noTasks}</p>
              ) : (
                <ul className="divide-y divide-line rounded-2xl border border-line">
                  {catTasks.map((task) => {
                    const record = ws.scores[scoreId(task.id, learnerId)]
                    const exempt = !!record?.exempt
                    const weight = result.categories.find((c) => c.id === cat.id)?.taskWeights?.[task.id]
                    return (
                      <li key={task.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{task.name}</p>
                          <p className="text-xs text-muted">
                            {formatShortDate(task.date)}
                            {weight != null && setup.method === 'weighted' && ` · ${t.learner.taskWeight(formatNumber(weight, 2))}`}
                          </p>
                        </div>
                        <ScoreCell taskId={task.id} learnerId={learnerId} max={task.max} label={`${learnerName(learner)}, ${task.name}`} r={r++} c={0} wide />
                        <span className="tnum w-10 text-sm text-muted">{t.learner.outOf(task.max)}</span>
                        <label className="flex items-center gap-1.5 text-sm font-semibold text-muted">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[var(--brand-text)]"
                            checked={exempt}
                            onChange={(e) => setExempt(task.id, learnerId, e.target.checked)}
                          />
                          {t.learner.exempt}
                        </label>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )
        })}
        <p className="text-xs text-muted">{t.learner.exemptHint}</p>
      </div>

      <h3 className="mt-6 mb-2 text-lg font-bold">{t.learner.working}</h3>
      <ol className="flex flex-col gap-2 rounded-2xl border border-line p-4 text-sm">
        {result.categories.map((c) => {
          const scored = c.scored.map((id) => tasks.find((x) => x.id === id)!).filter(Boolean)
          const got = scored.reduce((s, task) => s + (ws.scores[scoreId(task.id, learnerId)]?.value ?? 0), 0)
          const max = scored.reduce((s, task) => s + task.max, 0)
          const hasTasks = tasks.some((x) => x.categoryId === c.id)
          return (
            <li key={c.id} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5">
              <span className="font-semibold">{c.name}</span>
              <span className="tnum text-muted">
                {c.ps == null
                  ? hasTasks
                    ? t.learner.noScores
                    : t.learner.noTasks
                  : setup.method === 'raw'
                    ? t.learner.categoryLine(String(+got.toFixed(2)), String(max), formatNumber(c.ps, d), c.weight, formatNumber(c.ws, d))
                    : t.learner.weightedLine(formatNumber(c.ps, d), c.weight, formatNumber(c.ws, d))}
              </span>
            </li>
          )
        })}
        <li className="mt-1 flex justify-between gap-4 border-t border-line pt-2">
          <span className="font-semibold">{t.learner.initial}</span>
          <span className="tnum font-semibold">{formatNumber(result.complete ? result.initial : result.provisionalInitial, d)}</span>
        </li>
        <li className="flex items-center justify-between gap-4">
          <span className="font-semibold">{scaleOf(setup) === 'deped' ? t.learner.transmuted : scaleOf(setup) === 'college' ? t.learner.collegeScale : t.learner.untransmuted}</span>
          <span
            className={`tnum font-display text-2xl font-extrabold ${view.provisional ? 'italic' : ''} ${isFailing(view, setup) ? 'text-bad' : ''}`}
          >
            {formatNumber(view.value, view.decimals)}
          </span>
        </li>
      </ol>
      <Link to={`/analytics?tab=learners&class=${classId}&learner=${learnerId}&q=${period}`} className="btn btn-sm mt-4">
        {t.analytics.seeLearner}
      </Link>
      {view.provisional && (
        <p className="mt-3 rounded-2xl bg-[color-mix(in_srgb,var(--warn)_12%,transparent)] p-3 text-sm text-warn">
          {result.missing.length ? t.learner.provisional(result.missing.length) : t.learner.incomplete}
        </p>
      )}
    </Dialog>
  )
}
