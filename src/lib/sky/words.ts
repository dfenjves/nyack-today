const SMALL = [
  'no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen',
  'eighteen', 'nineteen', 'twenty',
]

/** "four", "twelve", "23" — words read better in prose up to twenty. */
export function numberWord(n: number): string {
  return n >= 0 && n < SMALL.length ? SMALL[n] : String(n)
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return n === 1 ? one : many
}

/** How lit the moon is, in words. */
export function litWords(illumination: number): string {
  if (illumination < 0.03) return 'dark'
  if (illumination < 0.15) return 'a thin sliver lit'
  if (illumination < 0.38) return 'about a quarter lit'
  if (illumination < 0.62) return 'about half lit'
  if (illumination < 0.85) return 'about three-quarters lit'
  if (illumination < 0.97) return 'nearly full'
  return 'fully lit'
}
