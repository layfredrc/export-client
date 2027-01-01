// Notes de restaurant (fiches repas) : lignes, calcul de la TVA par taux, numérotation.
// Sans dépendance à React : testé avec vitest.
import type { MenuItem, Site } from './clients'

/** Taux de TVA en restauration (à faire valider par le comptable). */
export const RATES = [
  { rate: 10, label: 'Repas et boissons sans alcool (sur place)' },
  { rate: 20, label: 'Boissons alcoolisées' },
  { rate: 5.5, label: 'À emporter, consommation différée' },
] as const
export const FOOD_RATE = 10
export const ALCOHOL_RATE = 20

/** Une ligne de note. unit = prix unitaire TTC en euros. */
export type NoteLine = { label: string; qty: number; unit: number; rate: number }

export type NoteClient = { name: string; company: string; address: string }

export type NoteMode = 'detail' | 'simple'

/** Ce que l'on saisit (avant numérotation). */
export type NoteDraft = {
  mode: NoteMode
  /** Jour du repas, AAAA-MM-JJ. */
  date: string
  covers: number
  lines: NoteLine[]
  client: NoteClient
}

/** Une note émise : numéro définitif et copie de l'établissement au moment de l'émission. */
export type Note = NoteDraft & {
  id: string
  number: string
  created: string
  site: Site
}

const cents = (euros: number) => Math.round(euros * 100)

export type RateTotal = { rate: number; ttc: number; ht: number; tva: number }
export type Totals = { byRate: RateTotal[]; ttc: number; ht: number; tva: number }

/**
 * Totaux d'une note à partir de prix TTC : on additionne le TTC par taux, puis on en déduit
 * le HT et la TVA de chaque taux (arrondis au centime, TTC = HT + TVA exactement).
 */
export function totals(lines: NoteLine[]): Totals {
  const byRate = new Map<number, number>()
  for (const l of lines) {
    if (!(l.qty > 0) || !Number.isFinite(l.unit)) continue
    byRate.set(l.rate, (byRate.get(l.rate) ?? 0) + cents(l.unit) * l.qty)
  }
  const rows = [...byRate.entries()]
    .filter(([, ttc]) => ttc !== 0)
    .sort(([a], [b]) => a - b)
    .map(([rate, ttcC]) => {
      const htC = Math.round(ttcC / (1 + rate / 100))
      return { rate, ttc: ttcC / 100, ht: htC / 100, tva: (ttcC - htC) / 100 }
    })
  const sum = (k: 'ttc' | 'ht' | 'tva') => Math.round(rows.reduce((a, r) => a + cents(r[k]), 0)) / 100
  return { byRate: rows, ttc: sum('ttc'), ht: sum('ht'), tva: sum('tva') }
}

/**
 * Fiche repas sans le détail des plats : le repas d'un côté, l'alcool de l'autre
 * (deux taux de TVA différents, on ne peut pas les fondre en une seule ligne).
 */
export function simpleLines(covers: number, food: number, alcohol: number): NoteLine[] {
  const n = Math.max(1, Math.round(covers) || 1)
  const out: NoteLine[] = []
  if (food > 0) out.push({ label: `Repas (${n} couvert${n > 1 ? 's' : ''})`, qty: 1, unit: food, rate: FOOD_RATE })
  if (alcohol > 0) out.push({ label: 'Boissons alcoolisées', qty: 1, unit: alcohol, rate: ALCOHOL_RATE })
  return out
}

/** Ajoute un plat de la carte (ou augmente sa quantité s'il y est déjà). */
export function addItem(lines: NoteLine[], item: MenuItem): NoteLine[] {
  const i = lines.findIndex(l => l.label === item.name && l.unit === item.price && l.rate === item.rate)
  if (i === -1) return [...lines, { label: item.name, qty: 1, unit: item.price, rate: item.rate }]
  return lines.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l))
}

/** Au-delà de 150 € HT, la note doit porter le nom et l'adresse du client (facture complète). */
export const FULL_INVOICE_HT = 150

export const needsClientIdentity = (t: Totals) => t.ht > FULL_INVOICE_HT

export function money(n: number) {
  return n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export const rateLabel = (r: number) => `${String(r).replace('.', ',')} %`

/** Lettre de chaque taux sur la note (A = le plus bas), pour relier les lignes au tableau de TVA. */
export function rateCodes(t: Totals) {
  return new Map(t.byRate.map((r, i) => [r.rate, String.fromCharCode(65 + i)]))
}

/** Numéro lisible : 2027-0042. */
export const formatNumber = (year: number, seq: number) => `${year}-${String(seq).padStart(4, '0')}`

export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const frDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return y && m && d ? `${d}/${m}/${y}` : iso
}

/**
 * Lit une carte collée ou importée : une ligne par plat, « Nom ; Prix ; TVA ; Catégorie »
 * (séparateur ; , ou tabulation ; TVA et catégorie facultatives). Une catégorie qui évoque
 * l'alcool (vin, bière, cocktail…) met la TVA à 20 % si elle n'est pas précisée.
 */
export function parseMenu(text: string, newId: () => string): MenuItem[] {
  const out: MenuItem[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const parts = line.split(/\t|;/).map(p => p.trim())
    const cells = parts.length >= 2 ? parts : line.split(/,(?=\s*\d)/).map(p => p.trim())
    const [name, priceRaw, rateRaw, cat = ''] = cells
    const price = Number(String(priceRaw ?? '').replace(/[€\s]/g, '').replace(',', '.'))
    if (!name || !Number.isFinite(price) || price <= 0) continue
    const rateNum = Number(String(rateRaw ?? '').replace(/[%\s]/g, '').replace(',', '.'))
    const rate = [5.5, 10, 20].includes(rateNum) ? rateNum : isAlcohol(`${cat} ${name}`) ? ALCOHOL_RATE : FOOD_RATE
    out.push({ id: newId(), name, price, rate, cat })
  }
  return out
}

const ALCOHOL = /\b(vins?|bi[eè]res?|cocktails?|alcools?|ap[ée]ritifs?|digestifs?|champagnes?|whisky|rhum|vodka|gin|sak[ée]|soju|kir|spritz|pression|singha|chang|leo)\b/i
export const isAlcohol = (s: string) => ALCOHOL.test(s)

/** La carte Baan Thai fournie avec l'appli (même carte dans les deux restaurants). */
let defaultMenu: Promise<MenuItem[]> | null = null
export function fetchDefaultMenu(): Promise<MenuItem[]> {
  defaultMenu ??= fetch('/cartes/baan-thai.txt')
    .then(r => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
    .then(t => { let i = 0; return parseMenu(t, () => `carte-${i++}`) })
    .catch(e => { defaultMenu = null; throw e })
  return defaultMenu
}
