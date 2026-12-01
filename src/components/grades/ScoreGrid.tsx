import { Fragment, useState } from 'react'
import type { ClassInfo, TaskInfo } from '../../data/types'
import { learnerName } from '../../data/format'
import { formatNumber, gradeOf, isFailing, type LearnerGrade } from '../../domain/grades'
import { formatShortDate } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { ScoreCell } from './ScoreCell'

interface ScoreGridProps {
  cls: ClassInfo
  tasks: TaskInfo[]
  rows: LearnerGrade[]
  onOpenLearner: (learnerId: string) => void
  onEditTask: (task: TaskInfo) => void
}

const stickyCol = 'sticky left-0 z-10 bg-surface'
const headCell = 'border-b border-line px-2 py-2 text-[0.72rem] font-bold whitespace-nowrap text-muted'

/**
 * The class record for one quarter: learners down the side (male first, then female), each category's
 * tasks across the top with the category's percentage after them, then the initial grade and the grade.
 * A task header opens the task; a learner's name or grade opens their scores and the working.
 */
export function ScoreGrid({ cls, tasks, rows, onOpenLearner, onEditTask }: ScoreGridProps) {
  const [problem, setProblem] = useState<string | null>(null)
  const setup = cls.setup
  const groups = setup.categories.map((cat) => ({ cat, tasks: tasks.filter((x) => x.categoryId === cat.id) }))
  // Column numbers for keyboard moves: one per task, left to right.
  const colOf = new Map<string, number>()
  groups.flatMap((g) => g.tasks).forEach((task, i) => colOf.set(task.id, i))
  const male = rows.filter((r) => r.learner.sex === 'M')
  const female = rows.filter((r) => r.learner.sex === 'F')
  const totalCols = 1 + groups.reduce((n, g) => n + Math.max(1, g.tasks.length) + 1, 0) + 2

  const renderRow = (row: LearnerGrade, index: number, number: number) => {
    const view = gradeOf(row.result, setup)
    const initial = row.result.complete ? row.result.initial : row.result.provisionalInitial
    const low = isFailing(view, setup)
    return (
      <tr key={row.learner.id} className="group">
        <th scope="row" className={`${stickyCol} border-b border-line px-2 py-1 text-left font-normal group-hover:bg-surface-2`}>
          <button type="button" onClick={() => onOpenLearner(row.learner.id)} className="flex w-56 items-center gap-2 text-left hover:text-brand-text">
            <span className="tnum w-6 flex-none text-right text-xs text-muted">{number}</span>
            <span className="truncate font-semibold">{learnerName(row.learner)}</span>
          </button>
        </th>
        {groups.map((g) => {
          const cat = row.result.categories.find((c) => c.id === g.cat.id)
          return (
            <Fragment key={g.cat.id}>
              {g.tasks.length === 0 && <td className="border-b border-line px-2 text-center text-muted">–</td>}
              {g.tasks.map((task) => (
                <td key={task.id} className="border-b border-line px-1 py-1 text-center group-hover:bg-surface-2/60">
                  <ScoreCell
                    taskId={task.id}
                    learnerId={row.learner.id}
                    max={task.max}
                    label={t.gradebook.cell(learnerName(row.learner), task.name)}
                    r={index}
                    c={colOf.get(task.id) ?? 0}
                    onProblem={setProblem}
                    onExemptClick={() => onOpenLearner(row.learner.id)}
                  />
                </td>
              ))}
              <td className="tnum border-b border-r border-line px-2 text-right text-muted">{formatNumber(cat?.ps ?? null, setup.decimals)}</td>
            </Fragment>
          )
        })}
        <td className={`tnum border-b border-line px-2 text-right ${row.result.complete ? '' : 'text-muted italic'}`}>
          {formatNumber(initial, setup.decimals)}
        </td>
        <td className="border-b border-line px-2 text-right">
          <button
            type="button"
            onClick={() => onOpenLearner(row.learner.id)}
            className={`tnum font-display text-base font-extrabold hover:underline ${view.provisional ? 'italic opacity-80' : ''} ${low ? 'text-bad' : ''}`}
          >
            {formatNumber(view.value, view.decimals)}
          </button>
        </td>
      </tr>
    )
  }

  const groupRow = (label: string) => (
    <tr>
      <th colSpan={totalCols} className={`${stickyCol} border-b border-line bg-surface-2 px-3 py-1 text-left text-[0.7rem] font-bold tracking-wider text-muted uppercase`}>
        {label}
      </th>
    </tr>
  )

  return (
    <div className="card overflow-hidden">
      <div className="max-h-[68vh] overflow-auto" data-score-nav>
        <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
          <thead className="sticky top-0 z-20 bg-surface">
            <tr>
              <th rowSpan={2} className={`${stickyCol} z-30 border-b border-line px-3 py-2 text-left align-bottom text-[0.72rem] font-bold text-muted`}>
                {t.gradebook.learner}
              </th>
              {groups.map((g) => (
                <th
                  key={g.cat.id}
                  colSpan={Math.max(1, g.tasks.length) + 1}
                  className="border-r border-b border-line px-2 pt-2 pb-1 text-center text-[0.78rem] font-bold whitespace-nowrap text-ink"
                >
                  {g.cat.name} · {g.cat.weight}%
                </th>
              ))}
              <th rowSpan={2} className={`${headCell} text-right align-bottom`}>
                {t.gradebook.initial}
              </th>
              <th rowSpan={2} className={`${headCell} text-right align-bottom text-ink`}>
                {t.gradebook.grade}
              </th>
            </tr>
            <tr>
              {groups.map((g) => (
                <Fragment key={g.cat.id}>
                  {g.tasks.length === 0 && <th className={`${headCell} font-semibold italic`}>{t.gradebook.noTasks}</th>}
                  {g.tasks.map((task) => (
                    <th key={task.id} className={`${headCell} align-bottom`}>
                      <button
                        type="button"
                        onClick={() => onEditTask(task)}
                        className="flex w-[4.6rem] flex-col items-center text-center hover:text-brand-text"
                        title={task.name}
                      >
                        <span className="line-clamp-2 leading-tight whitespace-normal text-ink">{task.name}</span>
                        <span className="tnum mt-0.5 font-semibold">
                          / {task.max} · {formatShortDate(task.date)}
                        </span>
                      </button>
                    </th>
                  ))}
                  <th className={`${headCell} border-r text-right align-bottom`}>{t.gradebook.percent}</th>
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {male.length > 0 && groupRow(t.common.male)}
            {male.map((row, i) => renderRow(row, i, i + 1))}
            {female.length > 0 && groupRow(t.common.female)}
            {female.map((row, i) => renderRow(row, male.length + i, i + 1))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-xs text-muted">
        <span>{t.gradebook.provisionalHint}</span>
        <span>{t.gradebook.sortHint}</span>
      </div>
      {problem && (
        <p
          role="alert"
          className="fixed inset-x-4 bottom-6 z-40 mx-auto w-fit max-w-[calc(100%-2rem)] rounded-2xl border border-bad bg-surface px-4 py-2.5 text-sm font-semibold text-bad shadow-lg"
        >
          {problem}
        </p>
      )}
    </div>
  )
}
