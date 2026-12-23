// All internal times are integer milliseconds. Seconds appear only in links.
export const MAX_MS = 6 * 60 * 60 * 1000

export function parseClockMs(text) {
  const match = /^(?:(\d{1,3}):)?(\d{1,3}):([0-5]\d)(?:[.,](\d{1,3}))?$/.exec(String(text).trim())
  if (!match) throw new RangeError('Use a time like 4:05 or 1:04:05.')
  const [, h, m, s, frac = '0'] = match
  if (h !== undefined && Number(m) > 59) throw new RangeError('Minutes must be below 60 when hours are given.')
  const ms = (Number(h || 0) * 3600 + Number(m) * 60 + Number(s)) * 1000 + Number(frac.padEnd(3, '0'))
  if (ms >= MAX_MS) throw new RangeError('Times must be below six hours.')
  return ms
}

export function checkMs(ms) {
  if (!Number.isSafeInteger(ms) || ms < 0 || ms > MAX_MS) throw new RangeError('Invalid time.')
  return ms
}

export function formatClockMs(ms) {
  const total = Math.floor(checkMs(ms) / 1000)
  const pad = x => String(x).padStart(2, '0')
  const hours = Math.floor(total / 3600)
  return (hours ? hours + ':' : '') + pad(Math.floor(total / 60) % 60) + ':' + pad(total % 60)
}
