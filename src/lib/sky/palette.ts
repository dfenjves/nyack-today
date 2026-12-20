/**
 * The color of the sky for a given solar altitude, in the app's warm palette:
 * cream afternoon → amber golden hour → coral sunset → plum dusk → indigo night.
 * Pure; unit-tested.
 */

type RGB = [number, number, number]

/** Altitude (degrees) → color stops, highest first. Between stops we interpolate. */
const STOPS: Array<[number, RGB]> = [
  [40, [251, 244, 234]], // high afternoon: warm paper
  [15, [248, 230, 204]], // late afternoon
  [5, [246, 201, 143]], //  golden hour
  [0, [240, 138, 93]], //   sunset coral
  [-4, [198, 95, 110]], //  afterglow rose
  [-8, [122, 74, 122]], //  dusk plum
  [-12, [59, 52, 99]], //   nautical twilight
  [-18, [28, 27, 51]], //   astronomical night
]

function hex([r, g, b]: RGB): string {
  return '#' + [r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')
}

/** Sky color for a solar altitude in degrees. */
export function skyColor(altitude: number): string {
  if (altitude >= STOPS[0][0]) return hex(STOPS[0][1])
  for (let i = 1; i < STOPS.length; i++) {
    const [hiAlt, hi] = STOPS[i - 1]
    const [loAlt, lo] = STOPS[i]
    if (altitude >= loAlt) {
      const t = (hiAlt - altitude) / (hiAlt - loAlt)
      return hex([0, 1, 2].map((k) => hi[k] + (lo[k] - hi[k]) * t) as RGB)
    }
  }
  return hex(STOPS[STOPS.length - 1][1])
}

/**
 * Whether text over this sky should be light. Switches once the afterglow has
 * deepened past readable dark-on-rose; chosen by eye against the stops above.
 */
export function isNightSky(altitude: number): boolean {
  return altitude < -3
}

/** Stars appear once the sky is darker than this. */
export function hasStars(altitude: number): boolean {
  return altitude < -9
}
