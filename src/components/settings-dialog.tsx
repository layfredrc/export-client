import { useEffect, useRef, useState } from 'react'
import { ExternalLink, ImageUp, Loader2, Plus, Printer, X } from 'lucide-react'
import { toast } from 'sonner'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { PrinterError, cleanHost, openPrintTab, printEpos, printerOrigin } from '@/lib/epos'
import { getPrinterConfig, setPrinterConfig, type PrinterConfig } from '@/lib/printer-config'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Ticket } from '@/components/ticket'
import { DEFAULT_SETTINGS, forSite, newId, siteOf, type Client, type Settings, type Site } from '@/lib/clients'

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
  const [printer, setPrinter] = useState<PrinterConfig>(getPrinterConfig)
  const [testing, setTesting] = useState(false)
  // Reset only when the dialog opens: the 30 s refresh (or coming back from the printer tab)
  // hands us a new settings object and must not wipe what is being typed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) { setS(settings); setPrinter(getPrinterConfig()) } }, [open])
  const site = siteOf(s, printer.site)
  const setSite = (patch: Partial<Site>) => setS(o => ({ ...o, sites: o.sites.map(x => (x.id === site.id ? { ...x, ...patch } : x)) }))
  const addSite = () => {
    const id = newId()
    setS(o => ({ ...o, sites: [...o.sites, { id, name: 'Nouveau restaurant', lines: '', siret: '', tva: '' }] }))
    setPrinter(p => ({ ...p, site: id }))
  }
  // The printer is a per-device setting: keep it as soon as it changes, so the IP survives
  // a trip to the printer page even if Safari reloads this tab.
  useEffect(() => { if (open) setPrinterConfig({ ...printer, host: cleanHost(printer.host) }) }, [open, printer])

  const test = async () => {
    const tab = printer.transport === 'form' ? openPrintTab() : undefined
    setTesting(true)
    try {
      const r = await printEpos(SAMPLE, 'Ticket de test', forSite(s, printer.site), printer.host, tab)
      if (r === 'printed') toast.success('Ticket de test imprimé')
      else toast.success('Ticket de test envoyé', { description: 'L\u2019imprimante ne confirme pas : vérifiez qu\u2019il est bien sorti.' })
    } catch (e) {
      tab?.close()
      const err = e instanceof PrinterError ? e : new PrinterError('Impression impossible.', 'printer')
      if (err.kind === 'blocked') {
        setPrinter(p => ({ ...p, transport: 'form' }))
        toast.info('Safari bloque l\u2019envoi direct : autre méthode activée.', { description: 'Touchez encore « Ticket de test ». Un onglet s\u2019ouvre puis se referme tout seul.', duration: 12000 })
        return
      }
      toast.error(err.message, {
        description: err.kind === 'unreachable' ? 'Vérifiez l\u2019adresse IP et le Wi-Fi, puis touchez « Autoriser l\u2019imprimante ».' : undefined,
      })
    } finally { setTesting(false) }
  }
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS(prev => ({ ...prev, [k]: v }))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Ticket &amp; imprimante</DialogTitle>
          <DialogDescription>
            {shared ? 'L\u2019entête est partagée par tous les postes ; l\u2019imprimante se règle sur chaque appareil.' : 'Ces réglages sont enregistrés sur ce poste.'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 md:grid-cols-[1fr_auto]">
          <div className="grid content-start gap-4">
            <fieldset className="grid gap-3 rounded-lg border p-3.5">
              <legend className="px-1 text-sm font-medium">Impression sur cet appareil</legend>
              <RadioGroup value={printer.mode} onValueChange={v => setPrinter(p => ({ ...p, mode: v as PrinterConfig['mode'] }))} className="grid gap-2 sm:grid-cols-2">
                {([
                  ['epos', 'Epson en Wi-Fi / réseau', 'Direct, sans AirPrint ni pilote. Idéal sur iPad.'],
                  ['browser', 'Fenêtre d\u2019impression', 'Ordinateur avec le pilote Epson, ou AirPrint.'],
                ] as const).map(([v, title, desc]) => (
                  <Label key={v} htmlFor={`pm-${v}`} className="has-[[data-state=checked]]:border-ring has-[[data-state=checked]]:bg-accent/40 flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal">
                    <RadioGroupItem id={`pm-${v}`} value={v} className="mt-0.5" />
                    <span className="grid gap-1"><span className="font-medium">{title}</span><span className="text-muted-foreground text-xs leading-snug">{desc}</span></span>
                  </Label>
                ))}
              </RadioGroup>
              {printer.mode === 'epos' && (
                <div className="grid gap-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="s-ip">Adresse IP de l'imprimante</Label>
                    <Input id="s-ip" inputMode="decimal" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="ex : 192.168.1.50"
                      value={printer.host} onChange={e => setPrinter(p => ({ ...p, host: e.target.value, transport: undefined }))} />
                    <p className="text-muted-foreground text-xs leading-snug">
                      Elle est indiquée sur la feuille d'état de l'imprimante (bouton près de la prise réseau ou à l'allumage, selon le modèle). L'iPad et l'imprimante doivent être sur le même Wi-Fi.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={!cleanHost(printer.host)} asChild={!!cleanHost(printer.host)}>
                      {cleanHost(printer.host)
                        ? <a href={printerOrigin(printer.host)} target="_blank" rel="noreferrer"><ExternalLink /> 1. Autoriser l'imprimante</a>
                        : <span><ExternalLink /> 1. Autoriser l'imprimante</span>}
                    </Button>
                    <Button type="button" size="sm" onClick={test} disabled={!cleanHost(printer.host) || testing}>
                      {testing ? <Loader2 className="animate-spin" /> : <Printer />} 2. Ticket de test
                    </Button>
                  </div>
                  <p className="text-muted-foreground text-xs leading-snug">
                    « Autoriser » ouvre la page de l'imprimante : si Safari affiche « Connexion non privée », touchez « Afficher les détails » puis « visiter ce site web ». À faire une fois par appareil.
                  </p>
                </div>
              )}
            </fieldset>
            <fieldset className="grid gap-3 rounded-lg border p-3 pt-2">
              <legend className="px-1 text-sm font-medium">Restaurant</legend>
              <div className="grid gap-1.5">
                <Label>Cet appareil imprime pour</Label>
                <div className="flex gap-2">
                  <Select value={site.id} onValueChange={v => setPrinter(p => ({ ...p, site: v }))}>
                    <SelectTrigger className="flex-1"><SelectValue /></SelectTrigger>
                    <SelectContent>{s.sites.map(x => <SelectItem key={x.id} value={x.id}>{x.name || 'Sans nom'}</SelectItem>)}</SelectContent>
                  </Select>
                  <Button type="button" variant="outline" onClick={addSite}><Plus /> Ajouter</Button>
                </div>
                <p className="text-muted-foreground text-xs">Choix propre à cet appareil (Baan Thai 88 ou Baan Thai 2) : entête des tickets et des notes.</p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="s-name">Nom affiché</Label>
                <Input id="s-name" value={site.name} onChange={e => setSite({ name: e.target.value })} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="s-lines">Lignes d'entête</Label>
                <Textarea id="s-lines" value={site.lines} onChange={e => setSite({ lines: e.target.value })} placeholder="Adresse, téléphone…" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="s-siret">SIRET</Label>
                  <Input id="s-siret" inputMode="numeric" value={site.siret} onChange={e => setSite({ siret: e.target.value })} placeholder="14 chiffres" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="s-tva">N° de TVA intracommunautaire</Label>
                  <Input id="s-tva" value={site.tva} autoCapitalize="characters" onChange={e => setSite({ tva: e.target.value.toUpperCase() })} placeholder="FR…" />
                </div>
              </div>
              <p className="text-muted-foreground text-xs">SIRET et n° de TVA figurent sur les notes de restaurant, pas sur le ticket client.</p>
            </fieldset>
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
              <div className="shadow-md"><Ticket client={SAMPLE} note="" settings={forSite(s, printer.site)} /></div>
            </div>
          </div>
        </div>
        <DialogFooter className="items-center">
          <span className="text-muted-foreground mr-auto hidden text-[11px] sm:block">version {__APP_VERSION__}</span>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button onClick={() => { setPrinterConfig({ ...printer, host: cleanHost(printer.host) }); onSave({
            ...s,
            sites: s.sites.map(x => ({ ...x, name: x.name.trim() || DEFAULT_SETTINGS.name, lines: x.lines.trim(), siret: x.siret.replace(/\s/g, ''), tva: x.tva.replace(/\s/g, '') })),
            name: s.sites[0].name.trim() || DEFAULT_SETTINGS.name, lines: s.sites[0].lines.trim(), footer: s.footer.trim(),
          }) }}>Enregistrer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
