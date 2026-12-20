/**
 * The sun and moon over Nyack. Pure functions (no I/O), unit-tested.
 *
 * Solar position follows the NOAA spreadsheet approximation, which is good to
 * well under a minute for sunrise/sunset at Nyack's latitude — far finer than
 * the sky gradient needs. The moon's phase comes from its mean synodic month,
 * accurate to a few hours, which is plenty for "waxing crescent, 1 in 4 lit".
 */

export const NYACK = { lat: 41.0907, lon: -73.9179 } as const

const RAD = Math.PI / 180
const DAY_MS = 86_400_000

/** Sun's altitude above the horizon in degrees at `date`, seen from `lat`/`lon`. */
export function solarAltitude(date: Date, lat: number = NYACK.lat, lon: number = NYACK.lon): number {
  const jd = date.getTime() / DAY_MS + 2440587.5
  const t = (jd - 2451545) / 36525 // Julian centuries since J2000

  const meanLong = (280.46646 + t * (36000.76983 + 0.0003032 * t)) % 360
  const meanAnom = 357.52911 + t * (35999.05029 - 0.0001537 * t)
  const ecc = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)
  const center =
    Math.sin(meanAnom * RAD) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * meanAnom * RAD) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * meanAnom * RAD) * 0.000289
  const trueLong = meanLong + center
  const omega = 125.04 - 1934.136 * t
  const appLong = trueLong - 0.00569 - 0.00478 * Math.sin(omega * RAD)
  const obliq =
    23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 +
    0.00256 * Math.cos(omega * RAD)
  const decl = Math.asin(Math.sin(obliq * RAD) * Math.sin(appLong * RAD))

  const y = Math.tan((obliq / 2) * RAD) ** 2
  const eqTime =
    4 / RAD *
    (y * Math.sin(2 * meanLong * RAD) -
      2 * ecc * Math.sin(meanAnom * RAD) +
      4 * ecc * y * Math.sin(meanAnom * RAD) * Math.cos(2 * meanLong * RAD) -
      0.5 * y * y * Math.sin(4 * meanLong * RAD) -
      1.25 * ecc * ecc * Math.sin(2 * meanAnom * RAD))

  const utcMinutes = (date.getTime() % DAY_MS + DAY_MS) % DAY_MS / 60_000
  const trueSolarTime = (((utcMinutes + eqTime + 4 * lon) % 1440) + 1440) % 1440
  const hourAngle = trueSolarTime / 4 - 180

  const cosZenith =
    Math.sin(lat * RAD) * Math.sin(decl) +
    Math.cos(lat * RAD) * Math.cos(decl) * Math.cos(hourAngle * RAD)
  return 90 - Math.acos(Math.min(1, Math.max(-1, cosZenith))) / RAD
}

/** Altitude at which the sun's upper limb touches the horizon (refraction included). */
const HORIZON = -0.833

/**
 * Sunrise and sunset within the 24 h starting at `dayStart`, found by scanning
 * minute by minute (1,440 cheap evaluations) for the horizon crossings.
 */
export function sunTimes(dayStart: Date): { sunrise: Date | null; sunset: Date | null } {
  let sunrise: Date | null = null
  let sunset: Date | null = null
  let prev = solarAltitude(dayStart)
  for (let m = 1; m <= 1440; m++) {
    const at = new Date(dayStart.getTime() + m * 60_000)
    const alt = solarAltitude(at)
    if (prev < HORIZON && alt >= HORIZON && !sunrise) sunrise = at
    if (prev >= HORIZON && alt < HORIZON && !sunset) sunset = at
    prev = alt
  }
  return { sunrise, sunset }
}

/** A known new moon (2000-01-06 18:14 UTC) and the mean synodic month in days. */
const KNOWN_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14)
const SYNODIC_MONTH = 29.530588853

export interface MoonPhase {
  /** 0 = new, 0.25 = first quarter, 0.5 = full, 0.75 = last quarter. */
  phase: number
  /** Fraction of the disc lit, 0–1. */
  illumination: number
  name: string
  waxing: boolean
}

export function moonPhase(date: Date): MoonPhase {
  const days = (date.getTime() - KNOWN_NEW_MOON) / DAY_MS
  const phase = (((days / SYNODIC_MONTH) % 1) + 1) % 1
  const illumination = (1 - Math.cos(2 * Math.PI * phase)) / 2
  const waxing = phase < 0.5

  let name: string
  if (phase < 0.03 || phase > 0.97) name = 'new moon'
  else if (phase < 0.22) name = 'waxing crescent'
  else if (phase < 0.28) name = 'first quarter moon'
  else if (phase < 0.47) name = 'waxing gibbous'
  else if (phase < 0.53) name = 'full moon'
  else if (phase < 0.72) name = 'waning gibbous'
  else if (phase < 0.78) name = 'last quarter moon'
  else name = 'waning crescent'

  return { phase, illumination, name, waxing }
}
