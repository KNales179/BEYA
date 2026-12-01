import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Domain } from '../../domain/analytics'
import { labelStep, shownLabels } from './axis'
import { NoData } from './ChartCard'
import { TIP_SHIFT, tipAnchor } from './tip'

export interface LinePoint {
  key: string
  label: string
  /** The emphasised series (this learner, this class). */
  a: number | null
  /** The context series in quiet grey (the class, all classes); only drawn when the chart names it. */
  b?: number | null
  /** An extra tooltip line about the emphasised series, e.g. "30 present · 1 late · 1 absent". */
  detail?: string
}

interface LineChartProps {
  data: LinePoint[]
  names: { a: string; b?: string }
  format: (v: number) => string
  label: string
  /** The y-axis; 0–100 unless given (attendance zooms in, see `niceDomain`). */
  domain?: Domain
  /** A wash under a single series, which makes it an area chart. Only on an axis that starts at 0. */
  area?: boolean
  /**
   * Join the points across empty slots. For scores by day an empty day only means no task was given,
   * so the line runs on; attendance keeps its gaps (no class met).
   */
  connect?: boolean
}

const W = 1000
const H = 240
const PERCENT: Domain = { min: 0, max: 100, ticks: [0, 25, 50, 75, 100] }
/** Past this many points the dots would crowd, so only the last one keeps its dot. */
const DOTS_UP_TO = 12
const LABEL_SHIFT = {
  start: '-translate-x-1',
  center: '-translate-x-1/2',
  end: '-translate-x-[calc(100%_-_0.25rem)]',
} as const

/** Runs of neighbouring points that have a value: a gap in the data is a gap in the line (unless joined). */
function runs(values: Array<number | null | undefined>, connect: boolean): Array<Array<[number, number]>> {
  const out: Array<Array<[number, number]>> = []
  let run: Array<[number, number]> | null = null
  for (let i = 0; i < values.length; i++) {
    const v = values[i]
    if (v == null) {
      if (!connect) run = null
      continue
    }
    if (!run) out.push((run = []))
    run.push([i, v])
  }
  return out
}

/**
 * One emphasised series, optionally beside a grey context series (or over a soft wash, as an area chart).
 * A crosshair snaps to the nearest point and one tooltip lists both; arrow keys move it too.
 */
export function LineChart({ data, names, format, label, domain = PERCENT, area = false, connect = false }: LineChartProps) {
  const [at, setAt] = useState<number | null>(null)
  const plotRef = useRef<HTMLDivElement>(null)
  if (!data.some((d) => d.a != null || (names.b && d.b != null))) return <NoData />

  const n = data.length
  const span = domain.max - domain.min
  const share = (v: number) => (Math.max(domain.min, Math.min(domain.max, v)) - domain.min) / span
  const x = (i: number) => ((i + 0.5) / n) * W
  const y = (v: number) => H - share(v) * H
  const xPct = (i: number) => `${((i + 0.5) / n) * 100}%`
  const yPct = (v: number) => `${share(v) * 100}%`
  const step = labelStep(n, 7)

  const aRuns = runs(
    data.map((d) => d.a),
    connect,
  )
  const bRuns = names.b
    ? runs(
        data.map((d) => d.b),
        connect,
      )
    : []
  const linePath = (rs: Array<Array<[number, number]>>) => rs.map((r) => r.map(([i, v], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')).join('')
  // A point with no neighbour draws no line, so it always keeps its dot.
  const lonely = (rs: Array<Array<[number, number]>>) => new Set(rs.filter((r) => r.length === 1).map((r) => r[0][0]))
  const lonelyA = lonely(aRuns)
  const lonelyB = lonely(bRuns)
  const aCount = data.filter((d) => d.a != null).length
  const areaPath = aRuns
    .filter((r) => r.length > 1)
    .map((r) => `M${x(r[0][0]).toFixed(1)} ${H}${r.map(([i, v]) => `L${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')}L${x(r[r.length - 1][0]).toFixed(1)} ${H}Z`)
    .join('')

  let last = -1
  data.forEach((d, i) => {
    if (d.a != null) last = i
  })
  const lastValue = last >= 0 ? (data[last].a as number) : null

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = plotRef.current!.getBoundingClientRect()
    setAt(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n))))
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') setAt((i) => Math.min(n - 1, (i ?? -1) + 1))
    else if (e.key === 'ArrowLeft') setAt((i) => Math.max(0, (i ?? n) - 1))
    else return
    e.preventDefault()
  }
  const point = at != null ? data[at] : null
  const series: Array<'a' | 'b'> = names.b ? ['a', 'b'] : ['a']
  const dot = (v: number, i: number, color: string, key: string) => (
    <span
      key={key}
      aria-hidden="true"
      className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-surface"
      style={{ left: xPct(i), bottom: yPct(v), background: color }}
    />
  )

  return (
    <figure className="m-0 pt-3" aria-label={label}>
      <div className="flex h-52">
        <div className="relative w-8 flex-none" aria-hidden="true">
          {domain.ticks.map((tk) => (
            <span key={tk} className="tnum absolute right-1.5 translate-y-1/2 text-[0.66rem] text-muted" style={{ bottom: yPct(tk) }}>
              {Math.round(tk)}
            </span>
          ))}
        </div>
        <div
          ref={plotRef}
          role="img"
          tabIndex={0}
          aria-label={label}
          onPointerMove={pick}
          onPointerLeave={() => setAt(null)}
          onKeyDown={onKey}
          onBlur={() => setAt(null)}
          className="relative flex-1 touch-none border-b border-[var(--chart-axis)]"
        >
          {domain.ticks.slice(1).map((tk) => (
            <span key={tk} aria-hidden="true" className="absolute inset-x-0 border-t border-[var(--chart-grid)]" style={{ bottom: yPct(tk) }} />
          ))}
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
            {area && areaPath && <path d={areaPath} fill="var(--chart-1)" fillOpacity={0.1} stroke="none" />}
            {names.b && <path d={linePath(bRuns)} fill="none" stroke="var(--chart-2)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
            <path d={linePath(aRuns)} fill="none" stroke="var(--chart-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {data.map((d, i) => (d.b != null && lonelyB.has(i) ? dot(d.b, i, 'var(--chart-2)', `${d.key}-b`) : null))}
          {data.map((d, i) => (d.a != null && (aCount <= DOTS_UP_TO || i === last || lonelyA.has(i)) ? dot(d.a, i, 'var(--chart-1)', d.key) : null))}
          {lastValue != null && at == null && (
            <span
              aria-hidden="true"
              className={`tnum pointer-events-none absolute text-[0.68rem] font-bold whitespace-nowrap ${LABEL_SHIFT[tipAnchor(last, n)]} ${share(lastValue) > 0.8 ? 'translate-y-[calc(100%_+_0.4rem)]' : '-translate-y-2'}`}
              style={{ left: xPct(last), bottom: yPct(lastValue) }}
            >
              {format(lastValue)}
            </span>
          )}
          {point && at != null && (
            <>
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-[var(--chart-axis)]" style={{ left: xPct(at) }} />
              {names.b && point.b != null && dot(point.b, at, 'var(--chart-2)', 'hover-b')}
              {point.a != null && dot(point.a, at, 'var(--chart-1)', 'hover-a')}
              <div
                role="status"
                className={`pointer-events-none absolute top-0 z-10 w-max max-w-[15rem] ${TIP_SHIFT[tipAnchor(at, n)]} -translate-y-[105%] rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lg`}
                style={{ left: xPct(at) }}
              >
                <span className="mb-1 block font-semibold">{point.label}</span>
                {series.map((k) => (
                  <span key={k} className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-0.5 w-3 rounded-full"
                      style={{
                        background: k === 'a' ? 'var(--chart-1)' : 'var(--chart-2)',
                      }}
                    />
                    <b className="tnum">{point[k] == null ? '–' : format(point[k] as number)}</b>
                    <span className="text-muted">{k === 'a' ? names.a : names.b}</span>
                  </span>
                ))}
                {point.detail && <span className="mt-1 block text-muted">{point.detail}</span>}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="relative ml-8 h-5" aria-hidden="true">
        {shownLabels(n, 7).map((i) => (
          <span key={data[i].key} className="absolute top-1 -translate-x-1/2 truncate text-center text-[0.66rem] text-muted" style={{ left: xPct(i), maxWidth: `${(step / n) * 100}%` }}>
            {data[i].label}
          </span>
        ))}
      </div>
    </figure>
  )
}
