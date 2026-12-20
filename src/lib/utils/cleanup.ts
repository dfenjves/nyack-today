import type { Prisma } from '@prisma/client'

/**
 * Which events are safe to delete as "old". Pure (no database access) so both
 * cleanup paths — the daily scrape and POST /api/admin/cleanup — share one rule
 * and it can be unit-tested.
 *
 * A recurring event's `startDate` is only its *first* occurrence, so it must
 * never be judged by that alone: it is old only once its recurrence has ended
 * before the cutoff. A recurring event with no end date is never old.
 *
 * A one-time event is old once it both started and (if it has one) ended
 * before the cutoff, so multi-day events aren't removed while still running.
 */
export function staleEventsWhere(cutoff: Date): Prisma.EventWhereInput {
  return {
    OR: [
      {
        isRecurring: false,
        startDate: { lt: cutoff },
        OR: [{ endDate: null }, { endDate: { lt: cutoff } }],
      },
      {
        isRecurring: true,
        recurrenceEndDate: { not: null, lt: cutoff },
      },
    ],
  }
}
