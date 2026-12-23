// The cut finder shipped in 0.3, kept so that later versions can be compared with
// it. PROTOTYPE makes it behave like 0.1. The extension does not use this file.
import {makeBins} from '../extension/lib/bins.js'
import {counts, terms} from '../extension/lib/tokenize.js'
import {similarity, topicWeights, vector} from '../extension/lib/score.js'

export const DEFAULTS = {gapMs: 90000, context: 8, weighted: true, threshold: 0.15, peakMs: 60000, walls: true, refine: true}
export const SEMANTIC = {threshold: 0.02}
export const PROTOTYPE = {context: 2, weighted: false, threshold: 0.22, peakMs: 0, walls: false, refine: false}

export function findCuts(cues, options = {}) {
  const o = {...DEFAULTS, ...options}
  const bins = makeBins(cues)
  const cuts = selectCuts(cues, bins, boundaryScorer(bins, o), o)
  return o.refine && cuts.length > 1 ? refineStarts(cues, cuts, {...o, weights: topicWeights(bins)}) : cuts
}

const usable = bin => bin && bin.tokens.length >= 3

// Bins on one side of a boundary, nearest first, stopping at a gap or a wall.
function side(bins, i, step, context, inside) {
  const list = []
  for (let j = i; list.length < context && usable(bins[j]) && inside(bins[j]); j += step) {
    if (list.length && Math.abs(bins[j].index - bins[j - step].index) !== 1) break
    list.push(bins[j])
  }
  return list
}

// Continuity inside each side, minus similarity across the boundary.
// Returns a function that scores bin i, looking no further than the given walls.
export function boundaryScorer(bins, {context, weighted, compare}) {
  const weights = weighted ? topicWeights(bins) : null
  const lexical = (a, b) => similarity(vector(a.flatMap(x => x.tokens), weights), vector(b.flatMap(x => x.tokens), weights))
  const like = compare ? (a, b) => compare(a, b, lexical) : lexical
  const halves = list => like(list.filter((_, j) => j % 2 === 0), list.filter((_, j) => j % 2))
  return (i, fromMs = 0, toMs = Infinity) => {
    if (!bins[i - 1] || !bins[i] || bins[i].index - bins[i - 1].index !== 1) return null
    const inside = bin => bin.startMs >= fromMs && bin.startMs < toMs
    const left = side(bins, i - 1, -1, context, inside), right = side(bins, i, 1, context, inside)
    if (left.length < 2 || right.length < 2) return null
    return (halves(left) + halves(right)) / 2 - like(left, right)
  }
}

export const MAX_CHAPTERS = 40

// Takes the strongest cut, then repeats. scorer(i, fromMs, toMs) scores bin i.
export function selectCuts(cues, bins, scorer, {gapMs, threshold, peakMs = 0, walls = false}) {
  const cuts = [{startMs: cues[0].startMs, score: null}], lastStart = cues.at(-1).startMs
  const all = bins.map((bin, i) => ({i, startMs: bin.startMs, score: scorer(i)})).filter(x => x.score !== null)
  let open = all.filter((x, n) => x.score >= threshold && isPeak(all, n, peakMs) && lastStart - x.startMs >= gapMs - 30000)
  const far = x => cuts.every(cut => Math.abs(cut.startMs - x.startMs) >= gapMs)
  open = open.filter(far)
  while (open.length && cuts.length < MAX_CHAPTERS) {
    const best = open.reduce((a, b) => b.score > a.score ? b : a)
    cuts.push({startMs: best.startMs, score: best.score})
    open = open.filter(far)
    if (!walls) continue
    // A window reaching past an accepted cut mixes two topics, so score again
    // using only the text between the neighbouring cuts.
    open = open.map(x => {
      const from = Math.max(0, ...cuts.filter(c => c.startMs < x.startMs).map(c => c.startMs))
      const to = Math.min(Infinity, ...cuts.filter(c => c.startMs > x.startMs).map(c => c.startMs))
      return from !== best.startMs && to !== best.startMs ? x : {...x, score: scorer(x.i, from, to)}
    }).filter(x => x.score !== null && x.score >= threshold)
  }
  return cuts.sort((a, b) => a.startMs - b.startMs)
}

// A wide window also raises the slopes beside a real change. Keep the tops only.
function isPeak(all, n, peakMs) {
  for (const step of [-1, 1])
    for (let j = n + step; all[j] && Math.abs(all[j].startMs - all[n].startMs) <= peakMs; j += step)
      if (all[j].score > all[n].score) return false
  return true
}

const CUE_PHRASE = /\b(?:moving on|next (?:topic|up|question)|let'?s talk about|speaking of|agl[ae] topic|ab baat kart?e)\b|अगला (?:टॉपिक|विषय)|अब बात करते/iu
export const REFINE = {radiusMs: 25000, contextMs: 45000}

// Moves each accepted cut to the nearby cue where the vocabulary really turns.
export function refineStarts(cues, cuts, {gapMs, weights, radiusMs = REFINE.radiusMs, contextMs = REFINE.contextMs}) {
  const tokens = cues.map(cue => terms(cue.text))
  const span = (from, to) => cues.flatMap((cue, i) => cue.startMs >= from && cue.startMs < to ? tokens[i] : [])
  const out = [cuts[0]]
  cuts.slice(1).forEach((cut, n) => {
    const next = cuts[n + 2]?.startMs ?? Infinity
    let best = null
    cues.forEach((cue, i) => {
      if (!i || Math.abs(cue.startMs - cut.startMs) > radiusMs) return
      if (cue.startMs - out.at(-1).startMs < gapMs || next - cue.startMs < gapMs) return
      const before = span(cue.startMs - contextMs, cue.startMs), after = span(cue.startMs, cue.startMs + contextMs)
      if (before.length < 10 || after.length < 10) return
      const pause = cues[i - 1].endMs !== undefined && cue.startMs - cues[i - 1].endMs > 1500
      const score = -similarity(vector(before, weights), vector(after, weights)) + separation(before, after, weights)
        + (pause ? 0.03 : 0) + (CUE_PHRASE.test(cue.text) ? 0.05 : 0)
      if (!best || score > best.score + 1e-9) best = {startMs: cue.startMs, score}
    })
    out.push(best ? {...cut, startMs: best.startMs} : cut)
  })
  return out
}

// Share of topic weight that sits wholly on one side of the boundary.
function separation(before, after, weights) {
  const a = counts(before), b = counts(after)
  let pure = 0, all = 0
  for (const term of new Set([...a.keys(), ...b.keys()])) {
    const w = weights.get(term) ?? 0, x = a.get(term) || 0, y = b.get(term) || 0
    pure += w * Math.abs(x - y); all += w * (x + y)
  }
  return all ? pure / all : 0
}

function mean(list, at) {
  const out = new Float32Array(at.get(list[0].index).length)
  for (const bin of list) {
    const v = at.get(bin.index)
    for (let k = 0; k < out.length; k++) out[k] += v[k] * bin.tokens.length
  }
  let norm = 0
  for (const x of out) norm += x * x
  norm = Math.sqrt(norm) || 1
  return out.map(x => x / norm)
}

// Compares two groups of bins by meaning. Takes one vector per bin.
export function meaningCompare(bins, vectors) {
  if (vectors.length !== bins.length) throw Error('The model returned the wrong number of results.')
  const at = new Map(bins.map((bin, i) => [bin.index, vectors[i]]))
  return (a, b) => {
    const x = mean(a, at), y = mean(b, at)
    let dot = 0
    for (let k = 0; k < x.length; k++) dot += x[k] * y[k]
    return dot
  }
}
