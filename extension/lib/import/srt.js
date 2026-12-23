import {parseCaptionMs} from '../time.js'
import {checkSkipped, normalize, toLines} from './normalize.js'

const TIMING = /^\s*(\S+)\s*-->\s*(\S*)/
const clean = text => text.replace(/<\/?(?:[biu]|font)(?:\s[^>]*)?>/gi, '').replace(/\{\\[^}]*\}/g, '').replace(/\s+/g, ' ').trim()

export function parseSrt(raw) {
  const lines = toLines(raw), rows = [], warnings = []
  const skipped = []
  let row = null, dots = 0
  const flush = () => { if (row) rows.push({...row, text: clean(row.words.join(' '))}) }
  lines.forEach((source, i) => {
    const match = source.includes('-->') && TIMING.exec(source)
    if (match) {
      flush()
      row = null
      let startMs, endMs
      try {
        if (match[1].includes('.')) dots++
        startMs = parseCaptionMs(match[1])
        endMs = match[2] ? parseCaptionMs(match[2]) : 0
      } catch { skipped.push(i + 1); return }
      const number = /^\s*(\d+)\s*$/.exec(lines[i - 1] ?? '')?.[1]
      row = {startMs, endMs, words: [], line: i + 1, sourceId: number}
    } else if (row) {
      const isNumber = /^\s*\d+\s*$/.test(source) && lines[i + 1]?.includes('-->')
      if (!isNumber && source.trim()) row.words.push(source.trim())
    }
  })
  flush()
  checkSkipped(skipped, rows.length, warnings, 'Cannot read this SRT time. Expected 00:00:01,000 --> 00:00:04,000.')
  if (dots) warnings.push('Times use dots instead of the usual SRT commas.')
  return finish(rows, warnings)
}

export function finish(rows, warnings) {
  const empty = rows.filter(row => !row.text).length
  if (empty) warnings.push(empty + ' empty ' + (empty === 1 ? 'cue was' : 'cues were') + ' skipped.')
  return normalize(rows, warnings)
}
