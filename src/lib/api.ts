import type { Client, Settings, Site } from './clients'
import type { Note, NoteDraft } from './notes'

export class ApiError extends Error {
  constructor(message: string, public status: number, public fromServer: boolean) { super(message) }
}

const KEY_PW = 'repclients.password.v1'
export const getPassword = () => { try { return JSON.parse(localStorage.getItem(KEY_PW) ?? '""') as string } catch { return '' } }
export const setPassword = (pw: string) => { try { localStorage.setItem(KEY_PW, JSON.stringify(pw)) } catch { /* stockage indisponible */ } }

async function call<T>(method: string, path: string, body?: unknown, password = getPassword()): Promise<T> {
  let r: Response
  try {
    r = await fetch('/api/' + path, {
      method, cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'x-app-password': password },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('Serveur injoignable', 0, false)
  }
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new ApiError(j.error || `Erreur ${r.status}`, r.status, !!j.error)
  return j as T
}

export const api = {
  data: (password?: string) => call<{ clients: Client[]; settings: Partial<Settings> | null }>('GET', 'data', undefined, password),
  upsert: (c: Client) => call('PUT', 'clients', c),
  remove: (id: string) => call('DELETE', 'clients?id=' + encodeURIComponent(id)),
  importAll: (mode: 'replace' | 'merge', clients: Client[]) => call<{ count: number }>('POST', 'import', { mode, clients }),
  saveSettings: (s: Settings) => call('PUT', 'settings', s),
  notes: () => call<{ notes: Note[] }>('GET', 'notes?limit=300'),
  createNote: (id: string, site: Site, note: NoteDraft) => call<Note>('POST', 'notes', { id, site, note }),
}
