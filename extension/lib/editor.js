import {LIMITS} from './schema.js'
import {formatClockMs} from './time.js'

const UNDO = 20
export const emptyState = () => ({chapters: [], past: [], future: [], dirty: false, limitMs: Infinity, nextId: 1, renaming: null, error: ''})

// Chapters are half-open: each runs from its start to the next chapter's start.
export function reduce(state, action) {
  const {chapters} = state
  const i = chapters.findIndex(c => c.id === action.id)
  const fail = error => ({...state, error})
  const commit = (next, extra = {}) => ({
    ...state, chapters: next, dirty: true, error: '', renaming: null,
    past: [...state.past, {chapters, dirty: state.dirty}].slice(-UNDO), future: [], ...extra,
  })
  switch (action.type) {
    case 'load': {
      let {nextId} = state
      return {...emptyState(), limitMs: action.limitMs ?? Infinity, dirty: !!action.dirty,
        chapters: action.chapters.map(c => ({...c, id: 'c' + nextId++})), nextId}
    }
    case 'limit': return {...state, limitMs: action.limitMs ?? Infinity, error: ''}
    case 'rename': {
      if (i < 0) return state
      const next = chapters.with(i, {...chapters[i], title: action.title.slice(0, LIMITS.title)})
      // One run of typing is one undo step.
      if (state.renaming === action.id) return {...state, chapters: next}
      return commit(next, {renaming: action.id})
    }
    case 'settle': return {...state, renaming: null}
    case 'move': {
      if (i < 0) return state
      const {startMs} = action
      if (startMs === chapters[i].startMs) return {...state, error: ''}
      if (!Number.isSafeInteger(startMs) || startMs < 0) return fail('A chapter cannot start before 0:00.')
      const before = chapters[i - 1], after = chapters[i + 1]
      if (before && startMs <= before.startMs) return fail('Must start after ' + formatClockMs(before.startMs) + ', the previous chapter.')
      if (after && startMs >= after.startMs) return fail('Must start before ' + formatClockMs(after.startMs) + ', the next chapter.')
      if (startMs >= state.limitMs) return fail('Must start before the video ends.')
      return commit(chapters.with(i, {...chapters[i], startMs, needsReview: false}))
    }
    case 'add': {
      const {startMs, title = '', evidenceIds = []} = action
      if (!Number.isSafeInteger(startMs) || startMs < 0) return fail('A chapter cannot start before 0:00.')
      if (startMs >= state.limitMs) return fail('Must start before the video ends.')
      if (chapters.some(c => c.startMs === startMs)) return fail('A chapter already starts at ' + formatClockMs(startMs) + '.')
      const chapter = {id: 'c' + state.nextId, startMs, title: title.slice(0, LIMITS.title), evidenceIds, source: 'manual', needsReview: false}
      return commit([...chapters, chapter].sort((a, b) => a.startMs - b.startMs), {nextId: state.nextId + 1})
    }
    case 'merge': {
      if (i < 1) return state
      const into = chapters[i - 1]
      const evidenceIds = [...new Set([...into.evidenceIds, ...chapters[i].evidenceIds])]
      return commit(chapters.with(i - 1, {...into, evidenceIds}).toSpliced(i, 1))
    }
    case 'delete':
      if (i < 0) return state
      return chapters.length === 1 ? fail('Keep at least one chapter, or use Clear.') : commit(chapters.toSpliced(i, 1))
    case 'undo': {
      const last = state.past.at(-1)
      return last ? {...state, ...last, past: state.past.slice(0, -1), future: [...state.future, {chapters, dirty: state.dirty}], renaming: null, error: ''} : state
    }
    case 'redo': {
      const next = state.future.at(-1)
      return next ? {...state, ...next, past: [...state.past, {chapters, dirty: state.dirty}], future: state.future.slice(0, -1), renaming: null, error: ''} : state
    }
    default: return state
  }
}
