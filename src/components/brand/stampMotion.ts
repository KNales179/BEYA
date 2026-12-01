import { gsap } from 'gsap'
import { RING_R, SPARKS } from './stampGeometry'

// The four animations Ivhel picked on the round 2 board, ported as they were:
//   Bloom in   the scallops open like petals, hearts float up, then the ring and the B appear
//   Bloom out  the petals fold in, the stamp closes into the middle, one heart floats away
//   Twinkle    sparkles twinkle around the stamp and the ring shimmers (while waiting)
//   Hearts     the stamp grows a little and a burst of hearts floats up from behind it (hover)

interface Parts {
  st: SVGGElement
  edge: SVGPathElement
  disc: SVGCircleElement
  ring: SVGCircleElement
  b: SVGTextElement
  sh: SVGEllipseElement | null
  hearts: SVGPathElement[]
  sparks: SVGPathElement[]
  /** The ring's circumference, for drawing it in. */
  C: number
}

const cache = new WeakMap<SVGSVGElement, Parts>()

function parts(svg: SVGSVGElement): Parts {
  const known = cache.get(svg)
  if (known) return known
  const one = <T extends Element>(s: string) => svg.querySelector(s) as T
  const p: Parts = {
    st: one('.s-stamp'),
    edge: one('.s-edge'),
    disc: one('.s-disc'),
    ring: one('.s-ring'),
    b: one('.s-b'),
    sh: svg.querySelector('.s-shadow'),
    hearts: Array.from(svg.querySelectorAll<SVGPathElement>('.s-heart')),
    sparks: Array.from(svg.querySelectorAll<SVGPathElement>('.s-spark')),
    C: 2 * Math.PI * RING_R,
  }
  cache.set(svg, p)
  return p
}

function all(p: Parts): Element[] {
  return [p.st, p.edge, p.disc, p.ring, p.b, ...(p.sh ? [p.sh] : []), ...p.hearts, ...p.sparks]
}

/** Stops everything on the stamp and puts it back at rest. */
export function resetStamp(svg: SVGSVGElement) {
  const p = parts(svg)
  gsap.killTweensOf(all(p))
  gsap.set(p.st, { svgOrigin: '60 60', x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 })
  gsap.set([p.edge, p.disc], { svgOrigin: '60 60', scale: 1, rotation: 0 })
  gsap.set(p.ring, { strokeDasharray: p.C, strokeDashoffset: 0, strokeWidth: 3 })
  gsap.set(p.b, { svgOrigin: '60 60', scale: 1, opacity: 1, y: 0 })
  if (p.sh) gsap.set(p.sh, { svgOrigin: '60 122', scale: 1, opacity: 0.14 })
  gsap.set(p.hearts, { svgOrigin: '60 60', x: 0, y: 0, scale: 0, opacity: 0, rotation: 0 })
  p.sparks.forEach((s, i) => {
    const [x, y] = SPARKS[i]
    gsap.set(s, { svgOrigin: `${x} ${y}`, scale: 0, opacity: 0, rotation: 0 })
  })
}

export function bloomIn(svg: SVGSVGElement): gsap.core.Timeline {
  const p = parts(svg)
  resetStamp(svg)
  const tl = gsap.timeline()
  tl.set(p.edge, { scale: 0.5, rotation: -70 })
    .set(p.disc, { scale: 0 })
    .set(p.ring, { strokeDashoffset: p.C })
    .set(p.b, { opacity: 0, y: 8 })
    .to(p.disc, { scale: 1, duration: 0.4, ease: 'back.out(2)' }, 0)
    .to(p.edge, { scale: 1, rotation: 0, duration: 1.1, ease: 'elastic.out(1, 0.55)' }, 0.12)
  if (p.sh) tl.set(p.sh, { scale: 0.5, opacity: 0 }, 0).to(p.sh, { scale: 1, opacity: 0.14, duration: 0.6 }, 0.1)
  p.hearts.forEach((h, i) => {
    const dx = (i - (p.hearts.length - 1) / 2) * 17
    tl.fromTo(
      h,
      { x: dx * 0.3, y: 6, scale: 0, opacity: 0 },
      { x: dx, y: -60 - (i % 2) * 14, scale: 1, opacity: 1, duration: 0.6, ease: 'power2.out' },
      0.35 + i * 0.07,
    ).to(h, { y: '-=22', opacity: 0, duration: 0.5, ease: 'power1.in' }, 0.95 + i * 0.07)
  })
  tl.to(p.ring, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.inOut' }, 0.55).to(
    p.b,
    { opacity: 1, y: 0, duration: 0.5, ease: 'back.out(2.2)' },
    0.72,
  )
  return tl
}

export function bloomOut(svg: SVGSVGElement): gsap.core.Timeline {
  const p = parts(svg)
  const h = p.hearts[2]
  const tl = gsap.timeline()
  tl.to(p.b, { opacity: 0, y: 6, duration: 0.2 }, 0)
    .to(p.ring, { strokeDashoffset: p.C, duration: 0.35, ease: 'power2.in' }, 0)
    .to(p.edge, { scale: 0.5, rotation: -70, duration: 0.45, ease: 'power2.in' }, 0.1)
    .to(p.disc, { scale: 0, duration: 0.35, ease: 'back.in(2)' }, 0.4)
    .to(p.edge, { scale: 0, duration: 0.25, ease: 'power2.in' }, 0.5)
  if (p.sh) tl.to(p.sh, { scale: 0.3, opacity: 0, duration: 0.5 }, 0.2)
  if (h) {
    tl.fromTo(h, { x: 0, y: 0, scale: 0, opacity: 0 }, { y: -40, scale: 1.5, opacity: 1, duration: 0.45, ease: 'back.out(2)' }, 0.62).to(
      h,
      { y: -72, opacity: 0, duration: 0.45, ease: 'power1.in' },
      1.05,
    )
  }
  return tl
}

/** Sparkles twinkle around the stamp and the ring shimmers, until killed. */
export function twinkle(svg: SVGSVGElement): { kill: () => void } {
  const p = parts(svg)
  resetStamp(svg)
  const sparkles = p.sparks.map((s, i) =>
    gsap
      .timeline({ repeat: -1, repeatDelay: 1.1 + i * 0.37, delay: i * 0.45 })
      .fromTo(s, { scale: 0, opacity: 0, rotation: 0 }, { scale: 1, opacity: 1, rotation: 45, duration: 0.35, ease: 'back.out(3)' })
      .to(s, { scale: 0, opacity: 0, rotation: 90, duration: 0.35, ease: 'power2.in' }, 0.6),
  )
  const shimmer = gsap.to(p.ring, { strokeWidth: 4.5, duration: 1.2, yoyo: true, repeat: -1, ease: 'sine.inOut' })
  return {
    kill() {
      sparkles.forEach((tl) => tl.kill())
      shimmer.kill()
    },
  }
}

/** Eases the stamp back to rest after Twinkle, before Bloom out. */
export function settle(svg: SVGSVGElement) {
  const p = parts(svg)
  gsap.to(p.st, { x: 0, y: 0, rotation: 0, scale: 1, duration: 0.25 })
  if (p.sh) gsap.to(p.sh, { scale: 1, opacity: 0.14, duration: 0.25 })
  gsap.to(p.ring, { strokeWidth: 3, duration: 0.25 })
  gsap.set(p.sparks, { opacity: 0 })
}

export function heartsOn(svg: SVGSVGElement) {
  const p = parts(svg)
  gsap.to(p.st, { scale: 1.06, duration: 0.25, ease: 'back.out(2.4)', overwrite: 'auto' })
  p.hearts.forEach((h, i) => {
    const dx = (i - 2) * 19 + (Math.random() * 8 - 4)
    const dy = -48 - Math.random() * 26
    gsap.killTweensOf(h)
    gsap
      .timeline()
      .fromTo(
        h,
        { x: 0, y: 4, scale: 0, opacity: 1, rotation: 0 },
        { x: dx, y: dy, scale: 0.9 + Math.random() * 0.4, rotation: dx / 3, duration: 0.55, ease: 'power2.out', delay: i * 0.05 },
      )
      .to(h, { y: dy - 18, opacity: 0, duration: 0.4, ease: 'power1.in' })
  })
}

export function heartsOff(svg: SVGSVGElement) {
  gsap.to(parts(svg).st, { scale: 1, duration: 0.3, ease: 'power2.out' })
}
