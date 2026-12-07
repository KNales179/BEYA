import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { IconChevronLeft, IconPlus, IconTrash, IconUpload } from '../components/ui/icons'
import { PageHeader } from '../components/ui/PageHeader'
import { useWorkspace } from '../data/AppData'
import { sectionLabel, sortedClasses } from '../data/hooks'
import type { LessonUnit } from '../data/types'
import { fitToDates, planDates, scheduleLessons, splitIntoLessons } from '../domain/lessons'
import { newId } from '../domain/setup'
import { extractText } from '../features/lessons/extract'
import { addDaysISO, formatDayDate, toISODate } from '../lib/dates'
import { t } from '../lib/i18n'

/**
 * A new lesson plan: the module or textbook (a file or pasted text), the lessons BEYA found in it, and
 * the dates to teach it in. Nothing is saved until the teacher presses Save.
 */
export default function LessonNew() {
  const { ws, saveLessonPlan } = useWorkspace()
  const navigate = useNavigate()
  const classes = sortedClasses(ws)
  const today = toISODate(new Date())
  const [classId, setClassId] = useState(classes[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [source, setSource] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [units, setUnits] = useState<LessonUnit[] | null>(null)
  const [start, setStart] = useState(today)
  const [byWeeks, setByWeeks] = useState(false)
  const [end, setEnd] = useState(addDaysISO(today, 27))
  const [weeks, setWeeks] = useState(4)
  const [skip, setSkip] = useState<string[]>([])
  const [skipDay, setSkipDay] = useState('')
  const cls = ws.classes.find((c) => c.id === classId)
  const until = byWeeks ? addDaysISO(start, weeks * 7 - 1) : end
  const dates = useMemo(() => (cls && until >= start ? planDates(cls, start, until, skip) : []), [cls, start, until, skip])
  const schedule = useMemo(() => (units ? scheduleLessons(units, dates) : null), [units, dates])

  const read = async (file: File) => {
    setError('')
    setBusy(t.lessons.reading)
    try {
      const content = await extractText(file, (m) => setBusy(`${t.lessons.reading} ${m}`))
      setText(content)
      setSource(file.name)
      if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''))
      setUnits(null)
    } catch (e) {
      setError((e as Error).message === 'unsupported' ? t.lessons.unsupported : t.lessons.readFailed)
    } finally {
      setBusy(null)
    }
  }

  const find = () => {
    const found = splitIntoLessons(text)
    if (!found.length) return setError(t.lessons.nothingFound)
    setError('')
    setUnits(found)
  }

  const save = () => {
    if (!cls || !units || !schedule) return
    const plan = {
      id: newId('plan'),
      classId: cls.id,
      title: title.trim() || t.lessons.untitled,
      source: source || t.lessons.pasted,
      start,
      end: until,
      skip,
      units,
      entries: schedule.entries,
      createdAt: new Date().toISOString(),
    }
    saveLessonPlan(plan)
    navigate(`/lessons/${plan.id}`)
  }

  const setUnit = (i: number, patch: Partial<LessonUnit>) => setUnits((us) => us && us.map((u, j) => (j === i ? { ...u, ...patch } : u)))
  const unitTitle = (id: string) => units?.find((u) => u.id === id)?.title ?? ''

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/lessons" className="link mb-3 inline-flex items-center gap-1 text-sm">
        <IconChevronLeft size={16} />
        {t.lessons.title}
      </Link>
      <PageHeader title={t.lessons.create} />

      <section className="card mb-4 flex flex-col gap-3 p-4 sm:p-5">
        <h2 className="font-bold">1. {t.lessons.step1}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            <span className="label">{t.analytics.class}</span>
            <select className="select" value={classId} onChange={(e) => setClassId(e.target.value)}>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {sectionLabel(ws.sections.find((s) => s.id === c.sectionId)!)} · {c.subject}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">{t.lessons.planTitle}</span>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Mathematics 10 · Quarter 3 Module 1" />
          </label>
        </div>
        <label className="btn self-start">
          <IconUpload size={16} />
          {t.lessons.upload}
          <input
            type="file"
            hidden
            accept=".pdf,.docx,.txt,.md,image/*"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void read(f)
            }}
          />
        </label>
        <p className="text-xs text-muted">{t.lessons.uploadHint}</p>
        <label>
          <span className="label">{source ? t.lessons.textFrom(source) : t.lessons.orPaste}</span>
          <textarea className="input min-h-40 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} placeholder={'Lesson 1: Polynomial Functions\n…\nLesson 2: Circles\n…'} />
        </label>
        {busy && (
          <p role="status" className="text-sm font-semibold">
            {busy}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm font-semibold text-bad">
            {error}
          </p>
        )}
        <button type="button" className="btn btn-primary self-start" disabled={!text.trim() || !!busy} onClick={find}>
          {t.lessons.find}
        </button>
      </section>

      {units && (
        <section className="card mb-4 flex flex-col gap-3 p-4 sm:p-5">
          <h2 className="font-bold">2. {t.lessons.step2(units.length)}</h2>
          <p className="text-xs text-muted">{t.lessons.step2Hint}</p>
          <ol className="flex flex-col gap-2">
            {units.map((u, i) => (
              <li key={u.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)_5rem_auto] items-center gap-2">
                <b className="tnum text-sm">{i + 1}.</b>
                <input className="input" aria-label={t.lessons.lessonTitle} value={u.title} onChange={(e) => setUnit(i, { title: e.target.value })} />
                <label className="flex items-center gap-1 text-xs" title={t.lessons.meetings}>
                  <input className="input w-14" type="number" min={1} max={20} value={u.meetings} onChange={(e) => setUnit(i, { meetings: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })} />
                  ×
                </label>
                <button type="button" className="btn btn-sm" aria-label={t.own.remove} onClick={() => setUnits(units.filter((_, j) => j !== i))}>
                  <IconTrash size={14} />
                </button>
                {u.pages && <span className="col-start-2 -mt-1 text-xs text-muted">{t.lessons.pages(u.pages)}</span>}
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="btn btn-sm self-start"
            onClick={() => setUnits([...units, { id: newId('unit'), title: t.lessons.newLesson(units.length + 1), text: '', pages: '', meetings: 1 }])}
          >
            <IconPlus size={14} />
            {t.lessons.addLesson}
          </button>
        </section>
      )}

      {units && (
        <section className="card mb-4 flex flex-col gap-3 p-4 sm:p-5">
          <h2 className="font-bold">3. {t.lessons.step3}</h2>
          <div className="flex flex-wrap items-end gap-3">
            <label>
              <span className="label">{t.lessons.start}</span>
              <input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <div className="seg" role="group">
              <button type="button" aria-pressed={!byWeeks} onClick={() => setByWeeks(false)}>
                {t.lessons.untilDate}
              </button>
              <button type="button" aria-pressed={byWeeks} onClick={() => setByWeeks(true)}>
                {t.lessons.forWeeks}
              </button>
            </div>
            {byWeeks ? (
              <label>
                <span className="label">{t.lessons.weeks}</span>
                <input className="input w-24" type="number" min={1} max={40} value={weeks} onChange={(e) => setWeeks(Math.max(1, Number(e.target.value) || 1))} />
              </label>
            ) : (
              <label>
                <span className="label">{t.lessons.end}</span>
                <input className="input" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
              </label>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label>
              <span className="label">{t.lessons.skip}</span>
              <input className="input" type="date" value={skipDay} onChange={(e) => setSkipDay(e.target.value)} />
            </label>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!skipDay}
              onClick={() => {
                if (skipDay && !skip.includes(skipDay)) setSkip([...skip, skipDay].sort())
                setSkipDay('')
              }}
            >
              {t.lessons.addSkip}
            </button>
            {skip.map((d) => (
              <button key={d} type="button" className="chip" onClick={() => setSkip(skip.filter((x) => x !== d))} title={t.own.remove}>
                {formatDayDate(d)} ×
              </button>
            ))}
          </div>
          <p className="text-sm">
            {t.lessons.meetingsAvailable(dates.length)}
            {schedule && schedule.overflow > 0 && <b className="text-warn"> {t.lessons.overflow(schedule.overflow)}</b>}
            {schedule && schedule.spare > 0 && <span className="text-muted"> {t.lessons.spare(schedule.spare)}</span>}
          </p>
          {dates.length > 0 && (schedule?.overflow || schedule?.spare) ? (
            <button type="button" className="btn btn-sm self-start" onClick={() => setUnits(fitToDates(units, dates.length))}>
              {t.lessons.fit}
            </button>
          ) : null}
          {schedule && schedule.entries.length > 0 && (
            <ol className="max-h-80 divide-y divide-line overflow-auto rounded-xl border border-line text-sm">
              {schedule.entries.map((e) => (
                <li key={e.date} className="flex gap-3 px-3 py-1.5">
                  <span className="w-28 flex-none text-muted">{formatDayDate(e.date)}</span>
                  <span className="flex-1">
                    {unitTitle(e.unitId)}
                    {e.parts > 1 && <span className="text-muted"> · {t.lessons.part(e.part, e.parts)}</span>}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <button type="button" className="btn btn-primary self-start" disabled={!schedule?.entries.length} onClick={save}>
            {t.lessons.save}
          </button>
        </section>
      )}
    </div>
  )
}
