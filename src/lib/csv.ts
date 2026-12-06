import { FIELDS, emptyClient, newId, norm, type Client, type Field } from './clients'

export function decode(buf: ArrayBuffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf) }
  catch { return new TextDecoder('windows-1252').decode(buf) }
}

/** Lecteur CSV : séparateur « ; » ou « , » détecté, guillemets et retours à la ligne gérés. */
export function parseCSV(input: string): string[][] {
  const text = input.replace(/^﻿/, '')
  const first = text.split(/\r?\n/)[0] ?? ''
  const delim = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ','
  const rows: string[][] = []
  let row: string[] = [], f = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++ } else q = false }
      else f += ch
    } else if (ch === '"') q = true
    else if (ch === delim) { row.push(f); f = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(f); rows.push(row); row = []; f = ''
    } else f += ch
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row) }
  return rows.filter(r => r.some(v => v.trim() !== ''))
}

type Target = Field | 'id' | 'cree'

export function mapHeader(h: string): Target | null {
  const n = norm(h).replace(/[^a-z]/g, '')
  if (n === 'id') return 'id'
  if (n.startsWith('prenom') || n === 'firstname') return 'prenom'
  if (n === 'nom' || n === 'name' || n === 'lastname' || n === 'nomdefamille') return 'nom'
  if (n.startsWith('tel') || n.includes('phone') || n === 'mobile' || n === 'portable') return 'tel'
  if (n.includes('mail')) return 'email'
  if (n.startsWith('adres') || n.startsWith('addres') || n === 'rue') return 'adresse'
  if (n === 'ville' || n === 'city' || n === 'commune') return 'ville'
  if (n.includes('postal') || n === 'cp' || n === 'zip') return 'cp'
  if (n.startsWith('comment') || n === 'note' || n === 'notes' || n === 'remarque') return 'commentaire'
  if (n.includes('creation') || n === 'date') return 'cree'
  return null
}

export const FIELD_LABELS: Record<Target, string> = {
  id: 'ID', prenom: 'Prénom', nom: 'Nom', tel: 'Téléphone', email: 'Email', adresse: 'Adresse',
  ville: 'Ville', cp: 'Code postal', commentaire: 'Commentaire', cree: 'Date de création',
}

export type ParsedImport = { clients: Client[]; columns: { header: string; target: Target | null }[] }

export function readClients(text: string): ParsedImport {
  const rows = parseCSV(text)
  if (rows.length < 2) throw new Error('Fichier vide ou illisible')
  const map = rows[0].map(mapHeader)
  if (!map.includes('nom') && !map.includes('tel')) throw new Error('Colonnes « Nom » ou « Téléphone » introuvables')
  const clients = rows.slice(1).map(r => {
    const c = emptyClient('')
    map.forEach((k, i) => { if (k) (c as Record<string, string>)[k] = (r[i] ?? '').trim() })
    if (!c.id) c.id = newId()
    return c
  })
  return { clients, columns: rows[0].map((header, i) => ({ header, target: map[i] })) }
}

export function toCSV(list: Client[]) {
  const head = ['ID', ...FIELDS.map(f => FIELD_LABELS[f])]
  const q = (v: string) => (/[;"\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v)
  const lines = [head.join(';'), ...list.map(c => [c.id, ...FIELDS.map(f => c[f])].map(v => q(String(v ?? ''))).join(';'))]
  return '﻿' + lines.join('\r\n')
}
