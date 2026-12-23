// Real episodes with publisher chapters, read from eval/private (never committed).
import {existsSync, readdirSync, readFileSync} from 'node:fs'
import {importTranscript} from '../extension/lib/import/index.js'

const DIR = new URL('./private/', import.meta.url)
// Shows stay in one split where possible. No Agenda and Podcasting 2.0 are split
// by date: older episodes for development, newer ones held out.
const HELD_SHOWS = ['friends', 'gotime', 'shipit']
export const splitOf = id => {
  const [show, n] = [id.replace(/-\d+$/, ''), Number(/\d+$/.exec(id)[0])]
  if (show === 'NA') return n >= 1894 ? 'held-out' : 'dev'
  if (show === 'PC20') return n >= 270 ? 'held-out' : 'dev'
  return HELD_SHOWS.includes(show) ? 'held-out' : 'dev'
}

export function realEpisodes(split, load = importTranscript) {
  const out = []
  for (const [dir, kind] of [['real', 'timed'], ['changelog', 'estimated times']]) {
    if (!existsSync(new URL(dir, DIR))) continue
    for (const file of readdirSync(new URL(dir, DIR)).filter(f => f.endsWith('.json')).sort()) {
      const id = file.slice(0, -5)
      if (split && splitOf(id) !== split) continue
      const text = readFileSync(new URL(`${dir}/${id}.${kind === 'timed' ? 'srt' : 'txt'}`, DIR), 'utf8')
      const {chapters} = JSON.parse(readFileSync(new URL(`${dir}/${file}`, DIR), 'utf8'))
      const show = id.replace(/-\d+$/, ''), base = {id, show, kind, split: splitOf(id)}
      let cues, error
      try { ({cues} = load(text)) } catch (e) { error = e.message }
      const durationMs = cues ? cues.at(-1).startMs + 5000 : null
      const all = chapters.map(c => ({startMs: Math.round(c.startTime * 1000), title: c.title})).sort((a, b) => a.startMs - b.startMs)
      const boundaries = [...new Set(all.map(c => c.startMs))].filter(ms => cues && ms > cues[0].startMs + 10000 && ms < durationMs)
      // Marks a person made with annotate.html, if any.
      const marks = new URL(`human/${id}.human.json`, DIR)
      const human = existsSync(marks) ? JSON.parse(readFileSync(marks, 'utf8')).chapters.map(c => Math.round(c.startTime * 1000)).filter(ms => cues && ms > cues[0].startMs + 10000) : null
      out.push({...base, human, cues, error, durationMs, chapters: all, boundaries})
    }
  }
  return out
}
