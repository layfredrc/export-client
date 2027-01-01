// Dessine le ticket point par point pour une imprimante thermique (203 dpi = 8 points/mm),
// puis le convertit en image noir et blanc au format raster d'Epson (1 bit par point).
import {
    cityLine,
    formatPhone,
    fullName,
    printLogoOf,
    type Client,
    type Settings,
} from './clients'
import { frDate, money, rateCodes, rateLabel, totals, type Note } from './notes'

const DOTS_PER_MM = 8
/** Largeur imprimable en points : 72 mm sur un rouleau de 80 mm, 48 mm sur un rouleau de 58 mm. */
export const printableDots = (width: Settings['width']) =>
    width === '58' ? 384 : 576

// Police des tickets (IBM Plex Mono, chasse fixe), fournie avec l'appli en normal et en gras.
const FONT = '"IBM Plex Mono", "Courier New", monospace'
const fontReady = () =>
    Promise.all([
        document.fonts?.load(`32px "IBM Plex Mono"`),
        document.fonts?.load(`bold 32px "IBM Plex Mono"`),
    ]).catch(() => [])

function fill(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    bold?: boolean,
    size = 30,
) {
    ctx.font = `${bold ? 'bold ' : ''}${Math.round(size)}px ${FONT}`
    ctx.fillText(text, x, y)
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
        const img = new Image()
        img.crossOrigin = 'anonymous'
        img.onload = () => resolve(img)
        img.onerror = () => resolve(null)
        img.src = src
    })
}

/** Coupe un texte en lignes qui tiennent dans maxWidth (mots trop longs coupés aussi). */
function wrap(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
): string[] {
    const out: string[] = []
    for (const para of text.split('\n')) {
        let line = ''
        for (const word of para.split(/\s+/).filter(Boolean)) {
            const tryLine = line ? line + ' ' + word : word
            if (ctx.measureText(tryLine).width <= maxWidth) {
                line = tryLine
                continue
            }
            if (line) out.push(line)
            // Mot plus long que la ligne : on le coupe.
            let w = word
            while (ctx.measureText(w).width > maxWidth) {
                let n = w.length
                while (n > 1 && ctx.measureText(w.slice(0, n)).width > maxWidth)
                    n--
                out.push(w.slice(0, n))
                w = w.slice(n)
            }
            line = w
        }
        out.push(line)
    }
    return out
}

/** Une colonne : x en fraction de la largeur (bord gauche, ou bord droit si align = right). wrap : le texte passe à la ligne avant la colonne suivante. */
export type Cell = {
    text: string
    x: number
    align?: 'left' | 'right'
    wrap?: boolean
}

export type Block =
    | {
          kind: 'text'
          text: string
          size: number
          bold?: boolean
          align?: 'left' | 'center'
          gap?: number
      }
    | {
          kind: 'row'
          left: string
          right: string
          size: number
          bold?: boolean
          gap?: number
      }
    | { kind: 'box'; text: string; size: number; bold?: boolean }
    | { kind: 'dash'; gap: number }
    | { kind: 'rule'; w: number; gap: number }
    | {
          kind: 'cols'
          cells: Cell[]
          size: number
          bold?: boolean
          gap?: number
      }
    | { kind: 'space'; h: number }
    | { kind: 'image'; img: HTMLImageElement }

/** Taille de base du texte en points d'impression, d'après la taille choisie dans les réglages. */
export const baseSize = (s: Settings) =>
    Math.round(((Number(s.font) * 203) / 72) * (s.width === '58' ? 0.85 : 1))

/** Logo, nom et lignes d'entête, communs au ticket client et aux notes. */
async function headerBlocks(
    s: Settings,
    base: number,
    extra: string[] = [],
): Promise<Block[]> {
    const logo = s.logo ? await loadImage(s.logo) : null
    const blocks: Block[] = []
    if (logo) blocks.push({ kind: 'image', img: logo })
    if (s.name)
        blocks.push({
            kind: 'text',
            text: s.name,
            size: base * 1.35,
            bold: true,
            align: 'center',
        })
    if (s.lines)
        blocks.push({
            kind: 'text',
            text: s.lines,
            size: base,
            align: 'center',
        })
    for (const e of extra)
        blocks.push({
            kind: 'text',
            text: e,
            size: base * 0.85,
            align: 'center',
            gap: 0,
        })
    return blocks
}

/** Rend le ticket sur un canvas de la largeur exacte de la tête d'impression. */
export async function renderTicketCanvas(
    c: Client,
    note: string,
    s: Settings,
    now = new Date(),
): Promise<HTMLCanvasElement> {
    const base = baseSize(s)
    const blocks = await headerBlocks(s, base)
    blocks.push({ kind: 'dash', gap: 2 * DOTS_PER_MM })
    if (s.date) {
        const d = `${now.toLocaleDateString('fr-FR')} ${now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
        blocks.push({ kind: 'text', text: d, size: base })
    }
    blocks.push({
        kind: 'text',
        text: fullName(c),
        size: base * 1.45,
        bold: true,
        gap: 6,
    })
    if (c.tel)
        blocks.push({
            kind: 'text',
            text: formatPhone(c.tel),
            size: base * 1.45,
            bold: true,
            gap: 6,
        })
    if (c.adresse)
        blocks.push({ kind: 'text', text: c.adresse, size: base, gap: 6 })
    const city = cityLine(c)
    if (city) blocks.push({ kind: 'text', text: city, size: base, bold: true })
    if (c.commentaire)
        blocks.push({
            kind: 'box',
            text: c.commentaire,
            size: base,
            bold: true,
        })
    if (note.trim()) blocks.push({ kind: 'box', text: note.trim(), size: base })
    if (s.footer) {
        blocks.push({ kind: 'dash', gap: 3 * DOTS_PER_MM })
        blocks.push({
            kind: 'text',
            text: s.footer,
            size: base * 0.9,
            align: 'center',
        })
    }
    return renderBlocks(blocks, s)
}

const spaced = (v: string, groups: number[]) => {
    const d = v.replace(/\s/g, '')
    let i = 0
    return (
        groups
            .map((g) => d.slice(i, (i += g)))
            .filter(Boolean)
            .join(' ') + (i < d.length ? ' ' + d.slice(i) : '')
    )
}
const fmtSiret = (v: string) => spaced(v, [3, 3, 3, 5])
const fmtTva = (v: string) => spaced(v, [4, 3, 3, 3])
const sameDay = (iso: string, d: Date) =>
    iso === d.toISOString().slice(0, 10) ||
    iso === d.toLocaleDateString('sv-SE')

/**
 * Note de restaurant, mise en page d'un ticket de caisse : entête et mentions légales,
 * date, nombre de couverts, tableau des articles, total TTC, récapitulatif de TVA par taux,
 * client (ou un espace pour l'écrire) et référence de la note en pied de ticket.
 */
export async function renderNoteCanvas(
    n: Note,
    s: Settings,
    duplicate = false,
): Promise<HTMLCanvasElement> {
    const base = baseSize(s)
    const small = Math.round(base * 0.85)
    const tiny = Math.round(base * 0.72)
    const rule = (gap = 3) =>
        ({ kind: 'rule', w: 2, gap: gap * DOTS_PER_MM }) as const
    const logo = printLogoOf(s, n.site.id)
    const img = logo ? await loadImage(logo) : null

    const blocks: Block[] = []
    if (img) blocks.push({ kind: 'image', img })
    blocks.push({
        kind: 'text',
        text: n.site.name,
        size: base * 1.15,
        bold: true,
        align: 'center',
        gap: 2,
    })
    if (n.site.lines)
        blocks.push({
            kind: 'text',
            text: n.site.lines,
            size: small,
            align: 'center',
            gap: 0,
        })
    const legal = [
        n.site.siret && `SIRET ${fmtSiret(n.site.siret)}`,
        n.site.tva && `TVA ${fmtTva(n.site.tva)}`,
    ].filter(Boolean) as string[]
    for (const l of legal)
        blocks.push({
            kind: 'text',
            text: l,
            size: tiny,
            align: 'center',
            gap: 0,
        })
    blocks.push(rule(5))

    const created = new Date(n.created)
    const time = created.toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
    })
    blocks.push({
        kind: 'row',
        left: `${created.toLocaleDateString('fr-FR')} · ${time}`,
        right: `${n.covers} couvert${n.covers > 1 ? 's' : ''}`,
        size: small,
        gap: 0,
    })
    if (!sameDay(n.date, created))
        blocks.push({
            kind: 'text',
            text: `Repas du ${frDate(n.date)}`,
            size: small,
            gap: 0,
        })
    if (duplicate)
        blocks.push({
            kind: 'text',
            text: 'Duplicata',
            size: small,
            bold: true,
            gap: 0,
        })
    blocks.push(rule())

    const t = totals(n.lines)
    const codes = rateCodes(t)
    const multi = t.byRate.length > 1
    for (const l of n.lines.filter((l) => l.qty > 0)) {
        blocks.push({
            kind: 'cols',
            size: small,
            gap: l.qty > 1 ? 0 : 6,
            cells: [
                { text: String(l.qty), x: 0 },
                { text: l.label, x: 0.08, wrap: true },
                {
                    text: money(l.unit * l.qty),
                    x: multi ? 0.95 : 1,
                    align: 'right',
                },
                ...(multi
                    ? [
                          {
                              text: codes.get(l.rate) ?? '',
                              x: 1,
                              align: 'right' as const,
                          },
                      ]
                    : []),
            ],
        })
        if (l.qty > 1)
            blocks.push({
                kind: 'cols',
                size: tiny,
                gap: 6,
                cells: [{ text: `${money(l.unit)} l'unité`, x: 0.08 }],
            })
    }
    blocks.push(rule())
    blocks.push({
        kind: 'row',
        left: 'Total TTC',
        right: `${money(t.ttc)} €`,
        size: base * 1.25,
        bold: true,
        gap: 3 * DOTS_PER_MM,
    })

    // TVA par taux, en petit : HT et montant de TVA.
    for (const r of t.byRate) {
        blocks.push({
            kind: 'cols',
            size: tiny,
            gap: 0,
            cells: [
                {
                    text: `${multi ? codes.get(r.rate) + '  ' : ''}TVA ${rateLabel(r.rate)}`,
                    x: 0,
                },
                { text: `HT ${money(r.ht)}`, x: 0.72, align: 'right' },
                { text: `TVA ${money(r.tva)}`, x: 1, align: 'right' },
            ],
        })
    }
    if (multi)
        blocks.push({
            kind: 'cols',
            size: tiny,
            bold: true,
            gap: 0,
            cells: [
                { text: 'Total', x: 0 },
                { text: `HT ${money(t.ht)}`, x: 0.72, align: 'right' },
                { text: `TVA ${money(t.tva)}`, x: 1, align: 'right' },
            ],
        })
    blocks.push(rule(5))

    const c = n.client
    if (c.name || c.company || c.address) {
        for (const v of [c.company, c.name, c.address])
            if (v.trim())
                blocks.push({
                    kind: 'text',
                    text: v.trim(),
                    size: small,
                    gap: 0,
                })
    } else {
        // Espace que le client remplit lui-même (admis en restauration sous 150 € HT).
        blocks.push({ kind: 'text', text: 'Nom / société', size: tiny, gap: 0 })
        blocks.push({ kind: 'space', h: 7 * DOTS_PER_MM })
        blocks.push({ kind: 'text', text: 'Adresse', size: tiny, gap: 0 })
        blocks.push({ kind: 'space', h: 11 * DOTS_PER_MM })
    }
    blocks.push({ kind: 'rule', w: 0, gap: 4 * DOTS_PER_MM })
    if (s.footer)
        blocks.push({
            kind: 'text',
            text: s.footer,
            size: small,
            align: 'center',
            gap: 2,
        })

    return renderBlocks(blocks, s)
}

/** Dessine une suite de blocs en deux passes : mesurer la hauteur, puis dessiner. */
export async function renderBlocks(
    blocks: Block[],
    s: Settings,
): Promise<HTMLCanvasElement> {
    await fontReady()
    const W = printableDots(s.width)
    const pad = W === 576 ? 8 : 4
    const inner = W - pad * 2
    const measure = document.createElement('canvas').getContext('2d')!
    const draw = (ctx: CanvasRenderingContext2D | null) => {
        let y = 2 * DOTS_PER_MM
        for (const b of blocks) {
            if (b.kind === 'image') {
                const scale = Math.min(
                    (W * 0.6) / b.img.width,
                    (25 * DOTS_PER_MM) / b.img.height,
                    1.5,
                )
                const w = Math.round(b.img.width * scale),
                    h = Math.round(b.img.height * scale)
                ctx?.drawImage(b.img, Math.round((W - w) / 2), y, w, h)
                y += h + DOTS_PER_MM
            } else if (b.kind === 'dash') {
                y += b.gap / 2
                if (ctx) {
                    for (let x = pad; x < W - pad; x += 12)
                        ctx.fillRect(x, y, 6, 2)
                }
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
                const leftOf = (c: Cell) =>
                    pad +
                    c.x * inner -
                    (c.align === 'right' ? m.measureText(c.text).width : 0)
                let rows = 1
                const wrapped = b.cells.map((c, i) => {
                    if (!c.wrap) return [c.text]
                    const next = b.cells[i + 1]
                    const limit =
                        (next ? leftOf(next) : W - pad) -
                        (pad + c.x * inner) -
                        size * 0.5
                    const lines = wrap(m, c.text, Math.max(limit, size * 4))
                    rows = Math.max(rows, lines.length)
                    return lines
                })
                if (ctx) {
                    b.cells.forEach((c, i) =>
                        wrapped[i].forEach((line, j) => {
                            const x =
                                c.align === 'right'
                                    ? pad +
                                      c.x * inner -
                                      m.measureText(line).width
                                    : pad + c.x * inner
                            fill(
                                ctx,
                                line,
                                x,
                                y + j * lh + size * 0.9,
                                b.bold,
                                size,
                            )
                        }),
                    )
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
                const lines = wrap(
                    m,
                    b.left,
                    Math.max(inner - rw - size, inner / 3),
                )
                lines.forEach((line, i) => {
                    if (ctx) {
                        fill(ctx, line, pad, y + size * 0.9, b.bold, size)
                        if (i === 0)
                            fill(
                                ctx,
                                b.right,
                                W - pad - rw,
                                y + size * 0.9,
                                b.bold,
                                size,
                            )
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
                    ctx.strokeRect(
                        pad + 1,
                        y + 1,
                        inner - 2,
                        lines.length * lh + boxPad * 2 - 2,
                    )
                }
                y += boxPad
                for (const line of lines) {
                    if (ctx) {
                        const align = b.kind === 'text' ? b.align : 'left'
                        const x =
                            align === 'center'
                                ? (W - m.measureText(line).width) / 2
                                : pad + boxPad
                        fill(ctx, line, x, y + size * 0.9, b.bold, size)
                    }
                    y += lh
                }
                y += boxPad + (b.kind === 'text' ? (b.gap ?? 2) : 0)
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
export function toMonoRaster(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    threshold = 160,
): Uint8Array {
    const rowBytes = Math.ceil(width / 8)
    const out = new Uint8Array(rowBytes * height)
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4
            const a = rgba[i + 3] / 255
            // Les pixels transparents comptent comme du blanc (papier).
            const lum =
                (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) *
                    a +
                255 * (1 - a)
            if (lum < threshold) out[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7)
        }
    }
    return out
}

export function toBase64(bytes: Uint8Array): string {
    let bin = ''
    for (let i = 0; i < bytes.length; i += 0x8000)
        bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return btoa(bin)
}
