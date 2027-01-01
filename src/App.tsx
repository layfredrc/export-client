import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen, Check, Cloud, Store, CloudAlert, Download, History, ReceiptText, FileUp, HardDrive, Loader2, LogOut, Menu, Plus, Search, Settings2, Upload, X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Kbd } from '@/components/ui/kbd'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ClientList } from '@/components/client-list'
import { ClientDetail } from '@/components/client-detail'
import { ClientFormDialog } from '@/components/client-form-dialog'
import { ImportDialog } from '@/components/import-dialog'
import { SettingsDialog } from '@/components/settings-dialog'
import { NoteDialog } from '@/components/note-dialog'
import { NotesHistoryDialog } from '@/components/notes-history-dialog'
import { MenuDialog } from '@/components/menu-dialog'
import { useNotes } from '@/hooks/use-notes'
import { money, totals, type Note, type NoteDraft } from '@/lib/notes'
import { LoginScreen } from '@/components/login-screen'
import { Ticket } from '@/components/ticket'
import { useStore } from '@/hooks/use-store'
import { avatarOf, digits, emptyClient, forSite, fullName, search, siteOf, strip, type Client, type Indexed } from '@/lib/clients'
import { SitePicker } from '@/components/site-picker'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { toCSV } from '@/lib/csv'
import { printNote, printTicket } from '@/lib/print'
import { PrinterError, printerOrigin } from '@/lib/epos'
import { getPrinterConfig, setPrinterConfig, usePrinterConfig } from '@/lib/printer-config'
import { cn } from '@/lib/utils'

export default function App() {
  const { mode } = useStore()
  if (mode === 'login') return <LoginScreen />
  if (mode === 'loading') {
    return (
      <div className="text-muted-foreground flex min-h-dvh items-center justify-center gap-2">
        <Loader2 className="size-5 animate-spin" /> Chargement des clients…
      </div>
    )
  }
  return <SiteGate />
}

/** L'appareil doit savoir pour quel restaurant il travaille (choisi une fois, à la connexion). */
function SiteGate() {
  const { settings } = useStore()
  const printer = usePrinterConfig()
  useSiteIcon(printer.site)
  if (printer.site && settings.sites.some(s => s.id === printer.site)) return <Workspace />
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,var(--gold-soft),transparent_60%)] p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Quel restaurant ?</CardTitle>
          <CardDescription>Choisi une fois pour cet iPad : entête, logo et notes de ce restaurant. Modifiable ensuite dans le menu.</CardDescription>
        </CardHeader>
        <CardContent>
          <SitePicker sites={settings.sites} value={printer.site} onChange={id => setPrinterConfig({ ...getPrinterConfig(), site: id })} />
        </CardContent>
      </Card>
    </div>
  )
}

/** Icône de l'onglet aux couleurs du restaurant choisi. */
function useSiteIcon(site?: string) {
  useEffect(() => {
    const href = avatarOf(site)
    document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="apple-touch-icon"]').forEach(l => { l.href = href })
  }, [site])
}

function SyncBadge() {
  const { mode, sync } = useStore()
  const [label, Icon, cls, tip] =
    mode === 'local' ? ['Ce poste uniquement', HardDrive, 'text-muted-foreground', 'Pas de base partagée : les données restent dans ce navigateur.']
    : sync === 'saving' ? ['Enregistrement…', Loader2, 'text-muted-foreground [&>svg]:animate-spin', 'Envoi vers la base partagée.']
    : sync === 'error' ? ['Erreur d’enregistrement', CloudAlert, 'text-destructive', 'Le dernier changement n’a pas été enregistré. Réessayez.']
    : ['Base partagée', Cloud, 'text-emerald-700 dark:text-emerald-400', 'Tous les postes voient la même liste.']
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline" className={cn('hidden gap-1.5 font-normal sm:inline-flex', cls)}><Icon /> {label}</Badge>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  )
}

function Workspace() {
  const store = useStore()
  const { clients, recent, mode } = store
  const printer = usePrinterConfig()
  // Réglages vus depuis cet appareil : entête de son restaurant (Baan Thai 88, Baan Thai 2…).
  const settings = useMemo(() => forSite(store.settings, printer.site), [store.settings, printer.site])
  const site = siteOf(store.settings, printer.site)
  const notesStore = useNotes()
  // Chaque restaurant ne voit que ses propres notes (numérotation séparée).
  const siteNotes = useMemo(() => notesStore.notes.filter(n => n.site.id === site.id), [notesStore.notes, site.id])
  const [noteFor, setNoteFor] = useState<{ open: boolean; client: Client | null }>({ open: false, client: null })
  const [historyOpen, setHistoryOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const [query, setQuery] = useState('')
  const [sel, setSel] = useState<{ idx: number; id?: string }>({ idx: 0 })
  const [note, setNote] = useState('')
  const [form, setForm] = useState<{ open: boolean; isNew: boolean; client: Client | null }>({ open: false, isNew: false, client: null })
  const [importOpen, setImportOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [toDelete, setToDelete] = useState<Client | null>(null)
  const [mobileDetail, setMobileDetail] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  // Liste affichée : sans recherche, les clients récents d'abord, puis tout le monde de A à Z.
  const recents = useMemo(() => {
    const byId = new Map(clients.map(c => [c.id, c]))
    return recent.map(id => byId.get(id)).filter(Boolean) as Indexed[]
  }, [clients, recent])
  const results = useMemo(() => search(clients, query), [clients, query])
  const items = useMemo(() => (query.trim() ? results : [...recents, ...results]), [query, results, recents])
  const recentCount = query.trim() ? 0 : recents.length

  // Garde la sélection sur le même client quand la liste change (rafraîchissement, modification).
  useEffect(() => {
    setSel(s => {
      if (s.id && items[s.idx]?.id === s.id) return s
      const i = s.id ? items.findIndex(c => c.id === s.id) : -1
      return i >= 0 ? { idx: i, id: s.id } : { idx: 0, id: items[0]?.id }
    })
  }, [items])

  const selected = items[sel.idx]
  useEffect(() => setNote(''), [selected?.id])

  const select = useCallback((idx: number) => {
    const i = Math.max(0, Math.min(idx, Math.min(items.length, 300) - 1))
    setSel({ idx: i, id: items[i]?.id })
  }, [items])

  const onQuery = (q: string) => {
    setQuery(q)
    setSel({ idx: 0, id: undefined })
  }

  const showPrintError = (e: unknown, t?: string | number) => {
    const cfg = getPrinterConfig()
    const err = e instanceof PrinterError ? e : new PrinterError('Impression impossible.', 'printer')
    toast.error(err.message, {
      id: t,
      duration: 12000,
      description: err.kind === 'unreachable'
        ? 'Vérifiez que l\u2019imprimante est allumée et sur le même Wi-Fi, puis autorisez-la une fois dans Safari.'
        : err.kind === 'config' ? 'Renseignez son adresse IP dans « Ticket & imprimante ».' : undefined,
      action: err.kind === 'unreachable'
        ? { label: 'Autoriser', onClick: () => window.open(printerOrigin(cfg.host), '_blank') }
        : { label: 'Réglages', onClick: () => setSettingsOpen(true) },
    })
  }

  /** Émet la note (numéro définitif) puis l'imprime ; une note émise reste dans l'historique même si l'impression échoue. */
  const issueNote = async (draft: NoteDraft) => {
    let n: Note
    try { n = await notesStore.create(site, draft) } catch (e) {
      toast.error('Note non enregistrée', { description: e instanceof Error ? e.message : 'Réessayez.' })
      return false
    }
    const t = getPrinterConfig().mode === 'epos' ? toast.loading(`Impression de la note ${n.number}…`) : undefined
    try {
      await printNote(n, settings)
      toast.success(`Note ${n.number} émise`, { id: t, description: `${money(totals(n.lines).ttc)} € TTC` })
    } catch (e) {
      showPrintError(e, t)
      toast.info(`Note ${n.number} enregistrée`, { description: 'Réimprimez-la depuis « Notes émises ».' })
    }
    return true
  }

  const reprintNote = async (n: Note) => {
    const t = getPrinterConfig().mode === 'epos' ? toast.loading(`Duplicata de la note ${n.number}…`) : undefined
    try { await printNote(n, settings, true); if (t !== undefined) toast.success('Duplicata imprimé', { id: t }) } catch (e) { showPrintError(e, t) }
  }

  const printing = useRef(false)
  const doPrint = useCallback(async (c?: Client) => {
    if (!c || printing.current) return
    printing.current = true
    store.touchRecent(c.id)
    const cfg = getPrinterConfig()
    const t = cfg.mode === 'epos' ? toast.loading('Impression…') : undefined
    try {
      await printTicket(c, note, settings)
      if (t !== undefined) toast.success('Ticket imprimé', { id: t })
      setNote('')
      // Au clavier : on revient sur la recherche pour le client suivant. Sur iPad, on évite de faire surgir le clavier.
      if (!matchMedia('(pointer: coarse)').matches) { searchRef.current?.focus(); searchRef.current?.select() }
    } catch (e) {
      showPrintError(e, t)
    } finally {
      printing.current = false
    }
  }, [note, settings, store])

  const openNew = () => {
    const d = digits(query)
    const c = emptyClient()
    if (d.length >= 6) c.tel = query.trim()
    else if (query.trim()) {
      const parts = query.trim().split(/\s+/)
      c.prenom = parts.length > 1 ? parts.slice(0, -1).join(' ') : ''
      c.nom = parts[parts.length - 1]
    }
    setForm({ open: true, isNew: true, client: c })
  }

  const saveForm = async (c: Client) => {
    const isNew = form.isNew
    setForm(f => ({ ...f, open: false }))
    if (isNew) { setQuery(''); setSel({ idx: 0, id: c.id }); store.touchRecent(c.id) }
    if (await store.saveClient(c)) toast.success(isNew ? `${fullName(c)} ajouté` : 'Fiche enregistrée')
  }

  const confirmDelete = async () => {
    const c = toDelete
    setToDelete(null)
    if (!c) return
    setMobileDetail(false)
    if (await store.deleteClient(c)) {
      toast(`${fullName(c)} supprimé`, {
        action: { label: 'Annuler', onClick: () => store.saveClient(strip(c)).then(ok => ok && toast.success('Client restauré')) },
      })
    }
  }

  const exportCSV = () => {
    const blob = new Blob([toCSV(clients.map(strip))], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    const d = new Date()
    a.download = `clients_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  // Raccourcis : « / » ou Ctrl+K pour chercher, Ctrl+Alt+N (ou « n » hors saisie) pour un nouveau client.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[role=dialog],[role=alertdialog]')) return
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select()
      } else if (e.key === 'n' && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault(); openNew()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); select(sel.idx + 1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); select(sel.idx - 1) }
    else if (e.key === 'PageDown') { e.preventDefault(); select(sel.idx + 10) }
    else if (e.key === 'PageUp') { e.preventDefault(); select(sel.idx - 10) }
    else if (e.key === 'Enter') { e.preventDefault(); if (selected) doPrint(selected); else if (query.trim()) openNew() }
    else if (e.key === 'Escape') { if (query) { e.preventDefault(); onQuery('') } else searchRef.current?.blur() }
  }

  return (
    <div className="flex h-dvh flex-col">
      <header className="bg-card flex items-center gap-3 border-b px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(0.75rem,env(safe-area-inset-left))] sm:px-4">
        <img src={avatarOf(site.id)} alt="" className="size-11 rounded-xl shadow-sm" />
        <div className="mr-auto min-w-0">
          <h1 className="truncate leading-tight font-semibold">{settings.name || 'Répertoire clients'}</h1>
          <p className="text-muted-foreground text-xs">{clients.length} clients</p>
        </div>
        <SyncBadge />
        <Button variant="outline" onClick={() => setNoteFor({ open: true, client: selected ?? null })}><ReceiptText /> <span className="hidden lg:inline">Note</span></Button>
        <Button onClick={openNew}><Plus /> <span className="hidden sm:inline">Nouveau client</span></Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Menu"><Menu /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel className="text-muted-foreground flex items-center gap-2 text-xs font-normal"><Store className="size-3.5" /> Restaurant de cet iPad</DropdownMenuLabel>
            {store.settings.sites.map(s => (
              <DropdownMenuItem key={s.id} onSelect={() => { if (s.id !== site.id) { setPrinterConfig({ ...getPrinterConfig(), site: s.id }); toast.success(`Vous êtes sur ${s.name}`) } }}>
                <img src={avatarOf(s.id)} alt="" className="size-6 rounded-md" /> {s.name}
                {s.id === site.id && <Check className="ml-auto" />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setNoteFor({ open: true, client: null })}><ReceiptText /> Nouvelle note / fiche repas</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setHistoryOpen(true)}><History /> Notes émises</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setMenuOpen(true)}><BookOpen /> Carte &amp; TVA</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setImportOpen(true)}><Upload /> Importer un CSV</DropdownMenuItem>
            <DropdownMenuItem onSelect={exportCSV} disabled={!clients.length}><Download /> Exporter en CSV</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setSettingsOpen(true)}><Settings2 /> Ticket &amp; imprimante</DropdownMenuItem>
            {mode === 'remote' && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={store.logout}><LogOut /> Se déconnecter<DropdownMenuShortcut /></DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {!clients.length ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="grid max-w-sm justify-items-center gap-3 text-center">
            <FileUp className="text-muted-foreground size-10" />
            <h2 className="text-lg font-semibold">Aucun client pour l'instant</h2>
            <p className="text-muted-foreground text-sm">Importez le fichier CSV exporté de votre ancienne caisse, ou créez vos clients un par un.</p>
            <div className="flex gap-2">
              <Button onClick={() => setImportOpen(true)}><Upload /> Importer un CSV</Button>
              <Button variant="outline" onClick={openNew}><Plus /> Nouveau client</Button>
            </div>
          </div>
        </div>
      ) : (
        <main className="grid min-h-0 flex-1 pb-[env(safe-area-inset-bottom)] md:grid-cols-[minmax(280px,340px)_1fr] tab:grid-cols-[minmax(300px,360px)_1fr_auto] 2xl:grid-cols-[minmax(320px,420px)_1fr_auto]">
          {/* Recherche + liste */}
          <section className={cn('bg-card/40 flex min-h-0 flex-col md:border-r', mobileDetail && 'hidden md:flex')}>
            <div className="border-b p-3">
              <div className="relative">
                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2" />
                <Input
                  ref={searchRef}
                  autoFocus={!matchMedia('(pointer: coarse)').matches}
                  type="search"
                  enterKeyHint="search"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  value={query}
                  onChange={e => onQuery(e.target.value)}
                  onKeyDown={onSearchKey}
                  placeholder="Nom, téléphone, rue…"
                  aria-label="Rechercher un client"
                  className="h-12 pr-16 pl-10 text-lg md:text-lg"
                />
                {query ? (
                  <Button variant="ghost" size="icon-sm" className="absolute top-1/2 right-2 -translate-y-1/2" onClick={() => { onQuery(''); searchRef.current?.focus() }} aria-label="Effacer">
                    <X />
                  </Button>
                ) : (
                  <Kbd className="absolute top-1/2 right-3 -translate-y-1/2 pointer-coarse:hidden">/</Kbd>
                )}
              </div>
              <div className="text-muted-foreground mt-2 flex items-center justify-between px-1 text-xs">
                <span className="truncate">{query.trim() ? `${results.length} résultat${results.length > 1 ? 's' : ''}` : 'Nom, rue ou chiffres du numéro'}</span>
                <span className="hidden shrink-0 items-center gap-1 whitespace-nowrap md:flex pointer-coarse:!hidden"><Kbd>↑</Kbd><Kbd>↓</Kbd> choisir · <Kbd>Entrée</Kbd> imprimer</span>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {items.length ? (
                <ClientList
                  items={items}
                  query={query}
                  selectedIndex={sel.idx}
                  recentCount={recentCount}
                  onSelect={i => { select(i); setMobileDetail(true) }}
                  onOpen={c => setForm({ open: true, isNew: false, client: strip(c) })}
                />
              ) : (
                <div className="grid justify-items-center gap-3 p-8 text-center">
                  <p className="text-muted-foreground">Aucun client ne correspond à « {query} ».</p>
                  <Button variant="outline" onClick={openNew}><Plus /> Créer « {query.trim()} »</Button>
                </div>
              )}
            </div>
          </section>

          {/* Fiche */}
          <section className={cn('bg-card flex min-h-0 flex-col', !mobileDetail && 'hidden md:flex')}>
            {selected ? (
              <ClientDetail
                client={selected}
                note={note}
                onNote={setNote}
                onPrint={() => doPrint(selected)}
                onBill={() => setNoteFor({ open: true, client: strip(selected) })}
                onEdit={() => setForm({ open: true, isNew: false, client: strip(selected) })}
                onDelete={() => setToDelete(strip(selected))}
                onBack={() => setMobileDetail(false)}
              />
            ) : (
              <div className="text-muted-foreground flex flex-1 items-center justify-center p-6 text-sm">Sélectionnez un client.</div>
            )}
          </section>

          {/* Aperçu du ticket (iPad paysage et plus large) */}
          <aside className="bg-muted/50 hidden min-h-0 flex-col items-center gap-3 overflow-y-auto border-l p-4 tab:flex 2xl:p-5">
            <span className="text-muted-foreground text-xs font-medium">Aperçu du ticket</span>
            {selected && <div className="rounded-sm shadow-lg"><Ticket client={selected} note={note} settings={settings} /></div>}
          </aside>
        </main>
      )}

      <ClientFormDialog
        open={form.open}
        isNew={form.isNew}
        initial={form.client}
        clients={clients}
        onOpenChange={o => setForm(f => ({ ...f, open: o }))}
        onSave={saveForm}
        onOpenExisting={c => { setForm(f => ({ ...f, open: false })); setQuery(''); setSel({ idx: 0, id: c.id }); setMobileDetail(true) }}
      />
      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        current={clients}
        onImport={async (m, list, msg) => {
          const t = toast.loading('Import en cours…')
          const ok = await store.importClients(m, list)
          toast.dismiss(t)
          if (ok) toast.success(msg)
        }}
      />
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={store.settings}
        shared={mode === 'remote'}
        onSave={async s => { setSettingsOpen(false); if (await store.saveSettings(s)) toast.success(mode === 'remote' ? 'Réglages enregistrés pour tous les postes' : 'Réglages enregistrés') }}
      />
      <NoteDialog
        open={noteFor.open}
        onOpenChange={o => setNoteFor(f => ({ ...f, open: o }))}
        settings={settings}
        site={site}
        client={noteFor.client}
        onEditMenu={() => setMenuOpen(true)}
        onIssue={issueNote}
      />
      <NotesHistoryDialog
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        notes={siteNotes}
        loading={notesStore.loading}
        settings={settings}
        onRefresh={() => { notesStore.refresh().catch(() => toast.error('Historique injoignable')) }}
        onNew={() => { setHistoryOpen(false); setNoteFor({ open: true, client: null }) }}
        onReprint={reprintNote}
      />
      <MenuDialog
        open={menuOpen}
        onOpenChange={setMenuOpen}
        menu={store.settings.menu}
        onSave={async menu => { setMenuOpen(false); if (await store.saveSettings({ ...store.settings, menu })) toast.success(`Carte enregistrée (${menu.length} plats)`) }}
      />
      <AlertDialog open={!!toDelete} onOpenChange={o => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer {toDelete && fullName(toDelete)} ?</AlertDialogTitle>
            <AlertDialogDescription>La fiche sera retirée pour tous les postes. Vous pourrez annuler juste après.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive hover:bg-destructive/90 text-white" onClick={confirmDelete}>Supprimer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
