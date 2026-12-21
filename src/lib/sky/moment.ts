/**
 * The sky at the moment an event starts, for the event page: a strip of the
 * colors around that hour and one honest line about the light. Pure; tested.
 */
import { moonPhase, solarAltitude, sunTimes } from './sun'
import { skyColor } from './palette'
import { clock, dayKey, easternInstant } from './time'
import { numberWord } from './words'

export interface SkyMoment {
  /** CSS gradient from an hour before the start to an hour after. */
  gradient: string
  /** Light text over the middle of the gradient? */
  night: boolean
  phrase: string
}

export function skyMoment(start: Date): SkyMoment {
  const at = (minutes: number) => solarAltitude(new Date(start.getTime() + minutes * 60_000))
  const colors = [-60, -30, 0, 30, 60].map((m) => skyColor(at(m)))
  const altitude = at(0)
  const { sunset } = sunTimes(easternInstant(dayKey(start)))
  const moon = moonPhase(start)

  let phrase: string
  if (altitude >= 10) {
    phrase = sunset ? `In daylight. Sunset that day is at ${clock(sunset)}.` : 'In daylight.'
  } else if (altitude >= 0) {
    phrase = 'In the golden hour, as the sun gets low.'
  } else if (altitude >= -6) {
    phrase = 'Just as the light goes.'
  } else if (sunset && start > sunset) {
    const hours = Math.round((start.getTime() - sunset.getTime()) / 3_600_000)
    const after = hours <= 1 ? 'About an hour after sunset' : `About ${numberWord(hours)} hours after sunset`
    phrase = `${after}, under a ${moon.name}.`
  } else {
    phrase = `Before dawn, under a ${moon.name}.`
  }

  return {
    gradient: `linear-gradient(to right, ${colors.join(', ')})`,
    night: altitude < -3,
    phrase,
  }
}
