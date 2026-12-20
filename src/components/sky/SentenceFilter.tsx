'use client'

import { useEffect, useRef, useState } from 'react'
import { Category } from '@prisma/client'
import { categoryLabels } from '@/lib/utils/categories'
import type { SkyFilters } from '@/lib/sky/filters'

type Slot = keyof SkyFilters

interface Option<V> {
  value: V
  label: string
}

const CATEGORY_OPTIONS: Option<SkyFilters['category']>[] = [
  { value: 'ALL', label: 'anything' },
  ...(Object.keys(categoryLabels) as Category[]).map((c) => ({
    value: c,
    label: c === 'OTHER' ? 'everything else' : categoryLabels[c].toLowerCase(),
  })),
]
const PRICE_OPTIONS: Option<SkyFilters['price']>[] = [
  { value: 'any', label: 'at any price' },
  { value: 'free', label: 'for free' },
]
const AUDIENCE_OPTIONS: Option<SkyFilters['audience']>[] = [
  { value: 'anyone', label: 'for anyone' },
  { value: 'family', label: 'for the whole family' },
]
const PLACE_OPTIONS: Option<SkyFilters['place']>[] = [
  { value: 'all', label: 'in or near Nyack' },
  { value: 'nyack', label: 'in Nyack itself' },
  { value: 'nearby', label: 'just beyond Nyack' },
]

const OPTIONS: { [K in Slot]: readonly Option<SkyFilters[K]>[] } = {
  category: CATEGORY_OPTIONS,
  price: PRICE_OPTIONS,
  audience: AUDIENCE_OPTIONS,
  place: PLACE_OPTIONS,
}

interface Props {
  filters: SkyFilters
  onChange: (f: SkyFilters) => void
  night: boolean
}

/** "Show me anything, at any price, for anyone, in or near Nyack." Tap a word to change it. */
export default function SentenceFilter({ filters, onChange, night }: Props) {
  const [open, setOpen] = useState<Slot | null>(null)
  const ref = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) {
        setOpen(null)
      }
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  const word = <S extends Slot>(slot: S) => {
    const options: readonly Option<SkyFilters[S]>[] = OPTIONS[slot]
    const current = options.find((o) => o.value === filters[slot]) ?? options[0]
    const changed = current.value !== options[0].value
    return (
      <span className="relative inline-block">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open === slot}
          onClick={() => setOpen(open === slot ? null : slot)}
          className={`font-display font-semibold underline decoration-dotted decoration-2 underline-offset-[6px] transition-colors ${
            changed ? 'text-terra decoration-terra/60' : night ? 'decoration-oat/40 hover:decoration-oat' : 'decoration-ink/30 hover:decoration-ink'
          }`}
        >
          {current.label}
        </button>
        {open === slot && (
          <ul
            role="listbox"
            className="absolute left-0 top-full z-40 mt-2 max-h-72 min-w-48 overflow-auto rounded-2xl border border-sand bg-surface/95 p-1.5 text-base text-ink shadow-xl backdrop-blur"
          >
            {options.map((o) => (
              <li key={String(o.value)}>
                <button
                  type="button"
                  role="option"
                  aria-selected={o.value === filters[slot]}
                  onClick={() => {
                    onChange({ ...filters, [slot]: o.value })
                    setOpen(null)
                  }}
                  className={`w-full rounded-xl px-3 py-2 text-left hover:bg-oat ${
                    o.value === filters[slot] ? 'font-semibold text-terra' : ''
                  }`}
                >
                  {o.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </span>
    )
  }

  return (
    <p ref={ref} className="text-lg leading-relaxed sm:text-xl">
      Show me {word('category')} {word('price')}, {word('audience')}, {word('place')}.
    </p>
  )
}
