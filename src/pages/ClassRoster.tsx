import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { LearnerPanel } from '../components/grades/LearnerPanel'
import { IconAttendance, IconChevronLeft, IconChevronRight, IconGradebook } from '../components/ui/icons'
import { PageHeader } from '../components/ui/PageHeader'
import { useWorkspace } from '../data/AppData'
import { learnerName } from '../data/format'
import { scheduleLabel, sectionLabel, sectionOf, useCurrentPeriod } from '../data/hooks'
import { attendanceSummary } from '../domain/attendance'
import { classGrades, classStats, formatNumber, gradeOf, isFailing, type LearnerGrade } from '../domain/grades'
import { periodShort } from '../domain/systems'
import { t } from '../lib/i18n'
import { useMediaQuery, WIDE } from '../lib/useMediaQuery'

/** One class's roster: every learner with their LRN, guardian, grade so far and attendance. */
export default function ClassRoster() {
  const { ws } = useWorkspace()
  const { classId } = useParams()
  const period = useCurrentPeriod()
  const wide = useMediaQuery(WIDE)
  const [openId, setOpenId] = useState<string | null>(null)
  const cls = ws.classes.find((c) => c.id === classId)
  if (!cls) return <Navigate to="/classes" replace />

  const section = sectionOf(ws, cls)
  const rows = classGrades(ws, cls.id, period.index)
  const stats = classStats(rows, cls.setup)
  const male = rows.filter((r) => r.learner.sex === 'M')
  const female = rows.filter((r) => r.learner.sex === 'F')

  const grade = (row: LearnerGrade) => {
    const view = gradeOf(row.result, cls.setup)
    const low = isFailing(view, cls.setup)
    return (
      <span className={`tnum font-display text-base font-extrabold ${view.provisional ? 'italic opacity-80' : ''} ${low ? 'text-bad' : ''}`}>
        {formatNumber(view.value, view.decimals)}
      </span>
    )
  }

  const tableRows = (list: LearnerGrade[], label: string) => (
    <>
      <tr>
        <th colSpan={7} className="border-b border-line bg-surface-2 px-3 py-1 text-left text-[0.7rem] font-bold tracking-wider text-muted uppercase">
          {label}
        </th>
      </tr>
      {list.map((row, i) => {
        const l = row.learner
        const att = attendanceSummary(ws, cls.id, period, l.id)
        return (
          <tr key={l.id} className="cursor-pointer hover:bg-surface-2" onClick={() => setOpenId(l.id)}>
            <td className="tnum border-b border-line px-3 py-2 text-right text-xs text-muted">{i + 1}</td>
            <td className="border-b border-line px-3 py-2">
              <button type="button" className="text-left font-semibold hover:text-brand-text" onClick={() => setOpenId(l.id)}>
                {learnerName(l)}
              </button>
            </td>
            <td className="tnum border-b border-line px-3 py-2 text-muted">{l.lrn}</td>
            <td className="border-b border-line px-3 py-2 text-muted">{l.sex}</td>
            <td className="border-b border-line px-3 py-2">
              <span className="block">{l.guardianName}</span>
              <span className="tnum block text-xs text-muted">{l.guardianContact}</span>
            </td>
            <td className="border-b border-line px-3 py-2 text-right">{grade(row)}</td>
            <td className="tnum border-b border-line px-3 py-2 text-right text-sm whitespace-nowrap text-muted">{t.roster.attendanceCounts(att.late, att.absent)}</td>
          </tr>
        )
      })}
    </>
  )

  return (
    <div>
      <Link to="/classes" className="link mb-3 inline-flex items-center gap-1 text-sm">
        <IconChevronLeft size={16} />
        {t.roster.back}
      </Link>
      <PageHeader
        eyebrow={`${cls.subject} · ${ws.schoolYear.label}`}
        title={sectionLabel(section)}
        actions={
          <>
            <Link to={`/attendance/${cls.id}`} className="btn">
              <IconAttendance size={16} />
              {t.roster.takeAttendance}
            </Link>
            <Link to={`/gradebook/${cls.id}`} className="btn btn-primary">
              <IconGradebook size={16} />
              {t.roster.openGradebook}
            </Link>
          </>
        }
      >
        <p className="mt-1 text-sm text-muted">{scheduleLabel(cls)}</p>
      </PageHeader>

      <dl className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          [t.roster.stats.learners, String(rows.length), ''],
          [t.roster.stats.average, stats.average == null ? '–' : formatNumber(stats.average, cls.setup.decimals), ''],
          [t.roster.stats.missing, String(stats.missing), stats.missing ? 'text-warn' : ''],
          [t.roster.stats.below, String(stats.below), stats.below ? 'text-bad' : ''],
        ].map(([label, value, tone]) => (
          <div key={label} className="card px-4 py-3">
            <dt className="text-xs font-semibold text-muted">{label}</dt>
            <dd className={`tnum font-display text-2xl font-extrabold ${tone}`}>{value}</dd>
          </div>
        ))}
      </dl>

      {wide ? (
        <div className="card overflow-x-auto">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr className="text-left text-[0.72rem] font-bold text-muted">
                <th className="border-b border-line px-3 py-2 text-right">{t.roster.number}</th>
                <th className="border-b border-line px-3 py-2">{t.roster.learner}</th>
                <th className="border-b border-line px-3 py-2">{t.roster.lrn}</th>
                <th className="border-b border-line px-3 py-2">{t.roster.sex}</th>
                <th className="border-b border-line px-3 py-2">{t.roster.guardian}</th>
                <th className="border-b border-line px-3 py-2 text-right">{t.roster.grade(periodShort(cls.setup, period.index))}</th>
                <th className="border-b border-line px-3 py-2 text-right">{t.roster.attendance}</th>
              </tr>
            </thead>
            <tbody>
              {male.length > 0 && tableRows(male, t.common.male)}
              {female.length > 0 && tableRows(female, t.common.female)}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {rows.map((row, i) => (
            <li key={row.learner.id}>
              <button type="button" onClick={() => setOpenId(row.learner.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2">
                <span className="tnum w-6 text-right text-xs text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{learnerName(row.learner)}</span>
                  <span className="tnum block text-xs text-muted">
                    {t.roster.lrn} {row.learner.lrn}
                  </span>
                </span>
                {grade(row)}
                <IconChevronRight size={16} className="text-muted" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {openId && <LearnerPanel classId={cls.id} learnerId={openId} period={period.index} onClose={() => setOpenId(null)} />}
    </div>
  )
}
