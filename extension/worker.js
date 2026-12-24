import {analyze} from './lib/engine.js'
import {makeBins} from './lib/bins.js'
import {loadEncoder} from './lib/encoder.js'
import {passages} from './lib/semantic.js'

self.onmessage = async ({data: {jobId, sourceVersion, options, cues, useModel, vectors}}) => {
  const send = message => self.postMessage({jobId, sourceVersion, ...message})
  const progress = p => send({type: 'progress', ...p})
  let method = 'words'
  if (useModel) try {
    const bins = makeBins(cues)
    if (!vectors) {
      progress({phase: 'Loading the language model'})
      const encode = await loadEncoder()
      let said = -1
      vectors = await encode(passages(cues, bins), (done, total) => {
        // Every message is read aloud by screen readers, so send only ten.
        const percent = Math.floor(10 * done / total) * 10
        if (percent !== said) progress({phase: 'Reading the transcript, ' + (said = percent) + '%'})
      })
    }
    method = 'model'
  } catch (error) { console.warn('Language model unavailable:', error); vectors = undefined }
  try { send({type: 'done', chapters: analyze(cues, {...options, vectors}, progress), method, vectors}) }
  catch (error) { send({type: 'error', message: 'Could not analyze this transcript: ' + error.message}) }
}
