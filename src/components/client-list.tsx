import { useEffect, useRef } from 'react'
import { History, MessageSquareText } from 'lucide-react'
import { addressLine, formatPhone, fullName, highlight, type Indexed } from '@/lib/clients'
import { cn } from '@/lib/utils'

export const MAX_SHOWN = 300

function Hl({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlight(text, query).map((p, i) =>
        p.hit ? <mark key={i} className="bg-gold-soft text-foreground rounded-[3px] px-px">{p.t}</mark> : <span key={i}>{p.t}</span>,
      )}
    </>
  )
}

type Props = {
  items: Indexed[]
  query: string
  selectedIndex: number
  recentCount: number
  onSelect: (index: number) => void
  onOpen: (c: Indexed) => void
}

export function ClientList({ items, query, selectedIndex, recentCount, onSelect, onOpen }: Props) {
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [selectedIndex, items])

  if (!items.length) return null
  const shown = items.slice(0, MAX_SHOWN)

  return (
    <ul ref={listRef} role="listbox" aria-label="Clients" className="flex flex-col gap-0.5 p-1.5">
      {shown.map((c, i) => {
        const sel = i === selectedIndex
        const heading =
          !query && recentCount > 0 && i === 0 ? 'Récents'
          : !query && recentCount > 0 && i === recentCount ? 'Tous les clients'
          : null
        return (
          <li key={c.id + (i < recentCount && !query ? '-r' : '')} role="presentation">
            {heading && (
              <div className="text-muted-foreground flex items-center gap-1.5 px-2.5 pt-3 pb-1 text-xs font-medium first:pt-1">
                {heading === 'Récents' && <History className="size-3.5" />}
                {heading}
              </div>
            )}
            <button
              type="button"
              role="option"
              aria-selected={sel}
              onClick={() => onSelect(i)}
              onDoubleClick={() => onOpen(c)}
              className={cn(
                'group w-full rounded-lg px-2.5 py-2 text-left transition-colors outline-none pointer-coarse:py-3',
                'hover:bg-accent/60 focus-visible:ring-ring/50 focus-visible:ring-[3px]',
                sel && 'bg-accent hover:bg-accent',
              )}
            >
              <div className="flex items-center gap-2">
                <span className="truncate font-medium"><Hl text={fullName(c)} query={query} /></span>
                {c.commentaire && <MessageSquareText className="text-gold size-3.5 shrink-0" aria-label="Commentaire" />}
                <span className="text-muted-foreground ml-auto shrink-0 text-sm tabular-nums">{formatPhone(c.tel)}</span>
              </div>
              {addressLine(c) && (
                <div className="text-muted-foreground mt-0.5 truncate text-sm"><Hl text={addressLine(c)} query={query} /></div>
              )}
            </button>
          </li>
        )
      })}
      {items.length > MAX_SHOWN && (
        <li className="text-muted-foreground p-3 text-center text-sm">… {items.length - MAX_SHOWN} autres : affinez la recherche</li>
      )}
    </ul>
  )
}
