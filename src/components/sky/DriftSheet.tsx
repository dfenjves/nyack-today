'use client'

import Link from 'next/link'
import { Drawer } from 'vaul'
import type { DriftPick } from '@/lib/sky/drift'
import { categoryLabels } from '@/lib/utils/categories'
import { clock, dayKey, weekdayName } from '@/lib/sky/time'

interface Props {
  open: boolean
  pick: DriftPick | null
  today: string
  onOpenChange: (open: boolean) => void
  onAgain: () => void
  onGo: () => void
}

export function PaperBoat({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 32" className={className} aria-hidden="true">
      <path d="M4 18 L44 18 L36 28 L12 28 Z" fill="currentColor" opacity="0.9" />
      <path d="M24 2 L24 18 L10 18 Z" fill="currentColor" opacity="0.65" />
      <path d="M24 6 L24 18 L36 18 Z" fill="currentColor" />
    </svg>
  )
}

/** One thing you probably wouldn't have picked, and why. */
export default function DriftSheet({ open, pick, today, onOpenChange, onAgain, onGo }: Props) {
  const e = pick?.event
  const when = e
    ? `${dayKey(e.startDate) === today ? 'Today' : weekdayName(dayKey(e.startDate))} at ${clock(e.startDate)}`
    : ''

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-[#14142a]/60" />
        <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-xl rounded-t-3xl bg-gradient-to-b from-[#3b3463] to-[#1c1b33] px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 text-oat outline-none">
          <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-oat/25" aria-hidden="true" />
          <Drawer.Title className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-oat/60">
            <PaperBoat className="h-4 w-6 text-harvest" /> Drifted to
          </Drawer.Title>

          {e ? (
            <div key={e.id} className="drift-arrive">
              <p className="mt-4 text-xs uppercase tracking-[0.16em] text-oat/55">
                {when} · {categoryLabels[e.category]}
              </p>
              <h2 className="mt-1 font-display text-3xl font-semibold leading-tight">{e.title}</h2>
              <p className="mt-1 text-oat/70">
                {e.venue}
                {e.isFree ? ' · free' : e.price ? ` · ${e.price}` : ''}
              </p>
              <Drawer.Description asChild>
                <ul className="mt-5 space-y-1 border-l-2 border-harvest/60 pl-4 font-display text-lg italic text-oat/85">
                  {pick.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </Drawer.Description>
              <div className="mt-7 flex gap-3">
                <Link
                  href={`/events/${e.id}`}
                  onClick={onGo}
                  className="flex-1 rounded-full bg-terra px-5 py-3 text-center text-sm font-semibold text-cream hover:bg-terra/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-harvest"
                >
                  Go see it
                </Link>
                <button
                  type="button"
                  onClick={onAgain}
                  className="flex-1 rounded-full border border-oat/30 px-5 py-3 text-sm font-semibold text-oat hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-harvest"
                >
                  Drift again
                </button>
              </div>
            </div>
          ) : (
            <Drawer.Description className="mt-4 text-oat/75">
              The river&apos;s quiet — nothing left on the calendar this week to drift toward.
            </Drawer.Description>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
