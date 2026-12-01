import { addDaysISO, weekdayOf } from '../lib/dates'
import { attendanceId, type ClassInfo, type Period, type Workspace } from '../data/types'

/** Every date from `from` to `to` (both included) on which the class meets. */
export function meetingDates(cls: ClassInfo, from: string, to: string): string[] {
  const days = new Set(cls.schedule.map((m) => m.day))
  const out: string[] = []
  for (let d = from; d <= to; d = addDaysISO(d, 1)) if (days.has(weekdayOf(d))) out.push(d)
  return out
}

export interface AttendanceCounts {
  present: number
  late: number
  absent: number
}

/** How often a learner was present, late or absent in a class during a quarter (meetings taken only). */
export function attendanceSummary(ws: Workspace, classId: string, period: Period, learnerId: string): AttendanceCounts {
  const counts: AttendanceCounts = { present: 0, late: 0, absent: 0 }
  const cls = ws.classes.find((c) => c.id === classId)
  if (!cls) return counts
  for (const date of meetingDates(cls, period.start, period.end)) {
    const status = ws.attendance[attendanceId(classId, date)]?.records[learnerId]?.status
    if (status) counts[status]++
  }
  return counts
}
