import type { Metadata, Viewport } from 'next'
import type { Event } from '@prisma/client'
import SkyHome from '@/components/sky/SkyHome'
import { queryEvents } from '@/lib/utils/events-query'
import { decodeHtmlEntities } from '@/lib/utils/text'
import { dayFromParams, filtersFromParams } from '@/lib/sky/filters'
import { addDays, dayKey } from '@/lib/sky/time'
import type { WireSkyEvent } from '@/lib/sky/types'

export const dynamic = 'force-dynamic'

// Draw under the notch and home indicator; the sky handles the safe areas
// itself (.safe-x, env(safe-area-inset-bottom) on the week strip). The theme
// color starts at night and is updated to match the sky on the client.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#1c1b33',
}

export const metadata: Metadata = {
  alternates: {
    canonical: '/',
  },
}

interface HomePageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

function firstValues(params: Record<string, string | string[] | undefined>): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.entries(params).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])
  )
}

function toWire(e: Event): WireSkyEvent {
  return {
    id: e.id,
    title: decodeHtmlEntities(e.title),
    venue: decodeHtmlEntities(e.venue),
    city: e.city,
    startDate: e.startDate.toISOString(),
    endDate: e.endDate ? e.endDate.toISOString() : null,
    createdAt: e.createdAt.toISOString(),
    category: e.category,
    isFree: e.isFree,
    isFamilyFriendly: e.isFamilyFriendly,
    isNyackProper: e.isNyackProper,
    isMarquee: e.isMarquee,
    isRecurring: e.isRecurring,
    price: e.price,
    sourceName: e.sourceName,
    imageUrl: e.imageUrl,
  }
}

/**
 * The home page is the evening sky: one week of events, fetched once, with
 * day switching and the sentence filter handled on the client. The day and
 * filters live in the URL (?day=…&category=…), so links and back-navigation
 * restore the same view; the old ?date= tabs still work.
 */
export default async function Home({ searchParams }: HomePageProps) {
  const params = firstValues(await searchParams)
  const now = new Date()
  const today = dayKey(now)
  const weekKeys = Array.from({ length: 7 }, (_, i) => addDays(today, i))

  const events = await queryEvents({ dateFilter: 'week', limit: 100 }).catch((error): Event[] => {
    console.error('Home page events query failed:', error)
    return []
  })

  return (
    <SkyHome
      events={events.map(toWire)}
      weekKeys={weekKeys}
      initialDay={dayFromParams(params, now, weekKeys)}
      initialFilters={filtersFromParams(params)}
      serverNow={now.toISOString()}
    />
  )
}
