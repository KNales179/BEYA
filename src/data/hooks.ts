import { useMemo } from 'react'
import { attentionItems, type AttentionItem } from '../domain/attention'
import { currentPeriod } from '../domain/periods'
import { formatTime, minutesOf, toISODate, weekdayName } from '../lib/dates'
import { useNow } from '../lib/useNow'
import { useWorkspace } from './AppData'
import type { ClassInfo, Period, Section, Workspace } from './types'

/** Ma'am Bea, as the app addresses the teacher. */
export function teacherName(ws: Workspace): string {
  return `${ws.teacher.honorific} ${ws.teacher.firstName}`
}

export function initials(ws: Workspace): string {
  return `${ws.teacher.firstName[0] ?? ''}${ws.teacher.lastName[0] ?? ''}`
}

export function sectionOf(ws: Workspace, cls: ClassInfo): Section {
  return ws.sections.find((s) => s.id === cls.sectionId)!
}

/** "Grade 10 – Kamagong" */
export function sectionLabel(section: Section): string {
  return `Grade ${section.gradeLevel} – ${section.name}`
}

/** "Mon–Fri · 7:30 AM–8:30 AM · Room 204", one line per distinct time and room. */
export function scheduleLabel(cls: ClassInfo): string {
  const groups = new Map<string, number[]>()
  for (const m of cls.schedule) {
    const key = `${m.start}|${m.end}|${m.room}`
    groups.set(key, [...(groups.get(key) ?? []), m.day])
  }
  return [...groups.entries()]
    .map(([key, days]) => {
      const [start, end, room] = key.split('|')
      const sorted = [...days].sort((a, b) => a - b)
      const run = sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1)
      const dayText =
        run && sorted.length >= 3
          ? `${weekdayName(sorted[0], 'short')}–${weekdayName(sorted[sorted.length - 1], 'short')}`
          : sorted.map((d) => weekdayName(d, 'short')).join(', ')
      return `${dayText} · ${formatTime(start)}–${formatTime(end)} · ${room}`
    })
    .join('; ')
}

/** Classes in the order of the teacher's day: by their earliest start time. */
export function sortedClasses(ws: Workspace): ClassInfo[] {
  const first = (c: ClassInfo) => Math.min(...c.schedule.map((m) => minutesOf(m.start)))
  return [...ws.classes].sort((a, b) => first(a) - first(b) || a.id.localeCompare(b.id))
}

/** The quarter today falls in. */
export function useCurrentPeriod(): Period {
  const { ws } = useWorkspace()
  const now = useNow()
  return currentPeriod(ws.schoolYear, toISODate(now))
}

/** Everything that needs the teacher now (see attentionItems). */
export function useAttention(): AttentionItem[] {
  const { ws } = useWorkspace()
  const minuteKey = Math.floor(useNow().getTime() / 60_000)
  return useMemo(() => attentionItems(ws, new Date(minuteKey * 60_000)), [ws, minuteKey])
}
