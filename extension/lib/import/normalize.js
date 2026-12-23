import {LIMITS, cueProblems} from '../schema.js'
import {formatClockMs, MAX_MS} from '../time.js'

export class ImportError extends Error {
  constructor(message, line) {
    super(line ? 'Line ' + line + ': ' + message : message)
    this.name = 'ImportError'
    this.line = line
  }
}

export const toLines = raw => raw.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)

// rows: {startMs, endMs?, text, sourceId?, line}. Returns {cues, warnings}.
export function normalize(rows, warnings = []) {
  rows = rows.filter(row => row.text)
  if (!rows.length) throw new ImportError('No timed text found.')
  const late = rows.find(row => row.startMs >= MAX_MS)
  if (late) throw new ImportError('Times must be below six hours.', late.line)

  const backwards = rows.filter((row, i) => i && row.startMs < rows[i - 1].startMs)
  if (backwards.length > Math.max(1, rows.length * 0.01))
    throw new ImportError('Times run backwards here and in ' + (backwards.length - 1) + ' other places. Check the file.', backwards[0].line)
  if (backwards.length) {
    rows = rows.toSorted((a, b) => a.startMs - b.startMs)
    warnings.push(backwards.length + ' out-of-order ' + (backwards.length === 1 ? 'cue was' : 'cues were') + ' moved into time order.')
  }

  let badEnds = 0, repeats = 0, overlaps = 0, reach = 0
  const kept = []
  for (const row of rows) {
    let {endMs} = row
    if (endMs !== undefined && (endMs <= row.startMs || endMs > MAX_MS)) { endMs = undefined; badEnds++ }
    const last = kept.at(-1)
    const overlapping = last?.endMs !== undefined && row.startMs < last.endMs
    if (overlapping && last.text === row.text) {
      last.endMs = Math.max(last.endMs, endMs ?? 0)
      repeats++
      continue
    }
    if (overlapping) overlaps++
    if (row.text.length > LIMITS.cueChars) throw new ImportError('One cue has more than ' + LIMITS.cueChars + ' characters.', row.line)
    const cue = {id: kept.length, startMs: row.startMs, text: row.text}
    if (endMs !== undefined) cue.endMs = endMs
    if (row.sourceId) cue.sourceId = row.sourceId
    kept.push(cue)
  }
  if (badEnds) warnings.push(badEnds + ' unusable end ' + (badEnds === 1 ? 'time was' : 'times were') + ' ignored.')
  if (repeats) warnings.push(repeats + ' repeated overlapping ' + (repeats === 1 ? 'cue was' : 'cues were') + ' removed.')
  if (overlaps) warnings.push(overlaps + ' overlapping ' + (overlaps === 1 ? 'cue was' : 'cues were') + ' kept.')
  if (kept[0].startMs > 10000) warnings.push('The transcript starts at ' + formatClockMs(kept[0].startMs) + '. The opening is missing.')
  let gaps = 0, firstGap
  for (const cue of kept) {
    if (reach && cue.startMs - reach >= 120000) { gaps++; firstGap ??= [reach, cue.startMs] }
    reach = Math.max(reach, cue.endMs ?? cue.startMs)
  }
  if (gaps) warnings.push('No text between ' + firstGap.map(formatClockMs).join(' and ') + (gaps > 1 ? ', plus ' + (gaps - 1) + ' more gaps.' : '.'))

  const [problem] = cueProblems(kept)
  if (problem === 'Fewer than two cues' || problem === 'Only one distinct time') throw new ImportError('Supply at least two different timestamps.')
  if (problem) throw new ImportError(problem + '.')
  return {cues: kept, warnings}
}
