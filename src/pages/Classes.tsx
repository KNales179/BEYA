import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ClassDialog } from '../components/setup/ClassDialog'
import { NoClasses } from '../components/setup/NoClasses'
import { IconAttendance, IconChevronRight, IconClock, IconGradebook, IconPlus } from '../components/ui/icons'
import { PageHeader } from '../components/ui/PageHeader'
import { useWorkspace } from '../data/AppData'
import { scheduleLabel, sectionLabel, sectionOf, sortedClasses, useCurrentPeriod } from '../data/hooks'
import { classGrades, classStats, formatNumber } from '../domain/grades'
import { periodShort } from '../domain/systems'
import { t } from '../lib/i18n'

/** The teacher's classes this school year, in the order of their day (Plan/01 §6.4). */
export default function Classes() {
  const { ws } = useWorkspace()
  const period = useCurrentPeriod()
  const classes = sortedClasses(ws)
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(params.get('add') === '1')
  const closeAdd = () => {
    setAdding(false)
    if (params.has('add')) setParams({}, { replace: true })
  }

  return (
    <div>
      <PageHeader
        eyebrow={t.classes.eyebrow(ws.schoolYear.label, classes.length)}
        title={t.classes.title}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            <IconPlus size={16} />
            {t.own.addClass}
          </button>
        }
      />
      {adding && <ClassDialog onClose={closeAdd} />}
      {classes.length === 0 && <NoClasses />}
      <ul className="flex flex-col gap-3">
        {classes.map((cls) => {
          const section = sectionOf(ws, cls)
          const rows = classGrades(ws, cls.id, period.index)
          const stats = classStats(rows, cls.setup)
          return (
            <li key={cls.id} className="card flex flex-col gap-3 p-4 sm:p-5 md:flex-row md:items-center">
              <Link to={`/classes/${cls.id}`} className="group flex min-w-0 flex-1 items-start gap-4">
                <div className="min-w-0 flex-1">
                  <p className="eyebrow">{cls.subject}</p>
                  <h2 className="text-xl font-extrabold group-hover:text-brand-text">{sectionLabel(section)}</h2>
                  <p className="mt-1 flex items-start gap-1.5 text-sm text-muted">
                    <IconClock size={15} className="mt-0.5 flex-none" />
                    {scheduleLabel(cls)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span className="chip">{t.common.learners(rows.length)}</span>
                    {stats.missing ? <span className="chip chip-warn">{t.classes.missing(stats.missing)}</span> : <span className="chip chip-ok">{t.classes.allIn}</span>}
                    {stats.below > 0 && <span className="chip chip-bad">{t.classes.below(stats.below)}</span>}
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs font-semibold text-muted">
                    {t.classes.average} · {periodShort(cls.setup, period.index)}
                  </p>
                  <p className="tnum font-display text-3xl font-extrabold">{stats.average == null ? '–' : formatNumber(stats.average, cls.setup.decimals)}</p>
                </div>
              </Link>
              <div className="flex flex-wrap gap-2 md:flex-col md:items-stretch md:border-l md:border-line md:pl-5">
                <Link to={`/classes/${cls.id}`} className="btn btn-sm">
                  {t.classes.roster}
                  <IconChevronRight size={15} />
                </Link>
                <Link to={`/gradebook/${cls.id}`} className="btn btn-sm">
                  <IconGradebook size={15} />
                  {t.classes.gradebook}
                </Link>
                <Link to={`/attendance/${cls.id}`} className="btn btn-sm">
                  <IconAttendance size={15} />
                  {t.classes.attendance}
                </Link>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
