import { prisma } from '@/lib/db'
import { Category, Event } from '@prisma/client'
import { getDateRange, getCustomDateRange, getToday, DateFilter } from '@/lib/utils/dates'
import { areEventsDuplicates } from '@/lib/scrapers/utils'
import { generateRecurringInstances } from '@/lib/utils/recurrence'

export interface EventQueryOptions {
  dateFilter?: DateFilter | null
  customDate?: Date | null
  customEndDate?: Date | null
  category?: Category | null
  free?: boolean
  familyFriendly?: boolean
  nyackOnly?: boolean
  nearbyOnly?: boolean
  marqueeOnly?: boolean
  /** Page size; defaults to DEFAULT_EVENTS_LIMIT, capped at MAX_EVENTS_LIMIT. */
  limit?: number
  offset?: number
}

/** Page size when the caller gives none, and the most one call may ask for. */
export const DEFAULT_EVENTS_LIMIT = 100
export const MAX_EVENTS_LIMIT = 200
export const MAX_EVENTS_OFFSET = 2000

/** Coerce a possibly-missing/garbage limit and offset into safe integers. */
export function normalizePaging(limit?: number, offset?: number): { limit: number; offset: number } {
  const l = Number.isFinite(limit) ? Math.floor(limit as number) : DEFAULT_EVENTS_LIMIT
  const o = Number.isFinite(offset) ? Math.floor(offset as number) : 0
  return {
    limit: Math.min(Math.max(l, 1), MAX_EVENTS_LIMIT),
    offset: Math.min(Math.max(o, 0), MAX_EVENTS_OFFSET),
  }
}

export interface EventsPage {
  events: Event[]
  hasMore: boolean
}

/**
 * Merge one-time events with materialized recurring instances, then take one
 * page in chronological order.
 *
 * `oneTimeEvents` must be the first `fetchedLimit` one-time events in the
 * window (offset 0); if that many came back there may be more in the database,
 * so the page reports `hasMore`. Recurring instances are always complete for
 * the window. Slicing after the merge is what keeps recurring instances from
 * being repeated on every page.
 */
export function paginateEvents(
  oneTimeEvents: Event[],
  recurringInstances: Event[],
  offset: number,
  limit: number,
  fetchedLimit: number
): EventsPage {
  const merged = deduplicateEvents(
    [...oneTimeEvents, ...recurringInstances].sort(
      (a, b) => a.startDate.getTime() - b.startDate.getTime()
    )
  )
  return {
    events: merged.slice(offset, offset + limit),
    hasMore: merged.length > offset + limit || oneTimeEvents.length >= fetchedLimit,
  }
}

// Exported so /admin/pulse counts events the same way the public site shows them.
export function deduplicateEvents(events: Event[]): Event[] {
  const deduplicated: Event[] = []
  for (const event of events) {
    const isDuplicate = deduplicated.some(existing =>
      areEventsDuplicates(
        event.title, event.venue, event.startDate,
        existing.title, existing.venue, existing.startDate,
      )
    )
    if (!isDuplicate) deduplicated.push(event)
  }
  return deduplicated
}

// Recurring-instance stable ids are formatted as `${parentId}-${YYYY-MM-DD}` in
// generateRecurringInstances(). cuids never contain hyphens, so a trailing
// `-YYYY-MM-DD` unambiguously marks a recurring occurrence.
const RECURRING_ID_PATTERN = /^(.+)-(\d{4}-\d{2}-\d{2})$/

/**
 * Resolve a single event by its stable id as returned from /api/events.
 *
 * Two id shapes are supported and must stay in sync with the ids emitted by
 * queryEvents():
 *  - A one-time event: the Prisma cuid.
 *  - A recurring occurrence: `${parentId}-${YYYY-MM-DD}`, materialized on the fly.
 *
 * Returns null for hidden/missing events and for dates that are not a valid
 * occurrence of a recurring event (callers should surface this as a 404).
 */
export async function getEventByStableId(stableId: string): Promise<Event | null> {
  const match = stableId.match(RECURRING_ID_PATTERN)

  if (match) {
    const [, parentId, date] = match
    const parent = await prisma.event.findUnique({ where: { id: parentId } })

    if (parent && !parent.isHidden && parent.isRecurring) {
      // Regenerate occurrences in a window around the target UTC day and match by
      // exact id so we reuse the same synthesis logic that produced the id. The
      // window spans +/- a day because the id suffix is the instance's UTC date,
      // which can differ from its Eastern calendar date for late-evening events.
      const target = new Date(`${date}T00:00:00.000Z`)
      const rangeStart = new Date(target.getTime() - 24 * 60 * 60 * 1000)
      const rangeEnd = new Date(target.getTime() + 2 * 24 * 60 * 60 * 1000)
      const instance = generateRecurringInstances(parent, rangeStart, rangeEnd).find(
        (i) => i.id === stableId
      )
      if (instance) return instance
    }

    // Matched the recurring shape but not a real occurrence — treat as not found
    // rather than falling through to a (guaranteed-null) direct lookup.
    return null
  }

  const event = await prisma.event.findUnique({ where: { id: stableId } })
  if (!event || event.isHidden) return null
  return event
}

export async function queryEvents(options: EventQueryOptions = {}): Promise<Event[]> {
  return (await queryEventsPage(options)).events
}

/** queryEvents() plus whether a further page exists, for the paginated API. */
export async function queryEventsPage(options: EventQueryOptions = {}): Promise<EventsPage> {
  const {
    dateFilter,
    customDate,
    customEndDate,
    category,
    free,
    familyFriendly,
    nyackOnly,
    nearbyOnly,
    marqueeOnly,
  } = options
  const { limit, offset } = normalizePaging(options.limit, options.offset)
  // Enough one-time events to fill this page even if every recurring instance
  // sorts after them; +1 so a full page can tell there's more.
  const fetchedLimit = offset + limit + 1

  const where: Record<string, unknown> = { isHidden: false }

  const { start, end } = (() => {
    if (dateFilter === 'custom' && customDate) return getCustomDateRange(customDate, customEndDate ?? customDate)
    if (dateFilter && dateFilter !== 'custom') return getDateRange(dateFilter)
    return { start: getToday(), end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) }
  })()

  if (dateFilter === 'custom' && customDate) {
    where.startDate = { gte: start, lte: end }
  } else if (dateFilter && dateFilter !== 'custom') {
    where.startDate = { gte: start, lte: end }
  } else {
    where.startDate = { gte: new Date() }
  }

  if (category && Object.values(Category).includes(category)) where.category = category
  if (free) where.isFree = true
  if (familyFriendly) where.isFamilyFriendly = true
  if (nyackOnly) where.isNyackProper = true
  else if (nearbyOnly) where.isNyackProper = false
  if (marqueeOnly) where.isMarquee = true

  // Recurring events get their own date condition below.
  const baseFilters = { ...where }
  delete baseFilters.startDate

  const [oneTimeEvents, recurringEvents] = await Promise.all([
    prisma.event.findMany({
      where: { ...where, isRecurring: false },
      orderBy: { startDate: 'asc' },
      take: fetchedLimit,
    }),
    prisma.event.findMany({
      where: {
        ...baseFilters,
        isRecurring: true,
        startDate: { lte: end },
        OR: [
          { recurrenceEndDate: { gte: start } },
          { recurrenceEndDate: null },
        ],
      },
      orderBy: { startDate: 'asc' },
    }),
  ])

  const recurringInstances = recurringEvents.flatMap(event =>
    generateRecurringInstances(event, start, end)
  )

  return paginateEvents(oneTimeEvents, recurringInstances, offset, limit, fetchedLimit)
}
