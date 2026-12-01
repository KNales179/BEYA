export type TipAnchor = 'start' | 'center' | 'end'

/**
 * Where a chart's tooltip sits against its point (index `i` of `n`, evenly spaced): centred in the
 * middle third, but opening towards the middle near either edge, so it never runs off a phone screen.
 */
export function tipAnchor(i: number, n: number): TipAnchor {
  return anchorAt((i + 0.5) / n)
}

/** The same rule for a point at `x` across the chart, from 0 (left edge) to 1 (right edge). */
export function anchorAt(x: number): TipAnchor {
  return x < 1 / 3 ? 'start' : x > 2 / 3 ? 'end' : 'center'
}

/** The tooltip's horizontal shift for each anchor (it keeps a 1rem overlap so it still points at the mark). */
export const TIP_SHIFT: Record<TipAnchor, string> = {
  start: '-translate-x-4',
  center: '-translate-x-1/2',
  end: '-translate-x-[calc(100%_-_1rem)]',
}
