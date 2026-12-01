import type { ReactNode } from 'react'
import { NoData } from './ChartCard'

export interface BarRow {
  key: string
  label: ReactNode
  value: number | null
  /** The printed figure, e.g. "86.5" or "12 learners". */
  figure: string
  note?: string
  /** Status rows (below passing) take the status colour; their label already says so. */
  tone?: 'bad'
  /** A second, quieter bar under the first (the class, beside a learner). */
  compare?: { value: number | null; figure: string }
}

/**
 * Named rows, each with a bar and its figure printed beside it (the data-viz "meter list"): bars on
 * one baseline compare more exactly than slices of a pie, and the printed figures mean nothing is
 * read from colour or length alone.
 */
export function BarList({ rows, max }: { rows: BarRow[]; max: number }) {
  if (!rows.length) return <NoData />
  const w = (v: number | null) => `${v == null ? 0 : Math.max(0, Math.min(100, (v / max) * 100))}%`
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
          <span className="min-w-0 truncate text-sm font-semibold">{r.label}</span>
          <span className="tnum text-right text-sm font-bold">{r.figure}</span>
          <span className="col-span-2 flex flex-col gap-1">
            <span className="h-2.5 overflow-hidden rounded-full bg-surface-2">
              <span className={`block h-full rounded-full ${r.tone === 'bad' ? 'bg-bad' : 'bg-[var(--chart-1)]'}`} style={{ width: w(r.value) }} />
            </span>
            {r.compare && (
              <span className="flex items-center gap-2">
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                  <span className="block h-full rounded-full bg-[var(--chart-2)]" style={{ width: w(r.compare.value) }} />
                </span>
                <span className="tnum w-12 text-right text-xs text-muted">{r.compare.figure}</span>
              </span>
            )}
          </span>
          {r.note && <span className="col-span-2 text-xs text-muted">{r.note}</span>}
        </li>
      ))}
    </ul>
  )
}
