import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { t } from '../../lib/i18n'
import { prefersReducedMotion } from '../../lib/motion'
import { Stamp } from './Stamp'
import { bloomIn, bloomOut, settle, twinkle } from './stampMotion'

const PLAYED_KEY = 'beya.introPlayed'
/** Twinkle shows for at least this long, so the splash never flickers past. */
const MIN_TWINKLE = 0.7

// Decided once per page load: React's development mode runs setup twice on purpose, which would
// otherwise mark the intro as played before it ever showed.
let decided: boolean | undefined
function shouldPlay(): boolean {
  if (decided !== undefined) return decided
  decided = false
  if (prefersReducedMotion()) return decided
  try {
    if (!sessionStorage.getItem(PLAYED_KEY)) {
      sessionStorage.setItem(PLAYED_KEY, '1')
      decided = true
    }
  } catch {
    // Storage blocked: skip the intro rather than replay it on every page.
  }
  return decided
}

/**
 * The opening (Plan/02 §10.3): Bloom intro, then Twinkle for as long as the app is still loading, then
 * Bloom outro, and the splash lifts away like a sheet of paper. Once per app open; a tap, click or key
 * skips straight to the lift. The app loads underneath the whole time.
 */
export function IntroSplash({ ready }: { ready: boolean }) {
  const [show, setShow] = useState(shouldPlay)
  const rootRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const readyRef = useRef(ready)
  const waitingRef = useRef<(() => void) | null>(null)
  const skipRef = useRef<() => void>(() => {})

  useEffect(() => {
    readyRef.current = ready
    if (ready && waitingRef.current) waitingRef.current()
  }, [ready])

  useLayoutEffect(() => {
    const root = rootRef.current
    const svg = svgRef.current
    if (!show || !root || !svg) return

    const letters = Array.from(root.querySelectorAll<HTMLElement>('[data-letter]'))
    const lines = Array.from(root.querySelectorAll<HTMLElement>('[data-line]'))
    const words = [...letters, ...lines]
    const overflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'

    let alive = true
    let lifting = false
    let idle: { kill: () => void } | null = null
    const calls: gsap.core.Tween[] = []
    const timelines: gsap.core.Timeline[] = []

    const finish = () => {
      document.documentElement.style.overflow = overflow
      setShow(false)
    }
    const lift = () => {
      if (lifting) return
      lifting = true
      gsap.to(root, { yPercent: -104, duration: 0.75, ease: 'power3.inOut', onComplete: finish })
    }
    const outro = () => {
      if (!alive || lifting) return
      waitingRef.current = null
      idle?.kill()
      idle = null
      settle(svg)
      calls.push(
        gsap.delayedCall(0.3, () => {
          if (!alive || lifting) return
          const out = bloomOut(svg)
          timelines.push(out)
          gsap.to(words, { opacity: 0, y: -10, duration: 0.3, stagger: 0.02, ease: 'power2.in', delay: 0.15 })
          out.eventCallback('onComplete', lift)
        }),
      )
    }

    gsap.set(letters, { opacity: 0, y: 18 })
    gsap.set(lines, { opacity: 0, y: 8 })
    const intro = bloomIn(svg)
    timelines.push(intro)
    gsap.to(letters, { opacity: 1, y: 0, duration: 0.45, ease: 'back.out(2)', stagger: 0.07, delay: 0.8 })
    gsap.to(lines, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out', stagger: 0.1, delay: 1.15 })
    intro.eventCallback('onComplete', () => {
      if (!alive || lifting) return
      idle = twinkle(svg)
      calls.push(
        gsap.delayedCall(MIN_TWINKLE, () => {
          if (readyRef.current) outro()
          else waitingRef.current = outro
        }),
      )
    })

    skipRef.current = () => {
      timelines.forEach((tl) => tl.kill())
      calls.forEach((c) => c.kill())
      idle?.kill()
      waitingRef.current = null
      lift()
    }
    const onKey = () => skipRef.current()
    window.addEventListener('keydown', onKey)

    return () => {
      alive = false
      window.removeEventListener('keydown', onKey)
      timelines.forEach((tl) => tl.kill())
      calls.forEach((c) => c.kill())
      idle?.kill()
      gsap.killTweensOf([root, ...words])
      document.documentElement.style.overflow = overflow
    }
  }, [show])

  if (!show) return null

  return (
    <div
      ref={rootRef}
      role="presentation"
      onClick={() => skipRef.current()}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-bg px-6 text-center"
      style={{ boxShadow: '0 30px 60px -30px rgb(0 0 0 / 0.35)' }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(60% 50% at 50% 42%, color-mix(in srgb, var(--brand) 22%, transparent), transparent 70%)' }}
      />
      <Stamp ref={svgRef} shadow className="relative h-auto w-[min(34vw,9rem)]" />
      <div className="relative mt-2 flex font-display text-[clamp(2.2rem,7vw,3.2rem)] leading-none font-extrabold tracking-[0.14em]" aria-label={t.app.name}>
        {t.app.name.split('').map((ch, i) => (
          <span key={i} data-letter aria-hidden="true" className="inline-block">
            {ch}
          </span>
        ))}
      </div>
      <p data-line className="relative text-sm text-muted sm:text-base">
        {t.app.line}
      </p>
      <p data-line className="relative text-[0.7rem] font-semibold tracking-[0.12em] text-muted uppercase">
        {t.app.fullName}
      </p>
      <button type="button" className="sr-only" onClick={() => skipRef.current()}>
        {t.splash.skip}
      </button>
    </div>
  )
}
