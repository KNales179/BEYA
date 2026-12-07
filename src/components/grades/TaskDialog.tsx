import { useState } from 'react'
import { isLocked } from '../../domain/locks'
import { useWorkspace } from '../../data/AppData'
import { scoreIdsOfTask } from '../../data/mutations'
import type { ClassInfo, Period, TaskInfo } from '../../data/types'
import { toISODate } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { Dialog } from '../ui/Dialog'
import { IconTrash } from '../ui/icons'

interface TaskDialogProps {
  cls: ClassInfo
  period: Period
  /** The task to edit, or undefined to add one. */
  task?: TaskInfo
  onClose: () => void
}

function newId(): string {
  return `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

/** Adds a task to a quarter, or edits or deletes one. Deleting asks first, because it removes scores. */
export function TaskDialog({ cls, period, task, onClose }: TaskDialogProps) {
  const { ws, saveTask, deleteTask } = useWorkspace()
  const locked = isLocked(ws, cls.id, period.index)
  const today = toISODate(new Date())
  const defaultDate = today >= period.start && today <= period.end ? today : period.start
  const [name, setName] = useState(task?.name ?? '')
  const [categoryId, setCategoryId] = useState(task?.categoryId ?? cls.setup.categories[0]?.id ?? '')
  const [max, setMax] = useState(task ? String(task.max) : '')
  const [date, setDate] = useState(task?.date ?? defaultDate)
  const [weight, setWeight] = useState(task?.weight != null ? String(task.weight) : '')
  const [errors, setErrors] = useState<string[]>([])
  const [confirming, setConfirming] = useState(false)
  const recorded = task ? scoreIdsOfTask(ws, task.id) : []
  const topScore = Math.max(0, ...recorded.map((id) => ws.scores[id]?.value ?? 0))

  const save = () => {
    const problems: string[] = []
    const maxValue = Number(max)
    const weightValue = weight.trim() === '' ? null : Number(weight)
    if (!name.trim()) problems.push(t.task.errors.name)
    if (!(maxValue > 0)) problems.push(t.task.errors.max)
    else if (maxValue < topScore) problems.push(t.task.errors.maxBelowScores(topScore))
    if (weightValue != null && !(weightValue >= 0 && weightValue <= 100)) problems.push(t.task.errors.weight)
    if (!date) problems.push(t.task.errors.date)
    setErrors(problems)
    if (problems.length) return
    saveTask({
      id: task?.id ?? newId(),
      classId: cls.id,
      period: period.index,
      categoryId,
      name: name.trim(),
      max: maxValue,
      date,
      ...(cls.setup.method === 'weighted' && weightValue != null ? { weight: weightValue } : {}),
    })
    onClose()
  }

  return (
    <Dialog
      title={task ? t.task.editTitle : t.task.addTitle}
      onClose={onClose}
      footer={
        confirming ? (
          <>
            <button type="button" className="btn" onClick={() => setConfirming(false)}>
              {t.common.cancel}
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                deleteTask(task!.id)
                onClose()
              }}
            >
              {t.task.confirmDeleteButton}
            </button>
          </>
        ) : (
          <>
            {task && (
              <button type="button" className="btn btn-danger mr-auto" disabled={locked} onClick={() => setConfirming(true)}>
                <IconTrash size={16} />
                {t.task.deleteTask}
              </button>
            )}
            <button type="button" className="btn" onClick={onClose}>
              {t.common.cancel}
            </button>
            {locked && <span className="mr-auto text-sm font-semibold text-muted">{t.lock.lockedHint}</span>}
            <button type="button" className="btn btn-primary" disabled={locked} onClick={save}>
              {t.common.save}
            </button>
          </>
        )
      }
    >
      {confirming ? (
        <p className="rounded-2xl bg-[color-mix(in_srgb,var(--bad)_10%,transparent)] p-4 font-semibold text-bad">
          {t.task.confirmDelete(recorded.length)}
        </p>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <label>
            <span className="label">{t.task.name}</span>
            <input id="task-name" data-autofocus className="input" value={name} placeholder={t.task.namePlaceholder} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            <span className="label">{t.task.category}</span>
            <select id="task-category" className="select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {cls.setup.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.weight}%
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="label">{t.task.max}</span>
              <input id="task-max" className="input tnum" inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} />
            </label>
            <label>
              <span className="label">{t.task.date}</span>
              <input id="task-date" className="input" type="date" value={date} min={period.start} max={period.end} onChange={(e) => setDate(e.target.value)} />
            </label>
          </div>
          {cls.setup.method === 'weighted' && (
            <label>
              <span className="label">{t.task.weight}</span>
              <input id="task-weight" className="input tnum" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
              <span className="mt-1 block text-xs text-muted">{t.task.weightHint}</span>
            </label>
          )}
          {errors.length > 0 && (
            <ul role="alert" className="flex flex-col gap-1 text-sm font-semibold text-bad">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <button type="submit" hidden />
        </form>
      )}
    </Dialog>
  )
}
