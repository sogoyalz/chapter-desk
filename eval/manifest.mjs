// Describes every real episode without its text. node eval/manifest.mjs
import {writeFileSync} from 'node:fs'
import {words} from '../extension/lib/tokenize.js'
import {realEpisodes} from './real.mjs'

const CHANGELOG = {publisher: 'Changelog Media', transcript: 'https://github.com/thechangelog/transcripts', chapters: 'publisher feed', license: 'CC BY-SA 4.0 (transcripts)', format: 'markdown with sparse times; cue times estimated',
  references: 'publisher chapters, written by the show’s editors'}
const sources = {
  NA: {publisher: 'No Agenda', transcript: 'https://mp3s.nashownotes.com/<id>-Captions.srt', chapters: 'https://mp3s.nashownotes.com/<id>-Chapters.json', license: 'unconfirmed (reported as CC BY 3.0); do not redistribute', format: 'SRT, probably machine transcribed', references: 'publisher chapters, style suggests machine assistance', speakers: 2, topics: 'news and media criticism, fast changes, many clips'},
  PC20: {publisher: 'Podcasting 2.0', transcript: 'https://mp3s.nashownotes.com/<id>-Captions.srt', chapters: 'https://mp3s.nashownotes.com/<id>-Chapters.json', license: 'not stated; do not redistribute', format: 'SRT, probably machine transcribed', references: 'publisher chapters, style suggests machine assistance', speakers: 2, topics: 'one technical field, subtle changes'},
  podcast: {...CHANGELOG, speakers: '3 or more', topics: 'software interviews'}, friends: {...CHANGELOG, speakers: '3 or more', topics: 'casual talk about software'},
  jsparty: {...CHANGELOG, speakers: '3 or more', topics: 'web development panel'}, gotime: {...CHANGELOG, speakers: '3 or more', topics: 'Go panel'},
  practicalai: {...CHANGELOG, speakers: '2 or 3', topics: 'machine learning interviews'}, shipit: {...CHANGELOG, speakers: '2 or more', topics: 'infrastructure interviews'},
}
const episodes = realEpisodes().map(e => ({id: e.id, source: e.show, split: e.split, language: 'en', minutes: Math.round(e.durationMs / 60000), cues: e.cues.length,
  cuesPerMinute: +(e.cues.length / e.durationMs * 60000).toFixed(1), wordsPerMinute: Math.round(e.cues.reduce((n, c) => n + words(c.text).length, 0) / e.durationMs * 60000),
  times: e.kind === 'timed' ? 'from captions' : 'estimated', chapters: e.boundaries.length, humanMarks: e.human ? e.human.length : null}))
const note = 'Transcripts are not in this repository. Chapters are what publishers released: useful references, not independent human ground truth. humanMarks is null until a person marks the episode with eval/annotate.html.'
writeFileSync(new URL('dataset.json', import.meta.url), `{"note": ${JSON.stringify(note)},\n"sources": ${JSON.stringify(sources, null, 1)},\n"episodes": [\n${episodes.map(e => JSON.stringify(e)).join(',\n')}\n]}\n`)
console.log(episodes.length, 'episodes')
