import {parseClockMs} from '../time.js'
import {ImportError, normalize, toLines} from './normalize.js'

const HELP = 'Expected a time such as 0:00 followed by text.'
const STAMP = /^(?:\[((?:\d{1,2}:)?\d{1,3}:[0-5]\d)\]|\(((?:\d{1,2}:)?\d{1,3}:[0-5]\d)\)|((?:\d{1,2}:)?\d{1,3}:[0-5]\d)(?=\s|$))\s*(.*)$/u

// YouTube's transcript panel can copy a spoken form such as "1 minute, 5 seconds".
function spokenMs(line) {
  if (!/^\d+ (?:hour|minute|second)s?(?:, \d+ (?:minute|second)s?)*$/.test(line)) return null
  const unit = name => Number(new RegExp('(\\d+) ' + name).exec(line)?.[1] ?? 0)
  return (unit('hour') * 3600 + unit('minute') * 60 + unit('second')) * 1000
}

export function parsePlain(raw) {
  const lines = toLines(raw).map(line => line.trim())
  const stamps = lines.map(text => STAMP.exec(text))
  // Copied transcripts put each time on its own line. There, a line such as
  // "7:30 tonight we start" is speech, not a new cue.
  const inline = stamps.filter(m => m?.[4]).length, alone = stamps.filter(m => m && !m[4]).length
  const rows = [], warnings = [], spoken = [], heading = []
  let row = null
  function flush() {
    if (!row) return
    if (!row.words.length) throw new ImportError('This time has no text.', row.line)
    const text = row.words.join(' '), last = rows.at(-1)
    if (last?.startMs === row.startMs) last.text += ' ' + text
    else rows.push({startMs: row.startMs, text, line: row.line})
  }
  lines.forEach((text, i) => {
    const line = i + 1, match = stamps[i]
    if (!text) return
    if (!match) {
      if (/^\d+:\d/.test(text) && !row?.words.length) throw new ImportError(HELP, line)
      // Page headings such as "Transcript" often come along with a copy.
      if (!row) return heading.push(line)
      if (!row.words.length && spokenMs(text) === row.startMs) return
      row.words.push(text)
      return
    }
    let startMs
    try { startMs = parseClockMs(match[1] ?? match[2] ?? match[3]) }
    catch (error) { throw new ImportError(error.message, line) }
    if (match[4] && row && (alone > inline * 4 || startMs < row.startMs)) {
      if (startMs < row.startMs) spoken.push(line)
      row.words.push(text)
      return
    }
    if (row && startMs < row.startMs) throw new ImportError('This time is earlier than the one before it.', line)
    flush()
    row = {startMs, words: match[4] ? [match[4]] : [], line}
  })
  flush()
  if (heading.length > 5) throw new ImportError(HELP, heading[0])
  if (spoken.length > Math.max(rows.length > 20 ? 2 : 0, rows.length * 0.01))
    throw new ImportError('This time is earlier than the one before it. If it is spoken text, move it onto the previous line.', spoken[0])
  if (heading.length) warnings.push('Ignored ' + heading.length + (heading.length === 1 ? ' line' : ' lines') + ' before the first time.')
  if (spoken.length) warnings.push('Treated a time inside the speech as text, at line ' + spoken[0] + '.')
  return normalize(rows, warnings)
}
