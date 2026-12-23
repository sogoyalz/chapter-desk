import {similarity, topicWeights, vector} from './score.js'

// How far each side reaches, in half-minute bins. Several sizes are averaged
// because a story may last two minutes or twenty.
const REACH = [2, 4, 8]
const THIN = 3 // bins with fewer words than this say nothing about the topic

const cosine = (a, b) => {
  let dot = 0, aa = 0, bb = 0
  for (let k = 0; k < a.length; k++) { dot += a[k] * b[k]; aa += a[k] * a[k]; bb += b[k] * b[k] }
  return aa && bb ? dot / Math.sqrt(aa * bb) : 0
}

// Puts different measurements on one scale: 0 is ordinary for this transcript,
// 1 is one standard deviation above it.
function standard(list) {
  const mean = list.reduce((a, b) => a + b, 0) / list.length
  const spread = Math.sqrt(list.reduce((a, b) => a + (b - mean) ** 2, 0) / list.length)
  return list.map(x => spread > 1e-9 ? (x - mean) / spread : 0)
}

// Running totals of the vectors, so any span's sum costs one subtraction.
// Subtracting the average first removes what every passage has in common.
function spanSums(bins, vectors) {
  const size = vectors[0].length, mean = new Float64Array(size), total = [new Float64Array(size)]
  for (const v of vectors) for (let k = 0; k < size; k++) mean[k] += v[k] / vectors.length
  vectors.forEach((v, i) => {
    const next = total[i].slice()
    if (bins[i].tokens.length >= THIN) for (let k = 0; k < size; k++) next[k] += v[k] - mean[k]
    total.push(next)
  })
  return (from, to) => total[to].map((x, k) => x - total[from][k])
}

// Words that enter regular use at each bin, and words that leave it.
function comingsAndGoings(bins, weights) {
  const heard = new Map(), born = new Float64Array(bins.length + 1), gone = new Float64Array(bins.length + 1)
  bins.forEach((bin, i) => { for (const t of new Set(bin.tokens)) heard.has(t) ? heard.get(t).push(i) : heard.set(t, [i]) })
  for (const [term, at] of heard) at.forEach((i, n) => {
    const before = i - (at[n - 1] ?? -Infinity), after = (at[n + 1] ?? Infinity) - i
    if (before > 20 && after <= 6) born[i] += weights.get(term)
    if (after > 20 && before <= 6) gone[i + 1] += weights.get(term)
  })
  return {born, gone}
}

// One score per place where a chapter could start: {i, startMs, score}.
// vectors, one per bin, add the comparison by meaning.
export function topicScores(bins, vectors) {
  if (vectors && vectors.length !== bins.length) throw Error('The model returned the wrong number of results.')
  // Never compare across a hole in the transcript.
  const first = [], last = []
  bins.forEach((bin, i) => { first[i] = i && bin.index - bins[i - 1].index === 1 ? first[i - 1] : i })
  for (let i = bins.length - 1; i >= 0; i--) last[i] = first[i + 1] === first[i] ? last[i + 1] : i + 1
  const places = bins.map((_, i) => i).filter(i => i - first[i] >= 2 && last[i] - i >= 2)
  if (!places.length) return []

  const weights = topicWeights(bins), {born, gone} = comingsAndGoings(bins, weights)
  const words = (from, to) => vector(bins.slice(from, to).flatMap(b => b.tokens), weights)
  const sums = vectors && spanSums(bins, vectors)
  const measures = [i => born[i] + (born[i + 1] || 0) / 2, i => gone[i] + (gone[i - 1] || 0) / 2]
  for (const reach of REACH) {
    const sides = i => [[Math.max(first[i], i - reach), i], [i, Math.min(last[i], i + reach)]]
    measures.push(i => { const [a, b] = sides(i); return -similarity(words(...a), words(...b)) })
    if (sums) measures.push(i => { const [a, b] = sides(i); return -cosine(sums(...a), sums(...b)) })
  }
  const columns = measures.map(measure => standard(places.map(measure)))
  return places.map((i, n) => ({i, startMs: bins[i].startMs, score: columns.reduce((sum, c) => sum + c[n], 0) / columns.length}))
}

// The set of places with the highest total above the bar, all at least gapMs apart.
function best(places, bar, gapMs) {
  const total = [0], take = [], prior = []
  places.forEach((place, n) => {
    let j = n - 1
    while (j >= 0 && place.startMs - places[j].startMs < gapMs) j--
    prior.push(j + 1)
    const withIt = total[j + 1] + place.score - bar
    take.push(withIt > total[n])
    total.push(Math.max(total[n], withIt))
  })
  const out = []
  for (let n = places.length; n > 0;) if (take[n - 1]) { out.push(places[n - 1]); n = prior[n - 1] } else n--
  return out.reverse()
}

// Raises the bar until no more than `most` places are left. Nothing below
// `floor` is ever used, so an even transcript stays in one piece.
export function choosePlaces(places, {most, floor, gapMs}) {
  let low = floor, picked = best(places, low, gapMs)
  if (picked.length <= most) return picked
  let high = Math.max(...places.map(p => p.score)), over = picked
  picked = []
  for (let n = 0; n < 24; n++) {
    const bar = (low + high) / 2, next = best(places, bar, gapMs)
    if (next.length > most) { low = bar; over = next }
    else { high = bar; if (next.length >= picked.length) picked = next }
  }
  // Equal scores cross the bar together. Keep as many of them as fit.
  if (picked.length < most) picked = [...over].sort((a, b) => b.score - a.score).slice(0, most).sort((a, b) => a.i - b.i)
  return picked
}
