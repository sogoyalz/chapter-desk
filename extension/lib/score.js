import {counts} from './tokenize.js'

// How much a word says about the topic. Words spread through the whole episode
// ("just", "like", "matlab") approach zero in any language. A word heard in one
// bin only cannot link two bins, so it is dropped as noise.
export function topicWeights(bins) {
  const spread = counts(bins.flatMap(bin => [...new Set(bin.tokens)]))
  return new Map([...spread].map(([term, n]) => [term, n < 2 ? 0 : Math.log((bins.length + 1) / n)]))
}

export function vector(tokens, weights) {
  const map = counts(tokens)
  if (weights) for (const [term, n] of map) map.set(term, (1 + Math.log(n)) * (weights.get(term) ?? 0))
  return map
}

export function similarity(a, b) {
  let dot = 0, aa = 0, bb = 0
  for (const [term, value] of a) { dot += value * (b.get(term) || 0); aa += value * value }
  for (const value of b.values()) bb += value * value
  return aa && bb ? dot / Math.sqrt(aa * bb) : 0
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
