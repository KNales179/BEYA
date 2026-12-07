import { useMemo } from 'react'
import { NoClasses } from '../components/setup/NoClasses'
import { Link, useSearchParams } from 'react-router-dom'
import { AttendanceCalendar } from '../components/charts/AttendanceCalendar'
import { BarList, type BarRow } from '../components/charts/BarList'
import { ChartCard, Legend, StatTile } from '../components/charts/ChartCard'
import { ColumnChart, type Column } from '../components/charts/ColumnChart'
import { LineChart, type LinePoint } from '../components/charts/LineChart'
import { Scatter, type ScatterDot } from '../components/charts/Scatter'
import { Waffle } from '../components/charts/Waffle'
import { PageHeader } from '../components/ui/PageHeader'
import { useWorkspace } from '../data/AppData'
import { learnerName } from '../data/format'
import { sectionLabel, sortedClasses } from '../data/hooks'
import type { ClassInfo, Period, Workspace } from '../data/types'
import {
  BANDS,
  attendanceByDay,
  attendanceStats,
  attendanceVsGrade,
  buckets,
  classAnalytics,
  distribution,
  learnerAnalytics,
  niceDomain,
  scoreStats,
  subjectAnalytics,
  subjects,
  type AttendanceStats,
  type BandId,
  type Bucket,
  type ClassAnalytics,
  type Filter,
  type Granularity,
} from '../domain/analytics'
import { formatNumber, gradeOf, learnersOfClass } from '../domain/grades'
import { currentPeriod } from '../domain/periods'
import { gradeDecimals, isPassing, periodShort } from '../domain/systems'
import { formatDayDate, formatShortDate, parseISODate, toISODate, weekdayOf, LOCALE } from '../lib/dates'
import { scaleOf } from '../lib/grading/engine'
import { t } from '../lib/i18n'
import { useNow } from '../lib/useNow'

type Tab = 'overview' | 'classes' | 'subjects' | 'learners'
const TABS: Tab[] = ['overview', 'classes', 'subjects', 'learners']
const GRANULARITIES: Granularity[] = ['day', 'month', 'year']

const pct = (v: number) => `${v.toFixed(1)}%`
const pctOrDash = (v: number | null) => (v == null ? '–' : pct(v))
const shortTask = (name: string) => name.split(' · ')[0]

function bucketLabel(b: Bucket, g: Granularity, cls?: ClassInfo): string {
  if (g === 'day') return formatShortDate(b.key)
  if (g === 'month') return new Intl.DateTimeFormat(LOCALE, { month: 'short' }).format(parseISODate(`${b.key}-01`))
  return periodShort(cls?.setup, Number(b.key))
}

/** A slice of the data for a trend line: its name in the legend and which marks and scores it takes. */
interface Series {
  name: string
  filter: Filter
}

/**
 * Attendance and scores over time as lines: the slice in view (all classes, a subject, a class or a
 * learner), beside a grey line for its context when it has one. Alone, the score line becomes an area.
 */
function Trends({ ws, g, today, main, context, cls }: { ws: Workspace; g: Granularity; today: string; main: Series; context?: Series; cls?: ClassInfo }) {
  const bk = buckets(ws.schoolYear, g, today)
  const att: LinePoint[] = bk.map((b) => {
    const s = attendanceStats(ws, b.from, b.to, main.filter)
    return {
      key: b.key,
      label: bucketLabel(b, g, cls),
      a: s.rate,
      b: context ? attendanceStats(ws, b.from, b.to, context.filter).rate : null,
      detail: s.rate == null ? undefined : t.analytics.attendanceDetail(s.present, s.late, s.absent),
    }
  })
  const sc: LinePoint[] = bk.map((b) => {
    const s = scoreStats(ws, b.from, b.to, main.filter)
    return {
      key: b.key,
      label: bucketLabel(b, g, cls),
      a: s.average,
      b: context ? scoreStats(ws, b.from, b.to, context.filter).average : null,
      detail: s.count ? t.analytics.scoreDetail(s.count) : undefined,
    }
  })
  const names = { a: main.name, b: context?.name }
  const legend = context ? (
    <Legend
      items={[
        { name: main.name, color: 'var(--chart-1)' },
        { name: context.name, color: 'var(--chart-2)' },
      ]}
    />
  ) : undefined
  const table = (points: LinePoint[]) => ({
    columns: [t.analytics.columns.when, main.name, ...(context ? [context.name] : []), t.analytics.columns.detail],
    rows: points.map((p) => [p.label, pctOrDash(p.a), ...(context ? [pctOrDash(p.b ?? null)] : []), p.detail ?? '']),
  })
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard title={t.analytics.attendance} sub={t.analytics.attendanceSub[g]} legend={legend} table={table(att)}>
        <LineChart data={att} names={names} format={pct} label={t.analytics.attendance} domain={niceDomain(att.flatMap((p) => [p.a, p.b ?? null]))} />
      </ChartCard>
      <ChartCard title={t.analytics.scores} sub={t.analytics.scoresSub[g]} legend={legend} table={table(sc)}>
        <LineChart data={sc} names={names} format={pct} label={t.analytics.scores} area={!context} connect />
      </ChartCard>
    </div>
  )
}

/** The descriptor bands in one hue, darker for the higher bands; the failing band in the status colour. */
const BAND_COLOR: Record<BandId, string> = {
  outstanding: 'var(--chart-seq-4)',
  very: 'var(--chart-seq-3)',
  satisfactory: 'var(--chart-seq-2)',
  fair: 'var(--chart-seq-1)',
  below: 'var(--bad)',
}

/** A learner's grade on a 0–100 footing, named for the square's tooltip. */
interface Banded {
  key: string
  name: string
  value: number
}

/** One square per learner's grade, sorted from the highest band down, with each band's count and share. */
function Bands({ items }: { items: Banded[] }) {
  const d = distribution(items.map((x) => x.value))
  const total = items.length || 1
  const bandOf = (v: number) => BANDS.find((b) => v >= b.min)!.id
  return (
    <ChartCard
      title={t.analytics.bands}
      sub={t.analytics.bandsSub}
      table={{
        columns: [t.analytics.columns.name, t.analytics.columns.value],
        rows: BANDS.map((b) => [t.analytics.bandNames[b.id], `${d[b.id]} · ${Math.round((d[b.id] / total) * 100)}%`]),
      }}
    >
      <Waffle
        label={t.analytics.bands}
        groups={BANDS.map((b) => ({
          id: b.id,
          name: t.analytics.bandNames[b.id],
          color: BAND_COLOR[b.id],
        }))}
        items={[...items]
          .sort((a, b) => b.value - a.value)
          .map((x) => ({
            key: x.key,
            group: bandOf(x.value),
            tip: `${x.name} · ${formatNumber(x.value, Number.isInteger(x.value) ? 0 : 1)}`,
          }))}
      />
    </ChartCard>
  )
}

/** Every school day so far: for a class (or all classes) shaded by how many came, for one learner by status. */
function CalendarCard({ ws, today, filter }: { ws: Workspace; today: string; filter: Filter }) {
  const mode = filter.learnerId ? 'status' : 'rate'
  const to = today < ws.schoolYear.end ? today : ws.schoolYear.end
  const days = attendanceByDay(ws, ws.schoolYear.start, to, filter)
  const meetDays = new Set(ws.classes.filter((c) => !filter.classIds || filter.classIds.includes(c.id)).flatMap((c) => c.schedule.map((m) => m.day)))
  const meets = (iso: string) => iso < today && meetDays.has(weekdayOf(iso))
  const status = (d: AttendanceStats) => t.attendance.status[d.absent ? 'absent' : d.late ? 'late' : 'present']
  return (
    <ChartCard
      title={t.analytics.calendar}
      sub={mode === 'rate' ? t.analytics.calendarSub : t.analytics.learnerCalendarSub}
      table={
        mode === 'rate'
          ? {
              columns: [t.analytics.columns.date, t.analytics.columns.attendance, t.analytics.columns.detail],
              rows: [...days].reverse().map((d) => [formatDayDate(d.date), pctOrDash(d.rate), t.analytics.attendanceDetail(d.present, d.late, d.absent)]),
            }
          : {
              columns: [t.analytics.columns.date, t.analytics.columns.status],
              rows: [...days].reverse().map((d) => [formatDayDate(d.date), status(d)]),
            }
      }
    >
      <AttendanceCalendar days={days} from={ws.schoolYear.start} to={to} mode={mode} meets={meets} label={t.analytics.calendar} />
    </ChartCard>
  )
}

/** Each learner's attendance against their grade, with the passing mark drawn across. */
function ScatterCard({ ws, cls, period, today }: { ws: Workspace; cls: ClassInfo; period: Period; today: string }) {
  const points = useMemo(() => attendanceVsGrade(ws, cls.id, period, today), [ws, cls.id, period, today])
  const deped = scaleOf(cls.setup) === 'deped'
  const dots: ScatterDot[] = points.flatMap((p) =>
    p.attendance == null || p.grade == null
      ? []
      : [
          {
            key: p.learner.id,
            name: learnerName(p.learner),
            x: p.attendance,
            y: p.grade,
            bad: p.passing === false,
          },
        ],
  )
  const yName = deped ? t.analytics.gradeAxis : t.analytics.percentAxis
  const yFormat = (v: number) => formatNumber(v, deped ? 0 : 1)
  const came = dots.filter((d) => d.x >= 90)
  const missed = dots.filter((d) => d.x < 90)
  const mean = (ds: ScatterDot[]) => (ds.reduce((n, d) => n + d.y, 0) / ds.length).toFixed(1)
  return (
    <ChartCard
      title={t.analytics.scatter}
      sub={t.analytics.scatterSub}
      legend={
        <Legend
          items={[
            {
              name: t.analytics.passingDots,
              color: 'var(--chart-1)',
              kind: 'dot',
            },
            { name: t.analytics.belowDots, color: 'var(--bad)', kind: 'dot' },
          ]}
        />
      }
      table={{
        columns: [t.analytics.columns.name, t.analytics.columns.attendance, yName],
        rows: dots.map((d) => [d.name, pct(d.x), yFormat(d.y)]),
      }}
    >
      <Scatter
        dots={dots}
        x={{
          name: t.analytics.columns.attendance,
          domain: niceDomain(dots.map((d) => d.x)),
          format: pct,
        }}
        y={{
          name: yName,
          domain: niceDomain(dots.map((d) => d.y)),
          format: yFormat,
        }}
        line={{ value: 75, label: t.analytics.passingLine }}
        badLabel={t.analytics.belowDots}
        label={t.analytics.scatter}
      />
      {came.length > 0 && missed.length > 0 && <p className="text-xs text-muted">{t.analytics.scatterSplit(mean(came), came.length, mean(missed), missed.length)}</p>}
      {dots.length < points.length && <p className="text-xs text-muted">{t.analytics.leftOut(points.length - dots.length)}</p>}
    </ChartCard>
  )
}

const avgText = (s: ClassAnalytics) => (s.average == null ? '–' : formatNumber(s.average, scaleOf(s.cls.setup) === 'college' ? 2 : 1))

/** The squares of several classes, each named with its section so a learner in two classes reads clearly. */
const bandedAcross = (list: ClassAnalytics[]): Banded[] =>
  list.flatMap((s) =>
    s.banded.map((b) => ({
      key: `${s.cls.id}:${b.learner.id}`,
      name: `${learnerName(b.learner)} · ${sectionLabel(s.section)}`,
      value: b.value,
    })),
  )

/** The Analytics page (the early Insights stage): every figure comes from recorded scores and attendance. */
export default function Analytics() {
  const { ws } = useWorkspace()
  const now = useNow()
  const today = toISODate(now)
  const current = currentPeriod(ws.schoolYear, today)
  const [params, setParams] = useSearchParams()
  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v == null) next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }

  const tabParam = params.get('tab') as Tab
  const tab: Tab = TABS.includes(tabParam) ? tabParam : 'overview'
  const gParam = params.get('g') as Granularity
  const g: Granularity = GRANULARITIES.includes(gParam) ? gParam : 'month'
  const started = [...ws.schoolYear.periods].sort((a, b) => a.index - b.index).filter((p) => p.start <= today)
  const period: Period = started.find((p) => p.index === Number(params.get('q'))) ?? current
  const classes = sortedClasses(ws)
  if (!classes.length) return <NoClasses />
  const cls = classes.find((c) => c.id === params.get('class')) ?? classes[0]
  const subjectList = subjects(ws)
  const subject = subjectList.includes(params.get('subject') ?? '') ? params.get('subject')! : subjectList[0]
  const roster = learnersOfClass(ws, cls.id)
  const learnerId = roster.some((l) => l.id === params.get('learner')) ? params.get('learner')! : roster[0]?.id

  return (
    <div>
      <PageHeader eyebrow={t.analytics.eyebrow(ws.schoolYear.label, t.periods.quarter(period.index))} title={t.analytics.title} />

      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div className="seg" role="group" aria-label={t.analytics.title}>
          {TABS.map((x) => (
            <button key={x} type="button" aria-pressed={tab === x} onClick={() => set({ tab: x })}>
              {t.analytics.tabs[x]}
            </button>
          ))}
        </div>
        {(tab === 'classes' || tab === 'learners') && (
          <label>
            <span className="label">{t.analytics.class}</span>
            <select id="analytics-class" className="select w-auto font-semibold" value={cls.id} onChange={(e) => set({ class: e.target.value, learner: null })}>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {sectionLabel(ws.sections.find((s) => s.id === c.sectionId)!)} · {c.subject}
                </option>
              ))}
            </select>
          </label>
        )}
        {tab === 'learners' && roster.length > 0 && (
          <label>
            <span className="label">{t.analytics.learner}</span>
            <select id="analytics-learner" className="select w-auto" value={learnerId} onChange={(e) => set({ learner: e.target.value })}>
              {roster.map((l) => (
                <option key={l.id} value={l.id}>
                  {learnerName(l)}
                </option>
              ))}
            </select>
          </label>
        )}
        {tab === 'subjects' && (
          <label>
            <span className="label">{t.analytics.subject}</span>
            <select id="analytics-subject" className="select w-auto font-semibold" value={subject} onChange={(e) => set({ subject: e.target.value })}>
              {subjectList.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          <span className="label">{t.analytics.period}</span>
          <select id="analytics-period" className="select w-auto" value={period.index} onChange={(e) => set({ q: e.target.value })}>
            {started.map((p) => (
              <option key={p.index} value={p.index}>
                {tab === 'overview' || tab === 'subjects' ? t.periods.quarter(p.index) : periodShort(cls.setup, p.index)}
              </option>
            ))}
          </select>
        </label>
        <div>
          <span className="label">{t.analytics.trendBy}</span>
          <div className="seg" role="group" aria-label={t.analytics.trendBy}>
            {GRANULARITIES.map((x) => (
              <button key={x} type="button" aria-pressed={g === x} onClick={() => set({ g: x })}>
                {t.analytics.granularities[x]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {tab === 'overview' && <Overview ws={ws} period={period} today={today} g={g} />}
      {tab === 'classes' && <ClassView ws={ws} cls={cls} period={period} today={today} g={g} />}
      {tab === 'subjects' && <SubjectView ws={ws} subject={subject} period={period} today={today} g={g} />}
      {tab === 'learners' && learnerId && <LearnerView ws={ws} cls={cls} learnerId={learnerId} period={period} today={today} g={g} />}
    </div>
  )
}

function Overview({ ws, period, today, g }: { ws: Workspace; period: Period; today: string; g: Granularity }) {
  const stats = useMemo(() => sortedClasses(ws).map((c) => classAnalytics(ws, c.id, period, today)), [ws, period, today])
  const percentScale = stats.filter((s) => scaleOf(s.cls.setup) !== 'college')
  const values = percentScale.flatMap((s) => s.values)
  const passing = stats.reduce((n, s) => n + s.passing, 0)
  const graded = stats.reduce((n, s) => n + s.values.length, 0)
  const to = period.end < today ? period.end : today
  const att = attendanceStats(ws, period.start, to, {})
  const missing = stats.reduce((n, s) => n + s.missing, 0)
  const rows: BarRow[] = stats.map((s) => ({
    key: s.cls.id,
    label: `${sectionLabel(s.section)} · ${s.cls.subject}`,
    value: s.average,
    figure: avgText(s),
    note: t.analytics.classNote(s.values.length ? `${Math.round((s.passing / s.values.length) * 100)}%` : '–', pctOrDash(s.attendance.rate)),
  }))

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label={t.analytics.kpi.learners} value={String(ws.learners.length)} />
        <StatTile label={t.analytics.kpi.average} value={values.length ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1) : '–'} />
        <StatTile
          label={t.analytics.kpi.passing}
          value={graded ? `${Math.round((passing / graded) * 100)}%` : '–'}
          note={t.analytics.passingOf(passing, graded)}
          tone={passing < graded ? undefined : 'ok'}
        />
        <StatTile label={t.analytics.kpi.attendance} value={pctOrDash(att.rate)} note={t.analytics.attendanceDetail(att.present, att.late, att.absent)} />
        <StatTile label={t.analytics.kpi.missing} value={String(missing)} tone={missing ? 'warn' : undefined} />
      </dl>
      <Trends ws={ws} g={g} today={today} main={{ name: t.analytics.allClasses, filter: {} }} />
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={t.analytics.classes}
          sub={t.analytics.classesSub}
          table={{
            columns: [t.analytics.columns.name, t.analytics.kpi.average, t.analytics.columns.detail],
            rows: rows.map((r) => [String(r.label), r.figure, r.note ?? '']),
          }}
        >
          <BarList rows={rows} max={100} />
        </ChartCard>
        <Bands items={bandedAcross(percentScale)} />
      </div>
      <CalendarCard ws={ws} today={today} filter={{}} />
    </div>
  )
}

function ClassView({ ws, cls, period, today, g }: { ws: Workspace; cls: ClassInfo; period: Period; today: string; g: Granularity }) {
  const s = useMemo(() => classAnalytics(ws, cls.id, period, today), [ws, cls.id, period, today])
  const d = gradeDecimals(cls.setup)
  const fmt = (v: number | null) => (v == null ? '–' : formatNumber(v, d))
  const taskCols: Column[] = s.tasks.map((ts) => ({
    key: ts.task.id,
    label: shortTask(ts.task.name),
    title: `${ts.task.name} · ${formatShortDate(ts.task.date)}`,
    value: ts.average,
    detail: t.analytics.taskDetail(pctOrDash(ts.highest), pctOrDash(ts.lowest), ts.missing),
  }))
  const hardest = s.tasks.filter((x) => x.average != null).sort((a, b) => (a.average as number) - (b.average as number))[0]
  const graded = s.rows.map((r) => ({ learner: r.learner, view: gradeOf(r.result, cls.setup) })).filter((x) => x.view.value != null)
  const better = (a: number, b: number) => (scaleOf(cls.setup) === 'college' ? a - b : b - a)
  const top = [...graded].sort((a, b) => better(a.view.value as number, b.view.value as number)).slice(0, 5)
  const below = graded.filter((x) => !isPassing(x.view.value as number, cls.setup))
  const catRows: BarRow[] = s.categories.map((c) => ({
    key: c.id,
    label: `${c.name} · ${c.weight}%`,
    value: c.average,
    figure: pctOrDash(c.average),
  }))

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <StatTile label={t.analytics.kpi.average} value={avgText(s)} />
        <StatTile label={t.analytics.kpi.median} value={fmt(s.median)} />
        <StatTile label={t.analytics.kpi.highest} value={fmt(s.highest)} />
        <StatTile label={t.analytics.kpi.lowest} value={fmt(s.lowest)} tone={s.lowest != null && !isPassing(s.lowest, cls.setup) ? 'bad' : undefined} />
        <StatTile label={t.analytics.kpi.passing} value={s.values.length ? `${Math.round((s.passing / s.values.length) * 100)}%` : '–'} note={t.analytics.passingOf(s.passing, s.values.length)} />
        <StatTile label={t.analytics.kpi.attendance} value={pctOrDash(s.attendance.rate)} />
        <StatTile label={t.analytics.kpi.missing} value={String(s.missing)} tone={s.missing ? 'warn' : undefined} />
      </dl>
      <ChartCard
        title={t.analytics.tasks}
        sub={t.analytics.tasksSub}
        table={{
          columns: [t.analytics.columns.task, t.analytics.kpi.average, t.analytics.columns.detail],
          rows: taskCols.map((c) => [c.title ?? c.label, pctOrDash(c.value), c.detail ?? '']),
        }}
      >
        <ColumnChart data={taskCols} format={pct} label={t.analytics.tasks} />
        {hardest && <p className="text-xs text-muted">{t.analytics.hardest(`${hardest.task.name} (${pctOrDash(hardest.average)})`)}</p>}
      </ChartCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <Bands
          items={s.banded.map((b) => ({
            key: b.learner.id,
            name: learnerName(b.learner),
            value: b.value,
          }))}
        />
        <ChartCard
          title={t.analytics.categories}
          sub={t.analytics.categoriesSub}
          table={{
            columns: [t.analytics.columns.name, t.analytics.kpi.average],
            rows: catRows.map((r) => [String(r.label), r.figure]),
          }}
        >
          <BarList rows={catRows} max={100} />
        </ChartCard>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ScatterCard ws={ws} cls={cls} period={period} today={today} />
        <CalendarCard ws={ws} today={today} filter={{ classIds: [cls.id] }} />
      </div>
      <Trends
        ws={ws}
        g={g}
        today={today}
        main={{ name: t.analytics.thisClass, filter: { classIds: [cls.id] } }}
        context={ws.classes.length > 1 ? { name: t.analytics.allClasses, filter: {} } : undefined}
        cls={cls}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title={t.analytics.top}>
          <ol className="flex flex-col divide-y divide-line">
            {top.map((x, i) => (
              <li key={x.learner.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="tnum w-5 text-xs text-muted">{i + 1}</span>
                <span className="flex-1 truncate font-semibold">{learnerName(x.learner)}</span>
                <b className={`tnum font-display ${x.view.provisional ? 'italic' : ''}`}>{formatNumber(x.view.value, x.view.decimals)}</b>
              </li>
            ))}
          </ol>
        </ChartCard>
        <ChartCard title={t.analytics.needHelp}>
          {below.length === 0 ? (
            <p className="text-sm text-muted">{t.analytics.nobody}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {below.map((x) => (
                <li key={x.learner.id} className="flex items-center gap-3 py-2 text-sm">
                  <Link to={`/analytics?tab=learners&class=${cls.id}&learner=${x.learner.id}&q=${period.index}`} className="flex-1 truncate font-semibold hover:text-brand-text">
                    {learnerName(x.learner)}
                  </Link>
                  <b className="tnum font-display text-bad">{formatNumber(x.view.value, x.view.decimals)}</b>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>
      </div>
    </div>
  )
}

function SubjectView({ ws, subject, period, today, g }: { ws: Workspace; subject: string; period: Period; today: string; g: Granularity }) {
  const sa = useMemo(() => subjectAnalytics(ws, subject, period, today), [ws, subject, period, today])
  const rows: BarRow[] = sa.classes.map((s) => ({
    key: s.cls.id,
    label: sectionLabel(s.section),
    value: s.average,
    figure: avgText(s),
    note: t.analytics.classNote(s.values.length ? `${Math.round((s.passing / s.values.length) * 100)}%` : '–', pctOrDash(s.attendance.rate)),
  }))
  const sectionNames = sa.classes.map((s) => `${s.section.gradeLevel} – ${s.section.name}`)

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label={t.analytics.kpi.sections} value={String(sa.classes.length)} />
        <StatTile label={t.analytics.kpi.learners} value={String(sa.total)} />
        <StatTile label={t.analytics.kpi.average} value={sa.average == null ? '–' : sa.average.toFixed(1)} />
        <StatTile label={t.analytics.kpi.passing} value={sa.graded ? `${Math.round((sa.passing / sa.graded) * 100)}%` : '–'} note={t.analytics.passingOf(sa.passing, sa.graded)} />
        <StatTile label={t.analytics.kpi.attendance} value={pctOrDash(sa.attendance.rate)} />
      </dl>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={t.analytics.sections}
          sub={t.analytics.sectionsSub}
          table={{
            columns: [t.analytics.columns.name, t.analytics.kpi.average, t.analytics.columns.detail],
            rows: rows.map((r) => [String(r.label), r.figure, r.note ?? '']),
          }}
        >
          <BarList rows={rows} max={100} />
        </ChartCard>
        <Bands items={bandedAcross(sa.classes)} />
      </div>
      <ChartCard title={t.analytics.sameTasks} sub={t.analytics.sameTasksSub}>
        <div className="overflow-x-auto">
          <table className="tnum w-full border-collapse text-left text-sm">
            <thead>
              <tr className="text-xs text-muted">
                <th className="py-1.5 pr-3 font-bold">{t.analytics.columns.task}</th>
                {sectionNames.map((n) => (
                  <th key={n} className="py-1.5 pr-3 text-right font-bold whitespace-nowrap">
                    {n}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sa.tasks.map((row) => (
                <tr key={row.name} className="border-t border-line">
                  <td className="py-2 pr-3">{row.name}</td>
                  {sa.classes.map((c) => {
                    const v = row.byClass[c.cls.id]
                    return (
                      <td key={c.cls.id} className="py-2 pr-3 text-right">
                        <span className="inline-flex items-center gap-2">
                          <span aria-hidden="true" className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-surface-2 sm:inline-block">
                            <span className="block h-full rounded-full bg-[var(--chart-1)]" style={{ width: `${v ?? 0}%` }} />
                          </span>
                          <b className="w-12 font-semibold">{pctOrDash(v)}</b>
                        </span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
      <Trends
        ws={ws}
        g={g}
        today={today}
        main={{
          name: subject,
          filter: { classIds: sa.classes.map((c) => c.cls.id) },
        }}
        context={sa.classes.length < ws.classes.length ? { name: t.analytics.allClasses, filter: {} } : undefined}
      />
    </div>
  )
}

function LearnerView({ ws, cls, learnerId, period, today, g }: { ws: Workspace; cls: ClassInfo; learnerId: string; period: Period; today: string; g: Granularity }) {
  const la = useMemo(() => learnerAnalytics(ws, cls.id, learnerId, period, today), [ws, cls.id, learnerId, period, today])
  const att: AttendanceStats = la.attendance
  const history = la.history.map((h) => ({
    key: h.task.id,
    label: shortTask(h.task.name),
    a: h.learner,
    b: h.cls,
  }))
  const versus: BarRow[] = la.categories.map((c) => ({
    key: c.id,
    label: c.name,
    value: c.learner,
    figure: pctOrDash(c.learner),
    compare: { value: c.cls, figure: pctOrDash(c.cls) },
  }))
  const strengths = la.categories.filter((c) => c.learner != null && c.cls != null && c.learner - c.cls >= 5).map((c) => c.name)
  const needs = la.categories.filter((c) => c.learner != null && c.cls != null && c.cls - c.learner >= 5).map((c) => c.name)
  const names = { a: t.analytics.thisLearner, b: t.analytics.classAverage }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-extrabold">{learnerName(la.learner)}</h2>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {la.periods.map(({ period: p, grade }) => (
          <StatTile
            key={p.index}
            label={t.analytics.kpi.grade(periodShort(cls.setup, p.index))}
            value={formatNumber(grade.value, grade.decimals)}
            note={grade.provisional ? t.common.soFar : undefined}
            tone={grade.value != null && !isPassing(grade.value, cls.setup) ? 'bad' : undefined}
          />
        ))}
        <StatTile label={t.analytics.kpi.attendance} value={pctOrDash(att.rate)} note={t.analytics.attendanceDetail(att.present, att.late, att.absent)} />
        <StatTile label={t.analytics.kpi.missingTasks} value={String(la.missing.length)} tone={la.missing.length ? 'warn' : undefined} />
      </dl>
      <ChartCard
        title={t.analytics.history}
        sub={t.analytics.historySub}
        legend={
          <Legend
            items={[
              { name: names.a, color: 'var(--chart-1)' },
              { name: names.b, color: 'var(--chart-2)' },
            ]}
          />
        }
        table={{
          columns: [t.analytics.columns.task, t.analytics.columns.learner, t.analytics.columns.cls],
          rows: la.history.map((h) => [h.task.name, h.exempt ? t.gradebook.exemptShort : pctOrDash(h.learner), pctOrDash(h.cls)]),
        }}
      >
        <LineChart data={history} names={names} format={pct} label={t.analytics.history} />
      </ChartCard>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={t.analytics.versus}
          sub={t.analytics.versusSub}
          legend={
            <Legend
              items={[
                { name: names.a, color: 'var(--chart-1)', kind: 'bar' },
                { name: names.b, color: 'var(--chart-2)', kind: 'bar' },
              ]}
            />
          }
          table={{
            columns: [t.analytics.columns.name, t.analytics.columns.learner, t.analytics.columns.cls],
            rows: versus.map((r) => [String(r.label), r.figure, r.compare?.figure ?? '']),
          }}
        >
          <BarList rows={versus} max={100} />
          <div className="mt-1 flex flex-col gap-1 text-sm">
            {strengths.length > 0 && (
              <p>
                <b>{t.analytics.strengths}:</b> {strengths.join(', ')}
              </p>
            )}
            {needs.length > 0 && (
              <p>
                <b className="text-bad">{t.analytics.needs}:</b> {needs.join(', ')}
              </p>
            )}
            {!strengths.length && !needs.length && <p className="text-muted">{t.analytics.nothingStandsOut}</p>}
          </div>
        </ChartCard>
        <CalendarCard ws={ws} today={today} filter={{ classIds: [cls.id], learnerId }} />
      </div>
      <ChartCard title={t.analytics.missingList}>
        {la.missing.length === 0 ? (
          <p className="text-sm text-muted">{t.analytics.noneMissing}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {la.missing.map((task) => (
              <li key={task.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="truncate font-semibold">{task.name}</span>
                <span className="text-xs text-muted">{formatShortDate(task.date)}</span>
              </li>
            ))}
          </ul>
        )}
      </ChartCard>
      <Trends
        ws={ws}
        g={g}
        today={today}
        main={{
          name: t.analytics.thisLearner,
          filter: { classIds: [cls.id], learnerId },
        }}
        context={{
          name: t.analytics.thisClass,
          filter: { classIds: [cls.id] },
        }}
        cls={cls}
      />
    </div>
  )
}
