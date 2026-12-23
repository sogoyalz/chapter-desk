import {validateEpisode} from './schema.js'
import {validateOriginals} from './originals.js'
import {isVideoId} from './video.js'

const own = (object, key) => object && Object.hasOwn(object, key) ? object[key] : undefined
const miss = reason => ({kind: 'import', reason})

// Rights live in a separate reviewed ledger, never in the episode itself.
export function resolve(videoId, catalog, now = Date.now()) {
  if (!isVideoId(videoId)) return miss('offline')
  const episode = own(catalog?.episodes, videoId)
  if (!episode) return miss('miss')
  if (episode.videoId !== videoId) return miss('mismatch')
  const rights = own(catalog.rights, episode.rightsRef)
  if (rights?.status !== 'active' || rights.sourceVersion !== episode.sourceVersion
    || (rights.expires && !(Date.parse(rights.expires) > now))) return miss('denied')
  if (validateEpisode(episode).length) return miss('invalid')
  if (validateOriginals(episode.originals, episode.durationMs)) return {kind: 'original', items: episode.originals, episode}
  return episode.cues.length ? {kind: 'transcript', episode} : miss('miss')
}
