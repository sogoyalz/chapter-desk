import {isStop, words} from './tokenize.js'
import {LIMITS} from './schema.js'

// Titles only ever reuse words from the section's own cues.
export function labelSections(sections, weights) {
  const lists = sections.map(section => candidates(section.cues, weights))
  const spread = new Map()
  for (const list of lists) for (const key of list.keys()) spread.set(key, (spread.get(key) || 0) + 1)
  let previous = ''
  return lists.map((list, i) => {
    // A phrase heard in most sections names none of them.
    const ranked = [...list.values()]
      .filter(c => sections.length < 3 || spread.get(c.key) <= sections.length / 2)
      .map(c => ({...c, rank: c.score * Math.log(1 + sections.length / spread.get(c.key))}))
      .sort((a, b) => b.rank - a.rank || a.first - b.first)
    let picked = pick(ranked)
    if (picked.length && title(picked) === previous) picked = pick(ranked.filter(c => !picked.includes(c)))
    if (!picked.length) return {title: 'Section ' + (i + 1), evidenceIds: sections[i].cues.slice(0, 1).map(c => c.id)}
    previous = title(picked)
    return {title: previous, evidenceIds: [...new Set(picked.map(c => c.cueIds[0]))].sort((a, b) => a - b)}
  })
}

function candidates(cues, weights) {
  const found = new Map()
  cues.forEach((cue, order) => {
    const raw = words(cue.text), low = raw.map(w => w.toLowerCase())
    for (let i = 0; i < low.length; i++) for (let n = 1; n <= 4 && i + n <= low.length; n++) {
      const part = low.slice(i, i + n), w = part.map(x => isStop(x) ? 0 : weights.get(x) ?? 0)
      if (!w[0] || !w.at(-1)) continue
      const key = part.join(' ')
      let c = found.get(key)
      if (!c) found.set(key, c = {key, parts: part, count: 0, cueIds: [], forms: new Map(), first: order, weight: Math.sqrt(w.reduce((a, b) => a + b * b, 0))})
      c.count++
      if (c.cueIds.at(-1) !== cue.id) c.cueIds.push(cue.id)
      const form = raw.slice(i, i + n).join(' ')
      c.forms.set(form, (c.forms.get(form) || 0) + 1)
    }
  })
  for (const [key, c] of found) {
    if (c.cueIds.length < 2) { found.delete(key); continue }
    c.score = c.weight * Math.log1p(c.cueIds.length) * (c.first < cues.length / 4 ? 1.1 : 1)
  }
  return found
}

function pick(ranked) {
  const out = [], used = new Set()
  for (const c of ranked) {
    if (c.rank < ranked[0].rank / 2) break
    if (c.parts.some(p => used.has(p))) continue
    c.parts.forEach(p => used.add(p))
    out.push(c)
    if (out.length === 3) break
  }
  return out
}

function title(picked) {
  const text = picked.map(c => [...c.forms].sort((a, b) => b[1] - a[1])[0][0]).join(' · ').slice(0, LIMITS.title)
  return text.replace(/^\p{Ll}/u, x => x.toUpperCase())
}
