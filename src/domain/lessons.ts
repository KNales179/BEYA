import type { ClassInfo, LessonPlan, LessonPlanEntry, LessonUnit, Workspace } from '../data/types'
import { meetingDates } from './attendance'
import { newId } from './setup'

// Lesson plans from modules and textbooks (Plan/01 §12, layer 1: no AI). The file's text is split into
// lessons by its own headings, and the lessons are spread over the class's meetings between two dates.

/** About this many words of a module make one class meeting. */
const WORDS_PER_MEETING = 350
const KEEP_TEXT = 4000

const HEADING = /^(module|modyul|lesson|aralin|unit|yunit|week|linggo|chapter|kabanata|topic|paksa)\s+(\d+|[ivxlc]+)\b\s*[:.\-–]?\s*(.*)$/i
const PAGE = /^\[\[page (\d+)\]\]$/
const LEADER = /(\.{3,}|…{2,}|\s{3,})\s*\d+\s*$/

const wordCount = (text: string) => (text.match(/\S+/g) ?? []).length
const meetingsFor = (text: string) => Math.min(10, Math.max(1, Math.ceil(wordCount(text) / WORDS_PER_MEETING)))

interface Draft {
  key: string
  title: string
  lines: string[]
  pages: number[]
}

/**
 * Finds the lessons in a module's text. Headings are "Module 1", "Lesson 2: …", "Week 3", "Aralin 4"
 * and the like; a heading alone on its line takes the next line as its title. Table-of-contents lines
 * (with dot leaders) are skipped, and when a heading appears twice the longer part is kept. Text with
 * no headings is cut into parts. Page markers ("[[page 12]]", added when a PDF is read) give each
 * lesson its pages.
 */
export function splitIntoLessons(text: string): LessonUnit[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim())
  const drafts: Draft[] = []
  let current: Draft | null = null
  let page: number | null = null
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!line) continue
    const pm = PAGE.exec(line)
    if (pm) {
      page = Number(pm[1])
      continue
    }
    const hm = LEADER.test(line) ? null : HEADING.exec(line)
    if (hm) {
      let title = line.replace(/\s+/g, ' ')
      if (!hm[3]) {
        const next = lines.slice(i + 1).find((l) => l && !PAGE.test(l))
        if (next && next.length <= 80 && !HEADING.test(next)) {
          title = `${title.replace(/[:.\-–]\s*$/, '')}: ${next}`
          i = lines.indexOf(next, i + 1)
        }
      }
      current = { key: `${hm[1].toLowerCase()} ${hm[2].toLowerCase()}`, title: title.slice(0, 120), lines: [], pages: page != null ? [page] : [] }
      drafts.push(current)
      continue
    }
    if (current) {
      current.lines.push(line)
      if (page != null && !current.pages.includes(page)) current.pages.push(page)
    }
  }

  if (!drafts.length) {
    const all = (text.replace(/\[\[page \d+\]\]/g, ' ').match(/\S+/g) ?? []) as string[]
    const parts: LessonUnit[] = []
    for (let i = 0; i < all.length; i += WORDS_PER_MEETING) {
      const chunk = all.slice(i, i + WORDS_PER_MEETING).join(' ')
      parts.push({ id: newId('unit'), title: `Part ${parts.length + 1}`, text: chunk.slice(0, KEEP_TEXT), pages: '', meetings: 1 })
    }
    return parts
  }

  // The same heading twice (contents page, running headers): keep the part with the most text.
  const best = new Map<string, Draft>()
  for (const d of drafts) {
    const prev = best.get(d.key)
    if (!prev || wordCount(d.lines.join(' ')) > wordCount(prev.lines.join(' '))) best.set(d.key, d)
  }
  return drafts
    .filter((d) => best.get(d.key) === d)
    .map((d) => {
      const body = d.lines.join('\n')
      const pages = d.pages.length ? (d.pages.length === 1 ? String(d.pages[0]) : `${Math.min(...d.pages)}–${Math.max(...d.pages)}`) : ''
      return { id: newId('unit'), title: d.title, text: body.slice(0, KEEP_TEXT), pages, meetings: meetingsFor(`${d.title} ${body}`) }
    })
}

/** The class's meeting days from `start` to `end`, minus the days to skip. */
export function planDates(cls: ClassInfo, start: string, end: string, skip: string[]): string[] {
  const off = new Set(skip)
  return meetingDates(cls, start, end).filter((d) => !off.has(d))
}

export interface Schedule {
  entries: LessonPlanEntry[]
  /** Meetings left over after the last lesson. */
  spare: number
  /** Lesson meetings that didn't fit before the end date. */
  overflow: number
}

/** Gives each lesson its meetings, in order, on the dates given. */
export function scheduleLessons(units: LessonUnit[], dates: string[]): Schedule {
  const entries: LessonPlanEntry[] = []
  let overflow = 0
  let i = 0
  for (const u of units) {
    for (let part = 1; part <= u.meetings; part++) {
      if (i < dates.length) entries.push({ date: dates[i++], unitId: u.id, part, parts: u.meetings, done: false, notes: '' })
      else overflow++
    }
  }
  return { entries, spare: dates.length - i, overflow }
}

/** Stretches or shrinks the lessons' meetings in proportion so they fill `count` meetings (one each at least). */
export function fitToDates(units: LessonUnit[], count: number): LessonUnit[] {
  const total = units.reduce((n, u) => n + u.meetings, 0)
  if (!units.length || !total) return units
  const raw = units.map((u) => (u.meetings * count) / total)
  const out = raw.map((r) => Math.max(1, Math.floor(r)))
  let left = count - out.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => ({ i, rem: r - Math.floor(r) })).sort((a, b) => b.rem - a.rem)
  for (let k = 0; left > 0 && order.length; k = (k + 1) % order.length, left--) out[order[k].i]++
  return units.map((u, i) => ({ ...u, meetings: out[i] }))
}

export function withLessonPlan(ws: Workspace, plan: LessonPlan): Workspace {
  const found = ws.lessons.some((p) => p.id === plan.id)
  return { ...ws, lessons: found ? ws.lessons.map((p) => (p.id === plan.id ? plan : p)) : [...ws.lessons, plan] }
}

export function withoutLessonPlan(ws: Workspace, id: string): Workspace {
  return { ...ws, lessons: ws.lessons.filter((p) => p.id !== id) }
}

/** The lessons planned for a class on a date (from every plan of the class). */
export function lessonsOn(ws: Workspace, classId: string, date: string): Array<{ plan: LessonPlan; unit: LessonUnit; entry: LessonPlanEntry }> {
  const out: Array<{ plan: LessonPlan; unit: LessonUnit; entry: LessonPlanEntry }> = []
  for (const plan of ws.lessons) {
    if (plan.classId !== classId) continue
    for (const entry of plan.entries) {
      if (entry.date !== date) continue
      const unit = plan.units.find((u) => u.id === entry.unitId)
      if (unit) out.push({ plan, unit, entry })
    }
  }
  return out
}

/**
 * After a suspension or a lesson that ran long: keeps the meetings already taught (done) and puts the
 * rest, in the same order, on the dates given (the class's next meeting days). Meetings that don't fit
 * are left out of the returned list, so the caller can say how many.
 */
export function shiftRemaining(entries: LessonPlanEntry[], dates: string[]): LessonPlanEntry[] {
  const done = entries.filter((e) => e.done)
  const rest = entries.filter((e) => !e.done)
  return [...done, ...rest.slice(0, dates.length).map((e, i) => ({ ...e, date: dates[i] }))]
}
