import {ALIASES} from './aliases.js'

// Folds case, Latin accents and the Devanagari nukta. Vowel signs are kept.
export const fold = text => (text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u093c]/g, '')
  .normalize('NFC').replace(/['’]/g, '').match(/[\p{L}\p{M}\p{N}]+/gu) || []).join(' ')

export function buildIndex(cues) {
  let text = ' '
  const starts = cues.map(cue => {
    const at = text.length, folded = fold(cue.text)
    if (folded) text += folded + ' '
    return at
  })
  return {cues, text, starts}
}

function variants(query, aliases) {
  let list = [[]]
  for (const word of query.split(' ')) {
    const group = aliases.map(g => g.map(fold)).find(g => g.includes(word)) ?? [word]
    list = list.flatMap(done => group.map(w => [...done, w])).slice(0, 64)
  }
  return new Set(list.map(l => l.join(' ')).filter(v => v !== query))
}

// Returns cues where a match begins. Phrases may run on into later cues.
export function find(index, raw, {aliases = ALIASES} = {}) {
  const query = fold(raw)
  if (!query) return []
  const hits = new Map()
  const scan = (needle, offset, alias) => {
    for (let at = index.text.indexOf(needle); at !== -1; at = index.text.indexOf(needle, at + 1)) {
      const i = cueAt(index.starts, at + offset)
      if (!hits.has(i)) hits.set(i, {cueId: index.cues[i].id, startMs: index.cues[i].startMs, text: index.cues[i].text, alias})
    }
  }
  scan(query, 0, false)
  for (const variant of variants(query, aliases)) scan(' ' + variant + ' ', 1, true)
  return [...hits].sort((a, b) => a[0] - b[0]).map(([, hit]) => hit)
}

function cueAt(starts, at) {
  let low = 0, high = starts.length - 1
  while (low < high) {
    const mid = (low + high + 1) >> 1
    if (starts[mid] <= at) low = mid; else high = mid - 1
  }
  return low
}
