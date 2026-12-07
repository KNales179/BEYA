import { Link } from 'react-router-dom'
import { NoClasses } from '../components/setup/NoClasses'
import { IconChevronRight, IconPlus } from '../components/ui/icons'
import { PageHeader } from '../components/ui/PageHeader'
import { useWorkspace } from '../data/AppData'
import { sectionLabel } from '../data/hooks'
import { formatShortDate } from '../lib/dates'
import { t } from '../lib/i18n'

/** Lesson plans made from modules and textbooks (Plan/01 §12). */
export default function Lessons() {
  const { ws } = useWorkspace()
  if (!ws.classes.length) return <NoClasses />
  const plans = [...ws.lessons].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return (
    <div>
      <PageHeader
        title={t.lessons.title}
        actions={
          <Link to="/lessons/new" className="btn btn-primary">
            <IconPlus size={16} />
            {t.lessons.create}
          </Link>
        }
      />
      {plans.length === 0 ? (
        <div className="card px-6 py-12 text-center">
          <p className="mx-auto max-w-md text-muted">{t.lessons.empty}</p>
        </div>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {plans.map((p) => {
            const cls = ws.classes.find((c) => c.id === p.classId)
            const section = cls && ws.sections.find((s) => s.id === cls.sectionId)
            const done = p.entries.filter((e) => e.done).length
            return (
              <li key={p.id}>
                <Link to={`/lessons/${p.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-surface-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{p.title}</p>
                    <p className="text-sm text-muted">
                      {section ? `${sectionLabel(section)} · ${cls!.subject} · ` : ''}
                      {formatShortDate(p.start)} – {formatShortDate(p.end)}
                    </p>
                  </div>
                  <span className="chip">{t.lessons.unitsCount(p.units.length)}</span>
                  <span className={`chip ${done === p.entries.length && done ? 'chip-ok' : ''}`}>{t.lessons.taught(done, p.entries.length)}</span>
                  <IconChevronRight size={16} className="text-muted" />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
