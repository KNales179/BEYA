import QRCode from 'qrcode'
import { canScan, SheetScanner } from '../components/assess/SheetScanner'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { IconChevronLeft, IconPlus, IconPrinter, IconSend, IconTrash } from '../components/ui/icons'
import { PageHeader } from '../components/ui/PageHeader'
import { useWorkspace } from '../data/AppData'
import { learnerName } from '../data/format'
import { sectionLabel, teacherName } from '../data/hooks'
import { responseId, type Assessment, type AssessmentResponse, type Learner, type Question, type QuestionKind, type Workspace } from '../data/types'
import { LETTERS, assessmentMax, itemAnalysis, parseAnswerLine, responsesOf, scoreResponse } from '../domain/assessments'
import { learnersOfClass } from '../domain/grades'
import { isLocked } from '../domain/locks'
import { newId } from '../domain/setup'
import { periodName } from '../domain/systems'
import { formatFullDate } from '../lib/dates'
import { t } from '../lib/i18n'

type Tab = 'questions' | 'answers' | 'print'
const KINDS: QuestionKind[] = ['choice', 'truefalse', 'identification', 'essay']

const blank = (kind: QuestionKind): Question => ({
  id: newId('q'),
  kind,
  prompt: '',
  choices: kind === 'choice' ? ['', '', '', ''] : [],
  answer: kind === 'choice' ? 'A' : kind === 'truefalse' ? 'T' : '',
  points: kind === 'essay' ? 5 : 1,
})

/** One assessment: its questions and key, checking each learner's answers, and the printouts. */
export default function AssessmentEditor() {
  const { ws, saveAssessment, deleteAssessment } = useWorkspace()
  const { id } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const saved = ws.assessments.find((a) => a.id === id)
  const [draft, setDraft] = useState<Assessment | undefined>(saved)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const dirty = useRef(false)
  const latest = useRef(saved)
  useEffect(() => {
    latest.current = saved
    // Follow changes made elsewhere (sending to the gradebook) while nothing is being typed here.
    if (!dirty.current) setDraft(saved)
  }, [saved])

  // Typing saves on its own, a moment after the last change. The gradebook link is never overwritten.
  useEffect(() => {
    if (!draft || !dirty.current) return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      dirty.current = false
      saveAssessment({ ...draft, taskId: latest.current?.taskId ?? draft.taskId })
    }, 400)
    return () => window.clearTimeout(timer.current)
  }, [draft, saveAssessment])

  if (!saved || !draft) return <Navigate to="/assessments" replace />
  const cls = ws.classes.find((c) => c.id === draft.classId)
  if (!cls) return <Navigate to="/assessments" replace />
  const tab = (['questions', 'answers', 'print'].includes(params.get('tab') ?? '') ? params.get('tab') : 'questions') as Tab
  const section = ws.sections.find((s) => s.id === cls.sectionId)!
  const set = (patch: Partial<Assessment>) => {
    dirty.current = true
    setDraft({ ...draft, ...patch })
  }
  const setQ = (i: number, patch: Partial<Question>) => set({ questions: draft.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) })
  const move = (i: number, by: number) => {
    const qs = [...draft.questions]
    const [q] = qs.splice(i, 1)
    qs.splice(Math.max(0, Math.min(qs.length, i + by)), 0, q)
    set({ questions: qs })
  }

  return (
    <div>
      <div className="no-print">
        <Link to="/assessments" className="link mb-3 inline-flex items-center gap-1 text-sm">
          <IconChevronLeft size={16} />
          {t.assess.title}
        </Link>
        <PageHeader eyebrow={`${sectionLabel(section)} · ${cls.subject} · ${periodName(cls.setup, draft.period)}`} title={draft.title || t.assess.untitled} />
        <div className="seg mb-5" role="group">
          {(['questions', 'answers', 'print'] as const).map((x) => (
            <button key={x} type="button" aria-pressed={tab === x} onClick={() => setParams({ tab: x }, { replace: true })}>
              {t.assess.tabs[x]}
            </button>
          ))}
        </div>
      </div>

      {tab === 'questions' && (
        <div className="flex flex-col gap-4">
          <section className="card grid gap-3 p-4 sm:grid-cols-2 sm:p-5">
            <label className="sm:col-span-2">
              <span className="label">{t.assess.titleLabel}</span>
              <input className="input" value={draft.title} onChange={(e) => set({ title: e.target.value })} />
            </label>
            <label>
              <span className="label">{t.assess.date}</span>
              <input className="input" type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} />
            </label>
            <label>
              <span className="label">{t.analytics.period}</span>
              <select className="select" value={draft.period} onChange={(e) => set({ period: Number(e.target.value) })}>
                {[1, 2, 3, 4].map((p) => (
                  <option key={p} value={p}>
                    {periodName(cls.setup, p)}
                  </option>
                ))}
              </select>
            </label>
            <label className="sm:col-span-2">
              <span className="label">{t.assess.category}</span>
              <select className="select" value={draft.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
                {cls.setup.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.weight}%)
                  </option>
                ))}
              </select>
            </label>
            <label className="sm:col-span-2">
              <span className="label">{t.assess.instructions}</span>
              <textarea className="input min-h-16" value={draft.instructions} onChange={(e) => set({ instructions: e.target.value })} />
            </label>
          </section>

          <ol className="flex flex-col gap-3">
            {draft.questions.map((q, i) => (
              <li key={q.id} className="card flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <b className="tnum">{i + 1}.</b>
                  <select className="select w-auto" aria-label={t.assess.kind} value={q.kind} onChange={(e) => setQ(i, { ...blank(e.target.value as QuestionKind), id: q.id, prompt: q.prompt })}>
                    {KINDS.map((k) => (
                      <option key={k} value={k}>
                        {t.assess.kinds[k]}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-1.5 text-sm">
                    {t.assess.points}
                    <input className="input w-16" type="number" min={1} value={q.points} onChange={(e) => setQ(i, { points: Math.max(1, Number(e.target.value) || 1) })} />
                  </label>
                  <span className="flex-1" />
                  <button type="button" className="btn btn-sm" aria-label={t.assess.up} disabled={i === 0} onClick={() => move(i, -1)}>
                    ↑
                  </button>
                  <button type="button" className="btn btn-sm" aria-label={t.assess.down} disabled={i === draft.questions.length - 1} onClick={() => move(i, 1)}>
                    ↓
                  </button>
                  <button type="button" className="btn btn-sm" aria-label={t.assess.removeQuestion} onClick={() => set({ questions: draft.questions.filter((_, j) => j !== i) })}>
                    <IconTrash size={14} />
                  </button>
                </div>
                <textarea className="input min-h-14" placeholder={t.assess.prompt} value={q.prompt} onChange={(e) => setQ(i, { prompt: e.target.value })} />
                {q.kind === 'choice' && (
                  <div className="flex flex-col gap-2">
                    {q.choices.map((c, j) => (
                      <div key={j} className="flex items-center gap-2">
                        <label className="flex items-center gap-1.5 text-sm font-bold" title={t.assess.correct}>
                          <input type="radio" name={`key-${q.id}`} checked={q.answer === LETTERS[j]} onChange={() => setQ(i, { answer: LETTERS[j] })} />
                          {LETTERS[j]}
                        </label>
                        <input className="input flex-1" value={c} onChange={(e) => setQ(i, { choices: q.choices.map((x, k) => (k === j ? e.target.value : x)) })} />
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={q.choices.length <= 2}
                          aria-label={t.own.remove}
                          onClick={() => {
                            const choices = q.choices.filter((_, k) => k !== j)
                            const keyIndex = LETTERS.indexOf(q.answer)
                            setQ(i, { choices, answer: keyIndex === j ? 'A' : keyIndex > j ? LETTERS[keyIndex - 1] : q.answer })
                          }}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    {q.choices.length < 6 && (
                      <button type="button" className="btn btn-sm self-start" onClick={() => setQ(i, { choices: [...q.choices, ''] })}>
                        <IconPlus size={14} />
                        {t.assess.addChoice}
                      </button>
                    )}
                    <p className="text-xs text-muted">{t.assess.choiceHint}</p>
                  </div>
                )}
                {q.kind === 'truefalse' && (
                  <div className="seg self-start" role="group" aria-label={t.assess.correct}>
                    {(['T', 'F'] as const).map((v) => (
                      <button key={v} type="button" aria-pressed={q.answer === v} onClick={() => setQ(i, { answer: v })}>
                        {v === 'T' ? t.assess.true : t.assess.false}
                      </button>
                    ))}
                  </div>
                )}
                {q.kind === 'identification' && (
                  <label>
                    <span className="label">{t.assess.key}</span>
                    <input className="input" value={q.answer} onChange={(e) => setQ(i, { answer: e.target.value })} placeholder="hypotenuse | the hypotenuse" />
                    <span className="mt-1 block text-xs text-muted">{t.assess.keyHint}</span>
                  </label>
                )}
                {q.kind === 'essay' && <p className="text-xs text-muted">{t.assess.essayHint}</p>}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-2">
            {KINDS.map((k) => (
              <button key={k} type="button" className="btn btn-sm" onClick={() => set({ questions: [...draft.questions, blank(k)] })}>
                <IconPlus size={14} />
                {t.assess.kinds[k]}
              </button>
            ))}
            <span className="flex-1" />
            <b className="text-sm">{t.assess.total(assessmentMax(draft))}</b>
          </div>
          <div className="mt-4 border-t border-line pt-4">
            {confirmDelete ? (
              <div className="flex flex-wrap items-center gap-2">
                <p className="flex-1 text-sm font-semibold text-bad">{t.assess.deleteWarning}</p>
                <button type="button" className="btn btn-sm" onClick={() => setConfirmDelete(false)}>
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => {
                    deleteAssessment(draft.id)
                    navigate('/assessments')
                  }}
                >
                  {t.assess.delete}
                </button>
              </div>
            ) : (
              <button type="button" className="btn btn-sm btn-danger" onClick={() => setConfirmDelete(true)}>
                {t.assess.delete}
              </button>
            )}
          </div>
        </div>
      )}

      {tab === 'answers' && <AnswersTab ws={ws} a={saved} />}
      {tab === 'print' && <PrintTab ws={ws} a={saved} />}
    </div>
  )
}

function AnswersTab({ ws, a }: { ws: Workspace; a: Assessment }) {
  const { saveResponse, sendAssessment } = useWorkspace()
  const [sent, setSent] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const learners = learnersOfClass(ws, a.classId)
  const objective = a.questions.filter((q) => q.kind === 'choice' || q.kind === 'truefalse')
  const others = a.questions.filter((q) => q.kind === 'identification' || q.kind === 'essay')
  const responses = responsesOf(ws, a.id)
  const items = itemAnalysis(a, responses)
  const locked = isLocked(ws, a.classId, a.period)
  const response = (l: Learner): AssessmentResponse => ws.responses[responseId(a.id, l.id)] ?? { id: responseId(a.id, l.id), assessmentId: a.id, learnerId: l.id, answers: {}, essayPoints: {} }
  const line = (r: AssessmentResponse) => objective.map((q) => r.answers[q.id] ?? '·').join('')
  const ready = responses.filter((r) => scoreResponse(a, r).pending === 0).length

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-muted">{t.assess.answersHint(objective.length)}</p>
        {canScan() && (
          <button type="button" className="btn btn-sm" onClick={() => setScanning(true)}>
            {t.assess.scan}
          </button>
        )}
      </div>
      {scanning && (
        <SheetScanner
          assessmentId={a.id}
          onClose={() => setScanning(false)}
          onFound={(learnerId) => {
            setScanning(false)
            const box = document.querySelector<HTMLInputElement>(`[data-learner="${learnerId}"]`)
            box?.scrollIntoView({ block: 'center' })
            box?.focus()
          }}
        />
      )}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">{t.roster.learner}</th>
              {objective.length > 0 && <th className="px-3 py-2">{t.assess.quickLine(objective.length)}</th>}
              {others.map((q) => (
                <th key={q.id} className="px-3 py-2">
                  {a.questions.indexOf(q) + 1}. {q.kind === 'essay' ? t.assess.essayPoints(q.points) : t.assess.kinds.identification}
                </th>
              ))}
              <th className="px-3 py-2 text-right">{t.assess.score}</th>
            </tr>
          </thead>
          <tbody>
            {learners.map((l, i) => {
              const r = response(l)
              const s = scoreResponse(a, ws.responses[r.id])
              return (
                <tr key={l.id} className="border-t border-line">
                  <td className="tnum px-3 py-1.5 text-xs text-muted">{i + 1}</td>
                  <td className="px-3 py-1.5 font-semibold whitespace-nowrap">{learnerName(l)}</td>
                  {objective.length > 0 && (
                    <td className="px-3 py-1.5">
                      <input
                        key={line(r)}
                        className="input w-full min-w-40 font-mono tracking-widest uppercase"
                        aria-label={`${t.assess.quickLine(objective.length)}: ${learnerName(l)}`}
                        data-learner={l.id}
                        defaultValue={line(r).replace(/·+$/, '')}
                        maxLength={objective.length * 2 + 4}
                        onBlur={(e) => {
                          const parsed = parseAnswerLine(a, e.target.value.replace(/·/g, ' '))
                          const answers = { ...Object.fromEntries(Object.entries(r.answers).filter(([k]) => !objective.some((q) => q.id === k))), ...parsed }
                          saveResponse({ ...r, answers })
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') (e.currentTarget.closest('tr')?.nextElementSibling?.querySelector('input') as HTMLInputElement | null)?.focus()
                        }}
                      />
                    </td>
                  )}
                  {others.map((q) => (
                    <td key={q.id} className="px-3 py-1.5">
                      {q.kind === 'essay' ? (
                        <input
                          className="input w-20"
                          type="number"
                          min={0}
                          max={q.points}
                          aria-label={`${t.assess.essayPoints(q.points)}: ${learnerName(l)}`}
                          value={r.essayPoints[q.id] ?? ''}
                          onChange={(e) => {
                            const essayPoints = { ...r.essayPoints }
                            if (e.target.value === '') delete essayPoints[q.id]
                            else essayPoints[q.id] = Math.max(0, Math.min(q.points, Number(e.target.value)))
                            saveResponse({ ...r, essayPoints, answers: { ...r.answers, [q.id]: r.answers[q.id] || '✓' } })
                          }}
                        />
                      ) : (
                        <input
                          className={`input w-40 ${s.correct[q.id] === true ? 'border-ok' : s.correct[q.id] === false ? 'border-bad' : ''}`}
                          aria-label={`${a.questions.indexOf(q) + 1}: ${learnerName(l)}`}
                          defaultValue={r.answers[q.id] ?? ''}
                          onBlur={(e) => saveResponse({ ...r, answers: { ...r.answers, [q.id]: e.target.value } })}
                        />
                      )}
                    </td>
                  ))}
                  <td className="tnum px-3 py-1.5 text-right font-bold whitespace-nowrap">
                    {ws.responses[r.id] ? `${s.points}/${s.max}` : '–'}
                    {s.pending > 0 && <span className="ml-1 text-xs font-semibold text-warn">{t.assess.pending(s.pending)}</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="card flex flex-wrap items-center gap-3 p-4">
        <p className="flex-1 text-sm">{locked ? t.lock.lockedHint : a.taskId ? t.assess.sentBefore(ready) : t.assess.sendHint(ready)}</p>
        <button
          type="button"
          className="btn btn-primary"
          disabled={locked || ready === 0}
          onClick={() => {
            if (sendAssessment(a.id)) setSent(t.assess.sentNow(ready))
          }}
        >
          <IconSend size={16} />
          {a.taskId ? t.assess.update : t.assess.send}
        </button>
        {sent && (
          <p role="status" className="w-full text-sm font-semibold text-ok">
            {sent}{' '}
            <Link className="link" to={`/gradebook/${a.classId}?q=${a.period}`}>
              {t.timeline.gradebook}
            </Link>
          </p>
        )}
      </div>

      {responses.length > 0 && (
        <section className="card p-4">
          <h2 className="mb-1 font-bold">{t.assess.itemAnalysis}</h2>
          <p className="mb-3 text-xs text-muted">{t.assess.itemHint}</p>
          <ul className="flex flex-col gap-2">
            {items.map((it, i) => {
              const pct = it.answered ? (it.right / it.answered) * 100 : null
              return (
                <li key={it.question.id} className="grid grid-cols-[2rem_minmax(0,1fr)_4.5rem] items-center gap-2 text-sm">
                  <b className="tnum">{i + 1}.</b>
                  <span className="flex flex-col gap-1">
                    <span className="truncate">{it.question.prompt || t.assess.kinds[it.question.kind]}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-surface-2">
                      <span className={`block h-full rounded-full ${pct != null && pct < 50 ? 'bg-bad' : 'bg-[var(--chart-1)]'}`} style={{ width: `${pct ?? 0}%` }} />
                    </span>
                  </span>
                  <span className="tnum text-right text-xs">{pct == null ? '–' : `${Math.round(pct)}% · ${it.right}/${it.answered}`}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}

/** A QR code drawn as squares, so it prints sharp at any size. */
function Qr({ text, size = 72 }: { text: string; size?: number }) {
  const m = useMemo(() => QRCode.create(text, { errorCorrectionLevel: 'M' }).modules, [text])
  const cells: string[] = []
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.data[y * m.size + x]) cells.push(`M${x} ${y}h1v1h-1z`)
  return (
    <svg width={size} height={size} viewBox={`-2 -2 ${m.size + 4} ${m.size + 4}`} role="img" aria-label={text} className="bg-white">
      <path d={cells.join('')} fill="#000" />
    </svg>
  )
}

function PrintTab({ ws, a }: { ws: Workspace; a: Assessment }) {
  const [what, setWhat] = useState<'paper' | 'key' | 'sheets'>('paper')
  const cls = ws.classes.find((c) => c.id === a.classId)!
  const section = ws.sections.find((s) => s.id === cls.sectionId)!
  const learners = learnersOfClass(ws, cls.id)
  const objective = a.questions.filter((q) => q.kind !== 'essay')
  const head = (
    <div className="mb-3 text-center">
      <p className="text-xs">{ws.teacher.school}</p>
      <h2 className="text-lg font-extrabold">{a.title}</h2>
      <p className="text-xs">
        {sectionLabel(section)} · {cls.subject} · {formatFullDate(a.date)} · {teacherName(ws)} {ws.teacher.lastName}
      </p>
    </div>
  )

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center gap-3">
        <div className="seg" role="group">
          {(['paper', 'key', 'sheets'] as const).map((x) => (
            <button key={x} type="button" aria-pressed={what === x} onClick={() => setWhat(x)}>
              {t.assess.printKinds[x]}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          <IconPrinter size={16} />
          {t.reports.print}
        </button>
        <p className="w-full text-xs text-muted">{t.assess.printHint[what]}</p>
      </div>

      <div className="card print-sheet p-5 sm:p-8">
        {what === 'paper' && (
          <>
            {head}
            <p className="mb-4 flex gap-6 text-sm">
              <span className="flex-1 border-b border-line">{t.reports.name}:</span>
              <span className="w-40 border-b border-line">{t.assess.score}:</span>
            </p>
            {a.instructions && <p className="mb-4 text-sm italic">{a.instructions}</p>}
            <ol className="flex flex-col gap-4 text-sm">
              {a.questions.map((q, i) => (
                <li key={q.id} className="break-inside-avoid">
                  <p>
                    <b>{i + 1}.</b> {q.prompt} <span className="text-xs text-muted">({t.assess.pts(q.points)})</span>
                  </p>
                  {q.kind === 'choice' && (
                    <ol className="mt-1 grid gap-x-6 gap-y-0.5 pl-6 sm:grid-cols-2">
                      {q.choices.map((c, j) => (
                        <li key={j}>
                          {LETTERS[j].toLowerCase()}. {c}
                        </li>
                      ))}
                    </ol>
                  )}
                  {q.kind === 'truefalse' && <p className="mt-1 pl-6">______ {t.assess.trueOrFalse}</p>}
                  {q.kind === 'identification' && <p className="mt-1 pl-6">________________________</p>}
                  {q.kind === 'essay' && <div className="mt-2 ml-6 h-28 rounded border border-dashed border-line" />}
                </li>
              ))}
            </ol>
          </>
        )}
        {what === 'key' && (
          <>
            {head}
            <h3 className="mb-2 font-bold">{t.assess.printKinds.key}</h3>
            <ol className="grid gap-1 text-sm sm:grid-cols-2">
              {a.questions.map((q, i) => (
                <li key={q.id}>
                  <b>{i + 1}.</b> {q.kind === 'essay' ? t.assess.essayKey(q.points) : q.kind === 'truefalse' ? (q.answer === 'T' ? t.assess.true : t.assess.false) : q.kind === 'choice' ? `${q.answer} · ${q.choices[LETTERS.indexOf(q.answer)] ?? ''}` : q.answer}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-sm font-bold">{t.assess.total(assessmentMax(a))}</p>
          </>
        )}
        {what === 'sheets' &&
          learners.map((l, n) => (
            <div key={l.id} className={`mb-6 border-b border-dashed border-line pb-6 ${n ? 'print-break' : ''}`}>
              <div className="mb-3 flex items-start gap-4">
                <div className="flex-1">
                  <p className="text-xs">{ws.teacher.school}</p>
                  <h3 className="font-extrabold">
                    {a.title} · {t.assess.answerSheet}
                  </h3>
                  <p className="text-sm">
                    <b>{learnerName(l)}</b> · LRN {l.lrn || '–'} · {sectionLabel(section)}
                  </p>
                </div>
                <Qr text={`beya:${a.id}:${l.id}`} />
              </div>
              <ol className="grid grid-cols-2 gap-x-8 gap-y-1.5 text-sm sm:grid-cols-3">
                {objective.map((q) => (
                  <li key={q.id} className="flex items-center gap-2">
                    <b className="tnum w-6 text-right">{a.questions.indexOf(q) + 1}.</b>
                    {q.kind === 'choice' &&
                      q.choices.map((_, j) => (
                        <span key={j} className="grid h-5 w-5 place-items-center rounded-full border border-current text-[0.6rem]">
                          {LETTERS[j]}
                        </span>
                      ))}
                    {q.kind === 'truefalse' &&
                      ['T', 'F'].map((v) => (
                        <span key={v} className="grid h-5 w-5 place-items-center rounded-full border border-current text-[0.6rem]">
                          {v}
                        </span>
                      ))}
                    {q.kind === 'identification' && <span className="flex-1 border-b border-current" />}
                  </li>
                ))}
              </ol>
            </div>
          ))}
      </div>
    </div>
  )
}
