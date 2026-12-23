// Scores every engine on the real episodes in eval/private.
// node eval/real-run.mjs [--json file]
// Vectors come from: node experiments/embed-real.mjs
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {makeBins} from '../extension/lib/bins.js'
import {ENGINE_VERSION, findCuts, PER_HOUR, SEMANTIC_VERSION} from '../extension/lib/engine.js'
import * as old from './engine-0.3.mjs'
import {realEpisodes} from './real.mjs'
import {scoreSet, show} from './score-real.mjs'

const SIZE = 384
export function vectorsFor(id, count) {
  const file = new URL(`./private/vectors/${id}.f32`, import.meta.url)
  if (!existsSync(file)) return null
  const all = new Float32Array(new Uint8Array(readFileSync(file)).buffer)
  if (all.length !== count * SIZE) throw Error(`${id}: vectors do not fit this transcript. Encode it again.`)
  return Array.from({length: count}, (_, i) => all.subarray(i * SIZE, (i + 1) * SIZE))
}

if (import.meta.main) {
  const every = minutes => e => Array.from({length: Math.ceil(e.durationMs / 60000 / minutes) - 1}, (_, i) => (i + 1) * minutes * 60000)
  const starts = run => e => run(e).slice(1).map(c => c.startMs)
  const model = perHour => starts(e => findCuts(e.cues, {vectors: e.vectors, perHour}))
  const engines = {
    'every 6 min': every(6), 'every 3 min': every(3),
    '0.1': starts(e => old.findCuts(e.cues, old.PROTOTYPE)),
    '0.3 words': starts(e => old.findCuts(e.cues)),
    '0.3 model': starts(e => old.findCuts(e.cues, {...old.SEMANTIC, compare: old.meaningCompare(e.bins, e.vectors)})),
    [ENGINE_VERSION]: starts(e => findCuts(e.cues)),
    [SEMANTIC_VERSION + ' fewer']: model(PER_HOUR.fewer), [SEMANTIC_VERSION]: model(PER_HOUR.normal), [SEMANTIC_VERSION + ' more']: model(PER_HOUR.more),
  }
  // Each episode belongs to several groups, so remember its cuts.
  for (const [name, run] of Object.entries(engines)) { const seen = new Map(); engines[name] = e => seen.get(e.id) ?? seen.set(e.id, run(e)).get(e.id) }
  const all = realEpisodes(), unread = all.filter(e => !e.cues).map(e => ({id: e.id, error: e.error}))
  const list = all.filter(e => e.cues).map(e => { const bins = makeBins(e.cues); return {...e, bins, vectors: vectorsFor(e.id, bins.length)} })
  const missing = list.filter(e => !e.vectors).map(e => e.id)
  const used = list.filter(e => e.vectors), report = {unread, withoutVectors: missing, sets: {}}
  const group = (name, episodes, quiet) => {
    const rows = Object.fromEntries(Object.entries(engines).map(([k, run]) => [k, scoreSet(episodes, run)]))
    report.sets[name] = rows
    if (!quiet) { console.log(`\n${name} (${episodes.length} episodes)`); show(rows) }
  }
  for (const [name, es] of Object.entries(Object.groupBy(used, e => `${e.split}, ${e.kind}`))) group(name, es)
  for (const [name, es] of Object.entries(Object.groupBy(used, e => `show ${e.show}, ${e.split}`))) group(name, es, true)
  for (const [name, es] of Object.entries(Object.groupBy(used, e => `${e.split}, ${e.durationMs < 3.6e6 ? 'under 1 h' : e.durationMs < 7.2e6 ? '1–2 h' : 'over 2 h'}`))) group(name, es, true)
  // Human marks are kept apart from publisher chapters. Publishers are scored too: that is the most a chapter list can be expected to reach.
  const marked = used.filter(e => e.human).map(e => ({...e, published: e.boundaries, boundaries: e.human}))
  if (marked.length) { engines.publisher = e => e.published; group('marked by a person', marked) }
  const pct = x => Math.round(x * 100) + '%'
  console.table(Object.fromEntries(Object.entries(report.sets).map(([k, r]) => [k, {episodes: r[ENGINE_VERSION].episodes, hours: r[ENGINE_VERSION].hours.toFixed(1), ...Object.fromEntries(['every 6 min', '0.3 model', ENGINE_VERSION, SEMANTIC_VERSION].map(n => [n, pct(r[n].f1[30])]))}])))
  const json = process.argv.indexOf('--json')
  const round = (_, x) => typeof x === 'number' ? +x.toFixed(4) : x
  if (json > 0) writeFileSync(process.argv[json + 1], JSON.stringify(report, round, 1) + '\n')
}
