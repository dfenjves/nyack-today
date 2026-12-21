/**
 * Lays out one day as a column of hours, each painted with the sky's real
 * color at its top and bottom edge, so stacked rows form one continuous
 * gradient whatever their heights. Pure; unit-tested.
 */
import type { SkyEvent } from './types'
import { solarAltitude, sunTimes } from './sun'
import { hasStars, isNightSky, skyColor } from './palette'
import { dayKey, easternInstant, hoursIntoDay } from './time'
import { isStillAhead } from './almanac'

export interface Star {
  x: number // % from left
  y: number // % from top
  size: number // px
  opacity: number
}

export interface SkyRow {
  /** Hours since midnight of the day (24+ = after midnight). */
  hour: number
  colorTop: string
  colorBottom: string
  /** Light text on this row? */
  night: boolean
  stars: Star[]
  events: SkyEvent[]
  /** Fraction down the row where the sun sets / the "now" line falls. */
  sunsetAt: number | null
  nowAt: number | null
  /** Draw the moon here (the first fully dark hour). */
  moon: boolean
}

export interface SkyLayout {
  rows: SkyRow[]
  /** Today only: events already underway, shown above the sky. */
  underway: SkyEvent[]
  sunset: Date | null
}

const EARLIEST_HOUR = 6
const DEFAULT_START_HOUR = 9
const LATEST_HOUR = 28 // 4 AM
/** Hours of daylight shown above a day's sunset. */
const SUNSET_LEAD_HOURS = 2

/** Small seeded PRNG so the stars are the same on every render of a day. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function seedFor(key: string, hour: number): number {
  let h = 2166136261
  for (const ch of `${key}:${hour}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h
}

function starsFor(key: string, hour: number, density: number): Star[] {
  const rand = mulberry32(seedFor(key, hour))
  const count = Math.round(4 + density * 6)
  return Array.from({ length: count }, () => ({
    x: rand() * 100,
    y: rand() * 100,
    size: rand() < 0.15 ? 2 : 1,
    opacity: 0.35 + rand() * 0.55 * density,
  }))
}

export function layoutDay(dayEvents: SkyEvent[], key: string, now: Date): SkyLayout {
  const isToday = dayKey(now) === key
  const nowHour = hoursIntoDay(now, key)

  const underway = isToday
    ? dayEvents.filter((e) => e.startDate < now && isStillAhead(e, now))
    : []
  const ahead = isToday ? dayEvents.filter((e) => e.startDate >= now) : dayEvents

  const startHours = ahead.map((e) => Math.floor(hoursIntoDay(e.startDate, key)))
  const { sunset } = sunTimes(easternInstant(key))
  const sunsetHour = sunset ? hoursIntoDay(sunset, key) : null

  // Today starts at now. Other days start a little before sunset, so the
  // sunset is always in view, or earlier if something is on earlier; empty
  // mornings aren't worth scrolling past.
  const beforeSunset = sunsetHour !== null ? Math.floor(sunsetHour) - SUNSET_LEAD_HOURS : DEFAULT_START_HOUR
  const first = isToday
    ? Math.floor(nowHour)
    : Math.max(EARLIEST_HOUR, Math.min(beforeSunset, ...startHours))
  const last = Math.min(LATEST_HOUR, Math.max(24, ...startHours.map((h) => h + 1)))

  const rows: SkyRow[] = []
  let moonPlaced = false
  for (let hour = first; hour < last; hour++) {
    const top = solarAltitude(easternInstant(key, hour))
    const bottom = solarAltitude(easternInstant(key, hour + 1))
    const mid = (top + bottom) / 2
    const darkness = Math.min(1, Math.max(0, (-mid - 9) / 9))
    const moon = !moonPlaced && top < -12
    if (moon) moonPlaced = true

    rows.push({
      hour,
      colorTop: skyColor(top),
      colorBottom: skyColor(bottom),
      night: isNightSky(mid),
      stars: hasStars(mid) ? starsFor(key, hour, darkness) : [],
      events: ahead.filter((e) => Math.floor(hoursIntoDay(e.startDate, key)) === hour),
      sunsetAt: sunsetHour !== null && sunsetHour >= hour && sunsetHour < hour + 1 ? sunsetHour - hour : null,
      nowAt: isToday && nowHour >= hour && nowHour < hour + 1 ? nowHour - hour : null,
      moon,
    })
  }

  // A day that never gets fully dark in the hours shown still gets its moon.
  if (!moonPlaced && rows.length > 0) rows[rows.length - 1].moon = true

  return { rows, underway, sunset }
}
