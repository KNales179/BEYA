import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { NoClasses } from '../components/setup/NoClasses'
import { PageHeader } from '../components/ui/PageHeader'
import { useWorkspace } from '../data/AppData'
import { learnerFullName, learnerName } from '../data/format'
import { sectionLabel, sortedClasses, teacherName } from '../data/hooks'
import type { Workspace } from '../data/types'
import { BANDS } from '../domain/analytics'
import { formatNumber, learnersOfClass } from '../domain/grades'
import { isLocked } from '../domain/locks'
import { classRecord, learnerReport, monthlyAttendance, type RecordRow } from '../domain/reports'
import { gradeDecimals, periodName, periodShort } from '../domain/systems'
import { formatFullDate, parseISODate, toISODate, LOCALE } from '../lib/dates'
import { t } from '../lib/i18n'
import { useNow } from '../lib/useNow'

type Kind = 'record' | 'learner' | 'attendance'
const KINDS: Kind[] = ['record', 'learner', 'attendance']
const monthName = (key: string) => new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' }).format(parseISODate(`${key}-01`))
const shortMonth = (key: string) => new Intl.DateTimeFormat(LOCALE, { month: 'short' }).format(parseISODate(`${key}-01`))
const num = (v: number | null, d = 2) => (v == null ? '' : v.toFixed(d))

/** The heading every printout carries: school, school year, teacher. */
function SheetHead({ ws, title, lines }: { ws: Workspace; title: string; lines: string[] }) {
  return (
    <div className="mb-3 text-center">
      <p className="text-xs">{ws.teacher.school}</p>
      <h2 className="text-lg font-extrabold">{title}</h2>
      <p className="text-xs text-muted">{[...lines, `${t.reports.schoolYear} ${ws.schoolYear.label}`, `${t.reports.teacher}: ${teacherName(ws)} ${ws.teacher.lastName}`].join(' · ')}</p>
    </div>
  )
}

/** The printable pages (Plan/01 §6.11): the class record, the learner's report, and the attendance sheet. */
export default function Reports() {
  const { ws } = useWorkspace()
  const today = toISODate(useNow())
  const [params, setParams] = useSearchParams()
  const classes = sortedClasses(ws)
  if (!classes.length) return <NoClasses />
  const set = (patch: Record<string, string>) => setParams({ ...Object.fromEntries(params), ...patch }, { replace: true })
  const kind = (KINDS.includes(params.get('kind') as Kind) ? params.get('kind') : 'record') as Kind
  const cls = classes.find((c) => c.id === params.get('class')) ?? classes[0]
  const period = Number(params.get('q')) || 1
  const roster = learnersOfClass(ws, cls.id)
  const learnerId = roster.find((l) => l.id === params.get('learner'))?.id ?? roster[0]?.id
  const months: string[] = []
  for (let d = ws.schoolYear.start.slice(0, 7); d <= today.slice(0, 7) && d <= ws.schoolYear.end.slice(0, 7); ) {
    months.push(d)
    const [y, m] = d.split('-').map(Number)
    d = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
  }
  const month = months.includes(params.get('month') ?? '') ? params.get('month')! : (months[months.length - 1] ?? today.slice(0, 7))

  return (
    <div>
      <div className="no-print">
        <PageHeader
          title={t.reports.title}
          actions={
            <button type="button" className="btn btn-primary" onClick={() => window.print()}>
              {t.reports.print}
            </button>
          }
        />
        <div className="mb-5 flex flex-wrap items-end gap-3">
          <div className="seg" role="group" aria-label={t.reports.title}>
            {KINDS.map((k) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => set({ kind: k })}>
                {t.reports.kinds[k]}
              </button>
            ))}
          </div>
          <label>
            <span className="label">{t.analytics.class}</span>
            <select className="select w-auto font-semibold" value={cls.id} onChange={(e) => set({ class: e.target.value, learner: '' })}>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {sectionLabel(ws.sections.find((s) => s.id === c.sectionId)!)} · {c.subject}
                </option>
              ))}
            </select>
          </label>
          {kind === 'record' && (
            <label>
              <span className="label">{t.analytics.period}</span>
              <select className="select w-auto" value={period} onChange={(e) => set({ q: e.target.value })}>
                {[1, 2, 3, 4].map((p) => (
                  <option key={p} value={p}>
                    {periodName(cls.setup, p)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {kind === 'learner' && roster.length > 0 && (
            <label>
              <span className="label">{t.analytics.learner}</span>
              <select className="select w-auto" value={learnerId} onChange={(e) => set({ learner: e.target.value })}>
                {roster.map((l) => (
                  <option key={l.id} value={l.id}>
                    {learnerName(l)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {kind === 'attendance' && (
            <label>
              <span className="label">{t.reports.month}</span>
              <select className="select w-auto" value={month} onChange={(e) => set({ month: e.target.value })}>
                {months.map((m) => (
                  <option key={m} value={m}>
                    {monthName(m)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <p className="mb-3 text-xs text-muted">{kind === 'record' ? t.reports.landscapeHint : t.reports.printHint}</p>
      </div>

      <div className="card print-sheet overflow-x-auto p-4 sm:p-6">
        {kind === 'record' && <ClassRecordSheet ws={ws} classId={cls.id} period={period} />}
        {kind === 'learner' && learnerId && <LearnerSheet ws={ws} learnerId={learnerId} />}
        {kind === 'attendance' && <AttendanceSheetView ws={ws} classId={cls.id} month={month} today={today} />}
        {kind === 'learner' && !learnerId && <p className="text-muted">{t.own.noLearners}</p>}
      </div>
    </div>
  )
}

function ClassRecordSheet({ ws, classId, period }: { ws: Workspace; classId: string; period: number }) {
  const rec = useMemo(() => classRecord(ws, classId, period), [ws, classId, period])
  const d = gradeDecimals(rec.setup)
  const rows = (list: RecordRow[], label: string) => (
    <>
      <tr>
        <th className="name" colSpan={2 + rec.categories.reduce((n, c) => n + c.tasks.length + 3, 0) + 2}>
          {label}
        </th>
      </tr>
      {list.map((r, i) => (
        <tr key={r.learner.id}>
          <td>{i + 1}</td>
          <td className="name">{learnerName(r.learner)}</td>
          {rec.categories.map((c) => (
            <CategoryCells key={c.id} taskIds={c.tasks.map((x) => x.id)} row={r} catId={c.id} />
          ))}
          <td>{num(r.initial)}</td>
          <td className="font-bold">
            {formatNumber(r.quarterly, d)}
            {r.provisional && r.quarterly != null ? '*' : ''}
          </td>
        </tr>
      ))}
    </>
  )
  return (
    <>
      <SheetHead
        ws={ws}
        title={t.reports.classRecordTitle}
        lines={[`${sectionLabel(rec.section)}`, rec.cls.subject, periodName(rec.setup, period), ...(isLocked(ws, classId, period) ? [t.reports.locked] : [])]}
      />
      <table className="print-table text-[0.7rem]">
        <thead>
          <tr>
            <th rowSpan={2}>#</th>
            <th rowSpan={2} className="name">
              {t.reports.learnerNames}
            </th>
            {rec.categories.map((c) => (
              <th key={c.id} colSpan={c.tasks.length + 3}>
                {c.name} ({c.weight}%)
              </th>
            ))}
            <th rowSpan={2}>{t.reports.initial}</th>
            <th rowSpan={2}>{t.reports.quarterly}</th>
          </tr>
          <tr>
            {rec.categories.map((c) => [
              ...c.tasks.map((task, i) => (
                <th key={task.id} title={task.name}>
                  {i + 1}
                </th>
              )),
              <th key={`${c.id}-t`}>{t.reports.total}</th>,
              <th key={`${c.id}-ps`}>PS</th>,
              <th key={`${c.id}-ws`}>WS</th>,
            ])}
          </tr>
          <tr>
            <th />
            <th className="name">{t.reports.highest}</th>
            {rec.categories.map((c) => [
              ...c.tasks.map((task) => <th key={task.id}>{task.max}</th>),
              <th key={`${c.id}-t`}>{c.highest || ''}</th>,
              <th key={`${c.id}-ps`}>100.00</th>,
              <th key={`${c.id}-ws`}>{c.weight}%</th>,
            ])}
            <th />
            <th />
          </tr>
        </thead>
        <tbody>
          {rec.male.length > 0 && rows(rec.male, t.common.male.toUpperCase())}
          {rec.female.length > 0 && rows(rec.female, t.common.female.toUpperCase())}
        </tbody>
      </table>
      <p className="mt-2 text-[0.65rem] text-muted">{t.reports.recordNote}</p>
      <ol className="mt-1 columns-2 text-[0.65rem] text-muted sm:columns-3">
        {rec.categories.flatMap((c) =>
          c.tasks.map((task, i) => (
            <li key={task.id}>
              {c.name.split(' ').map((w) => w[0]).join('')}
              {i + 1}: {task.name}
            </li>
          )),
        )}
      </ol>
    </>
  )
}

function CategoryCells({ taskIds, row, catId }: { taskIds: string[]; row: RecordRow; catId: string }) {
  return (
    <>
      {taskIds.map((id) => (
        <td key={id} className={row.scores[id] === '' ? 'text-warn' : ''}>
          {row.scores[id]}
        </td>
      ))}
      <td>{row.totals[catId] ?? ''}</td>
      <td>{num(row.ps[catId])}</td>
      <td>{num(row.ws[catId])}</td>
    </>
  )
}

function LearnerSheet({ ws, learnerId }: { ws: Workspace; learnerId: string }) {
  const r = useMemo(() => learnerReport(ws, learnerId), [ws, learnerId])
  const descriptor = (v: number | null) => (v == null ? '' : t.analytics.bandNames[BANDS.find((b) => v >= b.min)!.id].split(' · ')[0])
  return (
    <>
      <SheetHead ws={ws} title={t.reports.learnerTitle} lines={[sectionLabel(r.section)]} />
      <dl className="mb-4 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted">{t.reports.name}</dt>
          <dd className="font-bold">{learnerFullName(r.learner)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">LRN</dt>
          <dd>{r.learner.lrn || '–'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{t.own.sex}</dt>
          <dd>{r.learner.sex === 'M' ? t.common.male : t.common.female}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{t.own.birthday}</dt>
          <dd>{r.learner.birthDate ? formatFullDate(r.learner.birthDate) : '–'}</dd>
        </div>
      </dl>
      <h3 className="mb-1 text-sm font-bold">{t.reports.grades}</h3>
      <table className="print-table mb-4 text-sm">
        <thead>
          <tr>
            <th className="name">{t.reports.subject}</th>
            {[1, 2, 3, 4].map((p) => (
              <th key={p}>{periodShort(r.subjects[0]?.cls.setup, p)}</th>
            ))}
            <th>{t.reports.final}</th>
            <th>{t.reports.remarks}</th>
          </tr>
        </thead>
        <tbody>
          {r.subjects.map((s) => {
            const d = gradeDecimals(s.cls.setup)
            return (
              <tr key={s.cls.id}>
                <td className="name">{s.cls.subject}</td>
                {s.quarters.map((q) => (
                  <td key={q.period}>
                    {formatNumber(q.value, d)}
                    {q.provisional && q.value != null ? '*' : ''}
                  </td>
                ))}
                <td className="font-bold">{formatNumber(s.final, d)}</td>
                <td>{s.passed == null ? '' : s.passed ? t.reports.passed : t.reports.failed}</td>
              </tr>
            )
          })}
          <tr>
            <td className="name font-bold" colSpan={5}>
              {t.reports.generalAverage}
            </td>
            <td className="font-bold">{r.generalAverage ?? ''}</td>
            <td>{descriptor(r.generalAverage)}</td>
          </tr>
        </tbody>
      </table>
      <h3 className="mb-1 text-sm font-bold">{t.reports.attendance}</h3>
      {r.attendance.length === 0 ? (
        <p className="text-sm text-muted">{t.analytics.noData}</p>
      ) : (
        <table className="print-table mb-3 text-sm">
          <thead>
            <tr>
              <th className="name" />
              {r.attendance.map((m) => (
                <th key={m.month}>{shortMonth(m.month)}</th>
              ))}
              <th>{t.reports.total}</th>
            </tr>
          </thead>
          <tbody>
            {(['days', 'present', 'absent', 'late'] as const).map((k) => (
              <tr key={k}>
                <td className="name">{t.reports.attendanceRows[k]}</td>
                {r.attendance.map((m) => (
                  <td key={m.month}>{m[k]}</td>
                ))}
                <td className="font-bold">{r.attendance.reduce((n, m) => n + m[k], 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="text-[0.65rem] text-muted">{t.reports.learnerNote}</p>
      <p className="mt-1 text-[0.65rem] text-muted">{BANDS.map((b) => t.analytics.bandNames[b.id]).join(' · ')}</p>
      <div className="mt-10 grid grid-cols-2 gap-10 text-center text-xs">
        <p className="border-t border-line pt-1">{t.reports.teacherSignature}</p>
        <p className="border-t border-line pt-1">{t.reports.parentSignature}</p>
      </div>
    </>
  )
}

function AttendanceSheetView({ ws, classId, month, today }: { ws: Workspace; classId: string; month: string; today: string }) {
  const sheet = useMemo(() => monthlyAttendance(ws, classId, month, today), [ws, classId, month, today])
  const day = (d: string) => Number(d.slice(8))
  const weekday = (d: string) => new Intl.DateTimeFormat(LOCALE, { weekday: 'narrow' }).format(parseISODate(d))
  const groups = [
    [t.common.male.toUpperCase(), sheet.rows.filter((r) => r.learner.sex === 'M')],
    [t.common.female.toUpperCase(), sheet.rows.filter((r) => r.learner.sex === 'F')],
  ] as const
  return (
    <>
      <SheetHead ws={ws} title={t.reports.attendanceTitle} lines={[sectionLabel(sheet.section), sheet.cls.subject, monthName(month)]} />
      {sheet.dates.length === 0 ? (
        <p className="text-sm text-muted">{t.reports.noMeetings}</p>
      ) : (
        <table className="print-table text-[0.7rem]">
          <thead>
            <tr>
              <th rowSpan={2}>#</th>
              <th rowSpan={2} className="name">
                {t.reports.learnerNames}
              </th>
              {sheet.dates.map((d) => (
                <th key={d}>{day(d)}</th>
              ))}
              <th rowSpan={2}>{t.reports.absent}</th>
              <th rowSpan={2}>{t.reports.late}</th>
            </tr>
            <tr>
              {sheet.dates.map((d) => (
                <th key={d}>{weekday(d)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map(([label, list]) =>
              list.length === 0 ? null : (
                <FragmentRows key={label} label={label} span={sheet.dates.length + 4}>
                  {list.map((r, i) => (
                    <tr key={r.learner.id}>
                      <td>{i + 1}</td>
                      <td className="name">{learnerName(r.learner)}</td>
                      {r.marks.map((m, j) => (
                        <td key={j} className={m === 'A' ? 'font-bold text-bad' : ''}>
                          {m === 'P' ? '' : m === '' ? '·' : m}
                        </td>
                      ))}
                      <td>{r.absent}</td>
                      <td>{r.late}</td>
                    </tr>
                  ))}
                </FragmentRows>
              ),
            )}
          </tbody>
        </table>
      )}
      <p className="mt-2 text-[0.65rem] text-muted">{t.reports.attendanceNote}</p>
    </>
  )
}

function FragmentRows({ label, span, children }: { label: string; span: number; children: React.ReactNode }) {
  return (
    <>
      <tr>
        <th className="name" colSpan={span}>
          {label}
        </th>
      </tr>
      {children}
    </>
  )
}
