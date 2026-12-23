// Embeds real episodes once so experiments can reuse the vectors.
// node experiments/embed-real.mjs <split> <out folder> <runtime> <model cache> [model id] [prefix]
import {existsSync, mkdirSync, writeFileSync} from 'node:fs'
import {createEncoder} from './encoder.js'
import {realEpisodes} from '../eval/real.mjs'
import {makeBins} from '../extension/lib/bins.js'
import {passages} from '../extension/lib/semantic.js'
const [split, out, runtime, cacheDir, model, prefix] = process.argv.slice(2)
mkdirSync(out, {recursive: true})
const {encode} = await createEncoder({runtime, cacheDir, model, prefix})
let spans = 0, ms = 0
for (const e of realEpisodes(split)) {
  const file = `${out}/${e.id}.f32`
  if (!e.cues || existsSync(file)) continue
  const texts = passages(e.cues, makeBins(e.cues)).map(t => t.slice(7)), start = performance.now()
  const vectors = await encode(texts)
  ms += performance.now() - start; spans += texts.length
  const flat = new Float32Array(vectors.length * vectors[0].length)
  vectors.forEach((v, i) => flat.set(v, i * v.length))
  writeFileSync(file, new Uint8Array(flat.buffer))
}
console.log(split, spans, 'spans', (ms / spans).toFixed(1), 'ms each')
