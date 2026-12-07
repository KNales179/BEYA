import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { NoClasses } from '../components/setup/NoClasses'
import { IconCheck } from '../components/ui/icons'
import { PageHeader } from '../components/ui/PageHeader'
import { useWorkspace } from '../data/AppData'
import { learnerName } from '../data/format'
import { sectionLabel, sectionOf, sortedClasses } from '../data/hooks'
import { attendanceId, type AttendanceStatus, type Learner } from '../data/types'
import { meetingDates } from '../domain/attendance'
import { learnersOfClass } from '../domain/grades'
import { currentPeriod } from '../domain/periods'
import { nextMeeting } from '../domain/schedule'
import { formatDayDate, formatLongDate, toISODate, weekdayOf } from '../lib/dates'
import { t } from '../lib/i18n'
import { useNow } from '../lib/useNow'

const STATUSES: AttendanceStatus[] = ['present', 'late', 'absent']
const PRESSED: Record<AttendanceStatus, string> = {
  present: 'aria-pressed:bg-[color-mix(in_srgb,var(--ok)_16%,var(--surface))] aria-pressed:text-ok',
  late: 'aria-pressed:bg-[color-mix(in_srgb,var(--warn)_18%,var(--surface))] aria-pressed:text-warn',
  absent: 'aria-pressed:bg-[color-mix(in_srgb,var(--bad)_15%,var(--surface))] aria-pressed:text-bad',
}

/**
 * Attendance for one class meeting (Plan/01 §6.10). Every tap saves on the device straight away. On a
 * meeting not taken yet, the first status set marks everyone else present.
 */
export default function Attendance() {
  const { ws, setAttendance, markAllPresent } = useWorkspace()
  const { classId } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const now = useNow()
  const today = toISODate(now)
  const classes = sortedClasses(ws)
  const cls = ws.classes.find((c) => c.id === classId)

  if (!cls) {
    const next = nextMeeting(ws, now)
    const target = (next && next.date === today ? next.item.cls : undefined) ?? classes[0]
    return target ? <Navigate to={`/attendance/${target.id}`} replace /> : <NoClasses />
  }

  const period = currentPeriod(ws.schoolYear, today)
  const meetings = meetingDates(cls, period.start, today < period.end ? today : period.end)
  const date = params.get('date') ?? meetings[meetings.length - 1] ?? today
  const meets = cls.schedule.some((m) => m.day === weekdayOf(date))
  const future = date > today
  const day = ws.attendance[attendanceId(cls.id, date)]
  const learners = learnersOfClass(ws, cls.id)
  const counts = { present: 0, late: 0, absent: 0 }
  if (day) for (const r of Object.values(day.records)) counts[r.status]++

  const row = (l: Learner, n: number) => {
    const rec = day?.records[l.id]
    return (
      <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
        <span className="tnum w-6 text-right text-xs text-muted">{n}</span>
        <span className="min-w-0 flex-1 truncate font-semibold">{learnerName(l)}</span>
        <div className="seg" role="group" aria-label={learnerName(l)}>
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              disabled={future}
              aria-pressed={rec?.status === s}
              className={PRESSED[s]}
              onClick={() => setAttendance(cls.id, date, l.id, { status: s, note: s === 'present' ? '' : (rec?.note ?? '') })}
            >
              {t.attendance.status[s]}
            </button>
          ))}
        </div>
        {rec && rec.status !== 'present' && (
          <input
            key={`${date}-${l.id}`}
            id={`note-${l.id}`}
            className="input h-9 w-full py-1 text-sm sm:w-48"
            aria-label={`${learnerName(l)}: ${t.attendance.note}`}
            placeholder={t.attendance.notePlaceholder}
            defaultValue={rec.note}
            onBlur={(e) => {
              if (e.target.value !== rec.note) setAttendance(cls.id, date, l.id, { status: rec.status, note: e.target.value.trim() })
            }}
          />
        )}
      </li>
    )
  }
  const male = learners.filter((l) => l.sex === 'M')
  const female = learners.filter((l) => l.sex === 'F')
  const groupHead = (label: string) => (
    <li className="bg-surface-2 px-4 py-1 text-[0.7rem] font-bold tracking-wider text-muted uppercase">{label}</li>
  )

  return (
    <div>
      <PageHeader
        eyebrow={`${sectionLabel(sectionOf(ws, cls))} · ${cls.subject}`}
        title={t.attendance.title}
        actions={
          <button type="button" className="btn btn-primary" disabled={future} onClick={() => markAllPresent(cls.id, date)}>
            <IconCheck size={16} />
            {t.attendance.markAll}
          </button>
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="w-full min-w-0 sm:w-auto">
          <span className="label">{t.attendance.class}</span>
          <select
            id="attendance-class"
            className="select font-semibold sm:w-80"
            value={cls.id}
            onChange={(e) => navigate(`/attendance/${e.target.value}${params.get('date') ? `?date=${params.get('date')}` : ''}`)}
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {sectionLabel(sectionOf(ws, c))} · {c.subject}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">{t.attendance.date}</span>
          <input
            id="attendance-date"
            type="date"
            className="input w-44"
            value={date}
            min={ws.schoolYear.start}
            max={ws.schoolYear.end}
            onChange={(e) => e.target.value && setParams({ date: e.target.value }, { replace: true })}
          />
        </label>
      </div>

      <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div>
          <p className="font-display text-lg font-bold">{formatLongDate(date)}</p>
          <p className="text-sm text-muted">
            {future ? t.attendance.future : !meets ? t.attendance.noMeeting : day ? t.attendance.counts(counts.present, counts.late, counts.absent) : t.attendance.startHint}
          </p>
        </div>
        <span className={`chip ${day ? 'chip-ok' : 'chip-warn'}`}>{day ? t.attendance.taken : t.attendance.notTaken}</span>
      </div>

      <ul className="card mb-2 divide-y divide-line overflow-hidden">
        {male.length > 0 && groupHead(t.common.male)}
        {male.map((l, i) => row(l, i + 1))}
        {female.length > 0 && groupHead(t.common.female)}
        {female.map((l, i) => row(l, i + 1))}
      </ul>
      <p className="mb-8 text-xs text-muted">{t.attendance.autosave}</p>

      <h2 className="mb-2 text-lg font-bold">{t.attendance.recent}</h2>
      <div className="flex flex-wrap gap-1.5">
        {[...meetings]
          .reverse()
          .slice(0, 20)
          .map((d) => {
            const taken = !!ws.attendance[attendanceId(cls.id, d)]
            return (
              <Link
                key={d}
                to={`/attendance/${cls.id}?date=${d}`}
                replace
                aria-current={d === date ? 'date' : undefined}
                className={`chip ${taken ? 'chip-ok' : 'chip-warn'} ${d === date ? 'ring-2 ring-brand-text' : ''}`}
              >
                {taken ? '✓' : '!'} {formatDayDate(d)}
              </Link>
            )
          })}
      </div>
    </div>
  )
}
