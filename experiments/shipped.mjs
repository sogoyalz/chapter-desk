// Scores the shipped settings, words against model, on the same episodes.
// node experiments/shipped.mjs <held-out cache from compare.mjs> <runtime> <model cache> [json file]
import {readFileSync, writeFileSync} from 'node:fs'
import {createEncoder} from './encoder.js'
import {proseEpisodes} from '../eval/prose.mjs'
import {build, episodes} from '../eval/fixtures.mjs'
import {match, summarize} from '../eval/match.mjs'
import {findCuts, SEMANTIC, SEMANTIC_VERSION, ENGINE_VERSION} from '../extension/lib/engine.js'
import {makeBins} from '../extension/lib/bins.js'
import {meaningCompare, passages} from '../extension/lib/semantic.js'

const [cache, runtime, cacheDir, out] = process.argv.slice(2)
const {vectors} = JSON.parse(readFileSync(cache, 'utf8'))
const list = (await proseEpisodes('held-out', 12)).map((e, i) => ({...e, set: 'books, ' + e.kind, vectors: vectors[i]}))
const {encode} = await createEncoder({runtime, cacheDir})
for (const spec of episodes) {
  const e = build(spec)
  // encode() adds the same "query: " prefix that passages() includes.
  list.push({...e, set: 'mock ' + spec.language, vectors: await encode(passages(e.cues, makeBins(e.cues)).map(t => t.slice(7)))})
}
const report = {}
for (const [set, es] of Object.entries(Object.groupBy(list, e => e.set))) {
  report[set] = {episodes: es.length}
  for (const [name, options] of [[ENGINE_VERSION, () => ({})], [SEMANTIC_VERSION, e => ({...SEMANTIC, compare: meaningCompare(makeBins(e.cues), e.vectors)})]]) {
    const cuts = es.map(e => findCuts(e.cues, options(e)).slice(1).map(c => c.startMs)), hours = es.reduce((n, e) => n + e.durationMs, 0) / 3.6e6
    const s = summarize(es.map((e, i) => match(e.boundaries, cuts[i], 30000)))
    report[set][name] = {...s, falseCutsPerHour: (s.predicted - s.matched) / hours}
  }
}
console.table(Object.fromEntries(Object.entries(report).map(([set, r]) => [set, Object.fromEntries([ENGINE_VERSION, SEMANTIC_VERSION].flatMap(n => [[n + ' F1', r[n].f1 === null ? '–' : Math.round(r[n].f1 * 100) + '%'], [n + ' false/h', r[n].falseCutsPerHour.toFixed(1)]]))])))
if (out) writeFileSync(out, JSON.stringify(report, null, 2) + '\n')
