import {makeBins} from './bins.js'
import {boundaryScorer, topicWeights} from './score.js'
import {selectCuts} from './select.js'
import {refineStarts} from './refine.js'
import {labelSections} from './labels.js'

export const ENGINE_VERSION = 'lexical-2'
// context: half-minute bins compared on each side of a possible cut.
export const DEFAULTS = {gapMs: 90000, context: 8, weighted: true, threshold: 0.15, peakMs: 60000, walls: true, refine: true, reviewBelow: 0.22}
// Extra settings for comparing by meaning. Model scores run much smaller.
export const SEMANTIC_VERSION = 'e5-small-1'
export const SEMANTIC = {threshold: 0.02, reviewBelow: 0.03}
// Reproduces the 0.1 prototype's cuts. Used only by tests and the benchmark.
export const PROTOTYPE = {context: 2, weighted: false, threshold: 0.22, peakMs: 0, walls: false, refine: false}

export function findCuts(cues, options = {}) {
  const o = {...DEFAULTS, ...options}
  const bins = makeBins(cues)
  const cuts = selectCuts(cues, bins, boundaryScorer(bins, o), o)
  return o.refine && cuts.length > 1 ? refineStarts(cues, cuts, {...o, weights: topicWeights(bins)}) : cuts
}

export function analyze(cues, options = {}, onProgress = () => {}) {
  onProgress({phase: 'Finding topic changes', done: 0, total: 2})
  const cuts = findCuts(cues, options), {reviewBelow} = {...DEFAULTS, ...options}
  onProgress({phase: 'Naming chapters', done: 1, total: 2})
  const sections = cuts.map((cut, i) => ({
    cues: cues.filter(c => c.startMs >= cut.startMs && c.startMs < (cuts[i + 1]?.startMs ?? Infinity)),
  }))
  const labels = labelSections(sections, topicWeights(makeBins(cues)))
  return cuts.map((cut, i) => ({
    startMs: cut.startMs, ...labels[i], source: 'generated',
    needsReview: cut.score !== null && cut.score < reviewBelow,
  }))
}
