import { Category } from '@prisma/client'
import { parseEasternTime } from './timezone'

/**
 * Validation for the public POST /api/submit-event body. Pure (no database
 * access) so it can be unit-tested. Anything malformed becomes a 400 with a
 * message the submit form can show, rather than a Prisma error and a 500.
 */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_ADDITIONAL_DATES = 60

const LIMITS = {
  title: 300,
  venue: 300,
  address: 500,
  city: 100,
  price: 100,
  description: 10_000,
  url: 2_000,
  email: 254,
} as const

export interface SubmissionInput {
  title: string
  description: string | null
  startDate: Date
  endDate: Date | null
  venue: string
  address: string | null
  city: string
  category: Category
  price: string | null
  isFree: boolean
  isFamilyFriendly: boolean
  sourceUrl: string | null
  imageUrl: string | null
  submitterEmail: string
  additionalDates: Date[]
  isRecurring: boolean
  recurrenceDays: number[]
  recurrenceEndDate: Date | null
}

export type ParseResult = { ok: true; value: SubmissionInput } | { ok: false; error: string }

class InputError extends Error {}

const MISSING_FIELDS = 'Missing required fields: title, startDate, venue, submitterEmail'

function requiredString(data: Record<string, unknown>, key: 'title' | 'venue' | 'submitterEmail'): string {
  const value = data[key]
  if (typeof value !== 'string' || !value.trim()) throw new InputError(MISSING_FIELDS)
  return checkLength(key === 'submitterEmail' ? 'email' : key, value.trim())
}

function optionalString(data: Record<string, unknown>, key: keyof typeof LIMITS): string | null {
  const value = data[key]
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') throw new InputError(`Invalid ${key}`)
  return checkLength(key, value.trim()) || null
}

function checkLength(key: keyof typeof LIMITS, value: string): string {
  if (value.length > LIMITS[key]) throw new InputError(`${key} is too long`)
  return value
}

function optionalHttpUrl(data: Record<string, unknown>, key: 'sourceUrl' | 'imageUrl'): string | null {
  const value = data[key]
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string' || value.length > LIMITS.url) throw new InputError(`Invalid ${key}`)
  const trimmed = value.trim()
  // Posters often print a bare domain ("www.venue.com"); treat that as https.
  // A colon followed by a digit is a port ("venue.com:8080"), not a scheme.
  const hasScheme = /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(trimmed)
  const withScheme = hasScheme ? trimmed : `https://${trimmed}`
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    throw new InputError(`Invalid ${key}: must be a full http(s) link`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new InputError(`Invalid ${key}: must be a full http(s) link`)
  }
  return url.toString()
}

/** Eastern "YYYY-MM-DDTHH:mm" → Date, or an InputError naming the field. */
function easternDate(value: unknown, field: string): Date {
  if (typeof value !== 'string') throw new InputError(`Invalid ${field}`)
  try {
    const date = parseEasternTime(value)
    if (Number.isNaN(date.getTime())) throw new Error('NaN')
    return date
  } catch {
    throw new InputError(`Invalid ${field}`)
  }
}

export function parseSubmissionInput(raw: unknown, now: Date = new Date()): ParseResult {
  try {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new InputError('Invalid request body')
    }
    const data = raw as Record<string, unknown>

    const title = requiredString(data, 'title')
    const venue = requiredString(data, 'venue')
    const email = requiredString(data, 'submitterEmail')
    if (!data.startDate) throw new InputError(MISSING_FIELDS)
    if (!EMAIL_REGEX.test(email)) {
      throw new InputError('Invalid email address')
    }

    let category: Category = Category.OTHER
    if (data.category !== undefined && data.category !== null && data.category !== '') {
      if (!Object.values(Category).includes(data.category as Category)) {
        throw new InputError('Invalid category')
      }
      category = data.category as Category
    }

    const isRecurring = data.isRecurring === true
    const startDate = easternDate(data.startDate, 'startDate')
    if (!isRecurring && startDate < now) {
      throw new InputError('Event date must be in the future')
    }

    const endDate =
      data.endDate === undefined || data.endDate === null || data.endDate === ''
        ? null
        : easternDate(data.endDate, 'endDate')

    let recurrenceDays: number[] = []
    let recurrenceEndDate: Date | null = null
    if (isRecurring) {
      if (!Array.isArray(data.recurrenceDays) || data.recurrenceDays.length === 0) {
        throw new InputError('Must select at least one day for recurring events')
      }
      if (!data.recurrenceDays.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) {
        throw new InputError('Invalid recurrence days')
      }
      recurrenceDays = [...new Set(data.recurrenceDays as number[])].sort((a, b) => a - b)

      if (data.recurrenceEndDate) {
        // Only the date matters for the recurrence end, so read it as midnight Eastern.
        recurrenceEndDate = easternDate(`${data.recurrenceEndDate}T00:00`, 'recurrenceEndDate')
        if (recurrenceEndDate <= startDate) {
          throw new InputError('Recurrence end date must be after start date')
        }
      }
    }

    const additionalDates: Date[] = []
    if (Array.isArray(data.additionalDates)) {
      if (data.additionalDates.length > MAX_ADDITIONAL_DATES) {
        throw new InputError('Too many additional dates')
      }
      for (const value of data.additionalDates) {
        if (typeof value === 'string' && value) {
          additionalDates.push(easternDate(value, 'additionalDates'))
        }
      }
    }

    return {
      ok: true,
      value: {
        title,
        description: optionalString(data, 'description'),
        startDate,
        endDate,
        venue,
        address: optionalString(data, 'address'),
        city: optionalString(data, 'city') ?? 'Nyack',
        category,
        price: optionalString(data, 'price'),
        isFree: data.isFree === true,
        isFamilyFriendly: data.isFamilyFriendly === true,
        sourceUrl: optionalHttpUrl(data, 'sourceUrl'),
        imageUrl: optionalHttpUrl(data, 'imageUrl'),
        submitterEmail: email,
        additionalDates,
        isRecurring,
        recurrenceDays,
        recurrenceEndDate,
      },
    }
  } catch (error) {
    if (error instanceof InputError) return { ok: false, error: error.message }
    throw error
  }
}
