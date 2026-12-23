// Loads the packaged model. Every file comes from the extension itself.
const here = path => new URL('../' + path, import.meta.url).href
const BATCH = 4 // 8 is about a tenth slower and uses the same memory

export async function loadEncoder() {
  const {env, pipeline} = await import('../vendor/transformers.js')
  env.allowRemoteModels = false
  env.allowLocalModels = true
  env.localModelPath = here('model/')
  env.useBrowserCache = false
  env.useWasmCache = false
  env.backends.onnx.wasm.wasmPaths = {mjs: here('vendor/ort-wasm.mjs'), wasm: here('vendor/ort-wasm.wasm')}
  env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, navigator.hardwareConcurrency - 2)) : 1
  const run = await pipeline('feature-extraction', 'e5', {device: 'wasm', dtype: 'q8'})
  return async (texts, onProgress = () => {}) => {
    const out = []
    for (let i = 0; i < texts.length; i += BATCH) {
      onProgress(i, texts.length)
      const {data, dims} = await run(texts.slice(i, i + BATCH), {pooling: 'mean', normalize: true})
      for (let n = 0; n < dims[0]; n++) out.push(data.slice(n * dims[1], (n + 1) * dims[1]))
    }
    return out
  }
}
