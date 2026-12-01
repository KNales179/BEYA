import { useState } from 'react'
import { labelStep, shownLabels } from './axis'
import { NoData } from './ChartCard'
import { TIP_SHIFT, tipAnchor } from './tip'

export interface Column {
  key: string
  /** The x-axis label. */
  label: string
  /** The full name in the tooltip (defaults to the label). */
  title?: string
  value: number | null
  detail?: string
}

interface ColumnChartProps {
  data: Column[]
  /** The value at the top of the scale. */
  max?: number
  format: (v: number) => string
  /** The chart's accessible name. */
  label: string
}

const TICKS = [0, 25, 50, 75, 100]

/**
 * One series of columns on a 0–100 scale: thin columns (24 px at most) with rounded tops on a single
 * baseline, hairline grid, the latest value printed on its cap, and a tooltip on hover or focus.
 */
export function ColumnChart({ data, max = 100, format, label }: ColumnChartProps) {
  const [hover, setHover] = useState<number | null>(null)
  if (!data.some((d) => d.value != null)) return <NoData />
  let last = -1
  data.forEach((d, i) => {
    if (d.value != null) last = i
  })
  const step = labelStep(data.length, 8)
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`
  const shown = hover != null ? data[hover] : null

  return (
    <figure className="m-0" aria-label={label}>
      <div className="flex h-44">
        <div className="relative w-8 flex-none" aria-hidden="true">
          {TICKS.map((tk) => (
            <span key={tk} className="tnum absolute right-1.5 translate-y-1/2 text-[0.66rem] text-muted" style={{ bottom: pct((tk / 100) * max) }}>
              {Math.round((tk / 100) * max)}
            </span>
          ))}
        </div>
        <div className="relative flex-1 border-b border-[var(--chart-axis)]">
          {TICKS.slice(1).map((tk) => (
            <span key={tk} aria-hidden="true" className="absolute inset-x-0 border-t border-[var(--chart-grid)]" style={{ bottom: pct((tk / 100) * max) }} />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px] px-0.5">
            {data.map((d, i) => (
              <button
                key={d.key}
                type="button"
                className="group relative flex h-full min-w-0 flex-1 items-end justify-center outline-offset-0"
                aria-label={`${d.title ?? d.label}: ${d.value == null ? '–' : format(d.value)}${d.detail ? `, ${d.detail}` : ''}`}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover((h) => (h === i ? null : h))}
                onFocus={() => setHover(i)}
                onBlur={() => setHover((h) => (h === i ? null : h))}
              >
                {d.value != null && (
                  <span className={`w-full max-w-6 rounded-t-[4px] bg-[var(--chart-1)] transition-[filter] ${hover === i ? 'brightness-110' : ''}`} style={{ height: pct(d.value) }} />
                )}
                {i === last && d.value != null && (
                  <span className="tnum pointer-events-none absolute text-[0.68rem] font-bold whitespace-nowrap" style={{ bottom: `calc(${pct(d.value)} + 3px)` }}>
                    {format(d.value)}
                  </span>
                )}
              </button>
            ))}
          </div>
          {shown && hover != null && (
            <div
              role="status"
              className={`pointer-events-none absolute -top-2 z-10 w-max max-w-[14rem] ${TIP_SHIFT[tipAnchor(hover, data.length)]} -translate-y-full rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lg`}
              style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}
            >
              <b className="tnum block text-sm">{shown.value == null ? '–' : format(shown.value)}</b>
              <span className="block text-muted">{shown.title ?? shown.label}</span>
              {shown.detail && <span className="block text-muted">{shown.detail}</span>}
            </div>
          )}
        </div>
      </div>
      <div className="relative ml-8 h-5" aria-hidden="true">
        {shownLabels(data.length, 8).map((i) => (
          <span
            key={data[i].key}
            className="absolute top-1 -translate-x-1/2 truncate text-center text-[0.66rem] text-muted"
            style={{
              left: `${((i + 0.5) / data.length) * 100}%`,
              maxWidth: `${(step / data.length) * 100}%`,
            }}
          >
            {data[i].label}
          </span>
        ))}
      </div>
    </figure>
  )
}
