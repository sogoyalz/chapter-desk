// How well search finds the right part.
// node eval/search.mjs <dev|held-out|reported case>
// Titles: publishers' chapter titles as queries. Questions: eval/questions.json.
// Download each lecture's transcript to eval/private/questions/<name>.vtt first.
import {readFileSync} from 'node:fs'
import {importTranscript} from '../extension/lib/import/index.js'
import {buildIndex, closest, find} from '../extension/lib/search.js'
import {parseClockMs} from '../extension/lib/time.js'
import {terms} from '../extension/lib/tokenize.js'
import {realEpisodes} from './real.mjs'

const SKIP = /^(intro|outro|start|end|welcome|hello|sponsor|bye|closing|opening|next time|coming up|.*\bshow\b.*|let'?s (talk|do it).*)\b/i

export function titleQueries(split) {
  return realEpisodes(split).filter(e => e.cues).map(e => ({id: e.id, cues: e.cues, queries: e.chapters
    .map((c, i) => ({text: c.title, from: c.startMs, to: e.chapters[i + 1]?.startMs ?? e.durationMs}))
    .filter(c => c.to - c.from >= 60000 && c.to - c.from <= 900000 && terms(c.text).length >= 2 && !SKIP.test(c.text))
    .map(c => ({...c, from: c.from - 30000}))}))
}
export function questionQueries(split) {
  const {lectures} = JSON.parse(readFileSync(new URL('questions.json', import.meta.url), 'utf8'))
  return Object.entries(lectures).filter(([, l]) => l.split === split).map(([id, l]) => ({id,
    cues: importTranscript(readFileSync(new URL(`private/questions/${id}.vtt`, import.meta.url), 'utf8')).cues,
    queries: l.questions.map(([text, from, to]) => ({text, from: parseClockMs(from), to: parseClockMs(to)}))}))
}
// What the page shows: exact matches in order of time, or else the nearest parts.
export const shown = (index, text) => { const exact = find(index, text); return exact.length ? exact : closest(index, text) }
export function score(sets, search = shown) {
  const rows = sets.flatMap(({cues, queries}) => { const index = buildIndex(cues)
    return queries.map(q => ({...q, rank: search(index, q.text).slice(0, 8).findIndex(h => h.startMs >= q.from && h.startMs < q.to) + 1})) })
  const share = f => Math.round(100 * rows.filter(f).length / rows.length) + '%'
  return {rows, queries: rows.length, first: share(r => r.rank === 1), 'first five': share(r => r.rank && r.rank <= 5), MRR: +(rows.reduce((n, r) => n + (r.rank ? 1 / r.rank : 0), 0) / rows.length).toFixed(3)}
}

if (import.meta.main) {
  const split = process.argv[2] ?? 'dev'
  for (const [name, sets] of [['titles', split === 'reported case' ? [] : titleQueries(split)], ['questions', questionQueries(split)]]) {
    if (!sets.length) continue
    const {rows, ...total} = score(sets)
    console.log(split, name, total)
    if (name === 'questions') for (const r of rows) console.log(' ', r.rank || '-', r.text)
  }
}
