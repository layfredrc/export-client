import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { Ticket } from '@/components/ticket'
import type { Client, Settings } from './clients'
import { PrinterError, openPrintTab, printCanvasEpos, printEpos } from './epos'
import type { Note } from './notes'
import { renderNoteCanvas } from './ticket-raster'
import { getPrinterConfig, setPrinterConfig } from './printer-config'

let root: Root | null = null

function host() {
  let el = document.getElementById('print-root')
  if (!el) {
    el = document.createElement('div')
    el.id = 'print-root'
    document.body.appendChild(el)
  }
  root ??= createRoot(el)
  return el
}

/**
 * Imprime le ticket sur une page de la taille exacte du rouleau (80 ou 58 mm × hauteur du ticket) :
 * le navigateur ne propose plus de format A4/Letter et l'imprimante coupe juste après le texte.
 */
async function printWithBrowser(client: Client, note: string, settings: Settings) {
  const el = host()
  flushSync(() => root!.render(<Ticket client={client} note={note} settings={settings} />))
  await Promise.all(
    [...el.querySelectorAll('img')].map(i => (i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r }))),
  )
  const w = settings.width === '58' ? 58 : 80
  const h = Math.ceil((el.getBoundingClientRect().height * 25.4) / 96) + 2
  setPageSize(w, h)
  window.print()
}

function setPageSize(w: number, h: number) {
  let style = document.getElementById('print-page-size')
  if (!style) {
    style = document.createElement('style')
    style.id = 'print-page-size'
    document.head.appendChild(style)
  }
  style.textContent = `@media print { @page { size: ${w}mm ${h}mm; margin: 0; } }`
}

/**
 * Imprime selon le réglage de cet appareil :
 * - « epos » : envoi direct à l'imprimante Epson en réseau (iPad, sans AirPrint) ;
 * - « browser » : fenêtre d'impression du navigateur (ordinateur avec le pilote Epson).
 * Renvoie le mode utilisé ; lève une PrinterError si l'imprimante réseau refuse ou ne répond pas.
 */
export async function printTicket(client: Client, note: string, settings: Settings) {
  return printVia(
    tab => printEpos(client, note, settings, getPrinterConfig().host, tab),
    () => printWithBrowser(client, note, settings),
  )
}

/** Imprime une note de restaurant (ou son duplicata), dessinée comme une image. */
export async function printNote(n: Note, settings: Settings, duplicate = false) {
  return printVia(
    async tab => printCanvasEpos(await renderNoteCanvas(n, settings, duplicate), getPrinterConfig().host, tab),
    async () => printImage((await renderNoteCanvas(n, settings, duplicate)).toDataURL('image/png'), settings),
  )
}

async function printVia(epos: (tab?: Window | null) => Promise<unknown>, browser: () => Promise<void>) {
  const cfg = getPrinterConfig()
  if (cfg.mode === 'epos') {
    // Onglet ouvert avant tout await : sinon Safari le bloque.
    const tab = cfg.transport === 'form' ? openPrintTab() : undefined
    try {
      await epos(tab)
    } catch (e) {
      tab?.close()
      if (e instanceof PrinterError && e.kind === 'blocked') {
        setPrinterConfig({ ...cfg, transport: 'form' })
        throw new PrinterError('Autre méthode d\u2019envoi activée : touchez encore « Imprimer ».', 'printer')
      }
      throw e
    }
    return 'epos' as const
  }
  await browser()
  return 'browser' as const
}

/** Fenêtre d'impression pour une image de ticket, à la largeur du rouleau. */
async function printImage(src: string, settings: Settings) {
  const el = host()
  const w = settings.width === '58' ? 58 : 80
  const inner = settings.width === '58' ? 48 : 72
  flushSync(() => root!.render(<div style={{ width: `${w}mm`, display: 'flex', justifyContent: 'center' }}><img src={src} alt="" style={{ width: `${inner}mm`, display: 'block' }} /></div>))
  await Promise.all([...el.querySelectorAll('img')].map(i => (i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r }))))
  setPageSize(w, Math.ceil((el.getBoundingClientRect().height * 25.4) / 96) + 2)
  window.print()
}
