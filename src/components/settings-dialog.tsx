import { useEffect, useRef, useState } from 'react'
import { ImageUp, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Ticket } from '@/components/ticket'
import { DEFAULT_SETTINGS, type Client, type Settings } from '@/lib/clients'

const SAMPLE: Client = {
  id: 'exemple', prenom: 'Camille', nom: 'Exemple', tel: '0612345678', email: '',
  adresse: '12 rue des Lilas', ville: 'Fontenay-Trésigny', cp: '77610', commentaire: 'Code 1234B · 2e étage',
}

/** Réduit le logo (≈ 384 px, la largeur d'une tête d'impression 80 mm) et le met sur fond blanc. */
function shrinkLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const s = Math.min(1, 384 / img.width)
      const cv = document.createElement('canvas')
      cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s)
      const g = cv.getContext('2d')!
      g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height)
      URL.revokeObjectURL(img.src)
      resolve(cv.toDataURL('image/png'))
    }
    img.onerror = reject
    img.src = URL.createObjectURL(file)
  })
}

type Props = { open: boolean; onOpenChange: (o: boolean) => void; settings: Settings; onSave: (s: Settings) => void; shared: boolean }

export function SettingsDialog({ open, onOpenChange, settings, onSave, shared }: Props) {
  const [s, setS] = useState(settings)
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => { if (open) setS(settings) }, [open, settings])
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS(prev => ({ ...prev, [k]: v }))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Entête &amp; ticket</DialogTitle>
          <DialogDescription>
            {shared ? 'Ces réglages sont partagés par tous les postes.' : 'Ces réglages sont enregistrés sur ce poste.'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 md:grid-cols-[1fr_auto]">
          <div className="grid content-start gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="s-name">Nom affiché</Label>
              <Input id="s-name" value={s.name} onChange={e => set('name', e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="s-lines">Lignes d'entête</Label>
              <Textarea id="s-lines" value={s.lines} onChange={e => set('lines', e.target.value)} placeholder="Adresse, téléphone…" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="s-footer">Pied de ticket</Label>
              <Textarea id="s-footer" value={s.footer} onChange={e => set('footer', e.target.value)} className="min-h-12" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label>Largeur du rouleau</Label>
                <Select value={s.width} onValueChange={v => set('width', v as Settings['width'])}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="80">80 mm</SelectItem><SelectItem value="58">58 mm</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Taille du texte</Label>
                <Select value={s.font} onValueChange={v => set('font', v as Settings['font'])}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="10">Petite</SelectItem><SelectItem value="12">Normale</SelectItem><SelectItem value="14">Grande</SelectItem></SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label>Logo</Label>
              <div className="flex items-center gap-2">
                {s.logo ? <img src={s.logo} alt="" className="h-12 rounded border bg-white p-1" /> : <span className="text-muted-foreground text-sm">Aucun logo</span>}
                <Button type="button" variant="outline" size="sm" onClick={() => file.current?.click()}><ImageUp /> Changer</Button>
                {s.logo && <Button type="button" variant="ghost" size="sm" onClick={() => set('logo', '')}><X /> Retirer</Button>}
                {s.logo !== DEFAULT_SETTINGS.logo && <Button type="button" variant="link" size="sm" onClick={() => set('logo', DEFAULT_SETTINGS.logo)}>Logo Baan Thai</Button>}
              </div>
              <input ref={file} type="file" accept="image/*" hidden onChange={async e => { const f = e.target.files?.[0]; if (f) set('logo', await shrinkLogo(f)); e.target.value = '' }} />
            </div>
            <Label className="flex items-center gap-3 font-normal">
              <Switch checked={s.date} onCheckedChange={v => set('date', v)} /> Imprimer la date et l'heure
            </Label>
          </div>
          <div className="grid content-start justify-items-center gap-2">
            <span className="text-muted-foreground text-xs font-medium">Aperçu</span>
            <div className="bg-muted/60 rounded-lg p-3">
              <div className="shadow-md"><Ticket client={SAMPLE} note="" settings={s} /></div>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button onClick={() => onSave({ ...s, name: s.name.trim() || DEFAULT_SETTINGS.name, lines: s.lines.trim(), footer: s.footer.trim() })}>Enregistrer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
