import type { NextRequest } from 'next/server'

/**
 * Shared request authorization for admin and cron endpoints.
 *
 * Shared secrets in this app (there is no per-user identity):
 *  - ADMIN_PASSWORD, sent by the admin UI as the `x-admin-password` header.
 *  - CRON_SECRET (legacy fallbacks DIGEST_CRON_SECRET / SCRAPER_API_KEY), sent by
 *    Vercel cron as `Authorization: Bearer <secret>`.
 *  - SCRAPER_API_KEY, sent by the daily GitHub Actions scrape as `x-scraper-key`.
 *
 * Every check fails closed: an unset secret authorizes nobody.
 */

/**
 * Constant-time string comparison, so response timing doesn't leak how much of
 * a secret a guess got right. Pure JS (no node:crypto) so the edge middleware
 * can use it too.
 */
export function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const encoder = new TextEncoder()
  const x = encoder.encode(a)
  const y = encoder.encode(b)
  // Fold the length difference into the result rather than returning early.
  let diff = x.length ^ y.length
  for (let i = 0; i < x.length; i++) {
    diff |= x[i] ^ (y[i % (y.length || 1)] ?? 0)
  }
  return diff === 0
}

function cronSecret(): string | undefined {
  return process.env.CRON_SECRET || process.env.DIGEST_CRON_SECRET || process.env.SCRAPER_API_KEY
}

/** True when `value` equals the configured admin password. */
export function isAdminPassword(value: string | null | undefined): boolean {
  const adminPassword = process.env.ADMIN_PASSWORD
  return Boolean(adminPassword) && safeEqual(value, adminPassword)
}

/** True when the request carries the correct admin password header. */
export function isAdminAuthorized(request: NextRequest): boolean {
  return isAdminPassword(request.headers.get('x-admin-password'))
}

/** True when `authorization` is `Bearer <cron secret>`. */
export function isCronBearer(authorization: string | null | undefined): boolean {
  const secret = cronSecret()
  return Boolean(secret) && safeEqual(authorization, `Bearer ${secret}`)
}

/** True when the request carries a valid Vercel cron bearer secret. */
export function isCronAuthorized(request: NextRequest): boolean {
  return isCronBearer(request.headers.get('authorization'))
}

/** True when the request carries the GitHub Actions `x-scraper-key`. */
export function isScraperKeyAuthorized(request: NextRequest): boolean {
  const key = process.env.SCRAPER_API_KEY
  return Boolean(key) && safeEqual(request.headers.get('x-scraper-key'), key)
}

/**
 * True for either an authenticated admin or a valid cron caller. Use for
 * endpoints that both Vercel cron and a human admin may trigger (e.g. digests,
 * scheduled pushes).
 */
export function isCronOrAdminAuthorized(request: NextRequest): boolean {
  return isAdminAuthorized(request) || isCronAuthorized(request)
}
