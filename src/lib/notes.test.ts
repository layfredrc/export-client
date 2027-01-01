import { describe, expect, it } from 'vitest'
import { addItem, needsClientIdentity, parseMenu, simpleLines, totals } from './notes'

describe('totals', () => {
  it('splits HT and TVA per rate from TTC prices, to the cent', () => {
    const t = totals([
      { label: 'Pad thaï', qty: 2, unit: 14.9, rate: 10 },
      { label: 'Singha', qty: 3, unit: 5, rate: 20 },
    ])
    expect(t.byRate).toEqual([
      { rate: 10, ttc: 29.8, ht: 27.09, tva: 2.71 },
      { rate: 20, ttc: 15, ht: 12.5, tva: 2.5 },
    ])
    expect(t.ttc).toBe(44.8)
    expect(t.ht).toBe(39.59)
    expect(t.tva).toBe(5.21)
    expect(Math.round((t.ht + t.tva) * 100)).toBe(Math.round(t.ttc * 100))
  })

  it('ignores empty lines', () => {
    expect(totals([{ label: 'x', qty: 0, unit: 10, rate: 10 }]).ttc).toBe(0)
  })
})

describe('simpleLines', () => {
  it('keeps food and alcohol on separate lines with their own rate', () => {
    expect(simpleLines(3, 80, 12)).toEqual([
      { label: 'Repas (3 couverts)', qty: 1, unit: 80, rate: 10 },
      { label: 'Boissons alcoolisées', qty: 1, unit: 12, rate: 20 },
    ])
    expect(simpleLines(1, 20, 0)).toEqual([{ label: 'Repas (1 couvert)', qty: 1, unit: 20, rate: 10 }])
  })
})

describe('addItem', () => {
  it('adds a dish or increments its quantity', () => {
    const item = { id: 'a', name: 'Nems', price: 6.5, rate: 10, cat: 'Entrées' }
    const once = addItem([], item)
    expect(addItem(once, item)).toEqual([{ label: 'Nems', qty: 2, unit: 6.5, rate: 10 }])
  })
})

describe('needsClientIdentity', () => {
  it('is required above 150 € HT', () => {
    expect(needsClientIdentity(totals([{ label: 'x', qty: 1, unit: 165, rate: 10 }]))).toBe(false) // 150 HT
    expect(needsClientIdentity(totals([{ label: 'x', qty: 1, unit: 166, rate: 10 }]))).toBe(true)
  })
})

describe('parseMenu', () => {
  it('reads name; price; rate; category and guesses alcohol', () => {
    let i = 0
    const m = parseMenu('Nems;6,50;;Entrées\nSingha 33 cl;5,00;;Bières\nVerre de vin;5,5\nRiz blanc;2\n\nmauvaise ligne', () => String(i++))
    expect(m.map(x => [x.name, x.price, x.rate, x.cat])).toEqual([
      ['Nems', 6.5, 10, 'Entrées'],
      ['Singha 33 cl', 5, 20, 'Bières'],
      ['Verre de vin', 5.5, 20, ''],
      ['Riz blanc', 2, 10, ''],
    ])
  })
})
