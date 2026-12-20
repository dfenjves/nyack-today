/**
 * Tests for the pure helpers behind the code-review fixes: constant-time
 * secret comparison, the stale-event cleanup rule, event pagination,
 * public submission validation, and safe JSON-LD serialization.
 *
 * Run: npm test   (node --test via tsx)
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import type { Event } from '@prisma/client'
import { safeEqual } from '../src/lib/auth'
import { staleEventsWhere } from '../src/lib/utils/cleanup'
import { normalizePaging, paginateEvents, MAX_EVENTS_LIMIT } from '../src/lib/utils/events-query'
import { parseSubmissionInput } from '../src/lib/utils/submission-input'
import { serializeJsonLd } from '../src/lib/utils/json-ld'

// ─── safeEqual ───────────────────────────────────────────────────────────────

test('safeEqual matches only identical strings', () => {
  assert.equal(safeEqual('hunter2', 'hunter2'), true)
  assert.equal(safeEqual('hunter2', 'hunter3'), false)
  assert.equal(safeEqual('hunter2', 'hunter22'), false)
  assert.equal(safeEqual('hunter22', 'hunter2'), false)
  assert.equal(safeEqual('', 'x'), false)
})

test('safeEqual never authorizes a missing value', () => {
  assert.equal(safeEqual(null, 'x'), false)
  assert.equal(safeEqual(undefined, undefined), false)
  assert.equal(safeEqual('x', null), false)
})

// ─── staleEventsWhere ────────────────────────────────────────────────────────

test('cleanup never selects a recurring event by its first startDate', () => {
  const cutoff = new Date('2026-12-13T00:00:00Z')
  const where = staleEventsWhere(cutoff)
  const branches = where.OR as Array<Record<string, unknown>>

  const oneTime = branches.find((b) => b.isRecurring === false)
  const recurring = branches.find((b) => b.isRecurring === true)
  assert.ok(oneTime && recurring, 'both one-time and recurring branches exist')

  // Recurring events are judged only by when the recurrence ends, and one with
  // no end date (`not: null`) is never selected.
  assert.equal('startDate' in recurring, false)
  assert.deepEqual(recurring.recurrenceEndDate, { not: null, lt: cutoff })

  // One-time events must have started and ended before the cutoff.
  assert.deepEqual(oneTime.startDate, { lt: cutoff })
  assert.deepEqual(oneTime.OR, [{ endDate: null }, { endDate: { lt: cutoff } }])
})

// ─── pagination ──────────────────────────────────────────────────────────────

const ev = (id: string, iso: string, title = id): Event =>
  ({ id, title, venue: `Venue ${id}`, startDate: new Date(iso) }) as Event

test('normalizePaging coerces garbage and clamps the range', () => {
  assert.deepEqual(normalizePaging(NaN, NaN), { limit: 100, offset: 0 })
  assert.deepEqual(normalizePaging(undefined, undefined), { limit: 100, offset: 0 })
  assert.deepEqual(normalizePaging(-5, -5), { limit: 1, offset: 0 })
  assert.equal(normalizePaging(10_000, 0).limit, MAX_EVENTS_LIMIT)
  assert.deepEqual(normalizePaging(10.7, 3.2), { limit: 10, offset: 3 })
})

test('recurring instances are paged with everything else, not repeated per page', () => {
  const oneTime = [ev('a', '2026-12-21T20:00:00Z'), ev('c', '2026-12-23T20:00:00Z')]
  const recurring = [ev('r1', '2026-12-22T20:00:00Z'), ev('r2', '2026-12-24T20:00:00Z')]

  const page1 = paginateEvents(oneTime, recurring, 0, 2, 100)
  const page2 = paginateEvents(oneTime, recurring, 2, 2, 100)

  assert.deepEqual(page1.events.map((e) => e.id), ['a', 'r1'])
  assert.deepEqual(page2.events.map((e) => e.id), ['c', 'r2'])
  assert.equal(page1.hasMore, true)
  assert.equal(page2.hasMore, false)
})

test('hasMore is true when the one-time fetch came back full', () => {
  const oneTime = [ev('a', '2026-12-21T20:00:00Z'), ev('b', '2026-12-22T20:00:00Z')]
  // fetchedLimit 2 and 2 rows came back: the database may hold more.
  assert.equal(paginateEvents(oneTime, [], 0, 5, 2).hasMore, true)
})

// ─── submission input ────────────────────────────────────────────────────────

const NOW = new Date('2026-12-20T12:00:00Z')
const valid = {
  title: 'Jazz Night',
  startDate: '2026-12-30T20:00',
  venue: 'The Angel',
  submitterEmail: 'someone@example.com',
}

test('a minimal valid submission parses with defaults', () => {
  const result = parseSubmissionInput(valid, NOW)
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.value.city, 'Nyack')
  assert.equal(result.value.category, 'OTHER')
  assert.equal(result.value.isFree, false)
  assert.deepEqual(result.value.recurrenceDays, [])
})

test('malformed input is a 400-style error, not a throw', () => {
  for (const bad of [
    null,
    [],
    'string',
    { ...valid, startDate: 'next tuesday' },
    { ...valid, title: { $gt: '' } },
    { ...valid, submitterEmail: 'not-an-email' },
    { ...valid, category: 'NOPE' },
    { ...valid, isRecurring: true, recurrenceDays: [7] },
    { ...valid, isRecurring: true, recurrenceDays: ['1'] },
    { ...valid, title: 'x'.repeat(301) },
    { ...valid, startDate: '2026-01-01T20:00' }, // in the past
  ]) {
    const result = parseSubmissionInput(bad, NOW)
    assert.equal(result.ok, false, `expected rejection for ${JSON.stringify(bad)?.slice(0, 80)}`)
  }
})

test('only http(s) links are accepted; bare domains become https', () => {
  const js = parseSubmissionInput({ ...valid, sourceUrl: 'javascript:alert(1)' }, NOW)
  assert.equal(js.ok, false)

  const bare = parseSubmissionInput({ ...valid, sourceUrl: 'www.venue.com/show' }, NOW)
  assert.equal(bare.ok && bare.value.sourceUrl, 'https://www.venue.com/show')

  const port = parseSubmissionInput({ ...valid, sourceUrl: 'venue.com:8080/x' }, NOW)
  assert.equal(port.ok && port.value.sourceUrl, 'https://venue.com:8080/x')
})

test('recurring submissions may start in the past and dedupe their days', () => {
  const result = parseSubmissionInput(
    { ...valid, startDate: '2026-01-01T20:00', isRecurring: true, recurrenceDays: [3, 1, 3] },
    NOW
  )
  assert.equal(result.ok, true)
  if (result.ok) assert.deepEqual(result.value.recurrenceDays, [1, 3])
})

// ─── JSON-LD ─────────────────────────────────────────────────────────────────

test('serializeJsonLd cannot close the surrounding script tag', () => {
  const data = { name: '</script><script>alert(1)</script>', note: 'a & b \u2028' }
  const out = serializeJsonLd(data)
  assert.equal(out.includes('</script'), false)
  assert.equal(out.includes('<'), false)
  assert.deepEqual(JSON.parse(out), data)
})
