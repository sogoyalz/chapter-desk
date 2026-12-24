import {ALIASES} from './aliases.js'
import {BIN_MS} from './bins.js'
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

// Words that shape a question but do not say what it is about.
const FILLER = new Set(('what when where which who whom whose why how do does did done can could should would will shall may might must '
  + 'about than then there their they them he she his her him its your you my me our us if not no have has had having were been being '
  + 'some any into out up down over just also more most very really thing things something someone '
  + 'come comes coming came go goes going went get gets getting got make makes making made take takes taking took '
  + 'say says saying said tell tells telling told put puts give gives gave').split(' '))

// Joins the common English endings: "monkeys" and "monkey", "sleeping" and
// "sleep". It only has to be the same for the query and the transcript.
export function stem(word) {
  if (!/^[a-z]{4,}$/.test(word)) return word
  let s = word.replace(/ies$/, 'y').replace(/(ss|sh|ch|x)es$/, '$1').replace(/([^su])s$/, '$1')
  if (s.length > 5) s = s.replace(/(ing|ed)$/, '')
  if (s !== word) s = s.replace(/([bdgmnprt])\1$/, '$1')
  return s.length > 3 ? s.replace(/e$/, '') : s
}
const stems = text => fold(text).split(' ').filter(w => w && !isStop(w)).map(stem)

function halfMinutes(cues) {
  const parts = []
  for (const cue of cues) {
    const at = Math.floor(cue.startMs / BIN_MS), words = stems(cue.text)
    if (parts.at(-1)?.at !== at) parts.push({at, lines: [], count: new Map(), length: 0})
    const part = parts.at(-1)
    part.lines.push({cue, words: new Set(words)})
    part.length += words.length
    for (const w of words) part.count.set(w, (part.count.get(w) ?? 0) + 1)
  }
  return parts
}

// When nobody said the exact phrase: the half-minutes that share the most
// telling words with it, best first. These are guesses, not matches.
// Ranked with BM25. A word said just before or after counts a little too.
export function closest(index, raw, {aliases = ALIASES, limit = 8} = {}) {
  const typed = fold(raw).split(' ').filter(w => w && !isStop(w)), telling = typed.filter(w => !FILLER.has(w))
  const groups = aliases.map(g => g.map(fold))
  // Each idea is a word with its other spellings.
  const ideas = new Map((telling.length ? telling : typed).map(w => [stem(w), [...new Set((groups.find(g => g.includes(w)) ?? [w]).map(stem))]]))
  const parts = index.parts ??= halfMinutes(index.cues)
  const usual = parts.reduce((n, p) => n + p.length, 0) / parts.length
  const said = (part, idea) => idea.reduce((n, w) => n + (part.count.get(w) ?? 0), 0)
  const wanted = [...ideas.values()].map(idea => {
    const n = parts.filter(p => said(p, idea)).length
    return {idea, worth: n && Math.log(1 + (parts.length - n + 0.5) / (n + 0.5))}
  }).filter(x => x.worth)
  const strength = (part, idea) => { const n = said(part, idea); return n && n * 2.2 / (n + 1.2 * (0.7 + 0.3 * part.length / usual)) }
  return parts.map((part, i) => {
    if (!wanted.some(x => said(part, x.idea))) return {part, score: 0}
    const near = [parts[i - 1], parts[i + 1]].filter(p => p && Math.abs(p.at - part.at) === 1)
    return {part, score: wanted.reduce((n, {idea, worth}) => n + worth * Math.max(strength(part, idea), ...near.map(p => 0.3 * strength(p, idea))), 0)}
  }).filter(x => x.score).sort((a, b) => b.score - a.score).slice(0, limit).map(({part}) => {
    // Show the line in that half-minute that shares the most with the query.
    const share = line => wanted.reduce((n, {idea, worth}) => n + (idea.some(w => line.words.has(w)) ? worth : 0), 0)
    const {cue} = part.lines.reduce((a, b) => share(b) > share(a) ? b : a)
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
