import { addDaysISO, minutesOf, nowMinutes, toISODate, weekdayOf } from '../lib/dates'
import type { ClassInfo, Meeting, Section, Workspace } from '../data/types'

export type MeetingStatus = 'done' | 'now' | 'next' | 'later'

export interface DayMeeting {
  cls: ClassInfo
  section: Section
  meeting: Meeting
  status: MeetingStatus
}

/** The classes that meet on a date, in order, each marked done, now, next or later relative to `now`. */
export function meetingsOn(ws: Workspace, date: string, now: Date): DayMeeting[] {
  const weekday = weekdayOf(date)
  const today = toISODate(now)
  const minute = nowMinutes(now)
  const list = ws.classes
    .flatMap((cls) =>
      cls.schedule
        .filter((m) => m.day === weekday)
        .map((meeting) => ({ cls, meeting, section: ws.sections.find((s) => s.id === cls.sectionId)! })),
    )
    .sort((a, b) => minutesOf(a.meeting.start) - minutesOf(b.meeting.start))

  let nextGiven = false
  return list.map((m): DayMeeting => {
    let status: MeetingStatus
    if (date < today) status = 'done'
    else if (date > today) status = 'later'
    else if (minutesOf(m.meeting.end) <= minute) status = 'done'
    else if (minutesOf(m.meeting.start) <= minute) status = 'now'
    else status = 'later'
    if (status === 'later' && !nextGiven && date === today) {
      status = 'next'
      nextGiven = true
    }
    return { ...m, status }
  })
}

/** The class happening now, or else the next one, looking up to two weeks ahead. */
export function nextMeeting(ws: Workspace, now: Date): { date: string; item: DayMeeting } | null {
  const today = toISODate(now)
  const current = meetingsOn(ws, today, now).find((m) => m.status === 'now' || m.status === 'next')
  if (current) return { date: today, item: current }
  for (let i = 1; i <= 14; i++) {
    const date = addDaysISO(today, i)
    const first = meetingsOn(ws, date, now)[0]
    if (first) return { date, item: first }
  }
  return null
}
