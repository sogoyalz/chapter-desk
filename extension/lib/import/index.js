import {LIMITS} from '../schema.js'
import {ImportError} from './normalize.js'
import {parsePlain} from './plain.js'
import {parseSrt} from './srt.js'
import {parseVtt} from './vtt.js'

export {ImportError}
const PARSERS = {plain: parsePlain, srt: parseSrt, vtt: parseVtt}
export const FORMAT_NAMES = {plain: 'timed text', srt: 'SRT', vtt: 'WebVTT'}

export function detectFormat(raw) {
  const text = raw.slice(0, 5000).replace(/^\uFEFF/, '').trimStart()
  if (/^WEBVTT(?:\s|$)/.test(text)) return 'vtt'
  if (/^\[Script Info\]/i.test(text)) return 'ASS/SSA'
  if (/^<\?xml|^<(?:tt|transcript|timedtext)[\s>]/i.test(text)) return 'XML'
  if (/^[{[]\s*["{[]/.test(text)) return 'JSON'
  if (/^\d+:\d{2}:\d{2}\.\d{3},\d+:\d{2}:\d{2}\.\d{3}/.test(text)) return 'SBV'
  if (/^\s*[\d:.,]+\s*-->/m.test(text)) return 'srt'
  return 'plain'
}

export function importTranscript(raw) {
  if (raw.length > LIMITS.chars) throw new ImportError('This transcript is too large. The limit is 3 million characters, about 20 hours of captions.')
  if (!raw.trim()) throw new ImportError('Paste a transcript or choose a file first.')
  const format = detectFormat(raw)
  if (!PARSERS[format]) throw new ImportError(format + ' files are not supported. Export the transcript as SRT or WebVTT.')
  if (format === 'plain' && !/\d:\d{2}/.test(raw))
    throw new ImportError('This text has no times, so chapters cannot link to moments in the video. Use timed text, SRT or WebVTT.')
  return {format, ...PARSERS[format](raw)}
}

export async function readTranscriptFile(file) {
  if (file.size > LIMITS.fileBytes) throw new ImportError('Choose a file below 6 MB.')
  try { return new TextDecoder('utf-8', {fatal: true}).decode(await file.arrayBuffer()) }
  catch { throw new ImportError('This file is not UTF-8 text. Save it as UTF-8 and try again.') }
}
