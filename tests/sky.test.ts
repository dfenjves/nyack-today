/**
 * Tests for the evening-sky home page's pure logic: sun and moon, sky colors,
 * Eastern-time helpers, the almanac, and Drift.
 *
 * Run: npm test   (node --test via tsx)
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import type { Category } from '@prisma/client'
import { moonPhase, solarAltitude, sunTimes } from '../src/lib/sky/sun'
import { skyColor, isNightSky } from '../src/lib/sky/palette'
import { addDays, clock, dayKey, easternInstant, hoursIntoDay, hourLabel } from '../src/lib/sky/time'
import { buildAlmanac, eventsOnDay, isStillAhead } from '../src/lib/sky/almanac'
import { drift, driftReasons, favoriteCategories } from '../src/lib/sky/drift'
import type { SkyEvent } from '../src/lib/sky/types'
import { layoutDay } from '../src/lib/sky/layout'
import { skyMoment } from '../src/lib/sky/moment'
import { applyFilters, dayFromParams, filtersFromParams, toSearchParams, DEFAULT_FILTERS } from '../src/lib/sky/filters'

const minutesApart = (a: Date, b: Date) => Math.abs(a.getTime() - b.getTime()) / 60_000

// ─── sun & moon ──────────────────────────────────────────────────────────────

test('Nyack sunset near the winter solstice is about 4:32 PM EST', () => {
  const { sunset, sunrise } = sunTimes(easternInstant('2026-12-20'))
  assert.ok(sunset && sunrise)
  assert.ok(minutesApart(sunset, new Date('2026-12-20T21:32:00Z')) <= 3, sunset.toISOString())
  assert.ok(minutesApart(sunrise, new Date('2026-12-20T12:18:00Z')) <= 4, sunrise.toISOString())
})

test('Nyack sunset at the summer solstice is about 8:31 PM EDT', () => {
  const { sunset } = sunTimes(easternInstant('2026-06-21'))
  assert.ok(sunset)
  assert.ok(minutesApart(sunset, new Date('2026-06-22T00:31:00Z')) <= 4, sunset.toISOString())
})

test('the sun is high at midday and well below the horizon at midnight', () => {
  assert.ok(solarAltitude(easternInstant('2026-06-21', 13)) > 65)
  assert.ok(solarAltitude(easternInstant('2026-06-21', 0)) < -20)
})

test('moon phase matches known 2026 full and new moons', () => {
  assert.equal(moonPhase(new Date('2026-12-24T01:00:00Z')).name, 'full moon')
  assert.equal(moonPhase(new Date('2026-12-09T00:00:00Z')).name, 'new moon')
  assert.ok(moonPhase(new Date('2026-12-24T01:00:00Z')).illumination > 0.97)
})

// ─── palette ─────────────────────────────────────────────────────────────────

test('sky color runs from light day to dark night', () => {
  const lum = (hex: string) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16)
  const alts = [60, 20, 5, 0, -5, -10, -15, -30]
  const values = alts.map((a) => lum(skyColor(a)))
  for (let i = 1; i < values.length; i++) assert.ok(values[i] <= values[i - 1], `altitude ${alts[i]}`)
  assert.equal(isNightSky(10), false)
  assert.equal(isNightSky(-10), true)
})

// ─── time ────────────────────────────────────────────────────────────────────

test('Eastern day keys and instants round-trip across DST', () => {
  assert.equal(dayKey(new Date('2026-12-21T03:30:00Z')), '2026-12-20') // 10:30 PM EST
  assert.equal(easternInstant('2026-12-20', 20).toISOString(), '2026-12-21T01:00:00.000Z')
  assert.equal(easternInstant('2026-07-04', 20).toISOString(), '2026-07-05T00:00:00.000Z')
  // The spring-forward day still lands on the right wall-clock hour.
  assert.equal(easternInstant('2026-03-08', 12).toISOString(), '2026-03-08T16:00:00.000Z')
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(hoursIntoDay(new Date('2026-12-21T06:00:00Z'), '2026-12-20'), 25) // 1 AM next day
})

test('clock and hour labels read naturally', () => {
  assert.equal(clock(easternInstant('2026-12-20', 19, 30)), '7:30pm')
  assert.equal(clock(easternInstant('2026-12-20', 12)), 'noon')
  assert.equal(clock(easternInstant('2026-12-20', 9)), '9am')
  assert.equal(hourLabel(24), 'midnight')
  assert.equal(hourLabel(25), '1 am')
})

// ─── almanac ─────────────────────────────────────────────────────────────────

let n = 0
function ev(key: string, hour: number, overrides: Partial<SkyEvent> = {}): SkyEvent {
  n++
  return {
    id: `e${n}`,
    title: `Event ${n}`,
    venue: 'Venue',
    city: 'Nyack',
    startDate: easternInstant(key, hour),
    endDate: null,
    category: 'MUSIC',
    isFree: false,
    isFamilyFriendly: false,
    isNyackProper: true,
    isMarquee: false,
    isRecurring: false,
    price: null,
    sourceName: 'Test',
    imageUrl: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  }
}

const TODAY = '2026-12-20'
const NOW = easternInstant(TODAY, 18) // 6 PM, after sunset
const WEEK = Array.from({ length: 7 }, (_, i) => addDays(TODAY, i))

test('the almanac describes what is still ahead tonight', () => {
  const events = [
    ev(TODAY, 15), // already over (started 3 h ago, no end)
    ev(TODAY, 19, { isFree: true }),
    ev(TODAY, 20),
    ev(TODAY, 22, { title: 'Late Set' }),
  ]
  const a = buildAlmanac(events, TODAY, NOW, WEEK)
  assert.equal(a.dateline, 'Sunday, December 20.')
  assert.match(a.body, /The sun set at 4:3\dpm/)
  assert.match(a.body, /Three things still ahead tonight — one of them free\./)
  assert.match(a.body, /The last begins at 10pm\./)
  assert.ok(a.notes.some((note) => note.text === 'Only one thing starts after 10: Late Set.'))
})

test('the almanac points to the busiest day ahead', () => {
  const friday = addDays(TODAY, 5)
  const events = [ev(TODAY, 20), ev(friday, 18), ev(friday, 19), ev(friday, 20)]
  const a = buildAlmanac(events, TODAY, NOW, WEEK)
  const note = a.notes.find((x) => x.action?.type === 'day')
  assert.equal(note?.text, 'Friday is the busiest day ahead — 3 things.')
  assert.deepEqual(note?.action, { type: 'day', key: friday })
})

test('an empty day says so plainly', () => {
  const a = buildAlmanac([], addDays(TODAY, 2), NOW, WEEK)
  assert.match(a.body, /Nothing is on the calendar on Tuesday yet\./)
})

test('underway events stay; finished ones drop off', () => {
  assert.equal(isStillAhead(ev(TODAY, 17), NOW), true) // started an hour ago
  assert.equal(isStillAhead(ev(TODAY, 15), NOW), false)
  assert.equal(isStillAhead(ev(TODAY, 10, { endDate: easternInstant(TODAY, 21) }), NOW), true)
  assert.equal(eventsOnDay([ev(addDays(TODAY, 1), 1), ev(TODAY, 23)], TODAY).length, 1)
})

// ─── drift ───────────────────────────────────────────────────────────────────

test('favoriteCategories ranks by frequency', () => {
  const trail: Category[] = ['MUSIC', 'COMEDY', 'MUSIC', 'THEATER', 'MUSIC', 'COMEDY']
  assert.deepEqual(favoriteCategories(trail), ['MUSIC', 'COMEDY'])
})

test('drift leans away from the trail', () => {
  const music = Array.from({ length: 5 }, () => ev(addDays(TODAY, 3), 20, { category: 'MUSIC' }))
  const chess = ev(addDays(TODAY, 3), 20, { category: 'SPORTS_RECREATION' })
  const trail: Category[] = ['MUSIC', 'MUSIC', 'MUSIC']
  // With 5 music events at weight 1 and one non-music at weight 3, the
  // non-music event takes 3/8 of the range: random 0.9 lands on it (last).
  const pick = drift([...music, chess], NOW, trail, new Set(), () => 0.9)
  assert.equal(pick?.event.id, chess.id)
  assert.equal(pick?.reasons[0], "You've mostly been looking at music. This is sports & recreation.")
})

test('drift explains itself only with true things', () => {
  const soonFree = ev(TODAY, 18, { isFree: true, startDate: new Date(NOW.getTime() + 25 * 60_000) })
  assert.deepEqual(driftReasons(soonFree, NOW, []), ['It starts in 25 minutes.', 'It costs nothing.'])
  assert.deepEqual(driftReasons(ev(addDays(TODAY, 4), 20), NOW, []), ['No reason at all. That’s the point.'])
  assert.equal(drift([], NOW, [], new Set()), null)
})

// ─── layout ──────────────────────────────────────────────────────────────────

test('tonight starts at now and runs to midnight, darkening as it goes', () => {
  const events = [ev(TODAY, 17, { endDate: easternInstant(TODAY, 21) }), ev(TODAY, 19), ev(TODAY, 19, { title: 'b' })]
  const sky = layoutDay(eventsOnDay(events, TODAY), TODAY, NOW)
  assert.equal(sky.rows[0].hour, 18)
  assert.equal(sky.rows[sky.rows.length - 1].hour, 23)
  assert.equal(sky.rows[0].nowAt, 0)
  assert.equal(sky.underway.length, 1)
  assert.equal(sky.rows.find((r) => r.hour === 19)?.events.length, 2)
  assert.equal(sky.rows.filter((r) => r.moon).length, 1)
  assert.ok(sky.rows[sky.rows.length - 1].night)
  assert.ok(sky.rows[sky.rows.length - 1].stars.length > 0)
})

test('another day shows its sunset and stretches past midnight for late events', () => {
  const key = addDays(TODAY, 2)
  const sky = layoutDay([ev(key, 11), ev(key, 25)], key, NOW)
  assert.equal(sky.rows[0].hour, 11) // the first event, earlier than sunset - 2
  assert.equal(layoutDay([ev(key, 19)], key, NOW).rows[0].hour, 14) // sunset 4:3x - 2
  assert.equal(sky.rows[sky.rows.length - 1].hour, 25)
  const sunsetRow = sky.rows.find((r) => r.sunsetAt !== null)
  assert.equal(sunsetRow?.hour, 16)
  assert.equal(sky.rows.some((r) => r.nowAt !== null), false)
})

test('stars are stable between renders', () => {
  const a = layoutDay([], addDays(TODAY, 1), NOW).rows.at(-1)?.stars
  const b = layoutDay([], addDays(TODAY, 1), NOW).rows.at(-1)?.stars
  assert.deepEqual(a, b)
})

// ─── filters ─────────────────────────────────────────────────────────────────

test('filters apply and round-trip through the URL', () => {
  const f = filtersFromParams({ category: 'COMEDY', free: 'true', nyackOnly: 'true' })
  assert.deepEqual(f, { category: 'COMEDY', price: 'free', audience: 'anyone', place: 'nyack' })
  assert.equal(filtersFromParams({ category: 'BOGUS' }).category, 'ALL')
  const events = [ev(TODAY, 20, { category: 'COMEDY', isFree: true }), ev(TODAY, 20, { category: 'COMEDY' })]
  assert.equal(applyFilters(events, f).length, 1)
  assert.equal(toSearchParams(TODAY, TODAY, DEFAULT_FILTERS).toString(), '')
  assert.equal(toSearchParams('2026-12-22', TODAY, f).toString(), 'day=2026-12-22&category=COMEDY&free=true&nyackOnly=true')
})

test('old date tabs map onto days', () => {
  assert.equal(dayFromParams({ date: 'tomorrow' }, NOW, WEEK), '2026-12-21')
  assert.equal(dayFromParams({ date: 'weekend' }, NOW, WEEK), TODAY) // Sunday is the weekend
  assert.equal(dayFromParams({ date: 'weekend' }, easternInstant('2026-12-22', 12), WEEK), '2026-12-26')
  assert.equal(dayFromParams({ day: '2026-12-23' }, NOW, WEEK), '2026-12-23')
  assert.equal(dayFromParams({ day: '2027-05-01' }, NOW, WEEK), TODAY) // outside the week
})

// ─── moment ──────────────────────────────────────────────────────────────────


test('the event page describes the light at start time', () => {
  assert.match(skyMoment(easternInstant(TODAY, 12)).phrase, /^In daylight\. Sunset that day is at 4:3\dpm\.$/)
  assert.equal(skyMoment(easternInstant(TODAY, 16, 15)).phrase, 'In the golden hour, as the sun gets low.')
  assert.equal(skyMoment(easternInstant(TODAY, 19, 30)).phrase, 'About three hours after sunset, under a waxing gibbous.')
  assert.equal(skyMoment(easternInstant(TODAY, 19, 30)).night, true)
})
