import { useState } from 'react'
import { useWorkspace } from '../../data/AppData'
import { learnerName } from '../../data/format'
import type { ClassInfo } from '../../data/types'
import { classGrades, classTasks } from '../../domain/grades'
import { formatShortDate } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { Dialog } from '../ui/Dialog'
import { ScoreCell } from './ScoreCell'

/**
 * Every missing score in a class's quarter, newest task first. Each can be typed in or marked zero
 * (when the learner didn't take the task). A missing score is never counted as zero on its own.
 */
export function MissingDialog({ cls, period, onClose }: { cls: ClassInfo; period: number; onClose: () => void }) {
  const { ws, setScore } = useWorkspace()
  // The list stays as it was when opened, so a row doesn't vanish while its score is being typed.
  const [groups] = useState(() => {
    const rows = classGrades(ws, cls.id, period)
    return [...classTasks(ws, cls.id, period)]
      .reverse()
      .map((task) => ({ task, learners: rows.filter((r) => r.result.missing.includes(task.id)).map((r) => r.learner) }))
      .filter((g) => g.learners.length > 0)
  })
  let r = 0

  return (
    <Dialog size="lg" title={t.missing.title} subtitle={t.missing.hint} onClose={onClose}>
      {groups.length === 0 ? (
        <p className="py-6 text-center font-semibold text-ok">{t.missing.none}</p>
      ) : (
        <div className="flex flex-col gap-5" data-score-nav>
          {groups.map(({ task, learners }) => (
            <section key={task.id}>
              <h3 className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-sm font-bold">
                <span>{task.name}</span>
                <span className="font-semibold text-muted">
                  {formatShortDate(task.date)} · / {task.max}
                </span>
              </h3>
              <ul className="divide-y divide-line rounded-2xl border border-line">
                {learners.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate font-semibold">{learnerName(l)}</span>
                    <ScoreCell taskId={task.id} learnerId={l.id} max={task.max} label={t.gradebook.cell(learnerName(l), task.name)} r={r++} c={0} wide />
                    <button type="button" className="btn btn-sm" onClick={() => setScore(task.id, l.id, 0)}>
                      {t.missing.markZero}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Dialog>
  )
}
