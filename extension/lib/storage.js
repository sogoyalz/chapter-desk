import {isVideoId} from './video.js'
import {LIMITS} from './schema.js'
import {MAX_MS} from './time.js'

const PREFIX = 'draft:'
const key = id => { if (!isVideoId(id)) throw Error('Open Chapter Desk from a video to save its chapters.'); return PREFIX + id }

// Saves edited chapters only. Transcripts and searches are never stored.
export function createStore(api = globalThis.chrome) {
  const granted = async () => !!api?.permissions && await api.permissions.contains({permissions: ['storage']})
  return {
    granted,
    request: async () => !!api?.permissions && await api.permissions.request({permissions: ['storage']}),
    async save(id, {chapters, sourceVersion, engineVersion}) {
      const value = {savedAt: new Date().toISOString(), sourceVersion, engineVersion,
        chapters: chapters.map(({startMs, title, source, needsReview}) => ({startMs, title, source, needsReview}))}
      await api.storage.local.set({[key(id)]: value})
      return value
    },
    async load(id) {
      if (!isVideoId(id) || !await granted()) return null
      const value = (await api.storage.local.get(key(id)))[key(id)]
      const ok = Array.isArray(value?.chapters) && value.chapters.length && value.chapters.every((c, i, all) =>
        Number.isSafeInteger(c?.startMs) && c.startMs >= 0 && c.startMs <= MAX_MS && (!i || c.startMs > all[i - 1].startMs)
        && typeof c.title === 'string' && c.title.length <= LIMITS.title)
      return ok ? {...value, chapters: value.chapters.map(c => ({...c, evidenceIds: []}))} : null
    },
    async count() {
      if (!await granted()) return 0
      return Object.keys(await api.storage.local.get(null)).filter(k => k.startsWith(PREFIX)).length
    },
    async remove(id) { if (await granted()) await api.storage.local.remove(key(id)) },
    async removeAll() {
      if (!await granted()) return
      await api.storage.local.remove(Object.keys(await api.storage.local.get(null)).filter(k => k.startsWith(PREFIX)))
      await api.permissions.remove({permissions: ['storage']})
    },
  }
}
