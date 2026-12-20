'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Category } from '@prisma/client'
import SubscribeSection from '@/components/SubscribeSection'
import { buildAlmanac, eventsOnDay, isNewListing, isStillAhead, type NoteAction } from '@/lib/sky/almanac'
import { drift, type DriftPick } from '@/lib/sky/drift'
import { applyFilters, isDefaultFilters, toSearchParams, DEFAULT_FILTERS, type SkyFilters } from '@/lib/sky/filters'
import { layoutDay } from '@/lib/sky/layout'
import { moonPhase } from '@/lib/sky/sun'
import { skyColor } from '@/lib/sky/palette'
import { dayKey, easternInstant } from '@/lib/sky/time'
import { reviveEvent, type SkyEvent, type WireSkyEvent } from '@/lib/sky/types'
import AlmanacHeader from './AlmanacHeader'
import DriftSheet, { PaperBoat } from './DriftSheet'
import SentenceFilter from './SentenceFilter'
import Sky from './Sky'
import WeekOfSkies from './WeekOfSkies'

interface Props {
  events: WireSkyEvent[]
  weekKeys: string[]
  initialDay: string
  initialFilters: SkyFilters
  /** The server's clock, so the first client render matches the HTML. */
  serverNow: string
}

const TRAIL_KEY = 'nyack-trail'
const TRAIL_LENGTH = 30

function readTrail(): Category[] {
  try {
    const raw = JSON.parse(localStorage.getItem(TRAIL_KEY) ?? '[]')
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

export default function SkyHome({ events: wire, weekKeys, initialDay, initialFilters, serverNow }: Props) {
  const router = useRouter()
  const events = useMemo(() => wire.map(reviveEvent), [wire])

  const [now, setNow] = useState(() => new Date(serverNow))
  const [day, setDay] = useState(initialDay)
  const [filters, setFilters] = useState<SkyFilters>(initialFilters)
  const [onlyNew, setOnlyNew] = useState(false)
  const [driftOpen, setDriftOpen] = useState(false)
  const [pick, setPick] = useState<DriftPick | null>(null)
  const [drifted, setDrifted] = useState<Set<string>>(() => new Set())

  // The sky moves with the clock.
  useEffect(() => {
    const tick = () => setNow(new Date())
    const first = setTimeout(tick, 0)
    const id = setInterval(tick, 60_000)
    return () => {
      clearTimeout(first)
      clearInterval(id)
    }
  }, [])

  const today = dayKey(now)

  // Keep the URL shareable and restorable (back from an event lands here
  // again). Next integrates the native History API with its router, and unlike
  // router.replace this doesn't re-request the server-rendered page.
  useEffect(() => {
    const q = toSearchParams(day, weekKeys[0], filters).toString()
    const url = q ? `/?${q}` : '/'
    if (window.location.pathname + window.location.search !== url) {
      window.history.replaceState(null, '', url)
    }
  }, [day, filters, weekKeys])

  const isNew = useCallback((e: SkyEvent) => isNewListing(e, now), [now])

  const visible = useMemo(() => {
    const filtered = applyFilters(events, filters)
    return onlyNew ? filtered.filter(isNew) : filtered
  }, [events, filters, onlyNew, isNew])

  const ahead = useMemo(() => visible.filter((e) => isStillAhead(e, now)), [visible, now])
  const counts = useMemo(
    () => Object.fromEntries(weekKeys.map((k) => [k, eventsOnDay(ahead, k).length])),
    [ahead, weekKeys]
  )

  const layout = useMemo(() => layoutDay(eventsOnDay(visible, day), day, now), [visible, day, now])
  const almanac = useMemo(() => buildAlmanac(visible, day, now, weekKeys), [visible, day, now, weekKeys])
  const moon = useMemo(() => moonPhase(easternInstant(day, 21)), [day])

  const top = layout.rows[0]
  const headerNight = top?.night ?? false
  const headerColor = top?.colorTop ?? skyColor(10)
  const lastColor = layout.rows.at(-1)?.colorBottom ?? headerColor

  const selectDay = (key: string) => {
    setDay(key)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const remember = (e: SkyEvent) => {
    const next = [...readTrail(), e.category].slice(-TRAIL_LENGTH)
    try {
      localStorage.setItem(TRAIL_KEY, JSON.stringify(next))
    } catch {
      // Private mode: Drift just won't learn.
    }
  }

  const onNote = (action: NoteAction) => {
    if (action.type === 'day') selectDay(action.key)
    else if (action.type === 'free') setFilters({ ...filters, price: 'free' })
    else if (action.type === 'new') setOnlyNew(true)
    else if (action.type === 'event') router.push(`/events/${action.id}`)
  }

  // Drift ignores the sentence filter on purpose: it's for what you didn't ask for.
  const castOff = () => {
    const candidates = events.filter((e) => isStillAhead(e, now) && weekKeys.includes(dayKey(e.startDate)))
    const next = drift(candidates, now, readTrail(), drifted)
    setPick(next)
    if (next) setDrifted((s) => new Set(s).add(next.event.id))
    setDriftOpen(true)
  }

  const nothingMatches = ahead.length === 0 && (!isDefaultFilters(filters) || onlyNew)

  return (
    <div className="min-h-screen" style={{ background: headerColor }}>
      <header
        className={`px-5 pb-6 pt-5 transition-colors duration-700 ${headerNight ? 'text-oat' : 'text-ink'}`}
        style={{ background: headerColor }}
      >
        <div className="mx-auto max-w-2xl">
          <nav className="mb-8 flex items-center justify-between text-sm">
            <Link href="/" className="font-display text-xl font-semibold tracking-tight">
              Nyack<span className="text-terra">.</span>
            </Link>
            <div className={`flex gap-4 ${headerNight ? 'text-oat/70' : 'text-ink/60'}`}>
              <Link href="/activities" className="hover:underline">Anytime</Link>
              <Link href="/submit" className="hover:underline">Add an event</Link>
            </div>
          </nav>

          <AlmanacHeader almanac={almanac} night={headerNight} onNote={onNote} />

          <div className={`mt-6 border-t pt-5 ${headerNight ? 'border-oat/15' : 'border-ink/10'}`}>
            <SentenceFilter filters={filters} onChange={setFilters} night={headerNight} />
            {onlyNew && (
              <button
                type="button"
                onClick={() => setOnlyNew(false)}
                className="mt-2 rounded-full bg-harvest/90 px-3 py-1 text-xs font-semibold text-ink"
              >
                Only new listings · show all ✕
              </button>
            )}
            {nothingMatches && (
              <p className={`mt-3 text-sm ${headerNight ? 'text-oat/70' : 'text-ink/60'}`}>
                Nothing this week matches that sentence.{' '}
                <button
                  type="button"
                  className="font-semibold text-terra underline underline-offset-4"
                  onClick={() => {
                    setFilters(DEFAULT_FILTERS)
                    setOnlyNew(false)
                  }}
                >
                  Start over
                </button>
              </p>
            )}
          </div>
        </div>
      </header>

      <main id="events-section">
        <Sky layout={layout} moon={moon} now={now} isNewEvent={isNew} glowNew={onlyNew} onVisit={remember} />
      </main>

      <footer
        id="subscribe-section"
        className="px-5 pb-32 pt-16 text-ink"
        style={{
          background: `linear-gradient(to bottom, ${lastColor}, ${skyColor(-14)} 18%, ${skyColor(-5)} 38%, ${skyColor(2)} 55%, ${skyColor(25)} 80%)`,
        }}
      >
        <div className="mx-auto max-w-2xl">
          <p className="mb-6 font-display text-2xl font-semibold text-oat/90">And then it&apos;s morning.</p>
          <SubscribeSection />
          <p className="mt-6 text-sm text-ink/60">
            Missing something?{' '}
            <Link href="/submit" className="font-semibold text-terra underline underline-offset-4">Add it to the sky</Link>
            {' · '}
            <Link href="/activities" className="underline underline-offset-4">Things to do anytime</Link>
          </p>
        </div>
      </footer>

      <DriftSheet
        open={driftOpen}
        pick={pick}
        today={today}
        onOpenChange={setDriftOpen}
        onAgain={castOff}
        onGo={() => pick && remember(pick.event)}
      />

      <WeekOfSkies
        extra={
          <button
            type="button"
            onClick={castOff}
            aria-label="Drift: show me something I wouldn't have picked"
            className="flex h-16 w-full flex-col items-center justify-center gap-1 rounded-xl border border-harvest/40 bg-harvest/10 text-[10px] font-semibold uppercase tracking-[0.12em] text-harvest hover:bg-harvest/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-harvest"
          >
            <PaperBoat className="sky-boat h-4 w-7" />
            Drift
          </button>
        }
        days={weekKeys} today={today} selected={day} counts={counts} onSelect={selectDay} />
    </div>
  )
}
