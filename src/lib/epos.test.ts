import { describe, expect, it } from 'vitest'
import { buildEposXml, cleanHost, parseEposResponse } from './epos'
import { toBase64, toMonoRaster } from './ticket-raster'

describe('raster 1 bit (format <image> ePOS-Print)', () => {
  it('met un bit à 1 par point noir, bit de poids fort à gauche', () => {
    // 8 × 2 points : ligne 1 = noir, blanc, blanc… ; ligne 2 = tout noir
    const w = 8, h = 2
    const px = new Uint8ClampedArray(w * h * 4).fill(255)
    const black = (x: number, y: number) => { const i = (y * w + x) * 4; px[i] = px[i + 1] = px[i + 2] = 0 }
    black(0, 0)
    for (let x = 0; x < 8; x++) black(x, 1)
    expect([...toMonoRaster(px, w, h)]).toEqual([0b10000000, 0b11111111])
  })
  it('complète chaque ligne jusqu’à l’octet', () => {
    const px = new Uint8ClampedArray(10 * 1 * 4) // transparent = papier blanc
    expect(toMonoRaster(px, 10, 1).length).toBe(2)
  })
  it('encode en base64', () => {
    expect(toBase64(new Uint8Array([0xff, 0x00]))).toBe('/wA=')
  })
})

describe('message ePOS-Print', () => {
  it('contient l’image, l’avance papier et la coupe', () => {
    const xml = buildEposXml('AAAA', 576, 10)
    expect(xml).toContain('<epos-print xmlns="http://www.epson-pos.com/schemas/2011/03/epos-print">')
    expect(xml).toContain('<image width="576" height="10" color="color_1" mode="mono">AAAA</image>')
    expect(xml).toContain('<cut type="feed"/>')
  })
  it('lit la réponse de l’imprimante', () => {
    expect(parseEposResponse('<response success="true" code="" status="251658262" battery="0" xmlns="…"/>')).toEqual({ ok: true, code: '' })
    expect(parseEposResponse('<response success="false" code="EPTR_REC_EMPTY" status="0"/>')).toEqual({ ok: false, code: 'EPTR_REC_EMPTY' })
  })
  it('nettoie l’adresse saisie', () => {
    expect(cleanHost(' https://192.168.1.50/ ')).toBe('192.168.1.50')
    expect(cleanHost('192.168.1.50')).toBe('192.168.1.50')
  })
})
