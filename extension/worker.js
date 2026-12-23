import {analyze, SEMANTIC} from './lib/engine.js'
import {makeBins} from './lib/bins.js'
import {loadEncoder} from './lib/encoder.js'
import {meaningCompare, passages} from './lib/semantic.js'

self.onmessage = async ({data: {jobId, sourceVersion, options, cues, useModel, vectors}}) => {
  const send = message => self.postMessage({jobId, sourceVersion, ...message})
  const progress = p => send({type: 'progress', ...p})
  let settings = options, method = 'words'
  if (useModel) try {
    const bins = makeBins(cues)
    if (!vectors) {
      progress({phase: 'Loading the language model'})
      const encode = await loadEncoder()
      vectors = await encode(passages(cues, bins), (done, total) => progress({phase: 'Reading the transcript, ' + Math.round(100 * done / total) + '%'}))
    }
    settings = {...options, ...SEMANTIC, compare: meaningCompare(bins, vectors)}
    method = 'model'
  } catch (error) { console.warn('Language model unavailable:', error); vectors = undefined }
  try { send({type: 'done', chapters: analyze(cues, settings, progress), method, vectors}) }
  catch (error) { send({type: 'error', message: 'Could not analyze this transcript: ' + error.message}) }
}
