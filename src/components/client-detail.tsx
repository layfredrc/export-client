import { ReceiptText, Copy, MapPin, MoreHorizontal, Pencil, Phone, Printer, Trash2, Mail, ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cityLine, formatPhone, fullName, phoneKey, type Client } from '@/lib/clients'

type Props = {
  client: Client
  note: string
  onNote: (v: string) => void
  onPrint: () => void
  onBill: () => void
  onEdit: () => void
  onDelete: () => void
  onBack: () => void
}

const mapsUrl = (c: Client) =>
  'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([c.adresse, c.cp, c.ville].filter(Boolean).join(' '))

export function ClientDetail({ client: c, note, onNote, onPrint, onBill, onEdit, onDelete, onBack }: Props) {
  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); toast.success(`${what} copié`) } catch { toast.error('Copie impossible') }
  }
  const city = cityLine(c)
  const hasAddress = !!(c.adresse || city)

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-2 border-b p-4 sm:p-5">
        <Button variant="ghost" size="icon-sm" className="-ml-1 md:hidden" onClick={onBack} aria-label="Retour à la liste">
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-2xl font-semibold tracking-tight">{fullName(c)}</h2>
          {c.cree && <p className="text-muted-foreground mt-0.5 text-xs">Client depuis le {c.cree.slice(0, 10).split('-').reverse().join('/')}</p>}
        </div>
        <Button variant="outline" size="sm" onClick={onEdit}><Pencil /> Modifier</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Plus d'actions"><MoreHorizontal /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {c.tel && <DropdownMenuItem onSelect={() => copy(formatPhone(c.tel), 'Numéro')}><Copy /> Copier le numéro</DropdownMenuItem>}
            {hasAddress && <DropdownMenuItem onSelect={() => copy([c.adresse, city].filter(Boolean).join(', '), 'Adresse')}><Copy /> Copier l'adresse</DropdownMenuItem>}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}><Trash2 /> Supprimer le client</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4 sm:p-5">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground mb-1 flex items-center gap-1.5 text-xs font-medium"><Phone className="size-3.5" /> Téléphone</dt>
            <dd className="text-xl font-semibold tabular-nums">
              {c.tel ? <a className="hover:underline" href={`tel:${phoneKey(c.tel) || c.tel}`}>{formatPhone(c.tel)}</a> : <span className="text-muted-foreground text-base font-normal">Non renseigné</span>}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground mb-1 flex items-center gap-1.5 text-xs font-medium"><MapPin className="size-3.5" /> Adresse</dt>
            <dd>
              {hasAddress ? (
                <a href={mapsUrl(c)} target="_blank" rel="noreferrer" className="hover:underline" title="Ouvrir dans Google Maps">
                  {c.adresse && <div>{c.adresse}</div>}
                  {city && <div className="font-medium">{city}</div>}
                </a>
              ) : <span className="text-muted-foreground">Non renseignée</span>}
            </dd>
          </div>
          {c.email && (
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground mb-1 flex items-center gap-1.5 text-xs font-medium"><Mail className="size-3.5" /> Email</dt>
              <dd className="truncate">{c.email}</dd>
            </div>
          )}
        </dl>

        {c.commentaire ? (
          <div className="border-gold/50 bg-gold-soft rounded-lg border px-3.5 py-3">
            <div className="text-accent-foreground mb-1 text-xs font-medium">Commentaire permanent (imprimé sur chaque ticket)</div>
            <p className="font-medium whitespace-pre-wrap">{c.commentaire}</p>
          </div>
        ) : (
          <button onClick={onEdit} className="text-muted-foreground hover:text-foreground hover:border-ring rounded-lg border border-dashed px-3.5 py-3 text-left text-sm transition-colors">
            + Ajouter un commentaire permanent (code, étage, « appeler avant »…)
          </button>
        )}

        <div className="grid gap-2">
          <Label htmlFor="note">Note pour ce ticket <span className="text-muted-foreground font-normal">(non enregistrée)</span></Label>
          <Textarea
            id="note"
            value={note}
            onChange={e => onNote(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onPrint() } }}
            placeholder="ex : 2 pad thaï, livraison 20h15"
            className="min-h-20"
          />
        </div>
      </div>

      <div className="bg-card/80 sticky bottom-0 flex items-center gap-3 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur sm:p-5">
        <Button size="lg" className="h-12 flex-1 text-base 2xl:flex-none" onClick={onPrint}>
          <Printer /> Imprimer le ticket
        </Button>
        <Button size="lg" variant="outline" className="h-12" onClick={onBill}>
          <ReceiptText /> Note
        </Button>
        <span className="text-muted-foreground hidden items-center gap-1 text-xs whitespace-nowrap 2xl:flex pointer-coarse:!hidden">
          <Kbd>Entrée</Kbd> depuis la recherche · <Kbd>Ctrl</Kbd>+<Kbd>Entrée</Kbd> depuis la note
        </span>
      </div>
    </div>
  )
}
