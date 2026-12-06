import { useRef, useState } from 'react'
import { FileUp, Upload } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FIELD_LABELS, decode, readClients, type ParsedImport } from '@/lib/csv'
import { formatPhone, fullName, mergeImport, type Client } from '@/lib/clients'
import { cn } from '@/lib/utils'

type Props = {
  open: boolean
  onOpenChange: (o: boolean) => void
  current: Client[]
  onImport: (mode: 'replace' | 'merge', list: Client[], message: string) => void
}

export function ImportDialog({ open, onOpenChange, current, onImport }: Props) {
  const [parsed, setParsed] = useState<(ParsedImport & { file: string }) | null>(null)
  const [error, setError] = useState('')
  const [mode, setMode] = useState<'replace' | 'merge'>(current.length ? 'merge' : 'replace')
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const reset = (o: boolean) => {
    if (!o) { setParsed(null); setError('') } else setMode(current.length ? 'merge' : 'replace')
    onOpenChange(o)
  }

  const readFile = async (f?: File | null) => {
    if (!f) return
    setError('')
    try { setParsed({ ...readClients(decode(await f.arrayBuffer())), file: f.name }) }
    catch (e) { setParsed(null); setError(e instanceof Error ? e.message : 'Fichier illisible') }
  }

  const confirm = () => {
    if (!parsed) return
    if (mode === 'replace') onImport('replace', parsed.clients, `${parsed.clients.length} clients importés`)
    else {
      const m = mergeImport(current, parsed.clients)
      onImport('merge', m.list, `${m.added} ajoutés, ${m.updated} mis à jour`)
    }
    reset(false)
  }

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Importer des clients</DialogTitle>
          <DialogDescription>Fichier CSV exporté de votre caisse (SumUp, Flatpay…) ou d'un tableur.</DialogDescription>
        </DialogHeader>

        {!parsed ? (
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={e => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); readFile(e.dataTransfer.files[0]) }}
            className={cn(
              'hover:border-ring hover:bg-accent/40 flex flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors',
              drag && 'border-ring bg-accent/40',
            )}
          >
            <Upload className="text-muted-foreground size-8" />
            <span className="font-medium">Glissez le fichier ici ou cliquez pour le choisir</span>
            <span className="text-muted-foreground text-sm">Séparateur « ; » ou « , » · accents gérés</span>
            {error && <span className="text-destructive mt-2 text-sm">{error}</span>}
          </button>
        ) : (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <FileUp className="text-muted-foreground size-4" />
              <span className="font-medium">{parsed.file}</span>
              <span className="text-muted-foreground">· {parsed.clients.length} clients</span>
              <Button variant="link" size="sm" className="ml-auto h-auto p-0" onClick={() => setParsed(null)}>Changer de fichier</Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {parsed.columns.map((col, i) => (
                <Badge key={i} variant={col.target ? 'secondary' : 'outline'} className={cn(!col.target && 'text-muted-foreground line-through')}>
                  {col.target ? FIELD_LABELS[col.target] : col.header}
                </Badge>
              ))}
            </div>
            <div className="overflow-hidden rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-muted/60 text-muted-foreground text-left text-xs">
                  <tr><th className="px-3 py-2 font-medium">Nom</th><th className="px-3 py-2 font-medium">Téléphone</th><th className="hidden px-3 py-2 font-medium sm:table-cell">Adresse</th></tr>
                </thead>
                <tbody>
                  {parsed.clients.slice(0, 4).map(c => (
                    <tr key={c.id} className="border-t">
                      <td className="px-3 py-2">{fullName(c)}</td>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">{formatPhone(c.tel)}</td>
                      <td className="text-muted-foreground hidden truncate px-3 py-2 sm:table-cell">{[c.adresse, c.ville].filter(Boolean).join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <RadioGroup value={mode} onValueChange={v => setMode(v as typeof mode)} className="grid gap-2 sm:grid-cols-2">
              {([
                ['merge', 'Ajouter / mettre à jour', 'Garde vos clients ; même ID ou même téléphone = mise à jour.'],
                ['replace', 'Remplacer toute la liste', `Les ${current.length} clients actuels sont remplacés.`],
              ] as const).map(([v, title, desc]) => (
                <Label key={v} htmlFor={`m-${v}`} className="has-[[data-state=checked]]:border-ring has-[[data-state=checked]]:bg-accent/40 flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal">
                  <RadioGroupItem id={`m-${v}`} value={v} className="mt-0.5" />
                  <span className="grid gap-1"><span className="font-medium">{title}</span><span className="text-muted-foreground text-xs leading-snug">{desc}</span></span>
                </Label>
              ))}
            </RadioGroup>
          </div>
        )}

        <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={e => { readFile(e.target.files?.[0]); e.target.value = '' }} />
        <DialogFooter>
          <Button variant="outline" onClick={() => reset(false)}>Annuler</Button>
          <Button disabled={!parsed} onClick={confirm} variant={mode === 'replace' && current.length ? 'destructive' : 'default'}>
            {mode === 'replace' ? 'Remplacer' : 'Importer'} {parsed ? `${parsed.clients.length} clients` : ''}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
