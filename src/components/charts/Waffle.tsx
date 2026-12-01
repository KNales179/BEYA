import { useState, type PointerEvent } from 'react'
import { NoData } from './ChartCard'
import { TIP_SHIFT, tipAnchor } from './tip'

export interface WaffleGroup {
  id: string
  name: string
  color: string
}

export interface WaffleItem {
  key: string
  /** The group's id. Items come in the order they should be drawn (best band first). */
  group: string
  /** The square's tooltip, e.g. "Cruz, Ana B. · 92". */
  tip: string
}

/**
 * A unit chart: one square per learner, grouped in order, so how a class splits reads at a glance and
 * every square can still be pointed at. The list under it gives each group's count and share.
 */
export function Waffle({ groups, items, label }: { groups: WaffleGroup[]; items: WaffleItem[]; label: string }) {
  const [hover, setHover] = useState<{ i: number; left: number; top: number } | null>(null)
  if (!items.length) return <NoData />
  const cols = items.length <= 50 ? 10 : items.length <= 160 ? 16 : 20
  const color = new Map(groups.map((g) => [g.id, g.color]))
  const counts = groups.map((g) => ({ ...g, count: items.filter((x) => x.group === g.id).length }))
  const shown = hover ? items[hover.i] : null
  const show = (i: number) => (e: PointerEvent<HTMLSpanElement>) => {
    const el = e.currentTarget
    setHover({ i, left: el.offsetLeft + el.offsetWidth / 2, top: el.offsetTop })
  }

  return (
    <figure className="m-0 flex flex-col gap-4">
      <div className="relative">
        <div
          role="img"
          aria-label={`${label}: ${counts.map((c) => `${c.count} ${c.name}`).join(', ')}`}
          className="grid w-fit max-w-full gap-[3px]"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1.75rem))` }}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        >
          {items.map((item, i) => (
            <span
              key={item.key}
              aria-hidden="true"
              className={`aspect-square rounded-[4px] transition-transform duration-100 ${hover?.i === i ? 'scale-[1.18]' : ''}`}
              style={{ background: color.get(item.group) }}
              onPointerEnter={show(i)}
              onPointerDown={show(i)}
            />
          ))}
        </div>
        {shown && hover && (
          <div
            role="status"
            className={`pointer-events-none absolute z-10 w-max max-w-[15rem] ${TIP_SHIFT[tipAnchor(hover.i % cols, cols)]} -translate-y-[calc(100%_+_0.4rem)] rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lg`}
            style={{ left: hover.left, top: hover.top }}
          >
            <b className="block">{shown.tip}</b>
            <span className="text-muted">{groups.find((g) => g.id === shown.group)?.name}</span>
          </div>
        )}
      </div>
      <ul className="flex flex-col gap-1.5 text-sm">
        {counts.map((c) => (
          <li key={c.id} className="flex items-center gap-2.5">
            <span aria-hidden="true" className="h-3 w-3 flex-none rounded-[3px]" style={{ background: c.color }} />
            <span className="min-w-0 flex-1 truncate">{c.name}</span>
            <span className="tnum font-bold">
              {c.count} · {Math.round((c.count / items.length) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </figure>
  )
}
