'use client'

import type { SkyLayout } from '@/lib/sky/layout'
import type { MoonPhase } from '@/lib/sky/sun'
import type { SkyEvent } from '@/lib/sky/types'
import { clock, hourLabel } from '@/lib/sky/time'
import Moon from './Moon'
import SkyEventCard from './SkyEventCard'

interface Props {
  layout: SkyLayout
  moon: MoonPhase
  now: Date
  isNewEvent: (e: SkyEvent) => boolean
  glowNew: boolean
  onVisit: (e: SkyEvent) => void
}

/**
 * The day as a column of sky. Down is later. Each hour is painted with the
 * real sky color at its top and bottom edge, so the rows join into one
 * gradient however tall their events make them.
 */
export default function Sky({ layout, moon, now, isNewEvent, glowNew, onVisit }: Props) {
  const { rows, underway, sunset } = layout

  return (
    <div>
      {underway.length > 0 && (
        <section
          aria-label="Happening now"
          className="safe-x pb-4 pt-1"
          style={{ background: rows[0]?.colorTop }}
        >
          <div className="mx-auto max-w-2xl">
            <p className={`mb-2 pl-14 text-xs uppercase tracking-[0.16em] ${rows[0]?.night ? 'text-oat/60' : 'text-ink/55'}`}>
              Already underway
            </p>
            <div className="space-y-2 pl-14">
              {underway.map((e) => (
                <SkyEventCard key={e.id} event={e} night={!!rows[0]?.night} isNew={isNewEvent(e)} glow={glowNew && isNewEvent(e)} onVisit={onVisit} />
              ))}
            </div>
          </div>
        </section>
      )}

      <ol aria-label="The day, hour by hour">
        {rows.map((row) => {
          const ink = row.night ? 'text-oat' : 'text-ink'
          const soft = row.night ? 'text-oat/55' : 'text-ink/45'
          return (
            <li
              key={row.hour}
              className={`safe-x relative overflow-hidden ${row.events.length ? 'py-3' : 'py-0'} ${ink}`}
              style={{
                background: `linear-gradient(to bottom, ${row.colorTop}, ${row.colorBottom})`,
                minHeight: row.events.length ? undefined : row.moon ? 96 : 44,
              }}
            >
              {row.stars.map((s, i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className="sky-star pointer-events-none absolute rounded-full bg-[#fff6e0]"
                  style={{
                    left: `${s.x}%`,
                    top: `${s.y}%`,
                    width: s.size,
                    height: s.size,
                    ['--star-opacity' as string]: s.opacity,
                    animationDelay: `${(s.x * 37) % 5}s`,
                  }}
                />
              ))}

              {row.sunsetAt !== null && sunset && (
                <div
                  aria-label={`Sunset at ${clock(sunset)}`}
                  className="pointer-events-none absolute inset-x-0 z-0 flex items-center"
                  style={{ top: `${row.sunsetAt * 100}%` }}
                >
                  <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#7a2f1e]/45 to-transparent" />
                  <div className="absolute inset-x-0 top-0 mx-auto max-w-2xl">
                    <div className="absolute right-6 -top-3 h-6 w-12 overflow-hidden" aria-hidden="true">
                      <div className="h-12 w-12 rounded-full bg-gradient-to-b from-[#ffd38a] to-[#f08a5d] shadow-[0_0_30px_rgba(255,170,90,0.8)]" />
                    </div>
                    <span className="absolute right-20 -top-5 text-[11px] uppercase tracking-[0.16em] text-[#6b2a1b]/80">
                      sunset {clock(sunset, false)}
                    </span>
                  </div>
                </div>
              )}

              {row.nowAt !== null && (
                <div
                  className="pointer-events-none absolute inset-x-0 z-10"
                  style={{ top: `${row.nowAt * 100}%` }}
                >
                  <div className="mx-auto flex max-w-2xl items-center gap-2 pl-4">
                    <span className="sky-now h-2 w-2 rounded-full bg-terra" aria-hidden="true" />
                    <span className={`text-[10px] font-semibold uppercase tracking-[0.18em] ${row.night ? 'text-oat/80' : 'text-terra'}`}>
                      now
                    </span>
                    <div className={`h-px flex-1 ${row.night ? 'bg-oat/25' : 'bg-terra/30'}`} />
                  </div>
                </div>
              )}

              <div className="relative mx-auto max-w-2xl">
                {row.moon && (
                  <div className="absolute right-1 top-5 z-0 flex flex-col items-center gap-1 text-center">
                    <Moon moon={moon} />
                    <span className="max-w-24 text-[10px] uppercase leading-tight tracking-[0.14em] text-oat/55">
                      {moon.name}
                    </span>
                  </div>
                )}

                <div className="relative z-[1] flex gap-3">
                  <span className={`w-11 shrink-0 whitespace-nowrap pt-3 text-right text-[11px] tabular-nums tracking-wide ${soft}`}>
                    {hourLabel(row.hour)}
                  </span>
                  <div className={`flex-1 space-y-2 ${row.moon && row.events.length ? 'pr-20' : ''}`}>
                    {row.events.map((e) => (
                      <SkyEventCard key={e.id} event={e} night={row.night} isNew={isNewEvent(e)} glow={glowNew && isNewEvent(e)} onVisit={onVisit} />
                    ))}
                  </div>
                </div>
              </div>
            </li>
          )
        })}
      </ol>
      {/* Keep "now" readable at the very top of today's sky. */}
      <span className="sr-only">It is {clock(now)}.</span>
    </div>
  )
}
