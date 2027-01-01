// Notes émises : dans la base partagée (numéro attribué par le serveur), ou dans ce navigateur
// quand l'appli tourne sans serveur.
import { useCallback, useState } from 'react'
import { api } from '@/lib/api'
import { newId, type Site } from '@/lib/clients'
import { formatNumber, type Note, type NoteDraft } from '@/lib/notes'
import { useStore } from './use-store'

const KEY = 'repclients.notes.v1'
const loadLocal = (): Note[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Note[] } catch { return [] } }
const saveLocal = (list: Note[]) => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 500))) } catch { /* plein */ } }

export function useNotes() {
  const { mode } = useStore()
  const [notes, setNotes] = useState<Note[]>([])
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    if (mode !== 'remote') { setNotes(loadLocal()); return }
    setLoading(true)
    try { setNotes((await api.notes()).notes) } finally { setLoading(false) }
  }, [mode])

  /** Émet la note : numéro définitif, puis ajout en tête de l'historique. */
  const create = useCallback(async (site: Site, draft: NoteDraft): Promise<Note> => {
    const id = newId()
    let note: Note
    if (mode === 'remote') {
      note = await api.createNote(id, site, draft)
    } else {
      const list = loadLocal()
      const year = new Date().getFullYear()
      const seq = list.filter(n => n.site.id === site.id && n.number.startsWith(`${year}-`)).length + 1
      note = { ...draft, id, number: formatNumber(year, seq), created: new Date().toISOString(), site }
      saveLocal([note, ...list])
    }
    setNotes(list => [note, ...list.filter(n => n.id !== note.id)])
    return note
  }, [mode])

  return { notes, loading, refresh, create }
}
