import { Check } from 'lucide-react'
import { avatarOf, KNOWN_SITES, type Site } from '@/lib/clients'
import { cn } from '@/lib/utils'

/** Deux grandes cartes pour choisir le restaurant de cet iPad. */
export function SitePicker({ sites = KNOWN_SITES, value, onChange }: { sites?: Site[]; value?: string; onChange: (id: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Restaurant">
      {sites.map(s => {
        const on = s.id === value
        return (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(s.id)}
            className={cn(
              'relative grid justify-items-center gap-2 rounded-2xl border-2 p-3 text-center transition active:scale-[0.97]',
              on ? 'border-[var(--gold)] bg-[var(--gold-soft)] shadow-md' : 'bg-card hover:border-[var(--gold)]/50',
            )}
          >
            <img src={avatarOf(s.id)} alt="" className="size-20 rounded-xl shadow-sm" />
            <span className="text-sm font-semibold">{s.name}</span>
            <span className="text-muted-foreground line-clamp-1 text-xs">{s.lines.split('\n').at(-2) ?? s.lines.split('\n')[0]}</span>
            {on && <Check className="absolute top-2 right-2 size-5 rounded-full bg-[var(--gold)] p-0.5 text-black" />}
          </button>
        )
      })}
    </div>
  )
}
