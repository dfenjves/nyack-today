/**
 * The almanac: a few sentences about a day in Nyack, written from the data.
 * Every claim is computed from the events, the sun and the moon; nothing is
 * invented. Pure; unit-tested.
 */
import type { SkyEvent } from './types'
import { moonPhase, sunTimes } from './sun'
import { addDays, clock, dayKey, easternInstant, easternParts, monthDay, weekdayName } from './time'
import { capitalize, litWords, numberWord, plural } from './words'

/** What tapping a note does. */
export type NoteAction =
  | { type: 'day'; key: string }
  | { type: 'free' }
  | { type: 'event'; id: string }
  | { type: 'new' }

export interface AlmanacNote {
  text: string
  action?: NoteAction
}

export interface Almanac {
  /** "Sunday, December 20." */
  dateline: string
  /** The paragraph under the dateline. */
  body: string
  notes: AlmanacNote[]
}

/** An event counts as "new" if it was first listed within this window. */
export const NEW_WINDOW_MS = 24 * 3_600_000

export function isNewListing(e: SkyEvent, now: Date): boolean {
  return !e.isRecurring && now.getTime() - e.createdAt.getTime() < NEW_WINDOW_MS
}

/** Events that belong to day `key` (by Eastern start date), soonest first. */
export function eventsOnDay(events: SkyEvent[], key: string): SkyEvent[] {
  return events
    .filter((e) => dayKey(e.startDate) === key)
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
}

/** Still worth showing: hasn't started, or is underway (ended in the future / started < 2 h ago). */
export function isStillAhead(e: SkyEvent, now: Date): boolean {
  if (e.startDate >= now) return true
  if (e.endDate) return e.endDate > now
  return now.getTime() - e.startDate.getTime() < 2 * 3_600_000
}

export function buildAlmanac(
  allEvents: SkyEvent[],
  key: string,
  now: Date,
  weekKeys: string[]
): Almanac {
  const todayKey = dayKey(now)
  const isToday = key === todayKey
  const dayStart = easternInstant(key)
  const { sunset } = sunTimes(dayStart)
  // The moon as it will be at 9 PM that night, when people are out under it.
  const moon = moonPhase(easternInstant(key, 21))

  const dayEvents = eventsOnDay(allEvents, key).filter((e) => !isToday || isStillAhead(e, now))
  const count = dayEvents.length
  const free = dayEvents.filter((e) => e.isFree).length

  const dateline = `${weekdayName(key)}, ${monthDay(key)}.`
  const sentences: string[] = []

  // Sun and moon.
  if (sunset) {
    const sunClause = isToday
      ? sunset > now
        ? `The sun sets at ${clock(sunset)}`
        : `The sun set at ${clock(sunset)}`
      : `Sunset at ${clock(sunset)}`
    sentences.push(`${sunClause}; the moon is a ${moon.name}, ${litWords(moon.illumination)}.`)
  }

  // What's on.
  const when = isToday ? (easternParts(now).hour >= 17 ? 'tonight' : 'today') : `on ${weekdayName(key)}`
  if (count === 0) {
    sentences.push(
      isToday
        ? `Nothing else is on the calendar ${when}.`
        : `Nothing is on the calendar ${when} yet.`
    )
  } else {
    const ahead = isToday ? `still ahead ${when}` : when
    let line = `${capitalize(numberWord(count))} ${plural(count, 'thing')} ${ahead}`
    if (free === count && count > 1) line += ', every one of them free'
    else if (free > 0) line += ` — ${numberWord(free)} of them free`
    sentences.push(`${line}.`)

    const last = dayEvents[dayEvents.length - 1]
    const lastHour = easternParts(last.startDate).hour
    if (count > 1 && lastHour >= 19) {
      sentences.push(`The last begins at ${clock(last.startDate)}.`)
    } else if (count === 1) {
      sentences.push(`It's ${last.title}, at ${clock(last.startDate)}.`)
    }
  }

  return { dateline, body: sentences.join(' '), notes: buildNotes(allEvents, key, now, weekKeys) }
}

function buildNotes(events: SkyEvent[], key: string, now: Date, weekKeys: string[]): AlmanacNote[] {
  const notes: AlmanacNote[] = []
  const upcoming = events.filter((e) => isStillAhead(e, now))

  // The busiest day ahead, if it isn't the one being looked at.
  const counts = weekKeys.map((k) => ({ key: k, n: eventsOnDay(upcoming, k).length }))
  const busiest = counts.reduce((best, c) => (c.n > best.n ? c : best), { key: '', n: 0 })
  if (busiest.n >= 3 && busiest.key !== key) {
    const name = busiest.key === addDays(dayKey(now), 1) ? 'Tomorrow' : weekdayName(busiest.key)
    notes.push({
      text: `${name} is the busiest day ahead — ${busiest.n} things.`,
      action: { type: 'day', key: busiest.key },
    })
  }

  // The only late thing tonight.
  const day = eventsOnDay(upcoming, key)
  const late = day.filter((e) => easternParts(e.startDate).hour >= 22)
  if (late.length === 1) {
    notes.push({
      text: `Only one thing starts after 10: ${late[0].title}.`,
      action: { type: 'event', id: late[0].id },
    })
  }

  // Freshly listed.
  const fresh = upcoming.filter((e) => isNewListing(e, now)).length
  if (fresh > 0) {
    notes.push({
      text: `${capitalize(numberWord(fresh))} ${plural(fresh, 'listing')} appeared since yesterday.`,
      action: { type: 'new' },
    })
  }

  // Free across the week.
  const freeWeek = upcoming.filter((e) => e.isFree).length
  if (freeWeek >= 3) {
    notes.push({
      text: `${capitalize(numberWord(freeWeek))} free things this week.`,
      action: { type: 'free' },
    })
  }

  return notes.slice(0, 3)
}
