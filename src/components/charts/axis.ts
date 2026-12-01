/** Label every `step`th point so that at most `most` labels sit under a chart of `n` points. */
export function labelStep(n: number, most: number): number {
  return Math.max(1, Math.ceil(n / most))
}

/**
 * The points that get an x-axis label, counted back from the last one (the newest, which always keeps
 * its label), so two labels never land side by side.
 */
export function shownLabels(n: number, most: number): number[] {
  const step = labelStep(n, most)
  const out: number[] = []
  for (let i = n - 1; i >= 0; i -= step) out.unshift(i)
  return out
}
