import { minutesOf, nowMinutes, toISODate, weekdayOf } from '../lib/dates'
import { attendanceId, type Workspace } from '../data/types'
import { meetingDates } from './attendance'
import { classGrades, classTasks, gradeOf, isFailing } from './grades'
import { currentPeriod } from './periods'

export type AttentionItem =
  | { kind: 'missing'; classId: string; taskId: string; count: number }
  | { kind: 'below'; classId: string; learnerIds: string[] }
  | { kind: 'attendance'; classId: string; date: string; start: string }

/**
 * What needs the teacher this quarter, built only from recorded data: scores still missing (newest
 * task first), learners below 75 so far, and class meetings that have started without attendance
 * (most recent first).
 */
export function attentionItems(ws: Workspace, now: Date): AttentionItem[] {
  const today = toISODate(now)
  const minute = nowMinutes(now)
  const period = currentPeriod(ws.schoolYear, today)
  const missing: AttentionItem[] = []
  const below: AttentionItem[] = []
  const attendance: Array<AttentionItem & { kind: 'attendance' }> = []

  for (const cls of ws.classes) {
    const rows = classGrades(ws, cls.id, period.index)
    for (const task of [...classTasks(ws, cls.id, period.index)].reverse()) {
      const count = rows.filter((r) => r.result.missing.includes(task.id)).length
      if (count) missing.push({ kind: 'missing', classId: cls.id, taskId: task.id, count })
    }
    const low = rows.filter((r) => isFailing(gradeOf(r.result, cls.setup), cls.setup))
    if (low.length) below.push({ kind: 'below', classId: cls.id, learnerIds: low.map((r) => r.learner.id) })

    const upTo = today < period.end ? today : period.end
    const from = cls.createdAt && cls.createdAt > period.start ? cls.createdAt : period.start
    for (const date of meetingDates(cls, from, upTo)) {
      if (ws.attendance[attendanceId(cls.id, date)]) continue
      for (const m of cls.schedule) {
        if (m.day !== weekdayOf(date)) continue
        if (date === today && minutesOf(m.start) > minute) continue
        attendance.push({ kind: 'attendance', classId: cls.id, date, start: m.start })
      }
    }
  }

  attendance.sort((a, b) => b.date.localeCompare(a.date) || minutesOf(b.start) - minutesOf(a.start))
  return [...missing, ...below, ...attendance]
}
