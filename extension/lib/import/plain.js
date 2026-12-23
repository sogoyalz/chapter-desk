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
  const rows = []
  let row = null
  function flush() {
    if (!row) return
    if (!row.words.length) throw new ImportError('This time has no text.', row.line)
    const text = row.words.join(' '), last = rows.at(-1)
    if (last && row.startMs < last.startMs)
      throw new ImportError('This time is earlier than the one before it. If it is spoken text, move it onto the previous line.', row.line)
    if (last?.startMs === row.startMs) last.text += ' ' + text
    else rows.push({startMs: row.startMs, text, line: row.line})
  }
  toLines(raw).forEach((source, i) => {
    const text = source.trim(), line = i + 1
    if (!text) return
    const match = STAMP.exec(text)
    if (!match) {
      if (!row || /^\d+:\d/.test(text)) throw new ImportError(HELP, line)
      if (!row.words.length && spokenMs(text) === row.startMs) return
      row.words.push(text)
      return
    }
    flush()
    let startMs
    try { startMs = parseClockMs(match[1] ?? match[2] ?? match[3]) }
    catch (error) { throw new ImportError(error.message, line) }
    row = {startMs, words: match[4] ? [match[4]] : [], line}
  })
  flush()
  return normalize(rows)
}
