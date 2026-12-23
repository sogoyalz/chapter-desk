import {MAX_MS} from './time.js'
import {isVideoId} from './video.js'

export const LIMITS = {chars: 3000000, fileBytes: 6000000, cues: 40000, cueChars: 5000, title: 120}
const isMs = x => Number.isSafeInteger(x) && x >= 0 && x <= MAX_MS

// Returns a list of problems. An empty list means the cues are usable.
export function cueProblems(cues) {
  if (!Array.isArray(cues) || cues.length < 2) return ['Fewer than two cues']
  if (cues.length > LIMITS.cues) return ['Too many cues']
  let previous = 0, chars = 0
  const ids = new Set()
  for (const [i, cue] of cues.entries()) {
    const at = 'Cue ' + (i + 1) + ': '
    if (!cue || typeof cue !== 'object') return [at + 'not an object']
    if (!Number.isSafeInteger(cue.id) || ids.has(cue.id)) return [at + 'missing or repeated id']
    ids.add(cue.id)
    if (!isMs(cue.startMs)) return [at + 'invalid start']
    if (cue.endMs !== undefined && (!isMs(cue.endMs) || cue.endMs <= cue.startMs)) return [at + 'invalid end']
    if (cue.startMs < previous) return [at + 'out of order']
    if (typeof cue.text !== 'string' || !cue.text.trim()) return [at + 'no text']
    if (cue.text.length > LIMITS.cueChars) return [at + 'too long']
    if ((chars += cue.text.length) > LIMITS.chars) return ['Transcript too large']
    previous = cue.startMs
  }
  return cues.at(-1).startMs === cues[0].startMs ? ['Only one distinct time'] : []
}

export function validateEpisode(episode) {
  if (!episode || typeof episode !== 'object') return ['Not an object']
  const problems = []
  if (!isVideoId(episode.videoId)) problems.push('Invalid video ID')
  for (const key of ['sourceVersion', 'language', 'rightsRef'])
    if (typeof episode[key] !== 'string' || !episode[key]) problems.push('Missing ' + key)
  if (typeof episode.chaptersKnown !== 'boolean') problems.push('Missing chaptersKnown')
  if (episode.durationMs !== undefined && (!isMs(episode.durationMs) || !episode.durationMs)) problems.push('Invalid duration')
  if (episode.originals !== undefined && !Array.isArray(episode.originals)) problems.push('Invalid originals')
  if (!Array.isArray(episode.cues)) problems.push('Invalid cues')
  else if (episode.cues.length) {
    problems.push(...cueProblems(episode.cues))
    if (!problems.length && episode.durationMs && episode.cues.at(-1).startMs >= episode.durationMs) problems.push('Cues run past the duration')
  }
  return problems
}
