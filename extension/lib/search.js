import {ALIASES} from './aliases.js'
import {makeBins} from './bins.js'
import {similarity, topicWeights, vector} from './score.js'
import {isStop} from './tokenize.js'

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

// When nobody said the exact phrase: the half-minutes that share the most
// telling words with it, best first. These are guesses, not matches.
export function closest(index, raw, {aliases = ALIASES, limit = 8} = {}) {
  const asked = [...new Set(fold(raw).split(' '))].filter(w => w && !isStop(w))
  if (!asked.length) return []
  if (!index.bins) {
    index.bins = makeBins(index.cues.map(c => ({...c, text: fold(c.text)})))
    index.weights = topicWeights(index.bins)
    // Topic weights drop words heard in one place only. Here they matter most.
    for (const [term, w] of index.weights) if (!w) index.weights.set(term, Math.log(index.bins.length + 1))
  }
  const groups = aliases.map(g => g.map(fold))
  const query = vector(asked.flatMap(w => groups.find(g => g.includes(w)) ?? [w]), index.weights)
  return index.bins.map(bin => ({startMs: bin.startMs, score: similarity(query, vector(bin.tokens, index.weights))}))
    .filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit)
    .map(x => {
      // Show the line in that half-minute that shares the most with the query.
      const cues = index.cues.filter(c => c.startMs >= x.startMs && Math.floor(c.startMs / 30000) === Math.floor(x.startMs / 30000))
      const worth = c => fold(c.text).split(' ').reduce((n, w) => n + (query.get(w) ?? 0), 0)
      const cue = cues.reduce((a, b) => worth(b) > worth(a) ? b : a)
      return {cueId: cue.id, startMs: cue.startMs, text: cue.text, alias: false}
    })
}

function cueAt(starts, at) {
  let low = 0, high = starts.length - 1
  while (low < high) {
    const mid = (low + high + 1) >> 1
    if (starts[mid] <= at) low = mid; else high = mid - 1
  }
  return low
}
