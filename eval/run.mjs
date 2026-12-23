// node eval/run.mjs [--prose] [--json file]
import {writeFileSync} from 'node:fs'
import {episodes, build} from './fixtures.mjs'
import {checkSplits, match, summarize} from './match.mjs'
import {findCuts, ENGINE_VERSION} from '../extension/lib/engine.js'
import * as old from './engine-0.3.mjs'

const starts = (options, find = old.findCuts) => e => find(e.cues, options).slice(1).map(c => c.startMs)
const engines = {
  'every 5 min': e => Array.from({length: Math.ceil(e.durationMs / 300000) - 1}, (_, i) => (i + 1) * 300000),
  'prototype 0.1': starts(old.PROTOTYPE),
  '0.3 words': starts({}),
  [ENGINE_VERSION]: starts({}, findCuts),
}
const leaks = checkSplits(episodes)
if (leaks.length) throw Error(leaks.join('\n'))

const sets = Object.groupBy(episodes.map(e => ({...e, ...build(e)})), e => 'mock ' + e.split)
if (process.argv.includes('--prose')) {
  const {proseEpisodes} = await import('./prose.mjs')
  for (const split of ['dev', 'held-out']) for (const e of await proseEpisodes(split)) (sets[`prose ${split}, ${e.kind}`] ??= []).push(e)
}
const report = {engine: ENGINE_VERSION, sets: {}}
const pct = x => x === null ? '–' : Math.round(x * 100) + '%'
for (const [name, list] of Object.entries(sets)) {
  report.sets[name] = {episodes: list.length, engines: {}}
  const table = {}
  for (const [engine, run] of Object.entries(engines)) {
    const predictions = list.map(run)
    const at = ms => summarize(list.map((e, i) => match(e.boundaries, predictions[i], ms)))
    const single = list.flatMap((e, i) => e.boundaries.length ? [] : [[predictions[i].length, e.durationMs / 3600000]])
    const falsePerHour = single.length ? single.reduce((n, x) => n + x[0], 0) / single.reduce((n, x) => n + x[1], 0) : null
    const byLanguage = Object.fromEntries(Object.entries(Object.groupBy(list.map((e, i) => ({...e, p: predictions[i]})), e => e.language))
      .map(([l, es]) => [l, summarize(es.map(e => match(e.boundaries, e.p, 30000)))]))
    const r = report.sets[name].engines[engine] = {within15: at(15000), within30: at(30000), falseCutsPerSingleTopicHour: falsePerHour, byLanguage}
    table[engine] = {'F1 ±15s': pct(r.within15.f1), 'F1 ±30s': pct(r.within30.f1), precision: pct(r.within30.precision), recall: pct(r.within30.recall),
      'median error s': r.within30.medianErrorSec ?? '–', 'false cuts/h': falsePerHour?.toFixed(1) ?? '–'}
  }
  console.log('\n' + name + ` (${list.length} episodes)`)
  console.table(table)
}
const json = process.argv.indexOf('--json')
if (json > 0) writeFileSync(process.argv[json + 1], JSON.stringify(report, null, 2) + '\n')
