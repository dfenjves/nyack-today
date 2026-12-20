import type { MoonPhase } from '@/lib/sky/sun'

/**
 * The moon in its real phase. The lit region is a semicircle plus the
 * terminator, an ellipse whose width follows the phase.
 */
export function moonPath(phase: number, cx: number, cy: number, r: number): string {
  const rx = Math.abs(Math.cos(2 * Math.PI * phase)) * r
  const waxing = phase < 0.5
  const crescent = phase < 0.25 || phase > 0.75
  const top = `${cx} ${cy - r}`
  const bottom = `${cx} ${cy + r}`
  // Lit limb: the right half while waxing, the left half while waning.
  const limb = `A ${r} ${r} 0 0 ${waxing ? 1 : 0} ${bottom}`
  // Terminator back to the top, bulging toward the lit side for a crescent.
  const sweep = waxing ? (crescent ? 0 : 1) : crescent ? 1 : 0
  return `M ${top} ${limb} A ${rx} ${r} 0 0 ${sweep} ${top} Z`
}

export default function Moon({ moon, size = 44 }: { moon: MoonPhase; size?: number }) {
  const r = size / 2 - 1
  const c = size / 2
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="drop-shadow-[0_0_14px_rgba(255,240,210,0.45)]">
      <circle cx={c} cy={c} r={r} fill="#2a2846" stroke="rgba(255,240,210,0.18)" />
      {moon.illumination > 0.02 && <path d={moonPath(moon.phase, c, c, r)} fill="#f6ecd4" />}
    </svg>
  )
}
