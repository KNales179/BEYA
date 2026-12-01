import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../../lib/motion'
import { Stamp } from './Stamp'
import { heartsOff, heartsOn, resetStamp, twinkle } from './stampMotion'

interface AnimatedStampProps {
  className?: string
  label?: string
  shadow?: boolean
  /** Twinkle while it rests (the sign-in page). */
  idle?: boolean
}

/**
 * The stamp with its Hearts hover: point at it (or at the element marked data-stamp-host around it) and
 * hearts float up. On a touch screen a tap plays it. Nothing moves when the device asks for less motion.
 */
export function AnimatedStamp({ className, label, shadow, idle = false }: AnimatedStampProps) {
  const ref = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const svg = ref.current
    if (!svg || prefersReducedMotion()) return
    resetStamp(svg)
    const idleCtl = idle ? twinkle(svg) : null
    const host: Element = svg.closest('[data-stamp-host]') ?? svg
    let timer: number | undefined
    const touch = (e: Event) => (e as PointerEvent).pointerType === 'touch'
    const enter = (e: Event) => {
      if (!touch(e)) heartsOn(svg)
    }
    const leave = (e: Event) => {
      if (!touch(e)) heartsOff(svg)
    }
    const tap = (e: Event) => {
      if (!touch(e)) return
      heartsOn(svg)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => heartsOff(svg), 650)
    }
    host.addEventListener('pointerenter', enter)
    host.addEventListener('pointerleave', leave)
    host.addEventListener('pointerup', tap)
    return () => {
      idleCtl?.kill()
      window.clearTimeout(timer)
      host.removeEventListener('pointerenter', enter)
      host.removeEventListener('pointerleave', leave)
      host.removeEventListener('pointerup', tap)
      resetStamp(svg)
    }
  }, [idle])

  return <Stamp ref={ref} className={className} label={label} shadow={shadow} />
}
