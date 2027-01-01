// Réglage d'impression propre à chaque appareil (un Mac avec pilote, un iPad en réseau…),
// gardé dans le navigateur et non dans la base partagée.
import { useSyncExternalStore } from 'react'

export type PrintMode = 'browser' | 'epos'
// transport « form » : Safari refuse à la page d'envoyer elle-même les données à l'imprimante
// (certificat auto-signé) ; on les lui poste alors dans un onglet, comme une page normale.
export type PrinterConfig = { mode: PrintMode; host: string; transport?: 'fetch' | 'form'; site?: string }

const KEY = 'repclients.printer.v1'
const isTouch = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
const DEFAULT: PrinterConfig = { mode: 'browser', host: '' }

let cache: PrinterConfig | null = null
const listeners = new Set<() => void>()

export function getPrinterConfig(): PrinterConfig {
  if (cache) return cache
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<PrinterConfig> | null
    // Sur iPad, AirPrint ne gère pas les imprimantes thermiques Epson : le réseau est le bon défaut.
    cache = { ...DEFAULT, mode: isTouch() ? 'epos' : 'browser', ...(saved ?? {}) }
  } catch {
    cache = { ...DEFAULT }
  }
  return cache
}

export function setPrinterConfig(c: PrinterConfig) {
  cache = c
  try { localStorage.setItem(KEY, JSON.stringify(c)) } catch { /* stockage indisponible */ }
  listeners.forEach(l => l())
}

export function usePrinterConfig() {
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => listeners.delete(cb) },
    getPrinterConfig,
  )
}
