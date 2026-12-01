import { useState } from 'react'
import { Link } from 'react-router-dom'
import { IconAttendance, IconPlus } from '../components/ui/icons'
import { PageHeader } from '../components/ui/PageHeader'
import { useWorkspace } from '../data/AppData'
import { learnerName } from '../data/format'
import { sectionLabel, sectionOf, teacherName, useAttention } from '../data/hooks'
import { attendanceId } from '../data/types'
import type { AttentionItem } from '../domain/attention'
import { classGrades, classStats } from '../domain/grades'
import { currentPeriod, weekOfPeriod } from '../domain/periods'
import { meetingsOn, nextMeeting } from '../domain/schedule'
import { formatDayDate, formatLongDate, formatTime, minutesOf, nowMinutes, toISODate, weekdayName, weekdayOf } from '../lib/dates'
import { t } from '../lib/i18n'
import { useNow } from '../lib/useNow'

const SHOWN = 7

function greeting(now: Date): string {
  const h = now.getHours()
  return h < 12 ? t.greeting.morning : h < 18 ? t.greeting.afternoon : t.greeting.evening
}

/**
 * The home page: what needs attention, how the classes are doing, and what's next (Plan/01 §6.12). The
 * reminders come only from recorded data.
 */
export default function Dashboard() {
  const { ws, saveNote } = useWorkspace()
  const now = useNow()
  const today = toISODate(now)
  const period = currentPeriod(ws.schoolYear, today)
  const attention = useAttention()
  const [showAll, setShowAll] = useState(false)
  const [note, setNote] = useState(ws.note)
  const [noteSaved, setNoteSaved] = useState(false)

  const todays = meetingsOn(ws, today, now)
  const totals = ws.classes.reduce(
    (acc, cls) => {
      const s = classStats(classGrades(ws, cls.id, period.index), cls.setup)
      return { missing: acc.missing + s.missing, below: acc.below + s.below }
    },
    { missing: 0, below: 0 },
  )
  const next = nextMeeting(ws, now)

  const describe = (item: AttentionItem) => {
    const cls = ws.classes.find((c) => c.id === item.classId)!
    const where = `${sectionLabel(sectionOf(ws, cls))} · ${cls.subject}`
    if (item.kind === 'missing') {
      const task = ws.tasks.find((x) => x.id === item.taskId)!
      return { tone: 'var(--warn)', title: t.dashboard.missingItem(item.count, task.name), detail: `${where} · ${t.dashboard.missingHint}`, to: `/gradebook/${cls.id}`, action: t.dashboard.fillIn }
    }
    if (item.kind === 'below') {
      const names = item.learnerIds.map((id) => learnerName(ws.learners.find((l) => l.id === id)!)).join('; ')
      return { tone: 'var(--bad)', title: t.dashboard.belowItem(item.learnerIds.length), detail: `${where} · ${names}`, to: `/classes/${cls.id}`, action: t.dashboard.seeWho }
    }
    const when = item.date === today ? formatTime(item.start) : `${formatDayDate(item.date)}, ${formatTime(item.start)}`
    return { tone: 'var(--brand-text)', title: t.dashboard.attendanceItem(when), detail: where, to: `/attendance/${cls.id}?date=${item.date}`, action: t.dashboard.takeIt }
  }
  const shown = showAll ? attention : attention.slice(0, SHOWN)

  const nextCard = (() => {
    if (!next) return null
    const { cls, section, meeting, status } = next.item
    const isToday = next.date === today
    const minutes = isToday ? minutesOf(meeting.start) - nowMinutes(now) : 0
    const when = status === 'now' ? t.dashboard.nowClass : isToday ? `${t.dashboard.nextClass} · ${t.dashboard.inMinutes(minutes)}` : `${t.dashboard.nextClass} · ${t.dashboard.onDay(weekdayName(weekdayOf(next.date)))}`
    const learners = ws.learners.filter((l) => l.sectionId === cls.sectionId).length
    const taken = !!ws.attendance[attendanceId(cls.id, next.date)]
    const tasksThatDay = ws.tasks.filter((x) => x.classId === cls.id && x.date === next.date)
    return (
      <div className="flex flex-col gap-1 rounded-2xl bg-brand p-5 text-brand-ink">
        <small className="text-xs font-bold opacity-80">{when}</small>
        <b className="font-display text-xl">
          {sectionLabel(section)} · {cls.subject}
        </b>
        <span className="text-sm opacity-90">
          {formatTime(meeting.start)}–{formatTime(meeting.end)} · {meeting.room} · {t.common.learners(learners)}
        </span>
        <div className="mt-2 flex flex-wrap gap-2">
          {isToday && !taken && (
            <Link to={`/attendance/${cls.id}?date=${next.date}`} className="rounded-full bg-[color-mix(in_srgb,var(--brand-ink)_14%,transparent)] px-3 py-1 text-xs font-bold hover:bg-[color-mix(in_srgb,var(--brand-ink)_22%,transparent)]">
              {t.dashboard.takeAttendance}
            </Link>
          )}
          {tasksThatDay.map((task) => (
            <span key={task.id} className="rounded-full bg-[color-mix(in_srgb,var(--brand-ink)_14%,transparent)] px-3 py-1 text-xs font-bold">
              {t.today.taskToday(task.name)}
            </span>
          ))}
        </div>
      </div>
    )
  })()

  return (
    <div>
      <PageHeader
        eyebrow={t.dashboard.eyebrow(formatLongDate(today), t.common.quarter(period.index), weekOfPeriod(period, today))}
        title={`${greeting(now)}, ${teacherName(ws)}`}
        actions={
          <>
            <Link to="/attendance" className="btn">
              <IconAttendance size={16} />
              {t.dashboard.takeAttendance}
            </Link>
            <Link to="/gradebook" className="btn btn-primary">
              <IconPlus size={16} />
              {t.dashboard.addScores}
            </Link>
          </>
        }
      />

      <dl className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          [t.dashboard.stats.classesToday, String(todays.length), ''],
          [t.dashboard.stats.learners, String(ws.learners.length), ''],
          [t.dashboard.stats.missing, String(totals.missing), totals.missing ? 'text-warn' : ''],
          [t.dashboard.stats.below, String(totals.below), totals.below ? 'text-bad' : ''],
        ].map(([label, value, tone]) => (
          <div key={label} className="card px-4 py-3">
            <dt className="text-xs font-semibold text-muted">{label}</dt>
            <dd className={`tnum font-display text-3xl leading-tight font-extrabold ${tone}`}>{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <section className="card flex flex-col p-5">
          <h2 className="mb-1 text-lg font-bold">{t.dashboard.attention}</h2>
          {attention.length === 0 ? (
            <p className="py-6 text-muted">{t.dashboard.allClear}</p>
          ) : (
            <ul className="flex flex-col">
              {shown.map((item, i) => {
                const d = describe(item)
                return (
                  <li key={i} className="flex items-start gap-3 border-t border-line py-2.5 first:border-t-0">
                    <span className="mt-1.5 h-2.5 w-2.5 flex-none rounded-full" style={{ background: d.tone }} />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{d.title}</p>
                      <p className="line-clamp-2 text-xs text-muted">{d.detail}</p>
                    </div>
                    <Link to={d.to} className="link text-sm whitespace-nowrap">
                      {d.action}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          {attention.length > SHOWN && (
            <button type="button" className="link mt-2 self-start text-sm" onClick={() => setShowAll((v) => !v)}>
              {showAll ? t.dashboard.fewer : t.dashboard.more(attention.length - SHOWN)}
            </button>
          )}
        </section>

        <div className="flex flex-col gap-4">
          {nextCard}
          <section className="card flex flex-col gap-2 p-5">
            <label htmlFor="dashboard-note" className="text-lg font-bold">
              {t.dashboard.note}
            </label>
            <textarea
              id="dashboard-note"
              className="textarea border-transparent bg-[color-mix(in_srgb,var(--hi)_22%,var(--surface))] font-note text-lg leading-snug"
              rows={3}
              value={note}
              placeholder={t.dashboard.notePlaceholder}
              onChange={(e) => {
                setNote(e.target.value)
                setNoteSaved(false)
              }}
              onBlur={() => {
                if (note !== ws.note) {
                  saveNote(note)
                  setNoteSaved(true)
                }
              }}
            />
            {noteSaved && <p className="text-xs text-muted">{t.dashboard.noteSaved}</p>}
          </section>
        </div>
      </div>
    </div>
  )
}
