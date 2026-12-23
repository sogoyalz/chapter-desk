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
