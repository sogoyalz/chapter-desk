// Shared scoring for real episodes: one row of numbers per (engine, group).
import {match, summarize} from './match.mjs'
export function scoreSet(episodes, cutsOf) {
  const rows = episodes.map(e => ({e, cuts: cutsOf(e)}))
  const at = s => summarize(rows.map(({e, cuts}) => match(e.boundaries, cuts, s * 1000)))
  const s = Object.fromEntries([10, 15, 30, 60].map(t => [t, at(t)])), hours = episodes.reduce((n, e) => n + e.durationMs, 0) / 3.6e6
  // Pk-style agreement: do two points half a mean chapter apart fall in the same chapter?
  const disagree = rows.map(({e, cuts}) => {
    const k = Math.max(30000, Math.round(e.durationMs / (e.boundaries.length + 1) / 2)), same = (list, t) => !list.some(b => b > t && b <= t + k)
    let bad = 0, n = 0
    for (let t = 0; t + k < e.durationMs; t += 5000, n++) if (same(e.boundaries, t) !== same(cuts, t)) bad++
    return n ? bad / n : 0
  })
  // Macro F1 stops the longest show from deciding everything.
  const macro = rows.map(({e, cuts}) => summarize([match(e.boundaries, cuts, 30000)]).f1 ?? 0)
  const mean = a => a.reduce((n, x) => n + x, 0) / a.length
  return {episodes: episodes.length, hours, f1: Object.fromEntries(Object.entries(s).map(([t, x]) => [t, x.f1])), macroF1at30: mean(macro), precision30: s[30].precision, recall30: s[30].recall,
    medianErrorSec: s[60].medianErrorSec, p90ErrorSec: s[60].p90ErrorSec, falsePerHour: (s[60].predicted - s[60].matched) / hours, missedPerHour: (s[60].reference - s[60].matched) / hours,
    perHour: s[30].predicted / hours, referencePerHour: s[30].reference / hours, pk: mean(disagree)}
}
export function show(table) {
  const p = x => x === null ? '–' : Math.round(x * 100) + '%'
  console.table(Object.fromEntries(Object.entries(table).map(([k, r]) => [k, {'±10': p(r.f1[10]), '±15': p(r.f1[15]), '±30': p(r.f1[30]), '±60': p(r.f1[60]), macro30: p(r.macroF1at30), P30: p(r.precision30), R30: p(r.recall30), 'med err': r.medianErrorSec, 'false/h': r.falsePerHour.toFixed(1), 'cuts/h': r.perHour.toFixed(1), 'ref/h': r.referencePerHour.toFixed(1), Pk: r.pk.toFixed(2)}])))
}
