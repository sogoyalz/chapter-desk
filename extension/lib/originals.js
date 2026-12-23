import {LIMITS} from './schema.js'

// Existing chapters win over generated ones, but only when the list is sound.
export function validateOriginals(items, durationMs) {
  if (!Array.isArray(items) || !items.length || items.length > 200) return false
  return items.every((item, i) =>
    Number.isSafeInteger(item?.startMs) && item.startMs >= 0
    && typeof item.title === 'string' && item.title.trim() && item.title.length <= LIMITS.title
    && (i === 0 || item.startMs > items[i - 1].startMs)
    && (durationMs === undefined || item.startMs < durationMs))
}
