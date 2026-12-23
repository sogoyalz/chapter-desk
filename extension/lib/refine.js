import {counts, terms} from './tokenize.js'
import {similarity, vector} from './score.js'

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
