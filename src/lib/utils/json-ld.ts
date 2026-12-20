/**
 * Serialize data for an inline `<script type="application/ld+json">`.
 *
 * JSON.stringify alone is not safe there: it leaves `<` as-is, so a string
 * containing `</script>` (an event title or description from a scraped page
 * or a user submission) would close the tag and let the rest run as HTML.
 * Escaping `<`, `>` and `&` as \u-sequences keeps the JSON identical once
 * parsed; U+2028/U+2029 are escaped for older JS parsers.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}
