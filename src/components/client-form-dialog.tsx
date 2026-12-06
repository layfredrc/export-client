import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { fullName, phoneKey, type Client, type Field, type Indexed } from '@/lib/clients'

type Props = {
  open: boolean
  initial: Client | null
  isNew: boolean
  clients: Indexed[]
  onOpenChange: (o: boolean) => void
  onSave: (c: Client) => void
  onOpenExisting: (c: Indexed) => void
}

export function ClientFormDialog({ open, initial, isNew, clients, onOpenChange, onSave, onOpenExisting }: Props) {
  const [c, setC] = useState<Client | null>(initial)
  const [tried, setTried] = useState(false)
  useEffect(() => { if (open) { setC(initial); setTried(false) } }, [open, initial])

  const duplicate = useMemo(() => {
    const k = c ? phoneKey(c.tel) : ''
    return k.length >= 10 ? clients.find(x => x._p === k && x.id !== c!.id) : undefined
  }, [c, clients])

  if (!c) return null
  const set = (k: Field) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setC({ ...c, [k]: e.target.value })
  const valid = !!(c.nom.trim() || c.prenom.trim() || c.tel.trim())

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!valid) return
    const out = { ...c }
    for (const k of Object.keys(out) as (keyof Client)[]) if (typeof out[k] === 'string') (out[k] as string) = (out[k] as string).trim()
    onSave(out)
  }

  const field = (k: Field, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`f-${k}`}>{label}</Label>
      <Input id={`f-${k}`} value={c[k]} onChange={set(k)} {...props} />
    </div>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>{isNew ? 'Nouveau client' : `Modifier ${fullName(c)}`}</DialogTitle>
            <DialogDescription>Un nom ou un numéro de téléphone suffit.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            {field('prenom', 'Prénom', { autoFocus: isNew && !!c.tel })}
            {field('nom', 'Nom')}
            {field('tel', 'Téléphone', { type: 'tel', inputMode: 'tel', autoFocus: isNew && !c.tel, 'aria-invalid': tried && !valid })}
            {field('email', 'Email', { type: 'email' })}
            <div className="sm:col-span-2">{field('adresse', 'Adresse')}</div>
            {field('cp', 'Code postal', { inputMode: 'numeric' })}
            {field('ville', 'Ville')}
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="f-commentaire">Commentaire permanent</Label>
              <Textarea id="f-commentaire" value={c.commentaire} onChange={set('commentaire')} placeholder="Code, étage, « appeler avant »… imprimé sur chaque ticket" />
            </div>
          </div>
          {duplicate && (
            <div className="bg-gold-soft text-accent-foreground flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <div className="flex-1">Ce numéro est déjà celui de <strong>{fullName(duplicate)}</strong>.</div>
              <Button type="button" size="sm" variant="outline" onClick={() => onOpenExisting(duplicate)}>Ouvrir sa fiche</Button>
            </div>
          )}
          {tried && !valid && <p className="text-destructive text-sm">Indiquez au moins un nom ou un téléphone.</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit">{isNew ? 'Créer le client' : 'Enregistrer'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
