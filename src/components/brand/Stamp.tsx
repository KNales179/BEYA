import type { Ref } from 'react'
import { DISC_R, HEART, HEART_COUNT, RING_R, SEAL, SPARKS, sparkPath } from './stampGeometry'

interface StampProps {
  className?: string
  /** Read out by screen readers. Without it the stamp is decoration. */
  label?: string
  /** The soft shadow under the stamp, for the splash and the sign-in page. */
  shadow?: boolean
  ref?: Ref<SVGSVGElement>
}

/**
 * The still Teacher's Stamp. The hearts and sparkles are drawn but hidden; stampMotion.ts brings them
 * out for Bloom, Twinkle and Hearts. Colours come from the theme, so the stamp follows the chosen pink.
 */
export function Stamp({ className, label, shadow = false, ref }: StampProps) {
  return (
    <svg
      ref={ref}
      viewBox="0 0 120 120"
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      style={{ overflow: 'visible' }}
    >
      {shadow && <ellipse className="s-shadow" cx="60" cy="122" rx="40" ry="5.5" fill="var(--ink)" opacity="0.14" />}
      {Array.from({ length: HEART_COUNT }, (_, i) => (
        <path
          key={`h${i}`}
          className="s-heart"
          d={HEART}
          fill={i % 2 ? 'var(--hi)' : 'var(--brand)'}
          stroke="var(--surface)"
          strokeWidth="1.2"
          opacity="0"
        />
      ))}
      {SPARKS.map(([x, y, s], i) => (
        <path key={`s${i}`} className="s-spark" d={sparkPath(x, y, s)} fill="var(--hi)" opacity="0" />
      ))}
      <g className="s-stamp">
        <path className="s-edge" d={SEAL} fill="var(--brand)" />
        <circle className="s-disc" cx="60" cy="60" r={DISC_R} fill="var(--brand)" />
        <circle className="s-ring" cx="60" cy="60" r={RING_R} fill="none" stroke="var(--brand-ink)" strokeWidth="3" strokeOpacity="0.9" />
        <text
          className="s-b"
          x="60"
          y="62"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="46"
          fontWeight="800"
          fill="var(--brand-ink)"
          style={{ fontFamily: 'var(--f-display)' }}
        >
          B
        </text>
      </g>
    </svg>
  )
}
