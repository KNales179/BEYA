import { learnerName } from '../data/format'
import type { ClassInfo, Learner, Section, Workspace } from '../data/types'
import { addDaysISO, formatTime, toISODate } from '../lib/dates'
import { attendanceStats } from './analytics'
import { classGrades, formatNumber, gradeOf, learnersOfClass } from './grades'
import { currentPeriod } from './periods'
import { meetingsOn, nextMeeting } from './schedule'
import { isPassing, periodShort } from './systems'

// Ask BEYA, layer 1 (Plan/01 §9): questions understood with rules and answered only from the teacher's
// own records, on the device. It never changes a record and never sends anything out. The
// understanding part (`understand`) is the piece BEYA's own trained model can replace later; the
// answering part stays the same.

export type Intent = 'help' | 'below' | 'missing' | 'absent-today' | 'attendance' | 'average' | 'top' | 'learner' | 'schedule' | 'unknown'

export interface Reply {
  intent: Intent
  text: string
  items?: string[]
  link?: { to: string; label: string }
}

interface Understood {
  intent: Intent
  classes: ClassInfo[]
  learner: Learner | null
  tomorrow: boolean
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const has = (q: string, words: string[]) => words.some((w) => new RegExp(`(^|\\s)${w}`).test(q))

/** Classes named in the question by section, "grade 10", or subject. */
function findClasses(ws: Workspace, q: string): ClassInfo[] {
  const words = new Set(q.split(' '))
  const bySection = ws.classes.filter((c) => {
    const s = ws.sections.find((x) => x.id === c.sectionId)!
    return norm(s.name)
      .split(' ')
      .every((w) => words.has(w))
  })
  const bySubject = (list: ClassInfo[]) => list.filter((c) => norm(c.subject).split(' ').every((w) => words.has(w)))
  const grade = /grade (\d{1,2})/.exec(q)
  const byGrade = (list: ClassInfo[]) => (grade ? list.filter((c) => ws.sections.find((s) => s.id === c.sectionId)!.gradeLevel === Number(grade[1])) : list)
  let list = bySection.length ? bySection : ws.classes
  if (bySubject(list).length) list = bySubject(list)
  list = byGrade(list)
  return list.length === ws.classes.length && !grade ? [] : list
}

/** A learner named by last name (and first name when two share it). */
function findLearner(ws: Workspace, q: string): Learner | null {
  const words = new Set(q.split(' '))
  const scored = ws.learners
    .map((l) => {
      const last = norm(l.lastName).split(' ')
      const first = norm(l.firstName).split(' ')
      const lastHit = last.every((w) => words.has(w))
      const firstHit = first.some((w) => w.length > 2 && words.has(w))
      return { l, score: (lastHit ? 2 : 0) + (firstHit ? 1 : 0) }
    })
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score)
  if (!scored.length) return null
  return scored.length === 1 || scored[0].score > scored[1].score ? scored[0].l : null
}

/** Rules for what the teacher is asking (English and Filipino words). */
export function understand(ws: Workspace, question: string): Understood {
  const q = norm(question)
  const classes = findClasses(ws, q)
  const learner = findLearner(ws, q)
  const tomorrow = has(q, ['tomorrow', 'bukas'])
  const pick = (): Intent => {
    if (!q || has(q, ['hi', 'hello', 'help', 'hey', 'kumusta', 'what can you'])) return 'help'
    if (has(q, ['fail', 'below', 'bagsak', 'struggl', 'need help', 'at risk', 'passing'])) return 'below'
    if (has(q, ['missing', 'no score', 'walang', 'kulang', 'not scored'])) return 'missing'
    if (has(q, ['absent', 'lumiban', 'liban', 'wala']) && has(q, ['today', 'ngayon'])) return 'absent-today'
    if (has(q, ['attendance', 'absent', 'absences', 'late', 'lumiban', 'liban', 'pumasok', 'present'])) return 'attendance'
    if (has(q, ['schedule', 'sched', 'next class', 'class today', 'classes today', 'today', 'tomorrow', 'bukas', 'ngayon', 'klase'])) return 'schedule'
    if (has(q, ['top', 'best', 'highest', 'pinakamataas', 'honor'])) return 'top'
    if (learner) return 'learner'
    if (has(q, ['average', 'grade', 'marka', 'how is', 'how are', 'doing', 'kumusta']) && classes.length) return 'average'
    return 'unknown'
  }
  return { intent: pick(), classes, learner, tomorrow }
}

const sectionOfClass = (ws: Workspace, c: ClassInfo): Section => ws.sections.find((s) => s.id === c.sectionId)!
const classLabel = (ws: Workspace, c: ClassInfo) => {
  const s = sectionOfClass(ws, c)
  return `${s.gradeLevel} – ${s.name} ${c.subject}`
}

/** Answers a question from the records. */
export function answer(ws: Workspace, question: string, now: Date): Reply {
  const today = toISODate(now)
  const period = currentPeriod(ws.schoolYear, today)
  const u = understand(ws, question)
  const scope = u.classes.length ? u.classes : ws.classes
  const where = u.classes.length ? ` in ${u.classes.map((c) => classLabel(ws, c)).join(', ')}` : ''

  switch (u.intent) {
    case 'help':
      return {
        intent: 'help',
        text: 'Ask me about your classes and learners. I answer only from what you have recorded in BEYA, and nothing leaves this device.',
        items: ['Who is below passing in Kamagong?', 'How is Renz Salazar doing?', 'Missing scores in Narra', 'Who was absent today?', 'Attendance of Acacia', 'Top learners in Molave', 'What classes do I have tomorrow?'],
      }

    case 'below': {
      const items = scope.flatMap((c) =>
        classGrades(ws, c.id, period.index)
          .map((r) => ({ r, v: gradeOf(r.result, c.setup) }))
          .filter((x) => x.v.value != null && !isPassing(x.v.value, c.setup))
          .map((x) => `${learnerName(x.r.learner)} · ${classLabel(ws, c)} · ${formatNumber(x.v.value, x.v.decimals)}${x.v.provisional ? ' so far' : ''}`),
      )
      return {
        intent: 'below',
        text: items.length ? `${items.length} below passing${where} this ${periodShort(scope[0]?.setup, period.index)}:` : `Nobody is below passing${where} so far.`,
        items,
        link: u.classes.length === 1 ? { to: `/gradebook/${u.classes[0].id}`, label: 'Open the gradebook' } : undefined,
      }
    }

    case 'missing': {
      if (u.learner) {
        const own = scope.filter((c) => c.sectionId === u.learner!.sectionId)
        const items = own.flatMap((c) =>
          classGrades(ws, c.id, period.index)
            .filter((r) => r.learner.id === u.learner!.id)
            .flatMap((r) => r.result.missing.map((id) => `${ws.tasks.find((t) => t.id === id)?.name ?? id} · ${c.subject}`)),
        )
        return { intent: 'missing', text: items.length ? `${learnerName(u.learner)} has ${items.length} missing:` : `${learnerName(u.learner)} has no missing scores.`, items }
      }
      const items = scope
        .map((c) => ({ c, n: classGrades(ws, c.id, period.index).reduce((s, r) => s + r.result.missing.length, 0) }))
        .filter((x) => x.n)
        .map((x) => `${classLabel(ws, x.c)} · ${x.n} missing`)
      return { intent: 'missing', text: items.length ? `Scores still missing${where}:` : `Every score is in${where}.`, items, link: { to: '/gradebook', label: 'Open the gradebook' } }
    }

    case 'absent-today': {
      const items = scope.flatMap((c) => {
        const day = ws.attendance[`${c.id}:${today}`]
        if (!day) return []
        return learnersOfClass(ws, c.id)
          .filter((l) => day.records[l.id]?.status === 'absent')
          .map((l) => `${learnerName(l)} · ${classLabel(ws, c)}`)
      })
      const taken = scope.filter((c) => ws.attendance[`${c.id}:${today}`]).length
      return {
        intent: 'absent-today',
        text: !taken ? 'Attendance hasn’t been taken today yet.' : items.length ? `${items.length} absent today${where}:` : `Nobody is absent today${where}, in the classes taken so far.`,
        items,
      }
    }

    case 'attendance': {
      const to = period.end < today ? period.end : today
      if (u.learner) {
        const ids = scope.filter((c) => c.sectionId === u.learner!.sectionId).map((c) => c.id)
        const s = attendanceStats(ws, period.start, to, { classIds: ids, learnerId: u.learner.id })
        return {
          intent: 'attendance',
          text: s.rate == null ? `No attendance recorded for ${learnerName(u.learner)} this quarter.` : `${learnerName(u.learner)}: ${s.rate.toFixed(1)}% attendance this quarter (${s.present} present, ${s.late} late, ${s.absent} absent).`,
        }
      }
      const items = scope.map((c) => {
        const s = attendanceStats(ws, period.start, to, { classIds: [c.id] })
        return `${classLabel(ws, c)} · ${s.rate == null ? 'not taken yet' : `${s.rate.toFixed(1)}%`} (${s.absent} absences)`
      })
      return { intent: 'attendance', text: `Attendance this quarter${where}:`, items, link: { to: '/analytics', label: 'See it in Analytics' } }
    }

    case 'average': {
      const items = scope.map((c) => {
        const vals = classGrades(ws, c.id, period.index)
          .map((r) => gradeOf(r.result, c.setup).value)
          .filter((v): v is number => v != null)
        return `${classLabel(ws, c)} · ${vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '–'} average, ${vals.filter((v) => isPassing(v, c.setup)).length} of ${vals.length} passing`
      })
      return { intent: 'average', text: `Grades so far this quarter${where}:`, items }
    }

    case 'top': {
      const rows = scope.flatMap((c) =>
        classGrades(ws, c.id, period.index)
          .map((r) => ({ r, c, v: gradeOf(r.result, c.setup) }))
          .filter((x) => x.v.value != null),
      )
      const college = scope.every((c) => c.setup.scale === 'college')
      rows.sort((a, b) => (college ? (a.v.value as number) - (b.v.value as number) : (b.v.value as number) - (a.v.value as number)))
      return {
        intent: 'top',
        text: rows.length ? `Highest grades so far${where}:` : 'No grades yet.',
        items: rows.slice(0, 5).map((x) => `${learnerName(x.r.learner)} · ${classLabel(ws, x.c)} · ${formatNumber(x.v.value, x.v.decimals)}`),
      }
    }

    case 'learner': {
      const l = u.learner!
      const classes = ws.classes.filter((c) => c.sectionId === l.sectionId)
      const to = period.end < today ? period.end : today
      const items = classes.map((c) => {
        const r = classGrades(ws, c.id, period.index).find((x) => x.learner.id === l.id)!
        const v = gradeOf(r.result, c.setup)
        const s = attendanceStats(ws, period.start, to, { classIds: [c.id], learnerId: l.id })
        return `${c.subject}: ${formatNumber(v.value, v.decimals)}${v.provisional ? ' so far' : ''} · ${r.result.missing.length} missing · ${s.rate == null ? 'no attendance yet' : `${s.rate.toFixed(0)}% attendance`}`
      })
      return {
        intent: 'learner',
        text: `${learnerName(l)}, ${periodShort(classes[0]?.setup, period.index)}:`,
        items,
        link: classes[0] ? { to: `/analytics?tab=learners&class=${classes[0].id}&learner=${l.id}`, label: 'See this learner’s analytics' } : undefined,
      }
    }

    case 'schedule': {
      const date = u.tomorrow ? addDaysISO(today, 1) : today
      const list = meetingsOn(ws, date, now)
      if (!list.length) {
        const next = nextMeeting(ws, now)
        return {
          intent: 'schedule',
          text: `No classes ${u.tomorrow ? 'tomorrow' : 'today'}.${next ? ` Next: ${classLabel(ws, next.item.cls)} on ${next.date} at ${formatTime(next.item.meeting.start)}.` : ''}`,
        }
      }
      return {
        intent: 'schedule',
        text: `${u.tomorrow ? 'Tomorrow' : 'Today'} you have ${list.length} ${list.length === 1 ? 'class' : 'classes'}:`,
        items: list.map((m) => `${formatTime(m.meeting.start)}–${formatTime(m.meeting.end)} · ${classLabel(ws, m.cls)}${m.meeting.room ? ` · ${m.meeting.room}` : ''}`),
        link: { to: '/timeline', label: 'Open the Timeline' },
      }
    }

    default:
      return {
        intent: 'unknown',
        text: 'I can only answer from your BEYA records for now: grades, missing scores, attendance and your schedule. Try one of these:',
        items: ['Who is below passing?', 'Missing scores', 'Who was absent today?', 'What classes do I have tomorrow?'],
      }
  }
}
