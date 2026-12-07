import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { NoClasses } from '../components/setup/NoClasses'
import { IconChevronRight, IconPlus } from '../components/ui/icons'
import { PageHeader } from '../components/ui/PageHeader'
import { useWorkspace } from '../data/AppData'
import { sectionLabel, sortedClasses, useCurrentPeriod } from '../data/hooks'
import type { Assessment } from '../data/types'
import { assessmentMax, responsesOf, scoreResponse } from '../domain/assessments'
import { learnersOfClass } from '../domain/grades'
import { newId } from '../domain/setup'
import { periodShort } from '../domain/systems'
import { formatShortDate, toISODate } from '../lib/dates'
import { t } from '../lib/i18n'

/** Quizzes and tests (Stage 2): each with an answer key, checked against the learners' answers. */
export default function Assessments() {
  const { ws, saveAssessment } = useWorkspace()
  const navigate = useNavigate()
  const period = useCurrentPeriod()
  const [params, setParams] = useSearchParams()
  const classes = sortedClasses(ws)
  if (!classes.length) return <NoClasses />
  const filter = params.get('class') ?? ''
  const list = ws.assessments
    .filter((a) => !filter || a.classId === filter)
    .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title))

  const create = () => {
    const cls = classes.find((c) => c.id === filter) ?? classes[0]
    const count = ws.assessments.filter((a) => a.classId === cls.id).length
    const a: Assessment = {
      id: newId('as'),
      classId: cls.id,
      period: period.index,
      title: t.assess.defaultTitle(count + 1),
      date: toISODate(new Date()),
      instructions: t.assess.defaultInstructions,
      categoryId: cls.setup.categories[0]?.id ?? 'ww',
      taskId: null,
      questions: [{ id: newId('q'), kind: 'choice', prompt: '', choices: ['', '', '', ''], answer: 'A', points: 1 }],
    }
    saveAssessment(a)
    navigate(`/assessments/${a.id}`)
  }

  return (
    <div>
      <PageHeader
        title={t.assess.title}
        actions={
          <button type="button" className="btn btn-primary" onClick={create}>
            <IconPlus size={16} />
            {t.assess.create}
          </button>
        }
      />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label>
          <span className="label">{t.analytics.class}</span>
          <select className="select w-auto" value={filter} onChange={(e) => setParams(e.target.value ? { class: e.target.value } : {}, { replace: true })}>
            <option value="">{t.assess.allClasses}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {sectionLabel(ws.sections.find((s) => s.id === c.sectionId)!)} · {c.subject}
              </option>
            ))}
          </select>
        </label>
      </div>
      {list.length === 0 ? (
        <div className="card px-6 py-12 text-center">
          <p className="mx-auto max-w-md text-muted">{t.assess.empty}</p>
        </div>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {list.map((a) => {
            const cls = ws.classes.find((c) => c.id === a.classId)
            if (!cls) return null
            const learners = learnersOfClass(ws, cls.id)
            const responses = responsesOf(ws, a.id)
            const checked = responses.filter((r) => scoreResponse(a, r).pending === 0).length
            return (
              <li key={a.id}>
                <Link to={`/assessments/${a.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-surface-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{a.title}</p>
                    <p className="text-sm text-muted">
                      {sectionLabel(ws.sections.find((s) => s.id === cls.sectionId)!)} · {cls.subject} · {periodShort(cls.setup, a.period)} · {formatShortDate(a.date)}
                    </p>
                  </div>
                  <span className="chip">{t.assess.items(a.questions.length, assessmentMax(a))}</span>
                  <span className={`chip ${checked === learners.length && learners.length ? 'chip-ok' : ''}`}>{t.assess.checkedOf(checked, learners.length)}</span>
                  {a.taskId && <span className="chip chip-pink">{t.assess.inGradebook}</span>}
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
