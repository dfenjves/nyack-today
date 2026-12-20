'use client'

import Link from 'next/link'
import { categoryLabels } from '@/lib/utils/categories'
import { clock } from '@/lib/sky/time'
import type { SkyEvent } from '@/lib/sky/types'

interface Props {
  event: SkyEvent
  night: boolean
  isNew: boolean
  glow: boolean
  onVisit: (event: SkyEvent) => void
}

/** One event, hung in the sky at its hour. */
export default function SkyEventCard({ event, night, isNew, glow, onVisit }: Props) {
  const surface = night
    ? 'bg-white/[0.09] border-white/15 text-oat hover:bg-white/[0.14] active:bg-white/[0.16]'
    : 'bg-white/60 border-white/70 text-ink hover:bg-white/75 active:bg-white/80'
  const quiet = night ? 'text-oat/65' : 'text-ink/60'

  return (
    <Link
      href={`/events/${event.id}`}
      onClick={() => onVisit(event)}
      className={`group block rounded-2xl border px-4 py-3 transition-[transform,background-color] duration-200 hover:-translate-y-0.5 active:scale-[0.985] focus:outline-none focus-visible:ring-2 focus-visible:ring-terra ${surface} ${
        glow ? 'ring-2 ring-harvest/80 shadow-[0_0_24px_rgba(200,151,58,0.45)]' : ''
      }`}
    >
      <div className={`flex items-baseline gap-2 text-[11px] uppercase tracking-[0.14em] ${quiet}`}>
        <span className="font-semibold tabular-nums">{clock(event.startDate)}</span>
        <span aria-hidden="true">·</span>
        <span>{categoryLabels[event.category]}</span>
        {isNew && (
          <span className="ml-auto rounded-full bg-harvest/90 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-ink">
            new
          </span>
        )}
      </div>
      <h3 className="mt-1 font-display text-[1.15rem] font-semibold leading-snug">
        {event.isMarquee && <span className="mr-1 text-harvest" aria-label="Big event">✦</span>}
        {event.title}
      </h3>
      <p className={`mt-0.5 text-sm ${quiet}`}>
        {event.venue}
        {event.isFree ? (
          <span className={night ? 'text-sage' : 'text-deep'}> · free</span>
        ) : event.price ? (
          <span> · {event.price}</span>
        ) : null}
        {event.isFamilyFriendly && <span> · all ages</span>}
      </p>
    </Link>
  )
}
