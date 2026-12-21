'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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

  // The browser chrome (status bar / address bar tint) and the overscroll
  // area above the page take the color of the sky at the top.
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]')
    const previousTheme = meta?.getAttribute('content')
    meta?.setAttribute('content', headerColor)
    document.documentElement.style.backgroundColor = headerColor
    return () => {
      if (meta && previousTheme) meta.setAttribute('content', previousTheme)
      document.documentElement.style.backgroundColor = ''
    }
  }, [headerColor])

  // Which way the sky slides in when the day changes.
  const [direction, setDirection] = useState<'next' | 'prev' | null>(null)

  const selectDay = (key: string) => {
    if (key === day) return
    setDirection(weekKeys.indexOf(key) > weekKeys.indexOf(day) ? 'next' : 'prev')
    setDay(key)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Swipe sideways anywhere on the sky to move between days.
  const touchStart = useRef<{ x: number; y: number; t: number } | null>(null)
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0]
    touchStart.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, t: Date.now() } : null
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current
    touchStart.current = null
    if (!start) return
    const t = e.changedTouches[0]
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    // A deliberate, quick, mostly-horizontal flick; vertical scrolling wins ties.
    if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy) || Date.now() - start.t > 700) return
    const next = weekKeys[weekKeys.indexOf(day) + (dx < 0 ? 1 : -1)]
    if (next) selectDay(next)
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
    <div className="sky-page min-h-screen" style={{ background: headerColor }} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <header
        className={`safe-x pb-6 pt-[max(1.25rem,env(safe-area-inset-top))] transition-colors duration-700 ${headerNight ? 'text-oat' : 'text-ink'}`}
        style={{ background: headerColor }}
      >
        <div className="mx-auto max-w-2xl">
          <nav className="mb-8 flex items-center justify-between text-sm">
            <Link href="/" className="hit font-display text-xl font-semibold tracking-tight">
              Nyack<span className="text-terra">.</span>
            </Link>
            <div className={`flex gap-5 ${headerNight ? 'text-oat/70' : 'text-ink/60'}`}>
              <Link href="/activities" className="hit hover:underline">Anytime</Link>
              <Link href="/submit" className="hit hover:underline">Add an event</Link>
            </div>
          </nav>

          <AlmanacHeader almanac={almanac} night={headerNight} onNote={onNote} />

          <div className={`mt-6 border-t pt-5 ${headerNight ? 'border-oat/15' : 'border-ink/10'}`}>
            <SentenceFilter filters={filters} onChange={setFilters} night={headerNight} />
            {onlyNew && (
              <button
                type="button"
                onClick={() => setOnlyNew(false)}
                className="mt-3 rounded-full bg-harvest/90 px-4 py-2 text-xs font-semibold text-ink"
              >
                Only new listings · show all ✕
              </button>
            )}
            {nothingMatches && (
              <p className={`mt-3 text-sm ${headerNight ? 'text-oat/70' : 'text-ink/60'}`}>
                Nothing this week matches that sentence.{' '}
                <button
                  type="button"
                  className="hit font-semibold text-terra underline underline-offset-4"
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

      <main
        id="events-section"
        key={day}
        className={direction === 'next' ? 'sky-enter-next' : direction === 'prev' ? 'sky-enter-prev' : undefined}
      >
        <Sky layout={layout} moon={moon} now={now} isNewEvent={isNew} glowNew={onlyNew} onVisit={remember} />
      </main>

      <footer
        id="subscribe-section"
        className="safe-x pb-48 pt-16 text-ink"
        style={{
          background: `linear-gradient(to bottom, ${lastColor}, ${skyColor(-14)} 18%, ${skyColor(-5)} 38%, ${skyColor(2)} 55%, ${skyColor(25)} 80%)`,
        }}
      >
        <div className="mx-auto max-w-2xl">
          <p className="mb-6 font-display text-2xl font-semibold text-oat/90">And then it&apos;s morning.</p>
          <SubscribeSection />
          <p className="mt-6 text-sm text-ink/60">Missing something?</p>
          <div className="flex flex-wrap gap-x-6 text-sm">
            <Link href="/submit" className="inline-flex min-h-11 items-center font-semibold text-terra underline underline-offset-4">
              Add it to the sky
            </Link>
            <Link href="/activities" className="inline-flex min-h-11 items-center text-ink/70 underline underline-offset-4">
              Things to do anytime
            </Link>
          </div>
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

      {/* Drift floats in the hour-label margin on phones, beside the column on wider screens. */}
      <button
        type="button"
        onClick={castOff}
        aria-label="Drift: show me something I wouldn't have picked"
        className="sky-boat fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] left-[max(0.5rem,env(safe-area-inset-left))] z-30 flex h-14 w-14 flex-col items-center justify-center gap-0.5 rounded-2xl border border-harvest/50 bg-[#1c1b33]/90 text-[9px] font-semibold uppercase tracking-[0.12em] text-harvest shadow-lg shadow-black/30 backdrop-blur active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-harvest min-[52rem]:left-auto min-[52rem]:right-[calc(50%-25.5rem)]"
      >
        <PaperBoat className="h-4 w-7" />
        Drift
      </button>

      <WeekOfSkies
        days={weekKeys} today={today} selected={day} counts={counts} onSelect={selectDay} />
    </div>
  )
}
