import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Eye, Loader2, Minus, Plus, Printer, Search, Trash2, UtensilsCrossed, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { addressLine, fullName, norm, type Client, type MenuItem, type Settings, type Site } from '@/lib/clients'
import {
  ALCOHOL_RATE, FOOD_RATE, addItem, fetchDefaultMenu, money, needsClientIdentity, rateCodes, rateLabel, simpleLines, today, totals,
  type NoteDraft, type NoteLine, type NoteMode,
} from '@/lib/notes'
import { renderNoteCanvas } from '@/lib/ticket-raster'
import { cn } from '@/lib/utils'
import { catStyle, catVars, itemEmoji } from '@/lib/menu-style'

type Props = {
  open: boolean
  onOpenChange: (o: boolean) => void
  settings: Settings
  site: Site
  /** Client de la fiche ouverte, pour préremplir son nom et son adresse. */
  client?: Client | null
  onEditMenu: () => void
  /** Émet la note (numéro définitif) puis l'imprime. */
  onIssue: (draft: NoteDraft) => Promise<boolean>
}

const num = (v: string) => {
  const n = Number(v.replace(',', '.').replace(/[^\d.]/g, ''))
  return Number.isFinite(n) ? n : 0
}

/** Catégories dans l'ordre de la carte (ordre de première apparition). */
function byCategory(menu: MenuItem[]) {
  const groups = new Map<string, MenuItem[]>()
  for (const m of menu) {
    const k = m.cat.trim() || 'Autres'
    groups.set(k, [...(groups.get(k) ?? []), m])
  }
  return [...groups.entries()]
}

export function NoteDialog({ open, onOpenChange, settings, site, client, onEditMenu, onIssue }: Props) {
  // Carte enregistrée, sinon la carte Baan Thai fournie avec l'appli : rien à configurer.
  const [fallback, setFallback] = useState<MenuItem[]>([])
  useEffect(() => { if (open && !settings.menu.length) fetchDefaultMenu().then(setFallback).catch(() => {}) }, [open, settings.menu.length])
  const menu = settings.menu.length ? settings.menu : fallback
  const [mode, setMode] = useState<NoteMode>('detail')
  const [date, setDate] = useState(today)
  const [covers, setCovers] = useState(1)
  const [lines, setLines] = useState<NoteLine[]>([])
  const [food, setFood] = useState('')
  const [alcohol, setAlcohol] = useState('')
  const [cli, setCli] = useState({ name: '', company: '', address: '' })
  const [cat, setCat] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const [free, setFree] = useState({ label: '', price: '', rate: FOOD_RATE })
  const tilesRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    setMode('detail')
    setDate(today()); setCovers(1); setLines([]); setFood(''); setAlcohol(''); setQ(''); setCat(null); setPreview(null)
    setCli(client ? { name: fullName(client), company: '', address: addressLine(client) } : { name: '', company: '', address: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const groups = useMemo(() => byCategory(menu), [menu])
  const shown = useMemo(() => {
    const t = norm(q.trim())
    if (t) return [['Résultats', menu.filter(m => norm(m.name).includes(t))] as [string, MenuItem[]]]
    return cat ? groups.filter(([k]) => k === cat) : groups
  }, [q, cat, groups, menu])

  const noteLines = mode === 'simple' ? simpleLines(covers, num(food), num(alcohol)) : lines
  const t = totals(noteLines)
  const codes = rateCodes(t)
  const qtyOf = (m: MenuItem) => lines.find(l => l.label === m.name && l.unit === m.price && l.rate === m.rate)?.qty ?? 0
  const missingIdentity = needsClientIdentity(t) && (!(cli.name.trim() || cli.company.trim()) || !cli.address.trim())

  const draft = (): NoteDraft => ({ mode, date, covers, lines: noteLines.filter(l => l.qty > 0), client: cli })

  const showPreview = async () => {
    if (preview) { setPreview(null); return }
    const c = await renderNoteCanvas({ ...draft(), id: '', number: '(aperçu)', created: new Date().toISOString(), site }, settings)
    setPreview(c.toDataURL('image/png'))
  }

  const issue = async () => {
    if (!t.ttc) { toast.error('La note est vide.'); return }
    setBusy(true)
    try { if (await onIssue(draft())) onOpenChange(false) } finally { setBusy(false) }
  }

  const setQty = (i: number, qty: number) =>
    setLines(ls => (qty <= 0 ? ls.filter((_, j) => j !== i) : ls.map((l, j) => (j === i ? { ...l, qty } : l))))

  const addFree = () => {
    const price = num(free.price)
    if (!free.label.trim() || !price) return
    setLines(ls => [...ls, { label: free.label.trim(), qty: 1, unit: price, rate: free.rate }])
    setFree({ label: '', price: '', rate: free.rate })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-0 left-0 flex h-dvh max-h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 p-0 sm:max-w-none"
      >
        {/* Barre du haut */}
        <div className="bg-card flex flex-wrap items-center gap-3 border-b px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <div className="mr-auto min-w-0">
            <DialogTitle className="text-lg">Nouvelle note</DialogTitle>
            <DialogDescription className="truncate text-xs">{site.name}</DialogDescription>
          </div>
          <div role="radiogroup" aria-label="Type de note" className="bg-muted inline-flex rounded-lg p-1">
            {([['detail', 'Détaillée'], ['simple', 'Fiche repas']] as const).map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={mode === v}
                onClick={() => setMode(v)}
                className={cn('rounded-md px-4 py-2 text-sm font-medium transition', mode === v ? 'bg-background shadow-sm' : 'text-muted-foreground')}
              >{label}</button>
            ))}
          </div>
          <Button variant="ghost" size="icon" onClick={() => onOpenChange(false)} aria-label="Fermer"><X /></Button>
        </div>

        <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_380px] md:grid-rows-1">
          {/* Gauche : carte en tuiles, ou saisie simple */}
          <div className="flex min-h-0 flex-col">
            {mode === 'detail' ? (
              menu.length ? (
                <>
                  <div className="flex flex-col gap-2 border-b p-3">
                    <div className="relative">
                      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                      <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Chercher un plat…" className="h-10 pl-9" type="search" />
                    </div>
                    <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1">
                      <CatChip active={!cat && !q} onClick={() => { setCat(null); setQ(''); tilesRef.current?.scrollTo({ top: 0 }) }}>Tout</CatChip>
                      {groups.map(([k, items], i) => {
                        const st = catStyle(k, i)
                        return (
                          <CatChip key={k} hue={st.hue} active={cat === k && !q} onClick={() => { setCat(k); setQ(''); tilesRef.current?.scrollTo({ top: 0 }) }}>
                            <span aria-hidden>{st.emoji}</span> {k} <span className="opacity-60">{items.length}</span>
                          </CatChip>
                        )
                      })}
                    </div>
                  </div>
                  <div ref={tilesRef} className="min-h-0 flex-1 overflow-y-auto p-3">
                    {shown.map(([k, items]) => {
                      const st = catStyle(k, groups.findIndex(([g]) => g === k))
                      return (
                      <section key={k} className="mb-6" style={catVars(st.hue)}>
                        <h3 className="mb-2.5 flex items-center gap-2 text-sm font-bold tracking-wide text-[var(--cat-ink)] uppercase dark:text-[var(--cat)]">
                          <span className="grid size-7 place-items-center rounded-lg bg-[var(--cat-soft)] text-base dark:bg-[var(--cat-soft-dark)]" aria-hidden>{st.emoji}</span>
                          {k}
                          <span className="h-px flex-1 bg-[var(--cat)]/25" />
                        </h3>
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5">
                          {items.map(m => {
                            const qty = qtyOf(m)
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setLines(ls => addItem(ls, m))}
                                className={cn(
                                  'relative flex min-h-28 flex-col overflow-hidden rounded-2xl border-2 bg-[var(--cat-soft)] p-3 pt-3.5 text-left shadow-sm transition active:scale-[0.96] dark:bg-[var(--cat-soft-dark)]',
                                  qty ? 'border-[var(--gold)] shadow-md ring-4 ring-[var(--gold)]/30' : 'border-transparent hover:border-[var(--cat)]/50',
                                )}
                              >
                                <span className="absolute inset-x-0 top-0 h-1.5 bg-[var(--cat)]" aria-hidden />
                                <span className="flex items-start gap-2">
                                  <span className="text-2xl leading-none" aria-hidden>{itemEmoji(m.name, st)}</span>
                                  <span className="line-clamp-3 text-[15px] leading-snug font-semibold">{m.name}</span>
                                </span>
                                <span className="mt-auto flex items-end justify-between gap-1 pt-2">
                                  <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-base font-bold text-[var(--cat-ink)] tabular-nums shadow-xs dark:bg-black/30 dark:text-white">{money(m.price)} €</span>
                                  {m.rate === ALCOHOL_RATE && !qty && <span className="rounded bg-[var(--cat)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--cat-ink)] dark:text-[var(--cat)]">TVA 20 %</span>}
                                </span>
                                {qty > 0 && (
                                  <span className="absolute right-2 bottom-2 grid h-8 min-w-8 place-items-center rounded-full bg-[var(--gold)] px-1.5 text-base font-extrabold text-black shadow-md">×{qty}</span>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      </section>
                      )
                    })}
                    {!shown.some(([, items]) => items.length) && <p className="text-muted-foreground p-6 text-center text-sm">Aucun plat ne correspond.</p>}
                  </div>
                </>
              ) : (
                <div className="grid flex-1 place-content-center justify-items-center gap-3 p-6 text-center">
                  <UtensilsCrossed className="text-muted-foreground size-10" />
                  <p className="max-w-sm text-sm">La carte est vide. Importez-la une fois (nom, prix TTC, catégorie) pour ajouter les plats d'un toucher.</p>
                  <div className="flex gap-2">
                    <Button onClick={onEditMenu}>Importer la carte</Button>
                    <Button variant="outline" onClick={() => setMode('simple')}>Faire une fiche repas</Button>
                  </div>
                </div>
              )
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                <div className="mx-auto grid max-w-md gap-5">
                  <p className="text-muted-foreground text-sm">
                    Sans le détail des plats : le repas et l'alcool restent sur deux lignes, car ils n'ont pas le même taux de TVA.
                  </p>
                  <div className="grid gap-1.5">
                    <Label htmlFor="n-food">Repas et boissons sans alcool (TTC) · TVA {rateLabel(FOOD_RATE)}</Label>
                    <Input id="n-food" inputMode="decimal" value={food} onChange={e => setFood(e.target.value)} placeholder="0,00" className="h-14 text-2xl tabular-nums" autoFocus />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="n-alc">Boissons alcoolisées (TTC) · TVA {rateLabel(ALCOHOL_RATE)}</Label>
                    <Input id="n-alc" inputMode="decimal" value={alcohol} onChange={e => setAlcohol(e.target.value)} placeholder="0,00" className="h-14 text-2xl tabular-nums" />
                  </div>
                  <p className="text-muted-foreground text-xs">Sur la note : « Repas ({covers} couvert{covers > 1 ? 's' : ''}) » et, s'il y en a, « Boissons alcoolisées ».</p>
                </div>
              </div>
            )}
          </div>

          {/* Droite : la note */}
          <aside className="bg-muted/40 flex max-h-[55dvh] min-h-0 flex-col border-t md:max-h-none md:border-t-0 md:border-l">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="n-date">Date du repas</Label>
                  <Input id="n-date" type="date" value={date} max={today()} onChange={e => setDate(e.target.value || today())} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Couverts</Label>
                  <div className="flex items-center gap-1">
                    <Button variant="outline" size="icon" onClick={() => setCovers(c => Math.max(1, c - 1))} aria-label="Un couvert de moins"><Minus /></Button>
                    <span className="w-8 text-center text-lg font-semibold tabular-nums">{covers}</span>
                    <Button variant="outline" size="icon" onClick={() => setCovers(c => Math.min(99, c + 1))} aria-label="Un couvert de plus"><Plus /></Button>
                  </div>
                </div>
              </div>

              {mode === 'detail' && (
                <div className="bg-card rounded-lg border">
                  {lines.length ? (
                    <ul className="divide-y">
                      {lines.map((l, i) => (
                        <li key={i} className="flex items-center gap-2 p-2 pl-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{l.label}</p>
                            <p className="text-muted-foreground text-xs tabular-nums">{money(l.unit)} € · TVA {rateLabel(l.rate)}</p>
                          </div>
                          <Button variant="ghost" size="icon-sm" onClick={() => setQty(i, l.qty - 1)} aria-label="Moins">{l.qty > 1 ? <Minus /> : <Trash2 />}</Button>
                          <span className="w-6 text-center font-semibold tabular-nums">{l.qty}</span>
                          <Button variant="ghost" size="icon-sm" onClick={() => setQty(i, l.qty + 1)} aria-label="Plus"><Plus /></Button>
                          <span className="w-16 text-right text-sm font-semibold tabular-nums">{money(l.unit * l.qty)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground p-4 text-center text-sm">Touchez les plats pour les ajouter.</p>
                  )}
                  <div className="flex items-center gap-1.5 border-t p-2">
                    <Input value={free.label} onChange={e => setFree(f => ({ ...f, label: e.target.value }))} placeholder="Ligne libre" className="h-9 flex-1" />
                    <Input value={free.price} onChange={e => setFree(f => ({ ...f, price: e.target.value }))} inputMode="decimal" placeholder="Prix" className="h-9 w-20" />
                    <select
                      value={free.rate}
                      onChange={e => setFree(f => ({ ...f, rate: Number(e.target.value) }))}
                      className="border-input bg-background h-9 rounded-md border px-1 text-sm"
                      aria-label="Taux de TVA"
                    >
                      <option value={10}>10 %</option><option value={20}>20 %</option><option value={5.5}>5,5 %</option>
                    </select>
                    <Button variant="outline" size="icon-sm" onClick={addFree} aria-label="Ajouter la ligne"><Plus /></Button>
                  </div>
                </div>
              )}

              {/* Totaux */}
              <div className="bg-card space-y-1 rounded-lg border p-3 text-sm">
                <div className="flex justify-between text-lg font-semibold"><span>Total TTC</span><span className="tabular-nums">{money(t.ttc)} €</span></div>
                {t.byRate.map(r => (
                  <div key={r.rate} className="text-muted-foreground flex justify-between text-xs tabular-nums">
                    <span>{codes.get(r.rate)} · TVA {rateLabel(r.rate)} sur {money(r.ht)} HT</span><span>{money(r.tva)} €</span>
                  </div>
                ))}
                {t.byRate.length > 0 && (
                  <div className="flex justify-between border-t pt-1 text-xs font-medium tabular-nums"><span>Total HT {money(t.ht)}</span><span>TVA {money(t.tva)} €</span></div>
                )}
              </div>

              {/* Client */}
              <div className="grid gap-2">
                <Label>Client (facultatif sous 150 € HT)</Label>
                <Input value={cli.company} onChange={e => setCli(c => ({ ...c, company: e.target.value }))} placeholder="Société" />
                <Input value={cli.name} onChange={e => setCli(c => ({ ...c, name: e.target.value }))} placeholder="Nom" />
                <Textarea value={cli.address} onChange={e => setCli(c => ({ ...c, address: e.target.value }))} placeholder="Adresse (ou siège de la société)" rows={2} />
                {missingIdentity ? (
                  <p className="flex gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="size-4 shrink-0" /> Plus de 150 € HT : indiquez le nom (ou la société) et l'adresse du client, exigés sur la facture.
                  </p>
                ) : !cli.name && !cli.company ? (
                  <p className="text-muted-foreground text-xs">Laissé vide : la note garde un espace où le client écrit lui-même son nom et son adresse.</p>
                ) : null}
                {!site.lines.trim() && <p className="flex gap-1.5 text-xs text-amber-700 dark:text-amber-400"><AlertTriangle className="size-4 shrink-0" /> Adresse de {site.name} non renseignée (menu ☰ → Ticket &amp; imprimante).</p>}
                {!site.siret && <p className="flex gap-1.5 text-xs text-amber-700 dark:text-amber-400"><AlertTriangle className="size-4 shrink-0" /> SIRET de {site.name} non renseigné (menu ☰ → Ticket &amp; imprimante).</p>}
              </div>

              {preview && <img src={preview} alt="Aperçu de la note" className="mx-auto w-full max-w-[300px] rounded-sm border bg-white shadow" />}
            </div>

            <div className="bg-card flex gap-2 border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <Button variant="outline" className="h-12" onClick={showPreview}><Eye /> {preview ? 'Masquer' : 'Aperçu'}</Button>
              <Button className="h-12 flex-1 text-base" onClick={issue} disabled={busy || !t.ttc}>
                {busy ? <Loader2 className="animate-spin" /> : <Printer />} Émettre · {money(t.ttc)} €
              </Button>
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function CatChip({ active, onClick, children, hue }: { active: boolean; onClick: () => void; children: React.ReactNode; hue?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={hue === undefined ? undefined : catVars(hue)}
      className={cn(
        'shrink-0 rounded-full border-2 px-4 py-2 text-sm font-semibold whitespace-nowrap transition',
        hue === undefined
          ? active ? 'border-foreground bg-foreground text-background' : 'bg-card hover:bg-accent'
          : active ? 'border-[var(--cat)] bg-[var(--cat)] text-white' : 'border-transparent bg-[var(--cat-soft)] text-[var(--cat-ink)] hover:border-[var(--cat)]/50 dark:bg-[var(--cat-soft-dark)] dark:text-[var(--cat)]',
      )}
    >{children}</button>
  )
}
