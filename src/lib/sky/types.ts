import type { Category } from '@prisma/client'

/** The slice of an Event the sky view needs, with dates revived. */
export interface SkyEvent {
  id: string
  title: string
  venue: string
  city: string
  startDate: Date
  endDate: Date | null
  category: Category
  isFree: boolean
  isFamilyFriendly: boolean
  isNyackProper: boolean
  isMarquee: boolean
  isRecurring: boolean
  price: string | null
  sourceName: string
  imageUrl: string | null
  createdAt: Date
}

/** The same, as it crosses the server → client boundary (dates as ISO strings). */
export type WireSkyEvent = Omit<SkyEvent, 'startDate' | 'endDate' | 'createdAt'> & {
  startDate: string
  endDate: string | null
  createdAt: string
}

export function reviveEvent(e: WireSkyEvent): SkyEvent {
  return {
    ...e,
    startDate: new Date(e.startDate),
    endDate: e.endDate ? new Date(e.endDate) : null,
    createdAt: new Date(e.createdAt),
  }
}
