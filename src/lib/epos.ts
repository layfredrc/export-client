// Impression directe sur une imprimante Epson en réseau (Wi-Fi / Ethernet) via ePOS-Print :
// l'iPad envoie le ticket à l'imprimante par HTTPS, sans AirPrint ni pilote.
import type { Client, Settings } from './clients'
import { renderTicketCanvas, toBase64, toMonoRaster } from './ticket-raster'

export class PrinterError extends Error {
  constructor(message: string, public kind: 'unreachable' | 'printer' | 'config' | 'blocked') { super(message) }
}

const MESSAGES: Record<string, string> = {
  EPTR_COVER_OPEN: 'Le capot de l’imprimante est ouvert.',
  EPTR_REC_EMPTY: 'Plus de papier dans l’imprimante.',
  EPTR_CUTTER: 'Problème de massicot (coupe du papier).',
  EPTR_MECHANICAL: 'Erreur mécanique de l’imprimante.',
  EPTR_AUTOMATICAL: 'Erreur de l’imprimante : éteignez-la puis rallumez-la.',
  EPTR_UNRECOVERABLE: 'Erreur de l’imprimante : éteignez-la puis rallumez-la.',
  EX_TIMEOUT: 'L’imprimante n’a pas répondu à temps.',
  DeviceNotFound: 'Imprimante occupée ou introuvable (devid local_printer).',
  SchemaError: 'Données de ticket refusées par l’imprimante.',
  ParameterError: 'Données de ticket refusées par l’imprimante.',
}

/** Nettoie ce que l'utilisateur a saisi : « https://192.168.1.50/ » → « 192.168.1.50 ». */
export const cleanHost = (raw: string) => raw.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '')

/** Depuis une page HTTPS (Vercel), le navigateur impose aussi HTTPS vers l'imprimante. */
export const printerOrigin = (host: string) =>
  `${location.protocol === 'http:' ? 'http' : 'https'}://${cleanHost(host)}`

export function buildEposXml(base64: string, width: number, height: number) {
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>' +
    '<epos-print xmlns="http://www.epson-pos.com/schemas/2011/03/epos-print">' +
    '<text align="left"/>' +
    `<image width="${width}" height="${height}" color="color_1" mode="mono">${base64}</image>` +
    '<feed line="2"/><cut type="feed"/>' +
    '</epos-print></s:Body></s:Envelope>'
  )
}

/** Lit la réponse SOAP de l'imprimante : <response success="true|false" code="…" …/>. */
export function parseEposResponse(xml: string): { ok: boolean; code: string } {
  const tag = xml.match(/<response\b[^>]*>/i)?.[0] ?? ''
  const attr = (n: string) => tag.match(new RegExp(`\\b${n}="([^"]*)"`))?.[1] ?? ''
  return { ok: attr('success') === 'true', code: attr('code') }
}

export async function sendEpos(host: string, xml: string, timeoutMs = 15000) {
  if (!cleanHost(host)) throw new PrinterError('Adresse IP de l’imprimante non renseignée.', 'config')
  const url = `${printerOrigin(host)}/cgi-bin/epos/service.cgi?devid=local_printer&timeout=${timeoutMs - 5000}`
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  let text: string
  try {
    const r = await fetch(url, {
      method: 'POST',
      body: xml,
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'text/xml; charset=utf-8',
        'If-Modified-Since': 'Thu, 01 Jan 1970 00:00:00 GMT',
        SOAPAction: '""',
      },
    })
    text = await r.text()
    if (!r.ok && !text.includes('<response')) throw new PrinterError(`L’imprimante a répondu ${r.status}.`, 'printer')
  } catch (e) {
    if (e instanceof PrinterError) throw e
    clearTimeout(t)
    // Safari reached the printer but refused to let us read its answer (often a printer that
    // sends no CORS headers). Send the job as a "simple" request the browser lets through
    // without asking the printer first; we just can't read whether it printed.
    if (await sendBlind(url, xml)) return 'sent' as const
    throw new PrinterError('Safari refuse la connexion à l\u2019imprimante.', 'blocked')
  } finally {
    clearTimeout(t)
  }
  const res = parseEposResponse(text)
  if (!res.ok) throw new PrinterError(MESSAGES[res.code] ?? `Erreur de l’imprimante (${res.code || 'inconnue'}).`, 'printer')
  return 'printed' as const
}

async function sendBlind(url: string, xml: string) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), 10000)
  try {
    await fetch(url, { method: 'POST', mode: 'no-cors', body: new Blob([xml], { type: 'text/plain' }), signal: ctrl.signal })
    return true
  } catch {
    return false
  } finally {
    clearTimeout(t)
  }
}

/**
 * Ouvre tout de suite (pendant le toucher, sinon Safari bloque) l'onglet qui recevra le ticket
 * en mode « form ». À appeler avant tout await.
 */
export const openPrintTab = () => window.open('', 'epos-print')

/**
 * Envoie le ticket par un formulaire posté dans un onglet : c'est une navigation normale, que Safari
 * autorise vers l'imprimante en http, alors qu'il refuse la même requête faite par la page. En text/plain, « nom=valeur » recompose le XML
 * tel quel si l'on coupe au premier « = ». On ne peut pas lire la réponse : l'onglet se ferme seul.
 */
export function postEposForm(win: Window | null, host: string, xml: string) {
  if (!cleanHost(host)) throw new PrinterError('Adresse IP de l’imprimante non renseignée.', 'config')
  if (!win) throw new PrinterError('Safari a bloqué l’onglet d’impression.', 'printer')
  const cut = xml.indexOf('=')
  const form = document.createElement('form')
  form.method = 'POST'
  form.enctype = 'text/plain'
  form.acceptCharset = 'utf-8'
  form.target = 'epos-print'
  // En http : l'onglet est une navigation (pas bloquée comme contenu mixte) et on évite le
  // certificat auto-signé, que Safari oublie d'une session à l'autre.
  form.action = `http://${cleanHost(host)}/cgi-bin/epos/service.cgi?devid=local_printer&timeout=10000`
  form.style.display = 'none'
  const input = document.createElement('input')
  input.type = 'hidden'
  input.name = xml.slice(0, cut)
  input.value = xml.slice(cut + 1)
  form.append(input)
  document.body.append(form)
  form.submit()
  form.remove()
  setTimeout(() => { try { win.close() } catch { /* déjà fermé */ } window.focus() }, 4000)
}

export async function printEpos(client: Client, note: string, settings: Settings, host: string, tab?: Window | null) {
  return printCanvasEpos(await renderTicketCanvas(client, note, settings), host, tab)
}

/** Envoie n'importe quel ticket déjà dessiné (ticket client, note…) à l'imprimante réseau. */
export async function printCanvasEpos(canvas: HTMLCanvasElement, host: string, tab?: Window | null) {
  const { width, height } = canvas
  const rgba = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
  const xml = buildEposXml(toBase64(toMonoRaster(rgba, width, height)), width, height)
  if (tab !== undefined) { postEposForm(tab, host, xml); return 'sent' as const }
  return sendEpos(host, xml)
}
