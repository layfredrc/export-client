// Dessine le ticket point par point pour une imprimante thermique (203 dpi = 8 points/mm),
// puis le convertit en image noir et blanc au format raster d'Epson (1 bit par point).
import { cityLine, formatPhone, fullName, printLogoOf, type Client, type Settings } from './clients'
import { frDate, money, rateCodes, rateLabel, totals, type Note } from './notes'

const DOTS_PER_MM = 8
/** Largeur imprimable en points : 72 mm sur un rouleau de 80 mm, 48 mm sur un rouleau de 58 mm. */
export const printableDots = (width: Settings['width']) => (width === '58' ? 384 : 576)

const FONT = '"Courier New", Courier, monospace'

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/** Coupe un texte en lignes qui tiennent dans maxWidth (mots trop longs coupés aussi). */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const tryLine = line ? line + ' ' + word : word
      if (ctx.measureText(tryLine).width <= maxWidth) { line = tryLine; continue }
      if (line) out.push(line)
      // Mot plus long que la ligne : on le coupe.
      let w = word
      while (ctx.measureText(w).width > maxWidth) {
        let n = w.length
        while (n > 1 && ctx.measureText(w.slice(0, n)).width > maxWidth) n--
        out.push(w.slice(0, n)); w = w.slice(n)
      }
      line = w
    }
    out.push(line)
  }
  return out
}

/** Une colonne : x en fraction de la largeur (bord gauche, ou bord droit si align = right). wrap : le texte passe à la ligne avant la colonne suivante. */
export type Cell = { text: string; x: number; align?: 'left' | 'right'; wrap?: boolean }

export type Block =
  | { kind: 'text'; text: string; size: number; bold?: boolean; align?: 'left' | 'center'; gap?: number }
  | { kind: 'row'; left: string; right: string; size: number; bold?: boolean; gap?: number }
  | { kind: 'box'; text: string; size: number; bold?: boolean }
  | { kind: 'dash'; gap: number }
  | { kind: 'rule'; w: number; gap: number }
  | { kind: 'cols'; cells: Cell[]; size: number; bold?: boolean; gap?: number }
  | { kind: 'space'; h: number }
  | { kind: 'image'; img: HTMLImageElement }

/** Taille de base du texte en points d'impression, d'après la taille choisie dans les réglages. */
export const baseSize = (s: Settings) => Math.round((Number(s.font) * 203) / 72 * (s.width === '58' ? 0.85 : 1))

/** Logo, nom et lignes d'entête, communs au ticket client et aux notes. */
async function headerBlocks(s: Settings, base: number, extra: string[] = []): Promise<Block[]> {
  const logo = s.logo ? await loadImage(s.logo) : null
  const blocks: Block[] = []
  if (logo) blocks.push({ kind: 'image', img: logo })
  if (s.name) blocks.push({ kind: 'text', text: s.name, size: base * 1.35, bold: true, align: 'center' })
  if (s.lines) blocks.push({ kind: 'text', text: s.lines, size: base, align: 'center' })
  for (const e of extra) blocks.push({ kind: 'text', text: e, size: base * 0.85, align: 'center', gap: 0 })
  return blocks
}

/** Rend le ticket sur un canvas de la largeur exacte de la tête d'impression. */
export async function renderTicketCanvas(c: Client, note: string, s: Settings, now = new Date()): Promise<HTMLCanvasElement> {
  const base = baseSize(s)
  const blocks = await headerBlocks(s, base)
  blocks.push({ kind: 'dash', gap: 2 * DOTS_PER_MM })
  if (s.date) {
    const d = `${now.toLocaleDateString('fr-FR')} ${now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
    blocks.push({ kind: 'text', text: d, size: base })
  }
  blocks.push({ kind: 'text', text: fullName(c), size: base * 1.45, bold: true, gap: 6 })
  if (c.tel) blocks.push({ kind: 'text', text: formatPhone(c.tel), size: base * 1.45, bold: true, gap: 6 })
  if (c.adresse) blocks.push({ kind: 'text', text: c.adresse, size: base, gap: 6 })
  const city = cityLine(c)
  if (city) blocks.push({ kind: 'text', text: city, size: base, bold: true })
  if (c.commentaire) blocks.push({ kind: 'box', text: c.commentaire, size: base, bold: true })
  if (note.trim()) blocks.push({ kind: 'box', text: note.trim(), size: base })
  if (s.footer) {
    blocks.push({ kind: 'dash', gap: 3 * DOTS_PER_MM })
    blocks.push({ kind: 'text', text: s.footer, size: base * 0.9, align: 'center' })
  }
  return renderBlocks(blocks, s)
}

const spaced = (v: string, groups: number[]) => {
  const d = v.replace(/\s/g, ''); let i = 0
  return groups.map(g => d.slice(i, (i += g))).filter(Boolean).join(' ') + (i < d.length ? ' ' + d.slice(i) : '')
}
const fmtSiret = (v: string) => spaced(v, [3, 3, 3, 5])
const fmtTva = (v: string) => spaced(v, [4, 3, 3, 3])
const sameDay = (iso: string, d: Date) => iso === d.toISOString().slice(0, 10) || iso === d.toLocaleDateString('sv-SE')

/**
 * Note de restaurant, mise en page d'un ticket de caisse : entête et mentions légales,
 * date, nombre de couverts, tableau des articles, total TTC, récapitulatif de TVA par taux,
 * client (ou un espace pour l'écrire) et référence de la note en pied de ticket.
 */
export async function renderNoteCanvas(n: Note, s: Settings, duplicate = false): Promise<HTMLCanvasElement> {
  const base = baseSize(s)
  const small = Math.round(base * 0.85)
  const thin = { kind: 'rule', w: 2, gap: 2 * DOTS_PER_MM } as const
  const thick = { kind: 'rule', w: 5, gap: 2 * DOTS_PER_MM } as const
  const legal = [n.site.siret && `SIRET ${fmtSiret(n.site.siret)}`, n.site.tva && `TVA ${fmtTva(n.site.tva)}`].filter(Boolean) as string[]
  const logo = printLogoOf(s, n.site.id)
  const img = logo ? await loadImage(logo) : null

  const blocks: Block[] = []
  if (img) blocks.push({ kind: 'image', img })
  blocks.push(thick)
  blocks.push({ kind: 'text', text: n.site.name.toUpperCase(), size: base * 1.3, bold: true, align: 'center', gap: 4 })
  if (n.site.lines) blocks.push({ kind: 'text', text: n.site.lines.toUpperCase(), size: small, align: 'center', gap: 0 })
  legal.forEach((l, i) => blocks.push({ kind: 'text', text: l, size: small, align: 'center', gap: i === legal.length - 1 ? 3 * DOTS_PER_MM : 0 }))

  const created = new Date(n.created)
  const when = `${created.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} ${created.toLocaleTimeString('fr-FR')}`
  blocks.push({ kind: 'text', text: when, size: Math.round(base * 0.8), align: 'center', gap: 6 })
  blocks.push(thin)
  blocks.push({ kind: 'text', text: duplicate ? 'NOTE DE RESTAURANT · DUPLICATA' : 'NOTE DE RESTAURANT', size: small, bold: true, align: 'center', gap: 6 })
  const covers = `${n.covers} COUVERT${n.covers > 1 ? 'S' : ''}`
  blocks.push({ kind: 'text', text: n.mode === 'simple' ? `REPAS · ${covers}` : covers, size: base * 1.5, bold: true, gap: 2 })
  if (!sameDay(n.date, created)) blocks.push({ kind: 'text', text: `Repas du ${frDate(n.date)}`, size: small, gap: 2 })

  const t = totals(n.lines)
  const codes = rateCodes(t)
  const lines = n.lines.filter(l => l.qty > 0)
  blocks.push(thick)
  blocks.push({ kind: 'cols', size: small, bold: true, gap: 0, cells: [
    { text: 'QTE', x: 0 }, { text: 'DESIGNATION', x: 0.13 }, { text: 'MONTANT', x: 0.93, align: 'right' }, { text: 'T', x: 1, align: 'right' },
  ] })
  blocks.push({ ...thin, gap: DOTS_PER_MM * 1.5 })
  for (const l of lines) {
    blocks.push({ kind: 'cols', size: small, gap: l.qty > 1 ? 0 : 5, cells: [
      { text: String(l.qty), x: 0.04 }, { text: l.label, x: 0.13, wrap: true },
      { text: money(l.unit * l.qty), x: 0.93, align: 'right' }, { text: codes.get(l.rate) ?? '', x: 1, align: 'right' },
    ] })
    if (l.qty > 1) blocks.push({ kind: 'cols', size: Math.round(base * 0.75), gap: 5, cells: [{ text: `${l.qty} x ${money(l.unit)}`, x: 0.13 }] })
  }
  blocks.push(thick)
  blocks.push({ kind: 'row', left: 'TOTAL TTC', right: `${money(t.ttc)} €`, size: base * 1.35, bold: true, gap: 2 })
  blocks.push(thin)
  const count = lines.reduce((a, l) => a + l.qty, 0)
  blocks.push({ kind: 'text', text: `Nombre d'articles : ${count}`, size: small, gap: 0 })
  blocks.push(thin)

  const vat = (c: string[], bold = false): Block => ({ kind: 'cols', size: small, bold, gap: 0, cells: [
    { text: c[0], x: 0 }, { text: c[1], x: 0.33, align: 'right' }, { text: c[2], x: 0.56, align: 'right' }, { text: c[3], x: 0.78, align: 'right' }, { text: c[4], x: 1, align: 'right' },
  ] })
  blocks.push(vat(['CODE', 'TAUX', 'HT', 'TVA', 'TTC'], true))
  for (const r of t.byRate) blocks.push(vat([codes.get(r.rate) ?? '', rateLabel(r.rate).replace(' ', ''), money(r.ht), money(r.tva), money(r.ttc)]))
  blocks.push(vat(['Totaux', '', money(t.ht), money(t.tva), money(t.ttc)], true))
  blocks.push(thin)

  const c = n.client
  if (c.name || c.company || c.address) {
    blocks.push({ kind: 'text', text: 'CLIENT', size: small, bold: true, gap: 0 })
    for (const v of [c.company, c.name, c.address]) if (v.trim()) blocks.push({ kind: 'text', text: v.trim(), size: small, gap: 0 })
  } else {
    // Espace que le client remplit lui-même (admis en restauration sous 150 € HT).
    blocks.push({ kind: 'text', text: 'Nom / société du client :', size: small, gap: 0 })
    blocks.push({ kind: 'space', h: 7 * DOTS_PER_MM })
    blocks.push({ kind: 'text', text: 'Adresse :', size: small, gap: 0 })
    blocks.push({ kind: 'space', h: 11 * DOTS_PER_MM })
  }
  if (s.footer) {
    blocks.push(thin)
    blocks.push({ kind: 'text', text: s.footer, size: small, align: 'center' })
  }
  // Numéro à la suite (obligatoire), en référence discrète comme sur un ticket de caisse.
  if (/^\d{4}-\d+$/.test(n.number)) blocks.push({ kind: 'text', text: `Réf. note ${n.number}${duplicate ? ' · duplicata' : ''}`, size: Math.round(base * 0.75), gap: 0 })
  return renderBlocks(blocks, s)
}

/** Dessine une suite de blocs en deux passes : mesurer la hauteur, puis dessiner. */
export function renderBlocks(blocks: Block[], s: Settings): HTMLCanvasElement {
  const W = printableDots(s.width)
  const pad = W === 576 ? 8 : 4
  const inner = W - pad * 2
  const measure = document.createElement('canvas').getContext('2d')!
  const draw = (ctx: CanvasRenderingContext2D | null) => {
    let y = 2 * DOTS_PER_MM
    for (const b of blocks) {
      if (b.kind === 'image') {
        const scale = Math.min((W * 0.6) / b.img.width, (25 * DOTS_PER_MM) / b.img.height, 1.5)
        const w = Math.round(b.img.width * scale), h = Math.round(b.img.height * scale)
        ctx?.drawImage(b.img, Math.round((W - w) / 2), y, w, h)
        y += h + DOTS_PER_MM
      } else if (b.kind === 'dash') {
        y += b.gap / 2
        if (ctx) { for (let x = pad; x < W - pad; x += 12) ctx.fillRect(x, y, 6, 2) }
        y += b.gap / 2 + 2
      } else if (b.kind === 'rule') {
        y += b.gap / 2
        ctx?.fillRect(pad, y, inner, b.w)
        y += b.gap / 2 + b.w
      } else if (b.kind === 'cols') {
        const m = ctx ?? measure
        const size = Math.round(b.size)
        m.font = `${b.bold ? 'bold ' : ''}${size}px ${FONT}`
        const lh = Math.round(size * 1.2)
        const leftOf = (c: Cell) => pad + c.x * inner - (c.align === 'right' ? m.measureText(c.text).width : 0)
        let rows = 1
        const wrapped = b.cells.map((c, i) => {
          if (!c.wrap) return [c.text]
          const next = b.cells[i + 1]
          const limit = (next ? leftOf(next) : W - pad) - (pad + c.x * inner) - size * 0.5
          const lines = wrap(m, c.text, Math.max(limit, size * 4))
          rows = Math.max(rows, lines.length)
          return lines
        })
        if (ctx) {
          b.cells.forEach((c, i) => wrapped[i].forEach((line, j) => {
            const x = c.align === 'right' ? pad + c.x * inner - m.measureText(line).width : pad + c.x * inner
            ctx.fillText(line, x, y + j * lh + size * 0.9)
          }))
        }
        y += rows * lh + (b.gap ?? 2)
      } else if (b.kind === 'space') {
        y += b.h
        if (ctx) ctx.fillRect(pad, y - 4, inner, 1)
        y += 4
      } else if (b.kind === 'row') {
        const m = ctx ?? measure
        const size = Math.round(b.size)
        m.font = `${b.bold ? 'bold ' : ''}${size}px ${FONT}`
        const lh = Math.round(size * 1.2)
        const rw = m.measureText(b.right).width
        const lines = wrap(m, b.left, Math.max(inner - rw - size, inner / 3))
        lines.forEach((line, i) => {
          if (ctx) {
            ctx.fillText(line, pad, y + size * 0.9)
            if (i === 0) ctx.fillText(b.right, W - pad - rw, y + size * 0.9)
          }
          y += lh
        })
        y += b.gap ?? 2
      } else {
        const m = ctx ?? measure
        const size = Math.round(b.size)
        m.font = `${b.bold ? 'bold ' : ''}${size}px ${FONT}`
        const lh = Math.round(size * 1.2)
        const boxPad = b.kind === 'box' ? 12 : 0
        if (b.kind === 'box') y += 2 * DOTS_PER_MM
        const lines = wrap(m, b.text, inner - boxPad * 2)
        if (ctx && b.kind === 'box') {
          ctx.lineWidth = 2
          ctx.strokeRect(pad + 1, y + 1, inner - 2, lines.length * lh + boxPad * 2 - 2)
        }
        y += boxPad
        for (const line of lines) {
          if (ctx) {
            const align = b.kind === 'text' ? b.align : 'left'
            const x = align === 'center' ? (W - m.measureText(line).width) / 2 : pad + boxPad
            ctx.fillText(line, x, y + size * 0.9)
          }
          y += lh
        }
        y += boxPad + (b.kind === 'text' ? b.gap ?? 2 : 0)
      }
    }
    return y + 3 * DOTS_PER_MM
  }

  const H = Math.ceil(draw(null))
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#000'
  ctx.strokeStyle = '#000'
  ctx.textBaseline = 'alphabetic'
  draw(ctx)
  return canvas
}

/**
 * Convertit des pixels RGBA en raster 1 bit (1 = point noir), ligne par ligne,
 * bit de poids fort à gauche : le format de l'élément <image> d'ePOS-Print.
 */
export function toMonoRaster(rgba: Uint8ClampedArray, width: number, height: number, threshold = 160): Uint8Array {
  const rowBytes = Math.ceil(width / 8)
  const out = new Uint8Array(rowBytes * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const a = rgba[i + 3] / 255
      // Les pixels transparents comptent comme du blanc (papier).
      const lum = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) * a + 255 * (1 - a)
      if (lum < threshold) out[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7)
    }
  }
  return out
}

export function toBase64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}
