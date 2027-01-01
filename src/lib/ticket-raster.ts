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

export type Block =
  | { kind: 'text'; text: string; size: number; bold?: boolean; align?: 'left' | 'center'; gap?: number }
  | { kind: 'row'; left: string; right: string; size: number; bold?: boolean; gap?: number }
  | { kind: 'box'; text: string; size: number; bold?: boolean }
  | { kind: 'dash'; gap: number }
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

/**
 * Note de restaurant : entête avec SIRET et n° de TVA, numéro, date du repas, lignes,
 * total TTC, tableau de TVA par taux, puis l'identité du client (ou un espace pour l'écrire).
 */
export async function renderNoteCanvas(n: Note, s: Settings, duplicate = false): Promise<HTMLCanvasElement> {
  const base = baseSize(s)
  const small = base * 0.85
  const legal = [n.site.siret && `SIRET ${n.site.siret}`, n.site.tva && `TVA ${n.site.tva}`].filter(Boolean) as string[]
  const blocks = await headerBlocks({ ...s, name: n.site.name, lines: n.site.lines, logo: printLogoOf(s, n.site.id) }, base, legal)
  blocks.push({ kind: 'dash', gap: 2 * DOTS_PER_MM })
  blocks.push({ kind: 'text', text: `NOTE N° ${n.number}`, size: base * 1.25, bold: true, align: 'center', gap: 4 })
  if (duplicate) blocks.push({ kind: 'text', text: 'DUPLICATA', size: base, bold: true, align: 'center', gap: 4 })
  blocks.push({ kind: 'row', left: `Repas ${frDate(n.date)}`, right: `${n.covers} couvert${n.covers > 1 ? 's' : ''}`, size: base })
  const created = new Date(n.created)
  blocks.push({ kind: 'text', text: `Émise le ${created.toLocaleDateString('fr-FR')} à ${created.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`, size: small })
  blocks.push({ kind: 'dash', gap: 2 * DOTS_PER_MM })

  const t = totals(n.lines)
  const codes = rateCodes(t)
  for (const l of n.lines) {
    if (!(l.qty > 0)) continue
    blocks.push({ kind: 'row', left: l.qty > 1 ? `${l.qty} x ${l.label}` : l.label, right: `${money(l.unit * l.qty)} ${codes.get(l.rate) ?? ''}`, size: base, gap: 0 })
    if (l.qty > 1) blocks.push({ kind: 'text', text: `   ${money(l.unit)} € l'unité`, size: small, gap: 2 })
  }
  blocks.push({ kind: 'dash', gap: 2 * DOTS_PER_MM })
  blocks.push({ kind: 'row', left: 'TOTAL TTC', right: `${money(t.ttc)} €`, size: base * 1.35, bold: true, gap: 6 })
  blocks.push({ kind: 'row', left: 'TVA', right: 'HT      TVA', size: small, bold: true, gap: 0 })
  for (const r of t.byRate) {
    blocks.push({ kind: 'row', left: `${codes.get(r.rate)} ${rateLabel(r.rate)}`, right: `${money(r.ht).padStart(8)} ${money(r.tva).padStart(8)}`, size: small, gap: 0 })
  }
  blocks.push({ kind: 'row', left: 'Total', right: `${money(t.ht).padStart(8)} ${money(t.tva).padStart(8)}`, size: small, bold: true })
  blocks.push({ kind: 'dash', gap: 2 * DOTS_PER_MM })

  const c = n.client
  if (c.name || c.company || c.address) {
    blocks.push({ kind: 'text', text: 'Client', size: small, bold: true, gap: 0 })
    for (const v of [c.company, c.name, c.address]) if (v.trim()) blocks.push({ kind: 'text', text: v.trim(), size: base, gap: 0 })
  } else {
    // Espace que le client remplit lui-même (admis en restauration sous 150 € HT).
    blocks.push({ kind: 'text', text: 'Nom / société du client :', size: small, gap: 0 })
    blocks.push({ kind: 'space', h: 7 * DOTS_PER_MM })
    blocks.push({ kind: 'text', text: 'Adresse :', size: small, gap: 0 })
    blocks.push({ kind: 'space', h: 11 * DOTS_PER_MM })
  }
  if (s.footer) {
    blocks.push({ kind: 'dash', gap: 3 * DOTS_PER_MM })
    blocks.push({ kind: 'text', text: s.footer, size: base * 0.9, align: 'center' })
  }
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
