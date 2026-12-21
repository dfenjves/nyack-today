/**
 * Drift: one thing you probably wouldn't have picked yourself.
 *
 * The pick is random but leans away from the categories you've been tapping
 * (your "trail", kept in localStorage on the device, never sent anywhere), and
 * toward things that are free, starting soon, or newly listed. It explains
 * itself with reasons drawn only from the event's real attributes.
 *
 * Pure (the random source is injected); unit-tested.
 */
import type { Category } from '@prisma/client'
import { categoryLabels } from '@/lib/utils/categories'
import type { SkyEvent } from './types'
import { isNewListing } from './almanac'
import { dayKey } from './time'

export interface DriftPick {
  event: SkyEvent
  reasons: string[]
}

/** The categories someone has been tapping most, most frequent first. */
export function favoriteCategories(trail: Category[], top = 2): Category[] {
  const counts = new Map<Category, number>()
  for (const c of trail) counts.set(c, (counts.get(c) ?? 0) + 1)
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, top)
    .map(([c]) => c)
}

/** A trail must be this long before Drift claims to know your habits. */
const TRAIL_CONFIDENCE = 3
const SOON_MS = 3 * 3_600_000

function lower(label: string): string {
  return label.toLowerCase()
}

export function driftWeight(
  e: SkyEvent,
  now: Date,
  favorites: Category[],
  recentlyDrifted: ReadonlySet<string>
): number {
  let w = 1
  if (favorites.length > 0 && !favorites.includes(e.category)) w += 2
  if (e.isFree) w += 1
  const untilStart = e.startDate.getTime() - now.getTime()
  if (untilStart >= 0 && untilStart <= SOON_MS) w += 1.5
  if (isNewListing(e, now)) w += 0.5
  if (recentlyDrifted.has(e.id)) w *= 0.05
  return w
}

export function driftReasons(e: SkyEvent, now: Date, trail: Category[]): string[] {
  const reasons: string[] = []
  const favorites = favoriteCategories(trail, 1)

  if (trail.length >= TRAIL_CONFIDENCE && favorites[0] && favorites[0] !== e.category) {
    reasons.push(
      `You've mostly been looking at ${lower(categoryLabels[favorites[0]])}. This is ${lower(
        categoryLabels[e.category]
      )}.`
    )
  }

  const minutes = Math.round((e.startDate.getTime() - now.getTime()) / 60_000)
  if (minutes >= 0 && minutes <= 180 && dayKey(e.startDate) === dayKey(now)) {
    reasons.push(
      minutes < 60 ? `It starts in ${minutes} minutes.` : `It starts in about ${Math.round(minutes / 60)} ${minutes < 90 ? 'hour' : 'hours'}.`
    )
  }
  if (e.isFree) reasons.push('It costs nothing.')
  if (isNewListing(e, now)) reasons.push('It was listed in the last day.')
  if (e.isRecurring) reasons.push('It happens every week, so it could become a habit.')
  if (e.isFamilyFriendly && reasons.length < 2) reasons.push('Bring anyone.')
  if (reasons.length === 0) reasons.push('No reason at all. That’s the point.')

  return reasons.slice(0, 2)
}

/**
 * Pick one event, weighted as above. `random` returns [0, 1); pass a seeded
 * function in tests. Returns null when there's nothing to pick.
 */
export function drift(
  candidates: SkyEvent[],
  now: Date,
  trail: Category[],
  recentlyDrifted: ReadonlySet<string>,
  random: () => number = Math.random
): DriftPick | null {
  if (candidates.length === 0) return null
  const favorites = trail.length >= TRAIL_CONFIDENCE ? favoriteCategories(trail) : []
  const weights = candidates.map((e) => driftWeight(e, now, favorites, recentlyDrifted))
  const total = weights.reduce((a, b) => a + b, 0)

  let r = random() * total
  let chosen = candidates[candidates.length - 1]
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i]
    if (r < 0) {
      chosen = candidates[i]
      break
    }
  }
  return { event: chosen, reasons: driftReasons(chosen, now, trail) }
}
