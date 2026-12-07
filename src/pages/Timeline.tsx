import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { IconAttendance, IconBook, IconChevronLeft, IconChevronRight, IconDoor, IconGradebook, IconPencil } from '../components/ui/icons'
import { useWorkspace } from '../data/AppData'
import { sectionLabel } from '../data/hooks'
import type { Section, TaskInfo, Workspace } from '../data/types'
import { dayItems, hourRange, monthGrid, shiftDate, tasksOn, weekDays, type AttendanceState, type CalendarView, type DayItem } from '../domain/calendar'
import { classGrades, classStats, taskProgress } from '../domain/grades'
import { lessonsOn } from '../domain/lessons'
import { currentPeriod } from '../domain/periods'
import type { MeetingStatus } from '../domain/schedule'
import { addDaysISO, formatLongDate, formatMonthYear, formatRange, formatTime, minutesOf, nowMinutes, parseISODate, toISODate, weekdayName, weekdayOf } from '../lib/dates'
import { t } from '../lib/i18n'
import { useMediaQuery, WIDE } from '../lib/useMediaQuery'
import { useNow } from '../lib/useNow'

const VIEW_KEY = 'beya.timelineView'
const VIEWS: CalendarView[] = ['day', 'week', 'month']
const HOUR_PX = 60

function storedView(): CalendarView {
  try {
    const v = localStorage.getItem(VIEW_KEY)
    return v === 'week' || v === 'month' ? v : 'day'
  } catch {
    return 'day'
  }
}

const shortSection = (s: Section) => `${s.gradeLevel} – ${s.name}`

/** Opens the class's gradebook on this task's list of learners, ready to score them one after another. */
const scoreUrl = (task: TaskInfo) => `/gradebook/${task.classId}?q=${task.period}&score=${task.id}`

/** "10 – Kamagong · Quiz 3": two classes often give a task of the same name on the same day. */
function taskLabel(ws: Workspace, task: TaskInfo): string {
  const cls = ws.classes.find((c) => c.id === task.classId)
  const section = cls ? ws.sections.find((x) => x.id === cls.sectionId) : undefined
  return section ? `${shortSection(section)} · ${task.name}` : task.name
}
const DOT: Record<AttendanceState, string> = { taken: 'bg-ok', missing: 'bg-warn', upcoming: 'bg-brand' }
const STATUS_CHIP: Record<MeetingStatus, string> = { done: 'chip', now: 'chip chip-hi', next: 'chip chip-pink', later: 'chip' }

/** The first class meeting after a date, looking up to three weeks ahead. */
function nextAfter(ws: Workspace, iso: string, now: Date): { date: string; item: DayItem } | null {
  for (let i = 1; i <= 21; i++) {
    const date = addDaysISO(iso, i)
    const first = dayItems(ws, date, now)[0]
    if (first) return { date, item: first }
  }
  return null
}

/**
 * The Timeline: the teacher's classes by day, week or month, from any date, like a calendar. Moving
 * back shows what happened (attendance taken or not, tasks given); moving ahead shows what's coming.
 */
export default function Timeline() {
  const { ws } = useWorkspace()
  const now = useNow()
  const today = toISODate(now)
  const wide = useMediaQuery(WIDE)
  const [params, setParams] = useSearchParams()
  const viewParam = params.get('view')
  const view: CalendarView = viewParam === 'day' || viewParam === 'week' || viewParam === 'month' ? viewParam : storedView()
  const date = params.get('date') ?? today

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, view)
    } catch {
      // Only a convenience.
    }
  }, [view])

  const go = (next: { view?: CalendarView; date?: string }) => setParams({ view: next.view ?? view, date: next.date ?? date }, { replace: true })
  const week = weekDays(date)
  const title = view === 'day' ? formatLongDate(date) : view === 'week' ? formatRange(week[0], week[6]) : formatMonthYear(date)
  const period = currentPeriod(ws.schoolYear, date)

  return (
    <div>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <p className="eyebrow">{t.timeline.eyebrow(ws.schoolYear.label, t.periods.quarter(period.index))}</p>
          <h1 className="mt-0.5 text-[clamp(1.55rem,3.4vw,2.1rem)] leading-tight font-extrabold">{title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn" onClick={() => go({ date: today })} disabled={date === today}>
            {t.timeline.today}
          </button>
          <div className="flex gap-1">
            <button type="button" className="icon-btn" aria-label={t.timeline.previous[view]} onClick={() => go({ date: shiftDate(date, view, -1) })}>
              <IconChevronLeft size={18} />
            </button>
            <button type="button" className="icon-btn" aria-label={t.timeline.next[view]} onClick={() => go({ date: shiftDate(date, view, 1) })}>
              <IconChevronRight size={18} />
            </button>
          </div>
          <label>
            <span className="sr-only">{t.timeline.view}</span>
            <select id="timeline-view" className="select w-32 font-semibold" value={view} onChange={(e) => go({ view: e.target.value as CalendarView })}>
              {VIEWS.map((v) => (
                <option key={v} value={v}>
                  {t.timeline.views[v]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {view === 'day' && <DayView ws={ws} date={date} now={now} />}
      {view === 'week' &&
        (wide ? <WeekGrid ws={ws} days={week} now={now} onOpen={(d) => go({ view: 'day', date: d })} /> : <WeekList ws={ws} days={week} now={now} onOpen={(d) => go({ view: 'day', date: d })} />)}
      {view === 'month' && <MonthGrid ws={ws} date={date} now={now} compact={!wide} onOpen={(d) => go({ view: 'day', date: d })} />}
      {view !== 'day' && (
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          {(['taken', 'missing', 'upcoming'] as AttendanceState[]).map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${DOT[s]}`} />
              {t.timeline.legend[s]}
            </span>
          ))}
        </p>
      )}
    </div>
  )
}

function DayView({ ws, date, now }: { ws: Workspace; date: string; now: Date }) {
  const today = toISODate(now)
  const items = dayItems(ws, date, now)
  const outside = date < ws.schoolYear.start || date > ws.schoolYear.end
  const period = currentPeriod(ws.schoolYear, today)
  const after = items.length === 0 || items.every((i) => i.status === 'done') ? nextAfter(ws, date, now) : null
  const afterLine = after
    ? t.timeline.nextAfter(`${sectionLabel(after.item.section)} · ${after.item.cls.subject}`, weekdayName(weekdayOf(after.date)), formatTime(after.item.meeting.start))
    : null

  if (items.length === 0) {
    return (
      <div className="card px-6 py-10 text-center">
        <p className="font-display text-xl font-bold">{outside ? t.timeline.outside : t.timeline.noClasses}</p>
        {afterLine && <p className="mt-1 text-muted">{afterLine}</p>}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl">
      <ol className="flex flex-col">
        {items.map(({ cls, section, meeting, status, attendance }) => {
          const tasks = tasksOn(ws, date).filter((x) => x.classId === cls.id)
          const lessons = lessonsOn(ws, cls.id, date)
          const missing = date === today ? classStats(classGrades(ws, cls.id, period.index), cls.setup).missing : 0
          return (
            <li key={cls.id} className={`grid grid-cols-[3.8rem_1.1rem_1fr] gap-2 sm:grid-cols-[4.5rem_1.25rem_1fr] sm:gap-3 ${status === 'done' ? 'opacity-75' : ''}`}>
              <span className="tnum pt-4 text-right text-sm font-bold text-muted">{formatTime(meeting.start)}</span>
              <span className="relative flex justify-center before:absolute before:top-0 before:bottom-0 before:w-0.5 before:bg-line">
                <i
                  className={`relative mt-[1.15rem] h-3 w-3 rounded-full border-2 ${
                    status === 'now' ? 'border-brand bg-brand shadow-[0_0_0_4px_var(--brand-soft)]' : status === 'done' ? 'border-muted bg-muted' : 'border-brand bg-surface'
                  }`}
                />
              </span>
              <article className={`card my-1.5 flex flex-col gap-2 p-4 ${status === 'now' ? 'border-brand shadow-[0_0_0_1px_var(--brand)]' : ''}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold">{sectionLabel(section)}</h2>
                    <p className="text-sm text-muted">
                      {cls.subject} · {formatTime(meeting.start)}–{formatTime(meeting.end)} ·{' '}
                      <span className="inline-flex items-center gap-1 whitespace-nowrap">
                        <IconDoor size={14} />
                        {meeting.room}
                      </span>
                    </p>
                  </div>
                  <span className={STATUS_CHIP[status]}>{t.timeline.status[status]}</span>
                </div>
                {(attendance !== 'upcoming' || missing > 0) && (
                  <div className="flex flex-wrap gap-1.5">
                    {attendance !== 'upcoming' && <span className={`chip ${attendance === 'taken' ? 'chip-ok' : 'chip-warn'}`}>{t.timeline.attendance[attendance]}</span>}
                    {missing > 0 && <span className="chip chip-warn">{t.timeline.missing(missing)}</span>}
                  </div>
                )}
                {lessons.map(({ plan, unit, entry }) => (
                  <Link key={`${plan.id}-${entry.part}`} to={`/lessons/${plan.id}`} className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm hover:ring-1 hover:ring-brand">
                    <IconBook size={16} className="flex-none text-brand-text" />
                    <span className={`min-w-0 flex-1 truncate font-semibold ${entry.done ? 'line-through opacity-70' : ''}`}>{unit.title}</span>
                    {entry.parts > 1 && <span className="text-xs text-muted">{t.lessons.part(entry.part, entry.parts)}</span>}
                  </Link>
                ))}
                <div className="flex flex-wrap gap-2">
                  {attendance === 'missing' && (
                    <Link to={`/attendance/${cls.id}?date=${date}`} className="btn btn-sm btn-primary">
                      <IconAttendance size={15} />
                      {t.timeline.takeAttendance}
                    </Link>
                  )}
                  {tasks.map((task) => {
                    const { done, total } = taskProgress(ws, task)
                    return (
                      <Link key={task.id} to={scoreUrl(task)} className="btn btn-sm">
                        <IconPencil size={15} />
                        {t.timeline.scoreTask(task.name)}
                        <span className={`tnum text-xs ${done < total ? 'text-warn' : 'text-ok'}`}>
                          {done}/{total}
                        </span>
                      </Link>
                    )
                  })}
                  <Link to={`/gradebook/${cls.id}`} className="btn btn-sm">
                    <IconGradebook size={15} />
                    {t.timeline.gradebook}
                  </Link>
                </div>
              </article>
            </li>
          )
        })}
      </ol>
      {afterLine && <p className="mt-4 text-center text-sm text-muted">{afterLine}</p>}
    </div>
  )
}

/** A week as a time grid, Monday to Sunday (laptop). */
function WeekGrid({ ws, days, now, onOpen }: { ws: Workspace; days: string[]; now: Date; onOpen: (d: string) => void }) {
  const today = toISODate(now)
  const [h0, h1] = hourRange(ws)
  const hours = Array.from({ length: h1 - h0 }, (_, i) => h0 + i)
  const top = (min: number) => ((min - h0 * 60) / 60) * HOUR_PX
  const cols = 'grid grid-cols-[3.75rem_repeat(7,minmax(0,1fr))]'
  const nowMin = nowMinutes(now)

  return (
    <div className="card overflow-hidden">
      <div className={`${cols} border-b border-line`}>
        <span />
        {days.map((d) => {
          const day = parseISODate(d)
          return (
            <button key={d} type="button" onClick={() => onOpen(d)} className="flex flex-col items-center gap-0.5 py-2 hover:bg-surface-2" aria-label={t.timeline.openDay(formatLongDate(d))}>
              <span className="text-xs font-semibold text-muted">{weekdayName(day.getDay(), 'short')}</span>
              <span className={`tnum grid h-8 w-8 place-items-center rounded-full font-display text-lg font-bold ${d === today ? 'bg-brand text-brand-ink' : ''}`}>{day.getDate()}</span>
            </button>
          )
        })}
      </div>
      <div className={`${cols} border-b border-line`}>
        <span className="px-2 py-1.5 text-right text-[0.65rem] font-semibold text-muted">{t.timeline.tasks}</span>
        {days.map((d) => {
          const tasks = tasksOn(ws, d)
          return (
            <div key={d} className="flex min-h-8 min-w-0 flex-col gap-0.5 border-l border-line p-1">
              {tasks.slice(0, 2).map((task) => (
                <Link
                  key={task.id}
                  to={scoreUrl(task)}
                  className="truncate rounded-md bg-brand-soft px-1.5 py-0.5 text-[0.65rem] font-semibold hover:ring-1 hover:ring-brand"
                  title={t.timeline.scoreTask(taskLabel(ws, task))}
                >
                  {taskLabel(ws, task)}
                </Link>
              ))}
              {tasks.length > 2 && <span className="text-[0.65rem] font-semibold text-muted">{t.timeline.more(tasks.length - 2)}</span>}
            </div>
          )
        })}
      </div>
      <div className={`${cols} relative max-h-[62vh] overflow-y-auto`}>
        <div className="relative" style={{ height: hours.length * HOUR_PX }}>
          {hours.map((h) => (
            <span key={h} className="tnum absolute right-2 -translate-y-1/2 text-[0.68rem] font-semibold text-muted" style={{ top: top(h * 60) }}>
              {h > h0 ? formatTime(`${String(h).padStart(2, '0')}:00`) : ''}
            </span>
          ))}
        </div>
        {days.map((d) => {
          const day = parseISODate(d).getDay()
          return (
            <div key={d} className={`relative border-l border-line ${day === 0 || day === 6 ? 'bg-surface-2/40' : ''}`} style={{ height: hours.length * HOUR_PX }}>
              {hours.map((h) => (
                <span key={h} className="absolute inset-x-0 border-t border-line/70" style={{ top: top(h * 60) }} />
              ))}
              {dayItems(ws, d, now).map(({ cls, section, meeting, status, attendance }) => {
                const start = minutesOf(meeting.start)
                const end = minutesOf(meeting.end)
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => onOpen(d)}
                    className={`absolute inset-x-1 flex flex-col overflow-hidden rounded-lg border-l-4 border-brand bg-brand-soft px-1.5 py-1 text-left text-[0.7rem] leading-tight hover:brightness-[1.03] ${
                      status === 'done' ? 'opacity-70' : ''
                    } ${status === 'now' ? 'shadow-[0_0_0_2px_var(--brand)]' : ''}`}
                    style={{ top: top(start) + 1, height: ((end - start) / 60) * HOUR_PX - 2 }}
                    title={`${sectionLabel(section)} · ${cls.subject} · ${meeting.room}`}
                  >
                    <span className="flex items-center justify-between gap-1">
                      <span className="tnum font-semibold text-muted">{formatTime(meeting.start)}</span>
                      <span className={`h-2 w-2 flex-none rounded-full ${DOT[attendance]}`} title={t.timeline.attendance[attendance]} />
                    </span>
                    <b className="truncate text-[0.78rem]">{shortSection(section)}</b>
                    <span className="truncate text-muted">
                      {cls.subject} · {meeting.room}
                    </span>
                  </button>
                )
              })}
              {d === today && nowMin >= h0 * 60 && nowMin <= h1 * 60 && (
                <span className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-bad" style={{ top: top(nowMin) }}>
                  <span className="absolute -top-1 -left-1 h-2.5 w-2.5 rounded-full bg-bad" />
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** A week as a list of days (phone). */
function WeekList({ ws, days, now, onOpen }: { ws: Workspace; days: string[]; now: Date; onOpen: (d: string) => void }) {
  const today = toISODate(now)
  return (
    <ul className="flex flex-col gap-3">
      {days.map((d) => {
        const items = dayItems(ws, d, now)
        const tasks = tasksOn(ws, d)
        return (
          <li key={d} className="card overflow-hidden">
            <button type="button" onClick={() => onOpen(d)} className="flex w-full items-center justify-between gap-2 border-b border-line px-4 py-2.5 text-left hover:bg-surface-2">
              <b className={d === today ? 'text-brand-text' : ''}>{formatLongDate(d)}</b>
              <span className="text-xs text-muted">{items.length ? t.timeline.classes(items.length) : ''}</span>
            </button>
            {items.length === 0 ? (
              <p className="px-4 py-2.5 text-sm text-muted">{t.timeline.noClasses}</p>
            ) : (
              <ul className="divide-y divide-line">
                {items.map(({ cls, section, meeting, attendance }) => (
                  <li key={cls.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                    <span className="tnum w-16 text-xs font-bold text-muted">{formatTime(meeting.start)}</span>
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      {shortSection(section)} · {cls.subject}
                    </span>
                    <span className={`h-2.5 w-2.5 flex-none rounded-full ${DOT[attendance]}`} title={t.timeline.attendance[attendance]} />
                  </li>
                ))}
              </ul>
            )}
            {tasks.length > 0 && (
              <div className="flex flex-wrap gap-1.5 border-t border-line px-4 py-2">
                {tasks.map((task) => (
                  <Link key={task.id} to={scoreUrl(task)} className="chip chip-pink hover:ring-1 hover:ring-brand" title={t.timeline.scoreTask(taskLabel(ws, task))}>
                    <IconPencil size={12} />
                    {taskLabel(ws, task)}
                  </Link>
                ))}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** A month as six weeks of boxes. On a phone each box shows dots instead of class names. */
function MonthGrid({ ws, date, now, compact, onOpen }: { ws: Workspace; date: string; now: Date; compact: boolean; onOpen: (d: string) => void }) {
  const today = toISODate(now)
  const month = parseISODate(date).getMonth()
  const cells = monthGrid(date)
  return (
    <div className="card overflow-hidden">
      <div className="grid grid-cols-7 border-b border-line">
        {[0, 1, 2, 3, 4, 5, 6].map((d) => (
          <span key={d} className="py-2 text-center text-xs font-bold text-muted">
            {weekdayName(d, 'short')}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((d, i) => {
          const day = parseISODate(d)
          const inMonth = day.getMonth() === month
          const items = dayItems(ws, d, now)
          const tasks = tasksOn(ws, d)
          const shown = compact ? 0 : 3
          return (
            <button
              key={d}
              type="button"
              onClick={() => onOpen(d)}
              aria-label={t.timeline.openDay(formatLongDate(d))}
              className={`flex min-w-0 flex-col gap-1 border-line p-1.5 text-left hover:bg-surface-2 ${compact ? 'min-h-16' : 'min-h-28'} ${
                i % 7 !== 6 ? 'border-r' : ''
              } ${i < 35 ? 'border-b' : ''} ${inMonth ? '' : 'bg-surface-2/50 text-muted'}`}
            >
              <span className={`tnum grid h-7 w-7 place-items-center rounded-full text-sm font-bold ${d === today ? 'bg-brand text-brand-ink' : ''}`}>{day.getDate()}</span>
              {compact ? (
                <span className="flex flex-wrap gap-1 px-0.5">
                  {items.map((it) => (
                    <span key={it.cls.id} className={`h-1.5 w-1.5 rounded-full ${DOT[it.attendance]}`} />
                  ))}
                  {tasks.length > 0 && <span className="h-1.5 w-1.5 rotate-45 bg-hi" />}
                </span>
              ) : (
                <span className="flex min-w-0 flex-col gap-0.5">
                  {items.slice(0, shown).map((it) => (
                    <span key={it.cls.id} className="flex min-w-0 items-center gap-1 text-[0.68rem]">
                      <span className={`h-1.5 w-1.5 flex-none rounded-full ${DOT[it.attendance]}`} />
                      <span className="truncate">
                        <span className="tnum text-muted">{formatTime(it.meeting.start).replace(/\s?[AP]M$/, '')}</span> {shortSection(it.section)}
                      </span>
                    </span>
                  ))}
                  {items.length > shown && <span className="text-[0.65rem] font-semibold text-muted">{t.timeline.more(items.length - shown)}</span>}
                  {tasks.slice(0, 1).map((task) => (
                    <span key={task.id} className="truncate rounded-md bg-brand-soft px-1 py-0.5 text-[0.62rem] font-semibold" title={taskLabel(ws, task)}>
                      {taskLabel(ws, task)}
                    </span>
                  ))}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
