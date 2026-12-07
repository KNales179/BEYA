import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { IconChevronLeft, IconPrinter } from '../components/ui/icons'
import { PageHeader } from '../components/ui/PageHeader'
import { useWorkspace } from '../data/AppData'
import { sectionLabel, teacherName } from '../data/hooks'
import type { LessonPlan, LessonPlanEntry } from '../data/types'
import { planDates, shiftRemaining } from '../domain/lessons'
import { addDaysISO, formatDayDate, toISODate } from '../lib/dates'
import { t } from '../lib/i18n'

/** One lesson plan: each meeting's lesson, ticked off as it is taught, and the daily lesson log to print. */
export default function LessonPlanView() {
  const { ws, saveLessonPlan, deleteLessonPlan } = useWorkspace()
  const { id } = useParams()
  const navigate = useNavigate()
  const [printing, setPrinting] = useState(false)
  const [message, setMessage] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const plan = ws.lessons.find((p) => p.id === id)
  if (!plan) return <Navigate to="/lessons" replace />
  const cls = ws.classes.find((c) => c.id === plan.classId)
  if (!cls) return <Navigate to="/lessons" replace />
  const section = ws.sections.find((s) => s.id === cls.sectionId)!
  const today = toISODate(new Date())
  const unit = (e: LessonPlanEntry) => plan.units.find((u) => u.id === e.unitId)
  const entries = [...plan.entries].sort((a, b) => a.date.localeCompare(b.date))
  const save = (next: Partial<LessonPlan>) => saveLessonPlan({ ...plan, ...next })
  const setEntry = (e: LessonPlanEntry, patch: Partial<LessonPlanEntry>) => save({ entries: plan.entries.map((x) => (x === e ? { ...x, ...patch } : x)) })

  /** Puts the lessons not taught yet on the next meeting days from today, going past the end date if needed. */
  const moveAlong = () => {
    const left = plan.entries.filter((e) => !e.done).length
    let until = plan.end > today ? plan.end : today
    let dates = planDates(cls, today, until, plan.skip)
    while (dates.length < left && until < ws.schoolYear.end) {
      until = addDaysISO(until, 7)
      dates = planDates(cls, today, until, plan.skip)
    }
    const moved = shiftRemaining(plan.entries, dates)
    save({ entries: moved, end: moved.reduce((m, e) => (e.date > m ? e.date : m), plan.end) })
    setMessage(moved.length < plan.entries.length ? t.lessons.movedShort(plan.entries.length - moved.length) : t.lessons.moved)
  }

  if (printing) {
    return (
      <div>
        <div className="no-print mb-4 flex gap-2">
          <button type="button" className="btn" onClick={() => setPrinting(false)}>
            <IconChevronLeft size={16} />
            {t.common.back}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <IconPrinter size={16} />
            {t.reports.print}
          </button>
        </div>
        <div className="card print-sheet p-5">
          <div className="mb-3 text-center">
            <p className="text-xs">{ws.teacher.school}</p>
            <h2 className="text-lg font-extrabold">{t.lessons.logTitle}</h2>
            <p className="text-xs">
              {sectionLabel(section)} · {cls.subject} · {teacherName(ws)} {ws.teacher.lastName} · {plan.title}
            </p>
          </div>
          <table className="print-table text-[0.72rem]">
            <thead>
              <tr>
                <th>{t.lessons.date}</th>
                <th className="name">{t.lessons.objectives}</th>
                <th className="name">{t.lessons.content}</th>
                <th className="name">{t.lessons.resources}</th>
                <th className="name">{t.lessons.procedures}</th>
                <th className="name">{t.lessons.remarks}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => {
                const u = unit(e)
                return (
                  <tr key={e.date} className="align-top">
                    <td>{formatDayDate(e.date)}</td>
                    <td className="name min-w-40 whitespace-normal">&nbsp;</td>
                    <td className="name whitespace-normal">
                      {u?.title}
                      {e.parts > 1 ? ` (${t.lessons.part(e.part, e.parts)})` : ''}
                    </td>
                    <td className="name whitespace-normal">
                      {plan.source}
                      {u?.pages ? `, ${t.lessons.pages(u.pages)}` : ''}
                    </td>
                    <td className="name min-w-48 whitespace-normal">&nbsp;</td>
                    <td className="name whitespace-normal">{e.notes || (e.done ? t.lessons.taughtMark : '')}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="mt-2 text-[0.65rem]">{t.lessons.logNote}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/lessons" className="link mb-3 inline-flex items-center gap-1 text-sm">
        <IconChevronLeft size={16} />
        {t.lessons.title}
      </Link>
      <PageHeader
        eyebrow={`${sectionLabel(section)} · ${cls.subject} · ${plan.source}`}
        title={plan.title}
        actions={
          <>
            <button type="button" className="btn" onClick={moveAlong}>
              {t.lessons.moveAlong}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setPrinting(true)}>
              <IconPrinter size={16} />
              {t.lessons.printLog}
            </button>
          </>
        }
      />
      <p className="mb-2 text-sm text-muted">{t.lessons.moveHint}</p>
      {message && (
        <p role="status" className="mb-3 text-sm font-semibold text-ok">
          {message}
        </p>
      )}
      <ol className="card divide-y divide-line overflow-hidden">
        {entries.map((e) => {
          const u = unit(e)
          return (
            <li key={`${e.date}-${e.unitId}-${e.part}`} className={`flex flex-wrap items-start gap-3 px-4 py-2.5 ${e.date === today ? 'bg-brand-soft' : ''}`}>
              <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--brand-text)]" checked={e.done} onChange={() => setEntry(e, { done: !e.done })} aria-label={t.lessons.markTaught} />
              <span className="w-28 flex-none text-sm text-muted">{formatDayDate(e.date)}</span>
              <span className="min-w-0 flex-1">
                <span className={`block font-semibold ${e.done ? 'line-through opacity-70' : ''}`}>{u?.title}</span>
                <span className="block text-xs text-muted">
                  {e.parts > 1 ? t.lessons.part(e.part, e.parts) : ''}
                  {u?.pages ? `${e.parts > 1 ? ' · ' : ''}${t.lessons.pages(u.pages)}` : ''}
                </span>
                <input
                  className="input mt-1 text-sm"
                  placeholder={t.lessons.notes}
                  defaultValue={e.notes}
                  onBlur={(ev) => ev.target.value !== e.notes && setEntry(e, { notes: ev.target.value })}
                />
              </span>
            </li>
          )
        })}
      </ol>
      <details className="mt-4">
        <summary className="link cursor-pointer text-sm">{t.lessons.lessonTexts}</summary>
        <div className="mt-2 flex flex-col gap-3">
          {plan.units.map((u) => (
            <div key={u.id} className="card p-4">
              <h3 className="font-bold">{u.title}</h3>
              <p className="mt-1 text-xs whitespace-pre-line text-muted">{u.text.slice(0, 1200) || '–'}</p>
            </div>
          ))}
        </div>
      </details>
      <div className="mt-6 border-t border-line pt-4">
        {confirmDelete ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex-1 text-sm font-semibold text-bad">{t.lessons.deleteWarning}</p>
            <button type="button" className="btn btn-sm" onClick={() => setConfirmDelete(false)}>
              {t.common.cancel}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => {
                deleteLessonPlan(plan.id)
                navigate('/lessons')
              }}
            >
              {t.lessons.delete}
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-sm btn-danger" onClick={() => setConfirmDelete(true)}>
            {t.lessons.delete}
          </button>
        )}
      </div>
    </div>
  )
}
