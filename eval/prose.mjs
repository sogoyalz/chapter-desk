// Real sentences, artificial episodes: stretches of public-domain books spliced
// together. Texts are fetched once into eval/private, which Git ignores.
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
const DIR = new URL('./private/', import.meta.url)
export const BOOKS = {
  dev: [10, 1658, 205, 2680, 3825, 4363, 7370, 852],
  'held-out': [1228, 16328, 2542, 3600, 408, 5827, 844],
}

async function load(id) {
  const file = new URL(id + '.txt', DIR)
  if (!existsSync(file)) {
    mkdirSync(DIR, {recursive: true})
    const response = await fetch(`https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`)
    if (!response.ok) throw Error('Could not fetch book ' + id)
    writeFileSync(file, await response.text())
  }
  return readFileSync(file, 'utf8').split(/\*\*\* (?:START|END) OF.*?\*\*\*/)[1].split(/\s+/).filter(Boolean)
}

export async function proseEpisodes(split, count = 20) {
  const books = (await Promise.all(BOOKS[split].map(load))).filter(b => b.length > 12000)
  let s = split === 'dev' ? 11 : 99
  const random = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
  const kinds = {'5–15 min topics': [120, 300, 900], '2–5 min topics': [60, 120, 300], 'one topic': [60, 3600, 3600]}
  return Object.entries(kinds).flatMap(([kind, [minutes, low, high]]) => Array.from({length: count}, (_, n) => {
    const cues = [], boundaries = [], total = minutes * 60000
    let at = 0, last = -1
    while (at < total) {
      let b
      do b = Math.floor(random() * books.length); while (b === last)
      last = b
      const cueCount = Math.round((low + random() * (high - low)) / 5), size = cueCount * 12
      let p = 1500 + Math.floor(random() * (books[b].length - size - 3000))
      if (at) boundaries.push(at)
      for (let i = 0; i < cueCount && at < total; i++, at += 5000, p += 12) cues.push({id: cues.length, startMs: at, text: books[b].slice(p, p + 12).join(' ')})
    }
    return {id: kind + ' ' + n, kind, language: 'en', cues, boundaries, durationMs: total}
  }))
}
