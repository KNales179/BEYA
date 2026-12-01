import { gsap } from 'gsap'
import { prefersReducedMotion } from '../../lib/motion'

// BEYA's light/dark switch, Notebook lines (Ivhel's pick from the transitions board): ruled lines drop
// down the page one after another like turning to a fresh notebook page, the theme flips while the
// page is covered, and the lines lift away to show it.
//
// Smooth on purpose:
// - GSAP moves only twelve plain bands, by transform (scaleY), which the graphics card handles;
//   nothing is screenshotted or re-drawn while they move.
// - The theme flips while every band covers the page. Restyling the whole app is the slow part, so
//   the lines hold still for two frames while the browser does it, then lift. It never shows as a
//   stutter mid-movement.
// - Colour fades are off during the swap (.beya-switching), so everything changes at once.
// - Pressing again mid-way finishes the running switch at once instead of stacking another on top.

const BANDS = 12
const DROP = 0.3
const LIFT = 0.34
const STAGGER = 0.026

let finishRunning: (() => void) | null = null

/** Runs `update` (the theme change) behind the Notebook lines, covering the page in `cover` colours. */
export function notebookLines(update: () => void, cover: { bg: string; line: string }) {
  finishRunning?.()
  if (prefersReducedMotion()) {
    update()
    return
  }

  const root = document.documentElement
  const layer = document.createElement('div')
  layer.className = 'beya-lines'
  layer.setAttribute('aria-hidden', 'true')
  const bands = Array.from({ length: BANDS }, (_, i) => {
    const band = document.createElement('div')
    // A hair of overlap between neighbours so no seam of the old page shows through.
    band.style.top = `${(i * 100) / BANDS - 0.2}%`
    band.style.height = `${100 / BANDS + 0.4}%`
    band.style.background = cover.bg
    band.style.boxShadow = `inset 0 -1px 0 ${cover.line}`
    layer.appendChild(band)
    return band
  })
  document.body.appendChild(layer)

  let flipped = false
  const flip = () => {
    if (flipped) return
    flipped = true
    root.classList.add('beya-switching')
    update()
  }
  let done = false
  const cleanup = () => {
    if (done) return
    done = true
    layer.remove()
    root.classList.remove('beya-switching')
    finishRunning = null
  }

  gsap.set(bands, { scaleY: 0, transformOrigin: '50% 0%', force3D: true })
  const tl = gsap.timeline({ onComplete: cleanup })
  tl.to(bands, { scaleY: 1, duration: DROP, ease: 'power2.inOut', stagger: STAGGER })
    .add(() => {
      tl.pause()
      flip()
      requestAnimationFrame(() => requestAnimationFrame(() => tl.resume()))
    })
    .set(bands, { transformOrigin: '50% 100%' })
    .to(bands, { scaleY: 0, duration: LIFT, ease: 'power2.inOut', stagger: STAGGER })

  finishRunning = () => {
    tl.kill()
    flip()
    cleanup()
  }
}
