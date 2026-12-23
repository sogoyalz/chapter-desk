import {parseClockMs} from '../time.js'
import {ImportError, normalize, toLines} from './normalize.js'

const TIMING = /^\s*(\S+)\s*-->\s*(\S*)/
const clean = text => text.replace(/<\/?(?:[biu]|font)(?:\s[^>]*)?>/gi, '').replace(/\{\\[^}]*\}/g, '').replace(/\s+/g, ' ').trim()

export function parseSrt(raw) {
  const lines = toLines(raw), rows = [], warnings = []
  let row = null, dots = 0
  const flush = () => { if (row) rows.push({...row, text: clean(row.words.join(' '))}) }
  lines.forEach((source, i) => {
    const match = source.includes('-->') && TIMING.exec(source)
    if (match) {
      let startMs, endMs
      try {
        if (match[1].includes('.')) dots++
        startMs = parseClockMs(match[1])
        endMs = match[2] ? parseClockMs(match[2]) : 0
      } catch { throw new ImportError('Cannot read this SRT time. Expected 00:00:01,000 --> 00:00:04,000.', i + 1) }
      flush()
      const number = /^\s*(\d+)\s*$/.exec(lines[i - 1] ?? '')?.[1]
      row = {startMs, endMs, words: [], line: i + 1, sourceId: number}
    } else if (row) {
      const isNumber = /^\s*\d+\s*$/.test(source) && lines[i + 1]?.includes('-->')
      if (!isNumber && source.trim()) row.words.push(source.trim())
    }
  })
  flush()
  if (dots) warnings.push('Times use dots instead of the usual SRT commas.')
  return finish(rows, warnings)
}

export function finish(rows, warnings) {
  const empty = rows.filter(row => !row.text).length
  if (empty) warnings.push(empty + ' empty ' + (empty === 1 ? 'cue was' : 'cues were') + ' skipped.')
  return normalize(rows, warnings)
}
