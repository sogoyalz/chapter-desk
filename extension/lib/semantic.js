import {BIN_MS} from './bins.js'

// One passage per half-minute bin, in bin order.
export function passages(cues, bins) {
  const text = new Map(bins.map(bin => [bin.index, []]))
  for (const cue of cues) text.get(Math.floor(cue.startMs / BIN_MS)).push(cue.text)
  return bins.map(bin => 'query: ' + text.get(bin.index).join(' '))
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
