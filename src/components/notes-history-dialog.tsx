import { useEffect, useMemo, useState } from 'react'
import { Loader2, Plus, Printer, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { norm, type Settings } from '@/lib/clients'
import { frDate, money, totals, type Note } from '@/lib/notes'
import { renderNoteCanvas } from '@/lib/ticket-raster'
import { cn } from '@/lib/utils'

type Props = {
  open: boolean
  onOpenChange: (o: boolean) => void
  notes: Note[]
  loading: boolean
  settings: Settings
  onRefresh: () => void
  onNew: () => void
  onReprint: (n: Note) => void
}

/** Notes déjà émises : consultation et duplicata. Une note émise ne se modifie ni ne se supprime. */
export function NotesHistoryDialog({ open, onOpenChange, notes, loading, settings, onRefresh, onNew, onReprint }: Props) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Note | null>(null)
  const [img, setImg] = useState<string | null>(null)

  useEffect(() => { if (open) { onRefresh(); setQ(''); setSel(null) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setImg(null)
    if (sel) renderNoteCanvas(sel, settings, true).then(c => setImg(c.toDataURL('image/png')))
  }, [sel, settings])

  const shown = useMemo(() => {
    const t = norm(q.trim())
    if (!t) return notes
    return notes.filter(n => norm(`${n.number} ${n.client.name} ${n.client.company} ${frDate(n.date)} ${n.site.name}`).includes(t))
  }, [q, notes])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[calc(100dvh-2rem)] flex-col sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Notes émises</DialogTitle>
          <DialogDescription>Numérotées à la suite par restaurant et par année. Pour corriger une note, émettez-en une nouvelle.</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Numéro, client, société, date…" className="pl-9" type="search" />
          </div>
          <Button onClick={onNew}><Plus /> Nouvelle note</Button>
        </div>
        <div className="grid min-h-0 flex-1 gap-3 md:grid-cols-[1fr_320px]">
          <div className="min-h-0 overflow-y-auto rounded-lg border">
            {loading && !notes.length ? (
              <div className="text-muted-foreground flex items-center justify-center gap-2 p-8"><Loader2 className="size-4 animate-spin" /> Chargement…</div>
            ) : shown.length ? (
              <ul className="divide-y">
                {shown.map(n => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => setSel(n)}
                      className={cn('hover:bg-accent flex w-full items-center gap-3 p-3 text-left', sel?.id === n.id && 'bg-accent')}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">N° {n.number} <span className="text-muted-foreground font-normal">· {n.site.name}</span></p>
                        <p className="text-muted-foreground truncate text-xs">
                          Repas du {frDate(n.date)} · {n.covers} couv. {n.client.company || n.client.name ? `· ${n.client.company || n.client.name}` : ''}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums">{money(totals(n.lines).ttc)} €</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground p-8 text-center text-sm">{notes.length ? 'Aucune note ne correspond.' : 'Aucune note émise pour l’instant.'}</p>
            )}
          </div>
          <div className="bg-muted/40 flex min-h-0 flex-col items-center gap-3 overflow-y-auto rounded-lg border p-3">
            {sel ? (
              <>
                <Button className="w-full" onClick={() => onReprint(sel)}><Printer /> Réimprimer (duplicata)</Button>
                {img ? <img src={img} alt={`Note ${sel.number}`} className="w-full max-w-[280px] rounded-sm border bg-white shadow" /> : <Loader2 className="text-muted-foreground size-5 animate-spin" />}
              </>
            ) : (
              <p className="text-muted-foreground m-auto text-center text-sm">Choisissez une note pour la voir.</p>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
