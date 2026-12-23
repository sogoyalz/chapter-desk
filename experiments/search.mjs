// Can meaning find what word search misses? Publisher chapter titles act as
// queries; a result counts when it lies inside that chapter.
// node experiments/search.mjs <dev|held-out> <runtime> <model cache>
import {createEncoder} from './encoder.js'
import {realEpisodes} from '../eval/real.mjs'
import {vectorsFor} from '../eval/real-run.mjs'
import {makeBins} from '../extension/lib/bins.js'
import {buildIndex, find} from '../extension/lib/search.js'
import {terms} from '../extension/lib/tokenize.js'
import {similarity, topicWeights, vector} from '../extension/lib/score.js'

const [split, runtime, cacheDir] = process.argv.slice(2)
const {encode} = await createEncoder({runtime, cacheDir})
const SKIP = /^(intro|outro|start|end|welcome|hello|sponsor|bye|closing|opening|next time|coming up|.*\bshow\b.*|let'?s (talk|do it).*)\b/i
const totals = {}, note = (group, name, rank) => {
  const t = (totals[group] ??= {})[name] ??= {n: 0, one: 0, five: 0, rr: 0}
  t.n++; if (rank === 1) t.one++; if (rank && rank <= 5) t.five++; if (rank) t.rr += 1 / rank
}
let ms = 0, queries = 0
for (const e of realEpisodes(split).filter(e => e.cues)) {
  const bins = makeBins(e.cues), vectors = vectorsFor(e.id, bins.length)
  if (!vectors) continue
  const wanted = e.chapters.map((c, i) => ({title: c.title, from: c.startMs, to: e.chapters[i + 1]?.startMs ?? e.durationMs}))
    .filter(c => c.to - c.from >= 60000 && c.to - c.from <= 900000 && terms(c.title).length >= 2 && !SKIP.test(c.title))
  if (!wanted.length) continue
  const size = vectors[0].length, mean = new Float32Array(size), index = buildIndex(e.cues), weights = topicWeights(bins)
  for (const v of vectors) for (let k = 0; k < size; k++) mean[k] += v[k] / vectors.length
  const started = performance.now(), asked = await encode(wanted.map(c => c.title))
  ms += performance.now() - started; queries += wanted.length
  wanted.forEach((c, q) => {
    // Bins are half a minute long, so allow the one that straddles the start.
    const inside = t => t >= c.from - 30000 && t < c.to
    const rank = list => list.findIndex(inside) + 1
    const byScore = f => bins.map((b, i) => [b.startMs, f(b, i)]).sort((a, b) => b[1] - a[1]).map(x => x[0])
    const phrase = find(index, c.title).map(h => h.startMs)
    const words = b => similarity(vector(terms(c.title), weights), vector(b.tokens, weights))
    const meaning = (b, i) => { let d = 0, n = 0; for (let k = 0; k < size; k++) { const x = vectors[i][k] - mean[k]; d += x * asked[q][k]; n += x * x } return d / Math.sqrt(n || 1) }
    const w = byScore(words), m = byScore(meaning), place = list => new Map(list.map((t, i) => [t, i]))
    const pw = place(w), pm = place(m), both = [...w].sort((a, b) => 1 / (10 + pw.get(b)) + 1 / (10 + pm.get(b)) - 1 / (10 + pw.get(a)) - 1 / (10 + pm.get(a)))
    const missed = !phrase.length
    for (const group of ['all', ...(missed ? ['0.3 search finds nothing'] : [])]) {
      note(group, 'chance', rank(bins.map((_, i) => bins[(i * 7919 + q * 31) % bins.length].startMs)))
      note(group, '0.3 search', rank(phrase)); note(group, 'ranked words', rank(w)); note(group, 'meaning', rank(m)); note(group, 'both', rank(both))
    }
  })
}
for (const [group, t] of Object.entries(totals)) { console.log(split, group, Object.values(t)[0].n, 'queries'); console.table(Object.fromEntries(Object.entries(t).map(([k, x]) => [k, {'first result': Math.round(100 * x.one / x.n) + '%', 'in first 5': Math.round(100 * x.five / x.n) + '%', MRR: (x.rr / x.n).toFixed(2)}]))) }
console.log((ms / queries).toFixed(0), 'ms to encode a query')
