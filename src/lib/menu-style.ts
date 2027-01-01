/** Couleurs et pictos des tuiles de la carte, pour repérer un plat d'un coup d'œil. */

const CATS: [RegExp, string, number][] = [
  // [motif, emoji, teinte oklch]
  [/entr[ée]es? tha/i, '🌶️', 25],
  [/entr[ée]es?/i, '🥟', 55],
  [/[ée]pices|curry|soupe/i, '🍛', 15],
  [/wok|nouilles|p[aâ]tes/i, '🍜', 75],
  [/viandes?/i, '🥩', 35],
  [/l[ée]gumes?/i, '🥬', 140],
  [/[àa] la carte|sp[ée]cialit/i, '⭐', 95],
  [/accomp|riz/i, '🍚', 110],
  [/desserts?/i, '🍡', 350],
  [/ap[ée]ritifs?/i, '🍸', 320],
  [/vins?/i, '🍷', 5],
  [/champagne/i, '🥂', 85],
  [/bi[eè]res?/i, '🍺', 80],
  [/digestifs?/i, '🥃', 45],
  [/softs?|boissons? froides?|jus/i, '🧃', 200],
  [/chaud|th[ée]|caf[ée]/i, '☕', 60],
]
const FALLBACK_HUES = [250, 170, 290, 130, 30, 220]

const PROTEINS: [RegExp, string][] = [
  [/crevettes?|kung|gambas/i, '🦐'],
  [/poulet|chicken/i, '🐔'],
  [/b[œo]e?uf|entrec[ôo]te/i, '🐄'],
  [/porc/i, '🐖'],
  [/canard/i, '🦆'],
  [/calamar/i, '🦑'],
  [/poisson/i, '🐟'],
  [/v[ée]g[ée]|v[ée]g[ée]tarien/i, '🌱'],
  [/mangue|mango/i, '🥭'],
  [/banane/i, '🍌'],
  [/coco/i, '🥥'],
  [/litchi/i, '🍒'],
]

export type CatStyle = { emoji: string; hue: number }

export function catStyle(cat: string, index = 0): CatStyle {
  for (const [re, emoji, hue] of CATS) if (re.test(cat)) return { emoji, hue }
  return { emoji: '🍽️', hue: FALLBACK_HUES[index % FALLBACK_HUES.length] }
}

/** Picto propre au plat (ingrédient principal), sinon celui de la catégorie. */
export function itemEmoji(name: string, cat: CatStyle) {
  for (const [re, e] of PROTEINS) if (re.test(name)) return e
  return cat.emoji
}

/** Variables CSS d'une catégorie : fond teinté, bord et accent, lisibles en clair comme en sombre. */
export function catVars(h: number): React.CSSProperties {
  return {
    '--cat': `oklch(0.62 0.15 ${h})`,
    '--cat-soft': `oklch(0.96 0.035 ${h})`,
    '--cat-soft-dark': `oklch(0.28 0.05 ${h})`,
    '--cat-ink': `oklch(0.42 0.12 ${h})`,
  } as React.CSSProperties
}
