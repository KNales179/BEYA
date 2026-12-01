import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Domain } from '../../domain/analytics'
import { NoData } from './ChartCard'
import { anchorAt, TIP_SHIFT } from './tip'

export interface ScatterDot {
  key: string
  name: string
  x: number
  y: number
  /** Below passing: the dot takes the status colour, and its tooltip says so in words. */
  bad: boolean
}

interface Axis {
  name: string
  domain: Domain
  format: (v: number) => string
}

interface ScatterProps {
  dots: ScatterDot[]
  x: Axis
  y: Axis
  /** A labelled line across the plot, such as the passing mark. */
  line?: { value: number; label: string }
  badLabel: string
  label: string
}

/** Within this many pixels of the pointer, the nearest dot is the one pointed at (dots are only 10 px). */
const REACH = 24

/**
 * One dot per learner on two measures. Pointing anywhere picks the nearest dot within reach, and the
 * arrow keys step through the dots from left to right, so no dot has to be hit dead centre.
 */
export function Scatter({ dots, x, y, line, badLabel, label }: ScatterProps) {
  const [at, setAt] = useState<number | null>(null)
  const plotRef = useRef<HTMLDivElement>(null)
  if (!dots.length) return <NoData />

  const sx = (v: number) => (Math.max(x.domain.min, Math.min(x.domain.max, v)) - x.domain.min) / (x.domain.max - x.domain.min)
  const sy = (v: number) => (Math.max(y.domain.min, Math.min(y.domain.max, v)) - y.domain.min) / (y.domain.max - y.domain.min)
  const order = dots.map((_, i) => i).sort((i, j) => dots[i].x - dots[j].x || dots[i].y - dots[j].y)

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = plotRef.current!.getBoundingClientRect()
    let best: number | null = null
    let bestDist = REACH * REACH
    dots.forEach((d, i) => {
      const dx = sx(d.x) * r.width - (e.clientX - r.left)
      const dy = (1 - sy(d.y)) * r.height - (e.clientY - r.top)
      if (dx * dx + dy * dy < bestDist) {
        bestDist = dx * dx + dy * dy
        best = i
      }
    })
    setAt(best)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const pos = at == null ? -1 : order.indexOf(at)
    if (e.key === 'ArrowRight') setAt(order[Math.min(order.length - 1, pos + 1)])
    else if (e.key === 'ArrowLeft') setAt(order[Math.max(0, pos < 0 ? order.length - 1 : pos - 1)])
    else return
    e.preventDefault()
  }
  const shown = at != null ? dots[at] : null

  return (
    <figure className="m-0 pt-2" aria-label={label}>
      <p aria-hidden="true" className="mb-1 text-[0.66rem] font-semibold text-muted">
        {y.name}
      </p>
      <div className="flex h-56">
        <div className="relative w-8 flex-none" aria-hidden="true">
          {y.domain.ticks.map((tk) => (
            <span key={tk} className="tnum absolute right-1.5 translate-y-1/2 text-[0.66rem] text-muted" style={{ bottom: `${sy(tk) * 100}%` }}>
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
          onPointerDown={pick}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}
          onKeyDown={onKey}
          onBlur={() => setAt(null)}
          className="relative flex-1 touch-none border-b border-[var(--chart-axis)]"
        >
          {y.domain.ticks.slice(1).map((tk) => (
            <span key={`y${tk}`} aria-hidden="true" className="absolute inset-x-0 border-t border-[var(--chart-grid)]" style={{ bottom: `${sy(tk) * 100}%` }} />
          ))}
          {x.domain.ticks.slice(1).map((tk) => (
            <span key={`x${tk}`} aria-hidden="true" className="absolute inset-y-0 border-l border-[var(--chart-grid)]" style={{ left: `${sx(tk) * 100}%` }} />
          ))}
          {line && line.value > y.domain.min && line.value < y.domain.max && (
            <>
              <span aria-hidden="true" className="absolute inset-x-0 border-t border-[var(--bad)] opacity-60" style={{ bottom: `${sy(line.value) * 100}%` }} />
              <span aria-hidden="true" className="absolute left-1 translate-y-[calc(100%_+_2px)] text-[0.62rem] font-semibold text-bad" style={{ bottom: `${sy(line.value) * 100}%` }}>
                {line.label}
              </span>
            </>
          )}
          {dots.map((d, i) => (
            <span
              key={d.key}
              aria-hidden="true"
              className={`pointer-events-none absolute -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-surface ${at === i ? 'z-[1] h-3.5 w-3.5' : 'h-2.5 w-2.5'}`}
              style={{ left: `${sx(d.x) * 100}%`, bottom: `${sy(d.y) * 100}%`, background: d.bad ? 'var(--bad)' : 'var(--chart-1)' }}
            />
          ))}
          {shown && at != null && (
            <div
              role="status"
              className={`pointer-events-none absolute z-10 w-max max-w-[15rem] ${TIP_SHIFT[anchorAt(sx(shown.x))]} -translate-y-[calc(100%_+_0.6rem)] rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lg`}
              style={{ left: `${sx(shown.x) * 100}%`, top: `${(1 - sy(shown.y)) * 100}%` }}
            >
              <b className="block">{shown.name}</b>
              <span className="block">
                {y.name} {y.format(shown.y)} · {x.name} {x.format(shown.x)}
              </span>
              {shown.bad && <span className="font-semibold text-bad">{badLabel}</span>}
            </div>
          )}
        </div>
      </div>
      <div className="relative ml-8 h-4" aria-hidden="true">
        {x.domain.ticks.map((tk) => (
          <span key={tk} className="tnum absolute -translate-x-1/2 pt-1 text-[0.66rem] text-muted" style={{ left: `${sx(tk) * 100}%` }}>
            {Math.round(tk)}
          </span>
        ))}
      </div>
      <p aria-hidden="true" className="mt-1 text-center text-[0.66rem] font-semibold text-muted">
        {x.name}
      </p>
    </figure>
  )
}
