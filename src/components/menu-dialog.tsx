import { useEffect, useMemo, useState } from 'react'
import { BookOpen, ClipboardPaste, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { newId, type MenuItem } from '@/lib/clients'
import { decode } from '@/lib/csv'
import { fetchDefaultMenu, parseMenu } from '@/lib/notes'

type Props = { open: boolean; onOpenChange: (o: boolean) => void; menu: MenuItem[]; onSave: (m: MenuItem[]) => void }

const EXAMPLE = `Nems au poulet;6,50;10;Entrées
Pad thaï crevettes;14,90;10;Plats
Riz gluant;3,50;10;Accompagnements
Singha 33 cl;5,00;20;Bières
Verre de vin rouge;5,50;20;Vins`

/** La carte partagée par les postes : nom, prix TTC, TVA et catégorie de chaque plat. */
export function MenuDialog({ open, onOpenChange, menu, onSave }: Props) {
  const [items, setItems] = useState<MenuItem[]>(menu)
  const [paste, setPaste] = useState('')
  const [showPaste, setShowPaste] = useState(false)
  useEffect(() => {
    if (!open) return
    setItems(menu); setPaste(''); setShowPaste(false)
    if (!menu.length) fetchDefaultMenu().then(setItems).catch(() => setShowPaste(true))
  }, [open, menu])

  const cats = useMemo(() => [...new Set(items.map(i => i.cat.trim()).filter(Boolean))], [items])
  const set = (id: string, patch: Partial<MenuItem>) => setItems(list => list.map(i => (i.id === id ? { ...i, ...patch } : i)))

  const importText = (text: string, replace: boolean) => {
    const parsed = parseMenu(text, newId)
    if (!parsed.length) { toast.error('Aucun plat reconnu', { description: 'Une ligne par plat : Nom ; Prix ; TVA ; Catégorie' }); return }
    setItems(list => (replace ? parsed : [...list, ...parsed]))
    setPaste(''); setShowPaste(false)
    toast.success(`${parsed.length} plat${parsed.length > 1 ? 's' : ''} ajouté${parsed.length > 1 ? 's' : ''}`, { description: `dont ${parsed.filter(p => p.rate === 20).length} à 20 % (alcool). Vérifiez les taux.` })
  }

  /** Carte Baan Thai (la même dans les deux restaurants), servie avec l'appli. */
  const loadDefault = async () => {
    if (items.length && !confirm('Remettre la carte Baan Thai d’origine ? Vos modifications seront remplacées.')) return
    try { setItems(await fetchDefaultMenu()); toast.success('Carte Baan Thai chargée') } catch { toast.error('Carte introuvable') }
  }

  const onFile = async (f?: File) => {
    if (!f) return
    importText(decode(await f.arrayBuffer()), items.length === 0)
  }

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
          <Button variant="outline" size="sm" onClick={loadDefault}><BookOpen /> Carte Baan Thai d’origine</Button>
          <Button variant="outline" size="sm" onClick={() => setShowPaste(v => !v)}><ClipboardPaste /> Coller une carte</Button>
          <Button variant="outline" size="sm" asChild>
            <label className="cursor-pointer">Fichier CSV / texte<input type="file" accept=".csv,.txt,text/csv,text/plain" className="hidden" onChange={e => onFile(e.target.files?.[0])} /></label>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setItems(list => [...list, { id: newId(), name: '', price: 0, rate: 10, cat: cats.at(-1) ?? '' }])}><Plus /> Ajouter un plat</Button>
          <span className="text-muted-foreground ml-auto self-center text-xs">{items.length} plats · {cats.length} catégories</span>
        </div>

        {showPaste && (
          <div className="grid gap-2 rounded-lg border p-3">
            <Label htmlFor="m-paste">Une ligne par plat : Nom ; Prix ; TVA ; Catégorie (TVA et catégorie facultatives)</Label>
            <Textarea id="m-paste" rows={6} value={paste} onChange={e => setPaste(e.target.value)} placeholder={EXAMPLE} className="font-mono text-xs" />
            <div className="flex gap-2">
              <Button size="sm" onClick={() => importText(paste, false)} disabled={!paste.trim()}>Ajouter à la carte</Button>
              {items.length > 0 && <Button size="sm" variant="outline" onClick={() => importText(paste, true)} disabled={!paste.trim()}>Remplacer la carte</Button>}
            </div>
          </div>
        )}

        <datalist id="menu-cats">{cats.map(c => <option key={c} value={c} />)}</datalist>
        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border">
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
            <p className="text-muted-foreground p-6 text-center text-sm">Carte vide : collez-la ci-dessus ou importez un fichier.</p>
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
