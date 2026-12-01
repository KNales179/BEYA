import { parseISODate } from '../lib/dates'
import type { Period, SchoolYear } from '../data/types'

/** The quarter a date falls in. Before the school year it is Quarter 1; after it, Quarter 4; during a
 *  break, the quarter that last started. */
export function currentPeriod(sy: SchoolYear, date: string): Period {
  const periods = [...sy.periods].sort((a, b) => a.index - b.index)
  let found = periods[0]
  for (const p of periods) if (p.start <= date) found = p
  return found
}

/** Week 1 is the week the quarter starts in. */
export function weekOfPeriod(period: Period, date: string): number {
  const days = Math.round((parseISODate(date).getTime() - parseISODate(period.start).getTime()) / 86_400_000)
  return Math.max(1, Math.floor(days / 7) + 1)
}
