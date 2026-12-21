/**
 * Eastern-time helpers for the sky view. Everything is keyed to Nyack's local
 * calendar day and hour, regardless of the server's or visitor's timezone.
 * Pure; unit-tested.
 */

export const TZ = 'America/New_York'

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  weekday: 'short',
})

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export interface EasternParts {
  year: number
  month: number // 1-12
  day: number
  hour: number // 0-23
  minute: number
  weekday: number // 0 = Sunday
}

export function easternParts(date: Date): EasternParts {
  const parts = partsFormatter.formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')) % 24,
    minute: Number(get('minute')),
    weekday: WEEKDAYS.indexOf(get('weekday')),
  }
}

/** "YYYY-MM-DD" of the Eastern calendar day `date` falls on. */
export function dayKey(date: Date): string {
  const { year, month, day } = easternParts(date)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** The instant of Eastern wall-clock `hour` (may exceed 23) on day `key`. */
export function easternInstant(key: string, hour = 0, minute = 0): Date {
  const [y, m, d] = key.split('-').map(Number)
  // Guess as if Eastern were UTC, then correct by the actual offset at that
  // instant; a second pass settles DST-transition days.
  const naive = Date.UTC(y, m - 1, d, hour, minute)
  let guess = naive
  for (let i = 0; i < 2; i++) {
    const p = easternParts(new Date(guess))
    const seen = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
    guess += naive - seen
  }
  return new Date(guess)
}

/** Day key `n` days after `key`. */
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return t.toISOString().slice(0, 10)
}

/**
 * Hours since midnight Eastern of day `key`, as a fraction (20.5 = 8:30 PM).
 * Times after midnight continue past 24 so a 1 AM end reads as 25.
 */
export function hoursIntoDay(date: Date, key: string): number {
  return (date.getTime() - easternInstant(key).getTime()) / 3_600_000
}

export function weekdayName(key: string, style: 'long' | 'short' | 'narrow' = 'long'): string {
  return easternInstant(key, 12).toLocaleDateString('en-US', { weekday: style, timeZone: TZ })
}

export function monthDay(key: string): string {
  return easternInstant(key, 12).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: TZ,
  })
}

/** "7:30" / "7" / "noon" style clock text, with "pm"/"am" when `withMeridiem`. */
export function clock(date: Date, withMeridiem = true): string {
  const { hour, minute } = easternParts(date)
  if (hour === 12 && minute === 0) return 'noon'
  if (hour === 0 && minute === 0) return 'midnight'
  const h = hour % 12 || 12
  const m = minute ? `:${String(minute).padStart(2, '0')}` : ''
  return withMeridiem ? `${h}${m}${hour < 12 ? 'am' : 'pm'}` : `${h}${m}`
}

/** Hour label for the sky's margin: "4 pm", "midnight", "1 am". */
export function hourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24
  if (h === 0) return 'midnight'
  if (h === 12) return 'noon'
  return `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`
}
