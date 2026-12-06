import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { ApiError, api, setPassword } from '@/lib/api'
import { indexClient, strip, withDefaults, type Client, type Indexed, type Settings } from '@/lib/clients'

const KEY_C = 'repclients.clients.v1'
const KEY_S = 'repclients.settings.v1'
const KEY_R = 'repclients.recent.v1'

const load = <T,>(k: string, d: T): T => { try { return (JSON.parse(localStorage.getItem(k) ?? 'null') as T) ?? d } catch { return d } }
const store = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* plein ou indisponible */ } }

/**
 * - « remote » : l'appli tourne avec son API (Vercel) → base partagée entre tous les postes.
 * - « local »  : pas d'API (fichier ouvert sans serveur) → données dans ce navigateur uniquement.
 * - « login »  : API présente, mot de passe requis.
 */
export type Mode = 'loading' | 'remote' | 'local' | 'login'
export type Sync = 'idle' | 'saving' | 'error'

type Store = {
  mode: Mode
  sync: Sync
  clients: Indexed[]
  settings: Settings
  recent: string[]
  login: (pw: string) => Promise<void>
  logout: () => void
  saveClient: (c: Client) => Promise<boolean>
  deleteClient: (c: Client) => Promise<boolean>
  importClients: (mode: 'replace' | 'merge', list: Client[]) => Promise<boolean>
  saveSettings: (s: Settings) => Promise<boolean>
  touchRecent: (id: string) => void
  reload: () => Promise<void>
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>('loading')
  const [sync, setSync] = useState<Sync>('idle')
  const [clients, setClients] = useState<Indexed[]>(() => load<Client[]>(KEY_C, []).map(indexClient))
  const [settings, setSettings] = useState<Settings>(() => withDefaults(load(KEY_S, null)))
  const [recent, setRecent] = useState<string[]>(() => load(KEY_R, []))
  const modeRef = useRef(mode)
  modeRef.current = mode

  // Copie locale de secours (consultation si le réseau tombe).
  useEffect(() => { store(KEY_C, clients.map(strip)) }, [clients])
  useEffect(() => { store(KEY_S, settings) }, [settings])
  useEffect(() => { store(KEY_R, recent) }, [recent])

  const applyRemote = useCallback((d: { clients: Client[]; settings: Partial<Settings> | null }) => {
    setClients(d.clients.map(indexClient))
    setSettings(withDefaults(d.settings))
  }, [])

  const reload = useCallback(async () => {
    if (modeRef.current !== 'remote') return
    try { applyRemote(await api.data()) } catch (e) {
      if (e instanceof ApiError && e.status === 401) setMode('login')
    }
  }, [applyRemote])

  // Démarrage : l'API répond-elle ?
  useEffect(() => {
    if (!location.protocol.startsWith('http')) { setMode('local'); return }
    api.data().then(d => { applyRemote(d); setMode('remote') }).catch((e: unknown) => {
      if (e instanceof ApiError && e.status === 401) return setMode('login')
      setMode('local')
      if (e instanceof ApiError && e.fromServer) toast.error(e.message, { description: 'Données de ce poste uniquement.' })
      else if (e instanceof ApiError && e.status !== 404) toast.warning('Base injoignable', { description: 'Copie locale affichée.' })
    })
  }, [applyRemote])

  // Récupère les changements des autres postes (toutes les 30 s et au retour sur l'onglet).
  useEffect(() => {
    if (mode !== 'remote') return
    const tick = () => { if (!document.hidden) reload() }
    const t = setInterval(tick, 30_000)
    window.addEventListener('focus', tick)
    return () => { clearInterval(t); window.removeEventListener('focus', tick) }
  }, [mode, reload])

  /** Applique un changement tout de suite à l'écran, puis l'enregistre dans la base. */
  const persist = useCallback(async (run: () => Promise<unknown>) => {
    if (modeRef.current !== 'remote') return true
    setSync('saving')
    try { await run(); setSync('idle'); return true } catch (e) {
      setSync('error')
      if (e instanceof ApiError && e.status === 401) { setMode('login'); return false }
      toast.error('Non enregistré dans la base', {
        description: e instanceof ApiError && e.fromServer ? e.message : 'Serveur injoignable. Réessayez.',
      })
      return false
    }
  }, [])

  const value = useMemo<Store>(() => ({
    mode, sync, clients, settings, recent,
    async login(pw) {
      const d = await api.data(pw)
      setPassword(pw)
      applyRemote(d)
      setMode('remote')
    },
    logout() { setPassword(''); setMode('login') },
    async saveClient(c) {
      const clean = strip(c)
      setClients(list => {
        const i = list.findIndex(x => x.id === c.id)
        const next = [...list]
        if (i === -1) next.push(indexClient(clean)); else next[i] = indexClient(clean)
        return next
      })
      return persist(() => api.upsert(clean))
    },
    async deleteClient(c) {
      setClients(list => list.filter(x => x.id !== c.id))
      setRecent(r => r.filter(id => id !== c.id))
      return persist(() => api.remove(c.id))
    },
    async importClients(m, list) {
      const clean = list.map(strip)
      setClients(clean.map(indexClient))
      return persist(() => api.importAll(m, clean))
    },
    async saveSettings(s) {
      setSettings(s)
      return persist(() => api.saveSettings(s))
    },
    touchRecent(id) { setRecent(r => [id, ...r.filter(x => x !== id)].slice(0, 8)) },
    reload,
  }), [mode, sync, clients, settings, recent, persist, applyRemote, reload])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore hors de StoreProvider')
  return s
}

