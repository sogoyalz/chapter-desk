import {parseCaptionMs} from '../time.js'
import {ImportError, checkSkipped, toLines} from './normalize.js'
import {finish} from './srt.js'

const ENTITIES = {amp: '&', lt: '<', gt: '>', nbsp: ' ', lrm: '', rlm: ''}

// WebVTT treats everything from "<" to ">" as a tag. Entities are decoded
// afterwards, so an escaped "&lt;b&gt;" stays visible as text.
export const cueText = text => text.replace(/<[^>]*>/g, '')
  .replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, name) => ENTITIES[name]).replace(/\s+/g, ' ').trim()

export function parseVtt(raw) {
  const lines = toLines(raw), rows = [], warnings = []
  if (!/^WEBVTT(?:[ \t]|$)/.test(lines[0])) throw new ImportError('A WebVTT file starts with WEBVTT.', 1)
  // YouTube's automatic captions roll: each cue repeats the line before it.
  const rolling = /<\d{2}:\d{2}:\d{2}\.\d{3}>/.test(raw)
  const skipped = []
  let rolled = 0, i = 1, previous = null
  // Only a truly empty line ends a block. YouTube uses " " as a caption line.
  while (i < lines.length && lines[i]) i++
  while (i < lines.length) {
    while (i < lines.length && !lines[i].trim()) i++
    const first = i
    while (i < lines.length && lines[i]) i++
    const block = lines.slice(first, i)
    if (!block.length || /^(?:NOTE|STYLE|REGION)(?:\s|$)/.test(block[0])) continue
    const at = block[0].includes('-->') ? 0 : 1
    const match = /^\s*(\S+)\s*-->\s*(\S*)/.exec(block[at] ?? '')
    if (!match) throw new ImportError('Expected a time range such as 00:01.000 --> 00:04.000.', first + 1)
    let startMs, endMs
    try {
      if ((match[1] + match[2]).includes(',')) throw Error()
      startMs = parseCaptionMs(match[1])
      endMs = match[2] ? parseCaptionMs(match[2]) : 0
    } catch { skipped.push(first + at + 1); continue }
    let body = block.slice(at + 1).map(cueText).filter(Boolean)
    const shown = body
    if (rolling && previous && startMs <= previous.endMs + 50 && body[0] === previous.last) { body = body.slice(1); rolled++ }
    if (rolling && shown.length) previous = {endMs, last: shown.at(-1)}
    if (rolling && !body.length) continue
    rows.push({startMs, endMs, text: body.join(' '), line: first + at + 1, sourceId: at ? block[0].trim() : undefined})
  }
  checkSkipped(skipped, rows.length, warnings, 'Cannot read this WebVTT time. Expected 00:01.000 --> 00:04.000.')
  if (rolled) warnings.push(rolled + ' rolling caption repeats were removed.')
  return finish(rows, warnings)
}
