import {terms} from './tokenize.js'

export const BIN_MS = 30000

export function makeBins(cues) {
  const bins = []
  for (const cue of cues) {
    const index = Math.floor(cue.startMs / BIN_MS)
    if (bins.at(-1)?.index !== index) bins.push({index, startMs: cue.startMs, tokens: []})
    for (const token of terms(cue.text)) bins.at(-1).tokens.push(token)
  }
  return bins
}
