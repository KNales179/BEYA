import { Fragment, useEffect, useRef, useState, type PointerEvent } from 'react'
import { calendarWeeks, heatStep, type DayAttendance } from '../../domain/analytics'
import { formatDayDate, parseISODate, weekdayName, weekdayOf, LOCALE } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { NoData } from './ChartCard'
import { anchorAt, TIP_SHIFT } from './tip'

const STEP = ['var(--chart-seq-0)', 'var(--chart-seq-1)', 'var(--chart-seq-2)', 'var(--chart-seq-3)', 'var(--chart-seq-4)']
/**
 * For one learner the absences must stand out even without colour: present days are a pale step, late
 * days half amber (a shape as well as a colour), absent days solid red, the darkest of the three.
 */
const STATUS = {
  present: 'var(--chart-seq-1)',
  late: 'linear-gradient(135deg, var(--warn) 50%, var(--chart-seq-1) 50%)',
  absent: 'var(--bad)',
} as const
type Status = keyof typeof STATUS
const statusOf = (d: DayAttendance): Status => (d.absent ? 'absent' : d.late ? 'late' : 'present')
const month = new Intl.DateTimeFormat(LOCALE, { month: 'short' })
const pct = (v: number) => `${v.toFixed(1)}%`

interface CalendarProps {
  days: DayAttendance[]
  from: string
  to: string
  /** A class or all classes: each day shaded by how many came. One learner: present, late or absent. */
  mode: 'rate' | 'status'
  /** Whether a class met that day; a day it met without a record shows as "not taken". */
  meets: (iso: string) => boolean
  label: string
}

/**
 * Every school day as a square, weeks running left to right (Sunday first; the weekend only when it was
 * used), the newest weeks in view. Hover or tap a day for its figures; the table view lists them all.
 */
export function AttendanceCalendar({ days, from, to, mode, meets, label }: CalendarProps) {
  const box = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<{
    date: string
    left: number
    top: number
    x: number
  } | null>(null)
  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [days, from, to])
  if (!days.length) return <NoData />

  const byDate = new Map(days.map((d) => [d.date, d]))
  const weekdays = [0, 1, 2, 3, 4, 5, 6].filter((w) => (w >= 1 && w <= 5) || days.some((d) => weekdayOf(d.date) === w))
  const weeks = calendarWeeks(from, to, weekdays)
  const firstOf = (i: number) => (weeks[i].days.find((d) => d != null) ?? weeks[i].start).slice(0, 7)
  const rows = `0.9rem repeat(${weekdays.length}, var(--cell))`
  const show = (date: string) => (e: PointerEvent<HTMLSpanElement>) => {
    const cell = e.currentTarget.getBoundingClientRect()
    const outer = box.current!.getBoundingClientRect()
    const left = cell.left - outer.left + cell.width / 2
    setHover({ date, left, top: cell.top - outer.top, x: left / outer.width })
  }
  const rec = hover ? byDate.get(hover.date) : undefined
  const lowest =
    mode === 'rate'
      ? days
          .filter((d) => (d.rate ?? 100) < 100)
          .sort((a, b) => (a.rate as number) - (b.rate as number))
          .slice(0, 3)
      : []

  return (
    <figure className="m-0 flex flex-wrap items-start gap-x-12 gap-y-4 [--cell:0.95rem] sm:[--cell:1.1rem]">
      <div className="flex max-w-full min-w-0 flex-col gap-3">
        <div ref={box} className="relative flex gap-2" onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}>
          <div aria-hidden="true" className="grid gap-[3px] text-[0.62rem] text-muted" style={{ gridTemplateRows: rows }}>
            <span />
            {weekdays.map((w, i) => (
              <span key={w} className="leading-[var(--cell)]">
                {i % 2 === 0 ? weekdayName(w, 'short') : ''}
              </span>
            ))}
          </div>
          <div ref={scroller} className="min-w-0 overflow-x-auto pb-1" onScroll={() => setHover(null)}>
            <div role="img" aria-label={label} className="grid w-max grid-flow-col gap-[3px]" style={{ gridTemplateRows: rows, gridAutoColumns: 'var(--cell)' }}>
              {weeks.map((week, wi) => (
                <Fragment key={week.start}>
                  <span aria-hidden="true" className="text-[0.62rem] leading-none whitespace-nowrap text-muted">
                    {wi === 0 || firstOf(wi) !== firstOf(wi - 1) ? month.format(parseISODate(`${firstOf(wi)}-01`)) : ''}
                  </span>
                  {week.days.map((d, r) => {
                    if (!d) return <span key={`${week.start}-${r}`} aria-hidden="true" />
                    const day = byDate.get(d)
                    if (!day) {
                      return meets(d) ? (
                        <span key={d} aria-hidden="true" className="rounded-[3px] border border-line" onPointerEnter={show(d)} onPointerDown={show(d)} />
                      ) : (
                        <span key={d} aria-hidden="true" />
                      )
                    }
                    const color = mode === 'rate' ? STEP[heatStep(day.rate as number)] : STATUS[statusOf(day)]
                    return (
                      <span
                        key={d}
                        aria-hidden="true"
                        className={`rounded-[3px] ${hover?.date === d ? 'outline-2 outline-offset-1 outline-[var(--ink)]' : ''}`}
                        style={{ background: color }}
                        onPointerEnter={show(d)}
                        onPointerDown={show(d)}
                      />
                    )
                  })}
                </Fragment>
              ))}
            </div>
          </div>
          {hover && (
            <div
              role="status"
              className={`pointer-events-none absolute z-10 w-max max-w-[15rem] ${TIP_SHIFT[anchorAt(hover.x)]} -translate-y-[calc(100%_+_0.4rem)] rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lg`}
              style={{ left: hover.left, top: hover.top }}
            >
              <b className="block">{formatDayDate(hover.date)}</b>
              {!rec ? (
                <span className="text-muted">{t.analytics.notTaken}</span>
              ) : mode === 'rate' ? (
                <>
                  <span className="block">{t.analytics.dayRate(pct(rec.rate as number))}</span>
                  <span className="text-muted">{t.analytics.attendanceDetail(rec.present, rec.late, rec.absent)}</span>
                </>
              ) : (
                <span>{t.attendance.status[statusOf(rec)]}</span>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
          {mode === 'rate' ? (
            <span className="inline-flex items-center gap-1.5">
              {t.analytics.fewerCame}
              {STEP.map((c) => (
                <span key={c} aria-hidden="true" className="h-3 w-3 rounded-[3px]" style={{ background: c }} />
              ))}
              {t.analytics.everyoneCame}
            </span>
          ) : (
            (Object.keys(STATUS) as Status[]).map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-3 w-3 rounded-[3px]" style={{ background: STATUS[s] }} />
                {t.attendance.status[s]}
              </span>
            ))
          )}
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3 w-3 rounded-[3px] border border-line" />
            {t.analytics.notTaken}
          </span>
        </div>
      </div>
      {lowest.length > 0 && (
        <div className="text-xs">
          <p className="mb-1 font-bold">{t.analytics.lowestDays}</p>
          <ul className="flex flex-col gap-0.5 text-muted">
            {lowest.map((d) => (
              <li key={d.date}>
                <b className="text-ink">{formatDayDate(d.date)}</b> · {t.analytics.dayRate(pct(d.rate as number))} · {t.analytics.absentCount(d.absent)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </figure>
  )
}
