import { useState } from 'react'
import { useWorkspace } from '../../data/AppData'
import { learnerName } from '../../data/format'
import type { ClassInfo, TaskInfo } from '../../data/types'
import { learnersOfClass, taskProgress } from '../../domain/grades'
import { formatShortDate } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { Dialog } from '../ui/Dialog'
import { ScoreCell } from './ScoreCell'

/**
 * Entering one task's scores for the whole class, one learner per line: the phone's way in, and where a
 * task on the Timeline leads (`initialTaskId`), with a count of how many are scored so far.
 */
export function ScoreEntryDialog({ cls, tasks, initialTaskId, onClose }: { cls: ClassInfo; tasks: TaskInfo[]; initialTaskId?: string; onClose: () => void }) {
  const { ws } = useWorkspace()
  const [taskId, setTaskId] = useState(initialTaskId ?? tasks[tasks.length - 1]?.id ?? '')
  const task = tasks.find((x) => x.id === taskId)
  const learners = learnersOfClass(ws, cls.id)
  const progress = task ? taskProgress(ws, task) : null

  return (
    <Dialog title={task ? t.gradebook.taskEntryTitle(task.name) : t.gradebook.enterScores} onClose={onClose}>
      <label className="mb-3 block">
        <span className="label">{t.gradebook.pickTask}</span>
        <select id="entry-task" className="select" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
          {tasks.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} · {formatShortDate(x.date)}
            </option>
          ))}
        </select>
      </label>
      {task && (
        <>
          <p className="mb-3 text-sm text-muted">{t.gradebook.taskEntryHint(task.max)}</p>
          {progress && (
            <div className="mb-3 flex items-center gap-3">
              <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-brand-soft">
                <span className="block h-full rounded-full bg-brand transition-[width]" style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
              </span>
              <span role="status" className="tnum text-sm font-semibold">
                {t.gradebook.progress(progress.done, progress.total)}
              </span>
            </div>
          )}
          <ul className="divide-y divide-line rounded-2xl border border-line" data-score-nav key={task.id}>
            {learners.map((l, i) => (
              <li key={l.id} className="flex items-center gap-3 px-3 py-1.5">
                <span className="tnum w-6 text-right text-xs text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{learnerName(l)}</span>
                <ScoreCell taskId={task.id} learnerId={l.id} max={task.max} label={t.gradebook.cell(learnerName(l), task.name)} r={i} c={0} wide />
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  )
}
