'use client'

import type { ReactNode } from 'react'
import { solarAltitude } from '@/lib/sky/sun'
import { skyColor } from '@/lib/sky/palette'
import { easternInstant, weekdayName } from '@/lib/sky/time'

interface Props {
  /** Rendered as the strip's last tile (the Drift button). */
  extra?: ReactNode
  days: string[]
  today: string
  selected: string
  counts: Record<string, number>
  onSelect: (key: string) => void
}

/** Each day's evening sky (4 PM → 10 PM), for the swatch. */
function eveningGradient(key: string): string {
  const stops = [16, 17, 18, 20, 22].map((h) => skyColor(solarAltitude(easternInstant(key, h))))
  return `linear-gradient(to bottom, ${stops.join(', ')})`
}

const MAX_DOTS = 9

/** The week as seven small evening skies; each event is a star in its day. */
export default function WeekOfSkies({ extra, days, today, selected, counts, onSelect }: Props) {
  return (
    <nav
      aria-label="Choose a day"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#14142a]/85 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-md"
    >
      <ol className="mx-auto flex max-w-2xl gap-1.5">
        {days.map((key) => {
          const n = counts[key] ?? 0
          const isSelected = key === selected
          const label = key === today ? 'Today' : weekdayName(key, 'short')
          return (
            <li key={key} className="flex-1">
              <button
                type="button"
                onClick={() => onSelect(key)}
                aria-current={isSelected ? 'date' : undefined}
                aria-label={`${key === today ? 'Today' : weekdayName(key)}: ${n} ${n === 1 ? 'thing' : 'things'}`}
                className={`group relative flex h-16 w-full flex-col items-center justify-between overflow-hidden rounded-xl pb-1 pt-1.5 transition-all ${
                  isSelected ? 'ring-2 ring-harvest ring-offset-2 ring-offset-[#14142a]' : 'opacity-75 hover:opacity-100'
                }`}
                style={{ background: eveningGradient(key) }}
              >
                <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-ink/75">{label}</span>
                <span className="flex max-w-full flex-wrap justify-center gap-[3px] px-1" aria-hidden="true">
                  {Array.from({ length: Math.min(n, MAX_DOTS) }, (_, i) => (
                    <span key={i} className="h-[3px] w-[3px] rounded-full bg-[#fff6e0]" />
                  ))}
                  {n > MAX_DOTS && <span className="text-[8px] leading-[3px] text-[#fff6e0]">+</span>}
                </span>
              </button>
            </li>
          )
        })}
        {extra && <li className="w-14 shrink-0">{extra}</li>}
      </ol>
    </nav>
  )
}
