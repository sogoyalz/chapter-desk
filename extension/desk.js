import {formatClockMs, parseClockMs} from './lib/time.js'
import {parseTarget, videoId, watchUrl} from './lib/video.js'
import {importTranscript, readTranscriptFile, FORMAT_NAMES} from './lib/import/index.js'
import {resolve} from './lib/catalog.js'
import {catalog} from './lib/catalog-data.js'
import {createJobs} from './lib/jobs.js'
import {emptyState, reduce} from './lib/editor.js'
import {creatorProblems, serialize} from './lib/export.js'
import {buildIndex, closest, find} from './lib/search.js'
import {ENGINE_VERSION, PER_HOUR, SEMANTIC_VERSION} from './lib/engine.js'
import {createStore} from './lib/storage.js'

const el = id => document.getElementById(id)
const target = parseTarget(location.hash)
const store = createStore()
const jobs = createJobs(() => new Worker(new URL('worker.js', import.meta.url), {type: 'module'}))
const MAX_HITS = 100

let state = emptyState()
let cues = [], index = null, sourceVersion = '', origin = '', pending = null
let engineVersion = '', embedded = null
let version = 0, durationMs, announceTimer

function make(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}
function say(text, isError = false, where = 'status') {
  clearTimeout(announceTimer)
  el(where).textContent = text
  el(where).classList.toggle('error', isError)
}
const plural = (n, word, many = word + 's') => n + ' ' + (n === 1 ? word : many)

// Navigation -----------------------------------------------------------------
function timeLink(ms) {
  if (!target.id) return make('span', {className: 'time', textContent: formatClockMs(ms)})
  const link = make('a', {className: 'time', textContent: formatClockMs(ms), href: watchUrl(target.id, ms), target: '_blank', rel: 'noopener noreferrer'})
  link.setAttribute('aria-label', 'Play from ' + formatClockMs(ms))
  link.onclick = event => {
    if (!el('reuse').checked || event.metaKey || event.ctrlKey || event.shiftKey) return
    event.preventDefault()
    playInTab(link.href)
  }
  return link
}
async function playInTab(url) {
  try {
    const tab = await chrome.tabs.get(target.tabId)
    if (videoId(tab.url) !== target.id) throw Error()
    await chrome.tabs.update(tab.id, {url, active: true})
    await chrome.windows.update(tab.windowId, {focused: true})
  } catch {
    el('reuse').checked = false
    say('That tab has closed or shows a different video, so this opened in a new tab.', false, 'notice')
    chrome.tabs.create({url})
  }
}

// Rendering ------------------------------------------------------------------
function dispatch(action) {
  state = reduce(state, action)
  say(state.error, !!state.error, 'notice')
  render()
}
function render() {
  const {chapters} = state
  const query = el('query').value.trim()
  el('results').hidden = !chapters.length
  el('origin').textContent = origin
  el('undo').disabled = !state.past.length
  el('redo').disabled = !state.future.length
  el('query').disabled = !index
  el('query').placeholder = index ? '' : 'Add the transcript to search it'
  el('captions').hidden = !cues.length
  el('list').hidden = !!query
  el('hits').hidden = !query
  el('list').replaceChildren(...chapters.map(row))
  el('hits').replaceChildren(...(query && index ? hitRows(query) : []))
  refreshExport()
}
function refreshExport() {
  el('plain').value = serialize(state.chapters)
  const problems = creatorProblems(state.chapters, durationMs)
  el('creator').replaceChildren(...(problems.length ? problems : ['Ready to paste into a YouTube description.']).map(text => make('li', {textContent: text})))
}
function row(chapter, i) {
  const name = 'chapter ' + (i + 1)
  const input = make('input', {className: 'title', value: chapter.title, maxLength: 120, id: 'title-' + chapter.id})
  input.setAttribute('aria-label', 'Title of ' + name + (chapter.needsReview ? ', check start' : ''))
  input.oninput = () => {
    state = reduce(state, {type: 'rename', id: chapter.id, title: input.value})
    el('undo').disabled = false
    el('redo').disabled = true
    refreshExport()
  }
  input.onblur = () => { state = reduce(state, {type: 'settle'}) }

  const quotes = cues.filter(c => chapter.evidenceIds.includes(c.id)).slice(0, 3)
  const start = make('input', {value: formatClockMs(chapter.startMs), size: 8, id: 'start-' + chapter.id})
  const move = ms => { dispatch({type: 'move', id: chapter.id, startMs: ms}); openRow(chapter.id) }
  start.onchange = () => {
    try { move(parseClockMs(start.value)) } catch (error) { say(error.message, true, 'notice') }
  }
  const nudge = (label, by) => make('button', {type: 'button', className: 'quiet', textContent: label, onclick: () => { move(chapter.startMs + by); focus(label, chapter.id) }})
  const remove = type => () => {
    const near = state.chapters[i - 1] ?? state.chapters[i + 1]
    dispatch({type, id: chapter.id})
    if (!state.error) el('title-' + near.id)?.focus()
  }
  const more = make('div', {className: 'more', id: 'more-' + chapter.id, hidden: true},
    ...quotes.map(c => make('blockquote', {textContent: c.text})),
    ...(chapter.options?.length ? [make('div', {className: 'bar'}, 'Use as title: ', ...chapter.options.map(text => make('button', {type: 'button', className: 'quiet', textContent: text, onclick: () => {
      dispatch({type: 'rename', id: chapter.id, title: text.replace(/^\p{Ll}/u, x => x.toUpperCase())})
      dispatch({type: 'settle'})
      openRow(chapter.id)
      focus(text, chapter.id)
    }})))] : []),
    make('div', {className: 'bar'}, make('label', {}, 'Starts at ', start), nudge('−5 s', -5000), nudge('+5 s', 5000)),
    make('div', {className: 'bar'},
      ...(i ? [make('button', {type: 'button', className: 'quiet', textContent: 'Merge into previous', onclick: remove('merge')})] : []),
      make('button', {type: 'button', className: 'quiet', textContent: 'Delete', onclick: remove('delete')})))
  more.setAttribute('role', 'group')
  more.setAttribute('aria-label', 'Edit ' + name)
  const toggle = make('button', {type: 'button', className: 'quiet', textContent: 'Edit', id: 'edit-' + chapter.id})
  toggle.setAttribute('aria-label', 'Edit ' + name)
  toggle.setAttribute('aria-expanded', 'false')
  toggle.setAttribute('aria-controls', more.id)
  toggle.onclick = () => { more.hidden = !more.hidden; toggle.setAttribute('aria-expanded', String(!more.hidden)) }
  const flag = chapter.needsReview ? make('span', {className: 'tag', textContent: 'Check start'}) : make('span')
  return make('li', {}, timeLink(chapter.startMs), input, flag, toggle, more)
}
function openRow(id) {
  if (el('more-' + id)?.hidden) el('edit-' + id).click()
}
function focus(label, id) {
  [...el('more-' + id).querySelectorAll('button')].find(b => b.textContent === label)?.focus()
}
function addButton(cue) {
  const button = make('button', {type: 'button', className: 'quiet', textContent: 'Add chapter'})
  button.setAttribute('aria-label', 'Add chapter at ' + formatClockMs(cue.startMs))
  button.onclick = () => addAt(cue.startMs, cue.id)
  return button
}
function addAt(startMs, cueId) {
  const existing = state.chapters.find(c => c.startMs === startMs)
  const before = new Set(state.chapters.map(c => c.id))
  if (!existing) dispatch({type: 'add', startMs, evidenceIds: cueId === undefined ? [] : [cueId]})
  if (state.error) return
  el('query').value = ''
  render()
  const chapter = existing ?? state.chapters.find(c => !before.has(c.id))
  el('title-' + chapter.id).focus()
  say(existing ? 'A chapter already starts there.' : 'Chapter added. Give it a title.', false, 'notice')
}
function cueRow(cue, note, action) {
  return make('li', {}, timeLink(cue.startMs), make('span', {}, cue.text, ...(note ? [make('small', {textContent: note})] : [])), ...(action ? [action] : []))
}
function hitRows(query) {
  const exact = find(index, query), hits = exact.length ? exact : closest(index, query)
  say('', false, 'notice')
  announceTimer = setTimeout(() => say(hits.length > MAX_HITS ? hits.length + ' matches. Showing the first ' + MAX_HITS + '.'
    : exact.length ? plural(hits.length, 'match', 'matches') : hits.length ? 'Nobody says exactly that. These parts share the most words with it.' : 'No matches. Try another spelling or a shorter phrase.', false, 'notice'), 400)
  return hits.slice(0, MAX_HITS).map(hit => {
    const chapter = state.chapters.findLast(c => c.startMs <= hit.startMs)
    return cueRow(hit, chapter ? 'In “' + (chapter.title || 'Untitled') + '”' : '', addButton(hit))
  })
}

// Loading and analysis -------------------------------------------------------
function busy(on) {
  // Hiding a focused button would send keyboard users back to the top.
  const [now, next] = on ? ['run', 'cancel'] : ['cancel', 'run'], move = document.activeElement === el(now)
  el('run').hidden = on
  el('cancel').hidden = !on
  if (move) el(next).focus()
}
// For when the control that was just used is about to disappear.
function focusResults() {
  if (document.activeElement === document.body || el('source').contains(document.activeElement) || el('preview').contains(document.activeElement)) el('results-title').focus()
}
function setCues(next, label) {
  cues = next
  index = cues.length ? buildIndex(cues) : null
  sourceVersion = label
  el('captions').open = false
  el('caption-list').replaceChildren()
}
// protect: ask before a later run replaces this list.
function show(chapters, label, protect = false) {
  origin = label
  state = reduce(state, {type: 'load', chapters, limitMs: durationMs, dirty: protect})
  el('query').value = ''
  el('preview').hidden = true
  pending = null
  say('', false, 'notice')
  render()
}
function analyze(source, useModel = el('model').checked) {
  busy(true)
  say(useModel ? 'Loading the language model…' : 'Finding topic changes…')
  // The same transcript with another setting need not be read twice.
  const key = JSON.stringify(source.cues.map(c => [c.startMs, c.text]))
  const vectors = useModel && embedded?.key === key ? embedded.vectors : undefined
  jobs.start({cues: source.cues, useModel, vectors, options: {perHour: PER_HOUR[el('amount').value]}, sourceVersion: source.version}, {
    onProgress: p => say(p.phase + '…'),
    onError: error => {
      if (useModel) return analyze({...source, fellBack: true}, false)
      busy(false)
      say(error.message, true)
    },
    onDone: ({chapters, method, vectors}) => {
      busy(false)
      if (vectors) embedded = {key, vectors}
      const result = {source, chapters, method, fellBack: source.fellBack || (useModel && method === 'words')}
      if (state.dirty && state.chapters.length) return offer(result)
      accept(result)
    },
  })
}
function accept({source, chapters, method, fellBack}) {
  engineVersion = method === 'model' ? SEMANTIC_VERSION : ENGINE_VERSION
  setCues(source.cues, source.version)
  show(chapters, 'Generated draft')
  focusResults()
  el('source').open = chapters.length === 1
  say(chapters.length === 1 ? 'No clear topic change found. Search for a phrase, or add chapters yourself.' : plural(chapters.length, 'draft chapter') + ' ready. Check the starts before sharing.')
  if (fellBack) say(el('status').textContent + ' The language model could not run, so word matching was used.')
}
function offer(result) {
  pending = result
  el('preview-list').replaceChildren(...result.chapters.map(c => make('li', {}, make('span', {className: 'time', textContent: formatClockMs(c.startMs)}), make('span', {textContent: c.title}))))
  el('preview').hidden = false
  say('New results are ready. Your edited list has not changed.')
  el('preview-title').focus()
}
function describe({cues, warnings, format}) {
  el('check').hidden = false
  el('check-title').textContent = 'Read ' + plural(cues.length, 'cue') + ' as ' + FORMAT_NAMES[format] + (warnings.length ? ' with ' + plural(warnings.length, 'warning') : '')
  el('check').open = warnings.length > 0
  el('warnings').replaceChildren(...warnings.map(text => make('li', {textContent: text})))
  const picks = [...new Set([0, Math.floor(cues.length / 2), cues.length - 1])]
  el('cue-preview').replaceChildren(...picks.map(i => cueRow(cues[i])))
}
function generate() {
  jobs.cancel()
  el('preview').hidden = true
  pending = null
  let result
  try { result = importTranscript(el('raw').value) }
  catch (error) { busy(false); el('source').open = true; el('check').hidden = true; return say(error.message, true) }
  describe(result)
  analyze({cues: result.cues, version: 'local-' + ++version})
}
function clearAll() {
  jobs.cancel()
  busy(false)
  el('source').open = true
  for (const id of ['raw', 'query', 'file', 'duration', 'add-time', 'plain']) el(id).value = ''
  for (const id of ['preview-list', 'cue-preview', 'warnings', 'caption-list']) el(id).replaceChildren()
  el('check').hidden = el('preview').hidden = true
  state = emptyState()
  durationMs = undefined
  pending = embedded = null
  origin = engineVersion = ''
  setCues([], '')
  say('Cleared.')
  say('', false, 'notice')
  render()
}

// Saved drafts ---------------------------------------------------------------
async function refreshSaved() {
  el('delete-all').hidden = !await store.count()
  const saved = target.id ? await store.load(target.id) : null
  el('saved').hidden = !saved || state.chapters.length > 0
  if (saved) el('saved-text').textContent = 'You saved ' + plural(saved.chapters.length, 'chapter') + ' for this video on ' + new Date(saved.savedAt).toLocaleDateString() + '.'
}
const guarded = task => async () => {
  try { await task() } catch (error) { say(error.message || 'That did not work. Your chapters are unchanged.', true, 'notice') }
}

// Wiring ---------------------------------------------------------------------
el('target').textContent = target.id ? 'Video ' + target.id + '. Check that the transcript matches this recording.'
  : 'No video selected. Open this from a YouTube watch page to get links that play.'
el('reuse-row').hidden = !target.tabId
el('save').disabled = !target.id
if (!target.id) el('save-note').textContent = 'Open Chapter Desk from a YouTube video to save its chapters.'

el('run').onclick = generate
el('cancel').onclick = () => { jobs.cancel(); busy(false); say('Cancelled.') }
el('clear').onclick = clearAll
el('raw').oninput = () => { if (state.chapters.length) say('Transcript changed. Generate again to update the chapters.') }
el('amount').onchange = el('model').onchange = () => { if (state.chapters.length) say('Setting changed. Generate again to update the chapters.') }
async function takeFile(file) {
  if (!file) return
  try { el('raw').value = await readTranscriptFile(file); generate() }
  catch (error) { say(error.message, true) }
}
el('file').onchange = async () => { await takeFile(el('file').files[0]); el('file').value = '' }

// Pasting a whole transcript, anywhere on the page, starts the work. Pasting
// into another field, or into the middle of existing text, does not.
document.addEventListener('paste', event => {
  const raw = el('raw'), field = event.target.closest?.('input, textarea')
  if (field && field !== raw) return
  if (event.clipboardData.files.length) { event.preventDefault(); return takeFile(event.clipboardData.files[0]) }
  const text = event.clipboardData.getData('text/plain')
  const whole = !field || !raw.value.trim() || (raw.selectionStart === 0 && raw.selectionEnd === raw.value.length)
  if (!whole || !text.trim()) return
  event.preventDefault()
  raw.value = text
  generate()
})
let dragDepth = 0
const hasFile = event => event.dataTransfer?.types.includes('Files')
const dragging = change => { dragDepth = Math.max(0, change); el('drop').hidden = !dragDepth }
document.addEventListener('dragenter', event => { if (hasFile(event)) { event.preventDefault(); dragging(dragDepth + 1) } })
document.addEventListener('dragover', event => { if (hasFile(event)) event.preventDefault() })
document.addEventListener('dragleave', event => { if (hasFile(event)) dragging(dragDepth - 1) })
document.addEventListener('drop', event => {
  if (!hasFile(event)) return
  event.preventDefault()
  dragging(0)
  takeFile(event.dataTransfer.files[0])
})
el('replace').onclick = () => { if (pending) accept(pending); el('results-title').scrollIntoView() }
el('keep').onclick = () => { focusResults(); pending = null; el('preview').hidden = true; say('Kept your current chapters.') }
el('query').oninput = () => { if (!el('query').value.trim()) say('', false, 'notice'); render() }
// A button with nothing left to do is disabled and loses focus, so pass it on.
for (const [type, other] of [['undo', 'redo'], ['redo', 'undo']]) el(type).onclick = () => { dispatch({type}); if (el(type).disabled) el(other).focus() }
el('add').onsubmit = event => {
  event.preventDefault()
  let ms
  try { ms = parseClockMs(el('add-time').value) } catch (error) { return say(error.message, true, 'notice') }
  addAt(ms)
  if (!state.error) el('add-time').value = ''
}
el('captions').ontoggle = () => {
  if (el('captions').open && !el('caption-list').children.length) el('caption-list').replaceChildren(...cues.map(c => cueRow(c, '', addButton(c))))
}
el('duration').onchange = () => {
  const text = el('duration').value.trim()
  try { durationMs = text ? parseClockMs(text) : undefined } catch (error) { return say(error.message, true, 'notice') }
  state = reduce(state, {type: 'limit', limitMs: durationMs})
  refreshExport()
}
el('copy').onclick = async () => {
  if (state.chapters.some(c => !c.title.trim())) return say('Fill in the empty titles first.', true, 'notice')
  try {
    await navigator.clipboard.writeText(serialize(state.chapters))
    say('Copied ' + plural(state.chapters.length, 'chapter') + '.', false, 'notice')
  } catch {
    el('export').open = true
    el('plain').focus()
    el('plain').select()
    say('Copying was blocked. The text is selected below, so press ⌘C or Ctrl+C.', true, 'notice')
  }
}
el('download').onclick = () => {
  const url = URL.createObjectURL(new Blob([serialize(state.chapters) + '\n'], {type: 'text/plain'}))
  make('a', {href: url, download: 'chapters' + (target.id ? '-' + target.id : '') + '.txt'}).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
el('save').onclick = guarded(async () => {
  if (!await store.request()) return say('Not saved. Chrome did not allow local storage.', true, 'notice')
  await store.save(target.id, {chapters: state.chapters, sourceVersion, engineVersion: engineVersion || 'original'})
  await refreshSaved()
  say('Saved on this device.', false, 'notice')
})
el('delete-all').onclick = guarded(async () => { await store.removeAll(); await refreshSaved(); say('Deleted all saved chapters.', false, 'notice') })
el('saved-delete').onclick = guarded(async () => { await store.remove(target.id); await refreshSaved(); say('Deleted the saved chapters for this video.') })
el('saved-open').onclick = guarded(async () => {
  const saved = await store.load(target.id)
  if (!saved) return refreshSaved()
  show(saved.chapters, 'Saved chapters', true)
  el('saved').hidden = true
  say('Opened your saved chapters. Add the transcript again to search it.')
})
addEventListener('pagehide', () => jobs.cancel())

const found = resolve(target.id, catalog)
if (found.kind !== 'import') durationMs = found.episode.durationMs
if (found.kind === 'original') {
  setCues(found.episode.cues, found.episode.sourceVersion)
  show(found.items.map(c => ({...c, evidenceIds: [], source: 'creator', needsReview: false})), 'Original chapters', true)
} else if (found.kind === 'transcript') {
  analyze({cues: found.episode.cues, version: found.episode.sourceVersion})
}
refreshSaved().catch(() => {})
