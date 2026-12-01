// The Teacher's Stamp, as drawn on the round 2 brand board: a 20-point scalloped seal, a disc, an inner
// ring and a bold B, in a 120 × 120 box. One file, shared by the still stamp, the animated one and the
// splash, so they can never drift apart.

/** A star seal: points alternate between the outer radius R and the inner radius r. */
export function sealPath(cx: number, cy: number, R: number, r: number, n: number): string {
  let d = ''
  for (let i = 0; i < n * 2; i++) {
    const a = (i * Math.PI) / n - Math.PI / 2
    const rad = i % 2 ? r : R
    d += `${i ? 'L' : 'M'}${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`
  }
  return `${d}Z`
}

/** A four-point sparkle centred on (cx, cy). */
export function sparkPath(cx: number, cy: number, s: number): string {
  const k = s * 0.18
  return (
    `M${cx} ${cy - s}Q${cx + k} ${cy - k} ${cx + s} ${cy}` +
    `Q${cx + k} ${cy + k} ${cx} ${cy + s}` +
    `Q${cx - k} ${cy + k} ${cx - s} ${cy}` +
    `Q${cx - k} ${cy - k} ${cx} ${cy - s}Z`
  )
}

export const SEAL = sealPath(60, 60, 56, 50, 20)
export const DISC_R = 47
export const RING_R = 38
export const HEART =
  'M60 66 C52 60 50.2 55.4 53.4 52.6 C56.4 50.2 59 51.8 60 54 C61 51.8 63.6 50.2 66.6 52.6 C69.8 55.4 68 60 60 66 Z'
/** Where the Twinkle sparkles sit: x, y and size. */
export const SPARKS: ReadonlyArray<readonly [number, number, number]> = [
  [8, 24, 7],
  [112, 18, 6],
  [116, 88, 7.5],
  [6, 96, 6],
  [60, -8, 5.5],
]
export const HEART_COUNT = 5
