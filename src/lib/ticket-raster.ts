// Dessine le ticket point par point pour une imprimante thermique (203 dpi = 8 points/mm),
// puis le convertit en image noir et blanc au format raster d'Epson (1 bit par point).
import { cityLine, formatPhone, fullName, type Client, type Settings } from './clients'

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

type Block =
  | { kind: 'text'; text: string; size: number; bold?: boolean; align?: 'left' | 'center'; gap?: number }
  | { kind: 'box'; text: string; size: number; bold?: boolean }
  | { kind: 'dash'; gap: number }
  | { kind: 'image'; img: HTMLImageElement }

/** Rend le ticket sur un canvas de la largeur exacte de la tête d'impression. */
export async function renderTicketCanvas(c: Client, note: string, s: Settings, now = new Date()): Promise<HTMLCanvasElement> {
  const W = printableDots(s.width)
  const pad = W === 576 ? 8 : 4
  const inner = W - pad * 2
  const base = Math.round((Number(s.font) * 203) / 72 * (W === 576 ? 1 : 0.85)) // pt → points
  const logo = s.logo ? await loadImage(s.logo) : null

  const blocks: Block[] = []
  if (logo) blocks.push({ kind: 'image', img: logo })
  if (s.name) blocks.push({ kind: 'text', text: s.name, size: base * 1.35, bold: true, align: 'center' })
  if (s.lines) blocks.push({ kind: 'text', text: s.lines, size: base, align: 'center' })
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

  // Deux passes : mesurer la hauteur, puis dessiner.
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
