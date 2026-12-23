import {checkMs} from './time.js'

const ID = /^[a-zA-Z0-9_-]{11}$/
export const isVideoId = id => typeof id === 'string' && ID.test(id)

export function videoId(raw) {
  try {
    const url = new URL(raw)
    const id = url.searchParams.get('v')
    return url.origin === 'https://www.youtube.com' && url.pathname === '/watch' && isVideoId(id) ? id : ''
  } catch { return '' }
}

export function watchUrl(id, ms) {
  if (!isVideoId(id)) throw Error('Invalid video ID.')
  return 'https://www.youtube.com/watch?v=' + id + '&t=' + Math.floor(checkMs(ms) / 1000) + 's'
}

// The launcher passes "#<id>&tab=<n>". Anything else means offline mode.
export function parseTarget(hash) {
  const [id, ...rest] = String(hash).replace(/^#/, '').split('&')
  const tab = /^tab=(\d{1,10})$/.exec(rest[0] ?? '')
  return isVideoId(id) ? {id, tabId: tab ? Number(tab[1]) : null} : {id: '', tabId: null}
}
