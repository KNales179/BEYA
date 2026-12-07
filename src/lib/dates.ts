import { language } from './i18n'
// Local calendar dates as 'YYYY-MM-DD' strings and times as 'HH:MM'. Everything works in the device's
// own time zone, the way a teacher reads a timetable.

const pad = (n: number) => String(n).padStart(2, '0')

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() + n)
  return x
}

export function addDaysISO(iso: string, n: number): string {
  return toISODate(addDays(parseISODate(iso), n))
}

/** The Monday of the week a date falls in (weeks run Monday to Sunday). */
export function mondayOf(d: Date): Date {
  const weekday = d.getDay() === 0 ? 7 : d.getDay()
  return addDays(d, 1 - weekday)
}

/** The Sunday a calendar week starts on (the Timeline shows weeks Sunday to Saturday). */
export function sundayOf(d: Date): Date {
  return addDays(d, -d.getDay())
}

/** 0 = Sunday … 6 = Saturday, as Date.getDay(). */
export function weekdayOf(iso: string): number {
  return parseISODate(iso).getDay()
}

/** Minutes after midnight, for comparing times. */
export function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export function nowMinutes(now: Date): number {
  return now.getHours() * 60 + now.getMinutes()
}

/** Dates follow the language the teacher chose (English or Filipino), always in Philippine style. */
export const LOCALE = language === 'fil' ? 'fil-PH' : 'en-PH'

/** "Wednesday, 2 December" */
export function formatLongDate(iso: string): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }).format(parseISODate(iso))
}

/** "2 Dec" */
export function formatShortDate(iso: string): string {
  return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' }).format(parseISODate(iso))
}

/** "Wed 2 Dec" */
export function formatDayDate(iso: string): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' }).format(parseISODate(iso))
}

/** "14 March 2011" */
export function formatFullDate(iso: string): string {
  return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }).format(parseISODate(iso))
}

/** "Monday" for 1 … "Friday" for 5 (0 and 6 are the weekend). */
export function weekdayName(day: number, style: 'long' | 'short' = 'long'): string {
  // 2023-01-01 was a Sunday, so day n is 1 January plus n days.
  return new Intl.DateTimeFormat(LOCALE, { weekday: style }).format(new Date(2023, 0, 1 + day))
}

/** "7:30 AM" */
export function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  return new Intl.DateTimeFormat(LOCALE, { hour: 'numeric', minute: '2-digit' }).format(new Date(2023, 0, 1, h, m))
}

/** "December 2026" */
export function formatMonthYear(iso: string): string {
  return new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' }).format(parseISODate(iso))
}

/** "Nov 30 – Dec 6, 2026", for a run of days. */
export function formatRange(from: string, to: string): string {
  return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' }).formatRange(parseISODate(from), parseISODate(to))
}
