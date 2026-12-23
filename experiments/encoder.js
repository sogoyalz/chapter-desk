// Experiment only. Nothing in extension/ imports this file.
// Model: multilingual-e5-small (MIT), quantized. Runtime: Transformers.js (Apache-2.0).
export const MODEL = 'Xenova/multilingual-e5-small'

export async function createEncoder({runtime = '@huggingface/transformers', cacheDir, model = MODEL, prefix = 'query: '} = {}) {
  const {pipeline, env} = await import(runtime)
  if (cacheDir) env.cacheDir = cacheDir
  const started = performance.now()
  const run = await pipeline('feature-extraction', model, {dtype: 'q8'})
  const loadMs = performance.now() - started
  return {
    loadMs,
    async encode(texts, batch = 16) {
      const out = []
      for (let i = 0; i < texts.length; i += batch) {
        const result = await run(texts.slice(i, i + batch).map(t => prefix + t), {pooling: 'mean', normalize: true})
        out.push(...result.tolist().map(v => Float32Array.from(v)))
      }
      return out
    },
  }
}

export function meanVector(vectors, weights) {
  const out = new Float32Array(vectors[0].length)
  vectors.forEach((v, i) => { for (let k = 0; k < out.length; k++) out[k] += v[k] * weights[i] })
  const norm = Math.hypot(...out) || 1
  return out.map(x => x / norm)
}
export const dot = (a, b) => a.reduce((n, x, i) => n + x * b[i], 0)
