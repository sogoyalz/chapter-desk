import {makeBins} from './bins.js'
import {topicWeights} from './score.js'
import {choosePlaces, topicScores} from './topics.js'
import {labelSections, phrasesFor} from './labels.js'

export const ENGINE_VERSION = 'words-3'
export const SEMANTIC_VERSION = 'e5-small-3'
export const MAX_CHAPTERS = 100
// Topics change at every scale, so the reader chooses how finely to divide.
export const PER_HOUR = {fewer: 5, normal: 10, more: 18}
export const DEFAULTS = {perHour: PER_HOUR.normal, gapMs: 90000, floor: 0.5, reviewBelow: 1}

// vectors: one per half-minute bin, from the language model. Optional.
export function findCuts(cues, options = {}) {
  const {perHour, gapMs, floor, vectors} = {...DEFAULTS, ...options}
  const from = cues[0].startMs, to = cues.at(-1).startMs
  const places = topicScores(makeBins(cues), vectors).filter(p => p.startMs - from >= gapMs && to - p.startMs >= gapMs - 30000)
  // Short videos usually have shorter chapters, so allow two cuts in any of them.
  const most = Math.min(MAX_CHAPTERS - 1, Math.max(2, Math.round((to - from) / 3600000 * perHour)))
  return [{startMs: from, score: null}, ...choosePlaces(places, {most, floor, gapMs}).map(({startMs, score}) => ({startMs, score}))]
}

export function analyze(cues, options = {}, onProgress = () => {}) {
  onProgress({phase: 'Finding topic changes', done: 0, total: 2})
  const cuts = findCuts(cues, options), {reviewBelow} = {...DEFAULTS, ...options}
  onProgress({phase: 'Naming chapters', done: 1, total: 2})
  const sections = cuts.map((cut, i) => ({
    cues: cues.filter(c => c.startMs >= cut.startMs && c.startMs < (cuts[i + 1]?.startMs ?? Infinity)),
  }))
  const phrases = phrasesFor(sections, topicWeights(makeBins(cues))), labels = labelSections(sections, phrases)
  return cuts.map((cut, i) => ({
    startMs: cut.startMs, ...labels[i], options: phrases[i].slice(0, 6).map(p => p.text), source: 'generated',
    needsReview: cut.score !== null && cut.score < reviewBelow,
  }))
}
