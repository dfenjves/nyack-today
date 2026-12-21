/**
 * The sentence filter: "Show me [anything], at [any price], for [anyone],
 * [in or near Nyack]." Pure helpers for applying filters and keeping them in
 * the URL. The query parameters match the old home page's, so existing links
 * and the weekly digest's links keep working.
 */
import { Category } from '@prisma/client'
import type { SkyEvent } from './types'
import { addDays, dayKey, easternParts } from './time'

export interface SkyFilters {
  category: Category | 'ALL'
  price: 'any' | 'free'
  audience: 'anyone' | 'family'
  place: 'all' | 'nyack' | 'nearby'
}

export const DEFAULT_FILTERS: SkyFilters = {
  category: 'ALL',
  price: 'any',
  audience: 'anyone',
  place: 'all',
}

export function applyFilters(events: SkyEvent[], f: SkyFilters): SkyEvent[] {
  return events.filter(
    (e) =>
      (f.category === 'ALL' || e.category === f.category) &&
      (f.price === 'any' || e.isFree) &&
      (f.audience === 'anyone' || e.isFamilyFriendly) &&
      (f.place === 'all' || (f.place === 'nyack' ? e.isNyackProper : !e.isNyackProper))
  )
}

export function isDefaultFilters(f: SkyFilters): boolean {
  return (
    f.category === DEFAULT_FILTERS.category &&
    f.price === DEFAULT_FILTERS.price &&
    f.audience === DEFAULT_FILTERS.audience &&
    f.place === DEFAULT_FILTERS.place
  )
}

type Params = Record<string, string | undefined>

export function filtersFromParams(p: Params): SkyFilters {
  const category = p.category && (Object.values(Category) as string[]).includes(p.category)
    ? (p.category as Category)
    : 'ALL'
  return {
    category,
    price: p.free === 'true' ? 'free' : 'any',
    audience: p.familyFriendly === 'true' ? 'family' : 'anyone',
    place: p.nyackOnly === 'true' ? 'nyack' : p.nearbyOnly === 'true' ? 'nearby' : 'all',
  }
}

/**
 * Which day to open on. `?day=YYYY-MM-DD` wins if it's within the week shown;
 * the old `?date=` tabs map onto days (weekend → the coming Saturday).
 */
export function dayFromParams(p: Params, now: Date, weekKeys: string[]): string {
  const today = dayKey(now)
  if (p.day && weekKeys.includes(p.day)) return p.day
  switch (p.date) {
    case 'tomorrow':
      return addDays(today, 1)
    case 'weekend': {
      const wd = easternParts(now).weekday
      return wd === 0 || wd === 6 ? today : addDays(today, 6 - wd)
    }
    default:
      return today
  }
}

export function toSearchParams(day: string, today: string, f: SkyFilters): URLSearchParams {
  const q = new URLSearchParams()
  if (day !== today) q.set('day', day)
  if (f.category !== 'ALL') q.set('category', f.category)
  if (f.price === 'free') q.set('free', 'true')
  if (f.audience === 'family') q.set('familyFriendly', 'true')
  if (f.place === 'nyack') q.set('nyackOnly', 'true')
  if (f.place === 'nearby') q.set('nearbyOnly', 'true')
  return q
}
