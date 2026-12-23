// node experiments/compare.mjs encode <dev|held-out> <cache.json> [runtime] [model cache]
// node experiments/compare.mjs report <dev cache> <held-out cache>
import {readFileSync, writeFileSync} from 'node:fs'
import {createEncoder, dot, meanVector} from './encoder.js'
import {proseEpisodes} from '../eval/prose.mjs'
import {match, summarize} from '../eval/match.mjs'
import {DEFAULTS} from '../extension/lib/engine.js'
import {BIN_MS, makeBins} from '../extension/lib/bins.js'
import {boundaryScorer} from '../extension/lib/score.js'
import {selectCuts} from '../extension/lib/select.js'

const COUNT = 12
const [mode, ...args] = process.argv.slice(2)
const binText = e => makeBins(e.cues).map(b => e.cues.filter(c => Math.floor(c.startMs / BIN_MS) === b.index).map(c => c.text).join(' '))

if (mode === 'encode') {
  const [split, file, runtime, cacheDir] = args
  const encoder = await createEncoder({runtime, cacheDir})
  const episodes = await proseEpisodes(split, COUNT), started = performance.now()
  let spans = 0
  const vectors = []
  for (const e of episodes) { const texts = binText(e); spans += texts.length; vectors.push((await encoder.encode(texts)).map(v => [...v].map(x => +x.toFixed(5)))) }
  const ms = performance.now() - started
  writeFileSync(file, JSON.stringify({vectors, loadMs: encoder.loadMs, msPerSpan: ms / spans, rssMB: process.memoryUsage().rss / 1e6}))
  console.log(split, spans, 'spans', (ms / spans).toFixed(1), 'ms each, load', encoder.loadMs.toFixed(0), 'ms, RSS', (process.memoryUsage().rss / 1e6).toFixed(0), 'MB')
} else {
  const sets = {}
  for (const [split, file] of [['dev', args[0]], ['held-out', args[1]]]) {
    const {vectors} = JSON.parse(readFileSync(file, 'utf8'))
    sets[split] = (await proseEpisodes(split, COUNT)).map((e, i) => {
      const bins = makeBins(e.cues), at = new Map(bins.map((b, j) => [b.index, vectors[i][j]])), cache = {}
      const side = list => meanVector(list.map(b => at.get(b.index)), list.map(b => b.tokens.length))
      return {...e, bins, scorer: w => cache[w] ??= boundaryScorer(bins, {...DEFAULTS, compare: (a, b, lexical) => (w < 1 ? (1 - w) * lexical(a, b) : 0) + (w ? w * dot(side(a), side(b)) : 0)})}
    })
  }
  const run = (split, w, threshold) => {
    const kinds = Object.groupBy(sets[split].map(e => ({e, m: match(e.boundaries, selectCuts(e.cues, e.bins, e.scorer(w), {...DEFAULTS, threshold}).slice(1).map(c => c.startMs), 30000)})), x => x.e.kind)
    const f = k => summarize(kinds[k].map(x => x.m))
    return {long: f('5–15 min topics').f1, short: f('2–5 min topics').f1, false: f('one topic').predicted / kinds['one topic'].length}
  }
  const table = {}
  for (const w of [0, 0.25, 0.5, 0.75, 1]) {
    // Scores shrink as the semantic share grows, so each blend gets its own threshold.
    const tries = Array.from({length: 40}, (_, i) => 0.3 * 0.9 ** i).map(t => ({t, ...run('dev', w, t)})).filter(r => r.false <= 1.5)
    const best = tries.sort((a, b) => b.long + b.short - a.long - a.short)[0]
    const held = run('held-out', w, best.t), pct = x => Math.round(x * 100) + '%'
    table['semantic ' + w] = {threshold: +best.t.toFixed(3), 'dev false cuts/h': best.false.toFixed(1), 'dev F1 long/short': pct(best.long) + ' / ' + pct(best.short), 'held-out F1 long/short': pct(held.long) + ' / ' + pct(held.short), 'held-out false cuts/h': held.false.toFixed(1)}
  }
  console.table(table)
}
