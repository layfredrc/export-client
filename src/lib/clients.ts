// Modèle client, normalisation et recherche (sans dépendance à React : testé avec vitest).

export const FIELDS = ['prenom', 'nom', 'tel', 'email', 'adresse', 'ville', 'cp', 'commentaire'] as const
export type Field = (typeof FIELDS)[number]

export type Client = { id: string; cree?: string } & Record<Field, string>

/** Un restaurant : son entête et ses mentions légales (SIRET, n° de TVA) pour les notes. */
export type Site = { id: string; name: string; lines: string; siret: string; tva: string }

/** Un plat ou une boisson de la carte, prix TTC en euros, taux de TVA en %. */
export type MenuItem = { id: string; name: string; price: number; rate: number; cat: string }

export type Settings = {
  /** Entête du premier établissement (gardé pour les anciens postes ; voir sites). */
  name: string
  lines: string
  sites: Site[]
  menu: MenuItem[]
  footer: string
  width: '80' | '58'
  font: '10' | '12' | '14'
  logo: string
  date: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  name: 'Baan Thai 88',
  lines: '33 av. du Général de Gaulle\n77610 Fontenay-Trésigny',
  sites: [],
  menu: [],
  footer: 'Merci et bon appétit !',
  width: '80',
  font: '12',
  logo: '/logo.png',
  date: true,
}

export const KNOWN_SITES: Site[] = [
  { id: 'bt88', name: 'Baan Thai 88', lines: DEFAULT_SETTINGS.lines, siret: '90949684600017', tva: 'FR54909496846' },
  { id: 'bt2', name: 'Baan Thai 2', lines: '10 rue Édouard Buffard\n77144 Montevrain\nTél. 01 60 97 75 10', siret: '93332005300012', tva: 'FR75933320053' },
]

export function withDefaults(s?: Partial<Settings> | null): Settings {
  const o = { ...DEFAULT_SETTINGS, ...(s ?? {}) }
  if (!o.name) o.name = DEFAULT_SETTINGS.name
  if (o.logo === 'logo.png') o.logo = '/logo.png'
  if (!Array.isArray(o.sites) || !o.sites.length) o.sites = [{ id: 'bt88', name: o.name, lines: o.lines, siret: '', tva: '' }]
  // Les deux restaurants et leurs identifiants légaux, présents d'office (un champ déjà rempli n'est jamais écrasé).
  o.sites = o.sites.map(x => ({ ...x }))
  for (const k of KNOWN_SITES) {
    const x = o.sites.find(y => y.id === k.id)
    if (!x) o.sites.push({ ...k })
    else { x.siret ||= k.siret; x.tva ||= k.tva; if (!x.lines.trim()) x.lines = k.lines }
  }
  if (!Array.isArray(o.menu)) o.menu = []
  return o
}

/** L'établissement de cet appareil (le premier si l'id est inconnu). */
export const siteOf = (s: Settings, id?: string) => s.sites.find(x => x.id === id) ?? s.sites[0]

/** Logos de chaque restaurant : en couleur pour l'écran, en noir et blanc pour l'imprimante. */
const BRANDS: Record<string, { avatar: string; print: string }> = {
  bt88: { avatar: '/brand-logo.png', print: '/logo.png' },
  bt2: { avatar: '/brand-logo-bt2.png', print: '/logo-bt2.png' },
}
export const avatarOf = (id?: string) => BRANDS[id ?? '']?.avatar ?? BRANDS.bt88.avatar

/** Logo imprimé pour un restaurant : le sien, sauf si un autre logo a été choisi dans les réglages. */
export const printLogoOf = (s: Settings, id?: string) =>
  s.logo === DEFAULT_SETTINGS.logo ? BRANDS[id ?? '']?.print ?? s.logo : s.logo

/** Réglages vus depuis cet appareil : l'entête du ticket est celle de son établissement. */
export function forSite(s: Settings, id?: string): Settings {
  const site = siteOf(s, id)
  return site ? { ...s, name: site.name, lines: site.lines, logo: printLogoOf(s, site.id) } : s
}

export const emptyClient = (id = newId()): Client => ({
  id, prenom: '', nom: '', tel: '', email: '', adresse: '', ville: '', cp: '', commentaire: '',
})

export const newId = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

/** Supprime accents et majuscules : « Élodie » → « elodie ». */
export const norm = (s: unknown) =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export const digits = (s: unknown) => String(s ?? '').replace(/\D/g, '')

/** Forme canonique d'un numéro français : « +33 6 12 34 56 78 » → « 0612345678 ». */
export function phoneKey(s: unknown) {
  let d = digits(s)
  if (d.startsWith('0033')) d = '0' + d.slice(4)
  else if (d.startsWith('33') && d.length === 11) d = '0' + d.slice(2)
  return d
}

export const formatPhone = (s: string) => {
  const k = phoneKey(s)
  return k.length === 10 ? k.replace(/(\d\d)(?=\d)/g, '$1 ') : s
}

export const fullName = (c: Pick<Client, 'prenom' | 'nom'>) =>
  [c.prenom, c.nom].filter(Boolean).join(' ').trim() || '(sans nom)'

export const cityLine = (c: Pick<Client, 'cp' | 'ville'>) => [c.cp, c.ville].filter(Boolean).join(' ')

export const addressLine = (c: Client) => [c.adresse, cityLine(c)].filter(Boolean).join(', ')

/** Client enrichi de ses clés de recherche pré-calculées. */
export type Indexed = Client & { _t: string; _p: string }

export function indexClient(c: Client): Indexed {
  return {
    ...c,
    _t: norm([c.prenom, c.nom, c.adresse, c.ville, c.cp, c.email, c.commentaire].join(' ')),
    _p: phoneKey(c.tel),
  }
}

export function strip(c: Client): Client {
  const o = { id: c.id, cree: c.cree ?? '' } as Client
  for (const k of FIELDS) o[k] = c[k] ?? ''
  return o
}

/** Recherche : un numéro (même partiel, tous formats) ou des mots (dans n'importe quel ordre, sans accents). */
export function search(list: Indexed[], raw: string): Indexed[] {
  const q = raw.trim()
  if (!q) return [...list].sort((a, b) => fullName(a).localeCompare(fullName(b), 'fr'))
  const d = digits(q)
  const looksLikePhone = d.length >= 3 && d.length >= q.replace(/\s/g, '').length - 1
  if (looksLikePhone) {
    let dk = phoneKey(q) || d
    if (/^\s*(\+|00)\s*33/.test(q)) dk = '0' + d.replace(/^(00)?33/, '')
    return list.filter(c => c._p.includes(dk) || c._p.includes(d) || c._t.includes(d))
  }
  const words = norm(q).split(/\s+/).filter(Boolean)
  const scored = list
    .filter(c => words.every(w => c._t.includes(w) || (digits(w) && c._p.includes(digits(w)))))
    .map(c => {
      const name = norm(fullName(c))
      // Les noms qui commencent par la recherche passent devant.
      const score = words.reduce((s, w) => s + (name.startsWith(w) ? 3 : name.includes(' ' + w) ? 2 : name.includes(w) ? 1 : 0), 0)
      return { c, score }
    })
  scored.sort((a, b) => b.score - a.score || fullName(a.c).localeCompare(fullName(b.c), 'fr'))
  return scored.map(s => s.c)
}

/** Découpe un texte en segments à surligner (insensible aux accents). */
export function highlight(text: string, query: string): { t: string; hit: boolean }[] {
  const words = norm(query).split(/\s+/).filter(w => w.length >= 2 && !/^\d+$/.test(w))
  if (!words.length || !text) return [{ t: text, hit: false }]
  const chars = [...text]
  const n = chars.map(ch => norm(ch))
  if (n.some(x => x.length !== 1)) return [{ t: text, hit: false }]
  const hay = n.join('')
  const mark = new Array(chars.length).fill(false)
  for (const w of words) {
    let i = hay.indexOf(w)
    while (i !== -1) { for (let k = i; k < i + w.length; k++) mark[k] = true; i = hay.indexOf(w, i + w.length) }
  }
  const out: { t: string; hit: boolean }[] = []
  chars.forEach((ch, i) => {
    const last = out[out.length - 1]
    if (last && last.hit === mark[i]) last.t += ch
    else out.push({ t: ch, hit: mark[i] })
  })
  return out
}

/** Fusion d'un import avec la liste existante : même id ou même téléphone = mise à jour. */
export function mergeImport(existing: Client[], incoming: Client[]) {
  const out = existing.map(c => ({ ...c }))
  const byId = new Map(out.map(c => [String(c.id), c]))
  const byTel = new Map(out.filter(c => phoneKey(c.tel)).map(c => [phoneKey(c.tel), c]))
  let added = 0, updated = 0
  for (const n of incoming) {
    const ex = byId.get(String(n.id)) || (phoneKey(n.tel) ? byTel.get(phoneKey(n.tel)) : undefined)
    if (ex) { for (const k of FIELDS) if (n[k]) ex[k] = n[k]; updated++ }
    else { out.push({ ...n }); added++ }
  }
  return { list: out, added, updated }
}
