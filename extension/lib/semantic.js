import {BIN_MS} from './bins.js'

// One passage per half-minute bin, in bin order.
export function passages(cues, bins) {
  const text = new Map(bins.map(bin => [bin.index, []]))
  for (const cue of cues) text.get(Math.floor(cue.startMs / BIN_MS)).push(cue.text)
  return bins.map(bin => 'query: ' + text.get(bin.index).join(' '))
}
