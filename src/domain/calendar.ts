import { addDays, addDaysISO, minutesOf, nowMinutes, parseISODate, sundayOf, toISODate } from '../lib/dates'
import { attendanceId, type TaskInfo, type Workspace } from '../data/types'
import { meetingsOn, type DayMeeting } from './schedule'

// The Timeline's calendar (day, week and month views, like a wall calendar). Weeks run Sunday to
// Saturday, as on Google Calendar and most Philippine wall calendars.

export type CalendarView = 'day' | 'week' | 'month'

/** The seven days, Sunday to Saturday, of the week a date falls in. */
export function weekDays(iso: string): string[] {
  const sunday = sundayOf(parseISODate(iso))
  return Array.from({ length: 7 }, (_, i) => toISODate(addDays(sunday, i)))
}

/** Six weeks from the Sunday on or before the 1st of the month: a month view's 42 boxes. */
export function monthGrid(iso: string): string[] {
  const d = parseISODate(iso)
  const start = sundayOf(new Date(d.getFullYear(), d.getMonth(), 1))
  return Array.from({ length: 42 }, (_, i) => toISODate(addDays(start, i)))
}

/** The next or previous day, week or month. A month move keeps the day, or the month's last day. */
export function shiftDate(iso: string, view: CalendarView, dir: 1 | -1): string {
  if (view === 'day') return addDaysISO(iso, dir)
  if (view === 'week') return addDaysISO(iso, 7 * dir)
  const d = parseISODate(iso)
  const lastDay = new Date(d.getFullYear(), d.getMonth() + dir + 1, 0).getDate()
  return toISODate(new Date(d.getFullYear(), d.getMonth() + dir, Math.min(d.getDate(), lastDay)))
}

/** Attendance for a meeting: taken, not taken although it has started (or passed), or still to come. */
export type AttendanceState = 'taken' | 'missing' | 'upcoming'

export interface DayItem extends DayMeeting {
  attendance: AttendanceState
}

/** The class meetings on a date (none outside the school year), with their attendance. */
export function dayItems(ws: Workspace, iso: string, now: Date): DayItem[] {
  if (iso < ws.schoolYear.start || iso > ws.schoolYear.end) return []
  const today = toISODate(now)
  return meetingsOn(ws, iso, now).map((m) => {
    const taken = !!ws.attendance[attendanceId(m.cls.id, iso)]
    const started = iso < today || (iso === today && minutesOf(m.meeting.start) <= nowMinutes(now))
    return { ...m, attendance: taken ? 'taken' : started ? 'missing' : 'upcoming' }
  })
}

/** The tasks given on a date. */
export function tasksOn(ws: Workspace, iso: string): TaskInfo[] {
  return ws.tasks.filter((x) => x.date === iso).sort((a, b) => a.classId.localeCompare(b.classId) || a.name.localeCompare(b.name))
}

/** The hours a week grid needs: from the earliest start to the latest end of the timetable. */
export function hourRange(ws: Workspace): [number, number] {
  const meetings = ws.classes.flatMap((c) => c.schedule)
  if (!meetings.length) return [7, 17]
  const start = Math.min(...meetings.map((m) => minutesOf(m.start)))
  const end = Math.max(...meetings.map((m) => minutesOf(m.end)))
  return [Math.floor(start / 60), Math.ceil(end / 60)]
}
