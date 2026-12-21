'use client'

import type { Almanac, NoteAction } from '@/lib/sky/almanac'

interface Props {
  almanac: Almanac
  night: boolean
  onNote: (action: NoteAction) => void
}

/** The day, in a few written sentences, with notes you can act on. */
export default function AlmanacHeader({ almanac, night, onNote }: Props) {
  return (
    <div>
      <h1 className="font-display text-[2rem] font-semibold leading-[1.1] tracking-tight sm:text-[2.6rem]">
        {almanac.dateline}
      </h1>
      <p className={`mt-3 max-w-xl text-[1.05rem] leading-relaxed ${night ? 'text-oat/85' : 'text-ink/80'}`}>
        {almanac.body}
      </p>
      {almanac.notes.length > 0 && (
        <ul className="mt-3 flex flex-col">
          {almanac.notes.map((note) => (
            <li key={note.text}>
              {note.action ? (
                <button
                  type="button"
                  onClick={() => onNote(note.action!)}
                  className={`group inline-flex min-h-11 items-center gap-2 py-1 text-left text-sm ${night ? 'text-oat/75 hover:text-oat' : 'text-ink/65 hover:text-ink'}`}
                >
                  <span aria-hidden="true" className="text-terra">→</span>
                  <span className="underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-current">
                    {note.text}
                  </span>
                </button>
              ) : (
                <span className="inline-flex min-h-11 items-center text-sm">{note.text}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
