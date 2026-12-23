// Do publisher chapter times fit the transcript? Counts title words said in each
// 30-second step around every chapter start. A peak just after zero means they align.
import {realEpisodes} from './real.mjs'
import {terms, counts} from '../extension/lib/tokenize.js'
const groups = Object.groupBy(realEpisodes('dev').filter(e => e.cues), e => e.show)
for (const [show, list] of Object.entries(groups)) {
  const hits = new Map()
  for (const e of list) {
    const df = counts(e.cues.flatMap(c => [...new Set(terms(c.text))]))
    for (const c of e.chapters) {
      if (c.startMs < 200000) continue
      const want = new Set(terms(c.title).filter(t => t.length > 3 && df.get(t) && df.get(t) < e.cues.length / 40))
      for (const cue of e.cues) {
        const step = Math.floor((cue.startMs - c.startMs) / 30000)
        if (Math.abs(step) <= 6) for (const t of terms(cue.text)) if (want.has(t)) hits.set(step, (hits.get(step) || 0) + 1)
      }
    }
  }
  console.log(show.padEnd(12), Array.from({length: 12}, (_, i) => i - 6).map(s => (s * 30) + 's:' + (hits.get(s) || 0)).join('  '))
}
