import { NextRequest, NextResponse } from 'next/server'
import { Category } from '@prisma/client'
import { DateFilter } from '@/lib/utils/dates'
import { queryEventsPage, normalizePaging } from '@/lib/utils/events-query'

/**
 * GET /api/events
 * Fetch events with filtering
 *
 * Query params:
 * - date: DateFilter ('tonight' | 'tomorrow' | 'weekend' | 'week' | 'month' | 'custom')
 * - customStart, customEnd: ISO date strings, required when date=custom (customEnd defaults to customStart)
 * - category: Category enum value
 * - free: 'true' to show only free events
 * - familyFriendly: 'true' to show only family-friendly events
 * - nyackOnly: 'true' to show only Nyack-proper events
 * - nearbyOnly: 'true' to show only nearby (non-Nyack) events
 * - limit: Max number of events (default 100, max 200)
 * - offset: Pagination offset (default 0)
 *
 * Pages are cut after one-time events and recurring occurrences are merged, so
 * paging with offset never repeats an event and `hasMore` is accurate.
 */
/** A Date from a query param, or null when it's missing or unparseable. */
function parseDateParam(value: string | null): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)

    const dateFilter = searchParams.get('date') as DateFilter | null
    const category = searchParams.get('category') as Category | null
    const free = searchParams.get('free') === 'true'
    const familyFriendly = searchParams.get('familyFriendly') === 'true'
    const nyackOnly = searchParams.get('nyackOnly') === 'true'
    const nearbyOnly = searchParams.get('nearbyOnly') === 'true'
    const marqueeOnly = searchParams.get('marquee') === 'true'
    const { limit, offset } = normalizePaging(
      searchParams.has('limit') ? Number(searchParams.get('limit')) : undefined,
      searchParams.has('offset') ? Number(searchParams.get('offset')) : undefined
    )

    const customStartParam = searchParams.get('customStart')
    const customEndParam = searchParams.get('customEnd')
    const customDate = dateFilter === 'custom' ? parseDateParam(customStartParam) : null
    const customEndDate = dateFilter === 'custom' ? parseDateParam(customEndParam) : null

    const { events, hasMore } = await queryEventsPage({
      dateFilter,
      customDate,
      customEndDate,
      category,
      free,
      familyFriendly,
      nyackOnly,
      nearbyOnly,
      marqueeOnly,
      limit,
      offset,
    })

    const response = NextResponse.json({
      events,
      pagination: {
        total: offset + events.length,
        limit,
        offset,
        hasMore,
      },
    })

    // Cache for 60 seconds at the CDN, serve stale for up to 5 minutes while revalidating
    response.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')

    return response
  } catch (error) {
    console.error('Events API error:', error)
    return NextResponse.json({ error: 'Failed to fetch events' }, { status: 500 })
  }
}
