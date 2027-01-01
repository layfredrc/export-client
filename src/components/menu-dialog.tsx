import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { newId, type MenuItem } from '@/lib/clients'
import { fetchDefaultMenu } from '@/lib/notes'

type Props = { open: boolean; onOpenChange: (o: boolean) => void; menu: MenuItem[]; onSave: (m: MenuItem[]) => void }

/** La carte partagée par les postes : nom, prix TTC, TVA et catégorie de chaque plat. */
export function MenuDialog({ open, onOpenChange, menu, onSave }: Props) {
  const [items, setItems] = useState<MenuItem[]>(menu)
  useEffect(() => {
    if (!open) return
    setItems(menu)
    if (!menu.length) fetchDefaultMenu().then(setItems).catch(() => {})
  }, [open, menu])

  const cats = useMemo(() => [...new Set(items.map(i => i.cat.trim()).filter(Boolean))], [items])
  const listRef = useRef<HTMLDivElement>(null)
  // Ajouté en fin de carte (l'ordre des catégories suit la carte), puis on y descend et on tape le nom.
  const addDish = () => {
    setItems(list => [...list, { id: newId(), name: '', price: 0, rate: 10, cat: cats.at(-1) ?? '' }])
    requestAnimationFrame(() => {
      const el = listRef.current; if (!el) return
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
      el.querySelector<HTMLInputElement>('tbody tr:last-child input')?.focus()
    })
  }
  const set = (id: string, patch: Partial<MenuItem>) => setItems(list => list.map(i => (i.id === id ? { ...i, ...patch } : i)))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Carte &amp; TVA</DialogTitle>
          <DialogDescription>
            La même carte pour les deux restaurants. Prix TTC. TVA : 10 % pour les plats et boissons sans alcool servis sur place, 20 % pour l'alcool.
            Les catégories apparaissent dans l'ordre de la carte.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={addDish}><Plus /> Ajouter un plat</Button>
          <span className="text-muted-foreground ml-auto self-center text-xs">{items.length} plats · {cats.length} catégories</span>
        </div>

        <datalist id="menu-cats">{cats.map(c => <option key={c} value={c} />)}</datalist>
        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto rounded-lg border">
          {items.length ? (
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-muted-foreground sticky top-0 text-left text-xs">
                <tr><th className="p-2">Plat</th><th className="w-24 p-2">Prix TTC</th><th className="w-24 p-2">TVA</th><th className="w-36 p-2">Catégorie</th><th className="w-10" /></tr>
              </thead>
              <tbody className="divide-y">
                {items.map(i => (
                  <tr key={i.id}>
                    <td className="p-1"><Input value={i.name} onChange={e => set(i.id, { name: e.target.value })} className="h-9" aria-label="Nom du plat" /></td>
                    <td className="p-1">
                      <Input
                        defaultValue={i.price ? String(i.price).replace('.', ',') : ''}
                        inputMode="decimal"
                        onBlur={e => set(i.id, { price: Number(e.target.value.replace(',', '.').replace(/[^\d.]/g, '')) || 0 })}
                        className="h-9 tabular-nums"
                        aria-label="Prix TTC"
                      />
                    </td>
                    <td className="p-1">
                      <select value={i.rate} onChange={e => set(i.id, { rate: Number(e.target.value) })} className="border-input bg-background h-9 w-full rounded-md border px-1" aria-label="Taux de TVA">
                        <option value={10}>10 %</option><option value={20}>20 % alcool</option><option value={5.5}>5,5 %</option>
                      </select>
                    </td>
                    <td className="p-1"><Input value={i.cat} list="menu-cats" onChange={e => set(i.id, { cat: e.target.value })} className="h-9" aria-label="Catégorie" /></td>
                    <td className="p-1"><Button variant="ghost" size="icon-sm" onClick={() => setItems(l => l.filter(x => x.id !== i.id))} aria-label="Retirer"><Trash2 /></Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-muted-foreground p-6 text-center text-sm">Carte vide : touchez « Ajouter un plat ».</p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button onClick={() => onSave(items.filter(i => i.name.trim() && i.price > 0).map(i => ({ ...i, name: i.name.trim(), cat: i.cat.trim() })))}>Enregistrer la carte</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
