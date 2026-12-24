import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog} from '../fixtures/catalog.js'
import {catalog as shipped} from '../extension/lib/catalog-data.js'
import {resolve} from '../extension/lib/catalog.js'
import {emptyState, reduce} from '../extension/lib/editor.js'
import {creatorProblems, serialize} from '../extension/lib/export.js'
import {buildIndex, closest, find, stem} from '../extension/lib/search.js'
import {createJobs} from '../extension/lib/jobs.js'
import {createStore} from '../extension/lib/storage.js'

test('catalog resolution', () => {
  const kind = id => { const r = resolve(id, catalog); return r.reason ?? r.kind }
  assert.deepEqual(['transcript1', 'original_01', 'brokenorig1', 'revoked_001', 'expired_001', 'norights_01', 'mismatched1', 'malformed_1', 'unknown_001', '', '__proto__']
    .map(kind), ['transcript', 'original', 'transcript', 'denied', 'denied', 'denied', 'mismatch', 'invalid', 'miss', 'offline', 'offline'])
  assert.deepEqual(shipped.episodes, {})
})

const chapter = (startMs, title, id) => ({startMs, title, evidenceIds: [id], source: 'generated', needsReview: true})
const loaded = () => reduce(emptyState(), {type: 'load', chapters: [chapter(0, 'A', 1), chapter(60000, 'B', 2), chapter(120000, 'C', 3)], limitMs: 200000})
const brief = s => s.chapters.map(c => c.title + c.startMs / 1000).join()

test('editor: move limits', () => {
  const s = loaded(), id = s.chapters[1].id
  const moved = reduce(s, {type: 'move', id, startMs: 55000})
  assert.equal(brief(moved), 'A0,B55,C120')
  assert.equal(moved.chapters[1].needsReview, false)
  for (const startMs of [0, 120000, -1, 1.5]) {
    const bad = reduce(s, {type: 'move', id, startMs})
    assert.ok(bad.error); assert.equal(brief(bad), brief(s)); assert.equal(bad.dirty, false)
  }
  assert.match(reduce(s, {type: 'move', id: s.chapters[2].id, startMs: 200000}).error, /ends/)
})
test('editor: merge, delete, add and undo', () => {
  const s = loaded(), [a, b] = s.chapters
  const merged = reduce(s, {type: 'merge', id: b.id})
  assert.equal(brief(merged), 'A0,C120')
  assert.deepEqual(merged.chapters[0].evidenceIds, [1, 2])
  assert.equal(merged.chapters[0].id, a.id)
  assert.equal(reduce(s, {type: 'merge', id: a.id}), s)
  const undone = reduce(merged, {type: 'undo'})
  assert.equal(brief(undone), brief(s)); assert.equal(undone.dirty, false)
  const redone = reduce(undone, {type: 'redo'})
  assert.equal(brief(redone), brief(merged)); assert.equal(redone.dirty, true)
  assert.equal(reduce(reduce(undone, {type: 'add', startMs: 5000}), {type: 'redo'}).chapters.length, 4)
  const added = reduce(s, {type: 'add', startMs: 30000, title: 'N'})
  assert.equal(brief(added), 'A0,N30,B60,C120')
  assert.equal(new Set(added.chapters.map(c => c.id)).size, 4)
  assert.ok(reduce(added, {type: 'add', startMs: 30000}).error)
  let one = reduce(reduce(s, {type: 'delete', id: a.id}), {type: 'delete', id: b.id})
  one = reduce(one, {type: 'delete', id: one.chapters[0].id})
  assert.ok(one.error); assert.equal(one.chapters.length, 1)
})
test('editor: typing is one undo step and undo keeps 20', () => {
  let s = loaded()
  const id = s.chapters[0].id
  for (const title of ['H', 'He', 'Hey']) s = reduce(s, {type: 'rename', id, title})
  assert.equal(s.past.length, 1)
  assert.equal(reduce(s, {type: 'undo'}).chapters[0].title, 'A')
  for (let i = 0; i < 30; i++) s = reduce(reduce(s, {type: 'settle'}), {type: 'rename', id, title: 'x' + i})
  assert.equal(s.past.length, 20)
})
test('export', () => {
  const {chapters} = loaded()
  assert.equal(serialize([{startMs: 3600000, title: ' फिल्म\n  music '}]), '1:00:00 फिल्म music')
  assert.deepEqual(creatorProblems(chapters, 200000), [])
  assert.equal(creatorProblems(chapters).length, 1)
  assert.equal(creatorProblems(chapters, 125000).length, 1)
  assert.equal(creatorProblems([chapter(5000, '', 1), chapter(9000, 'x', 2)], 900000).length, 4)
})

const cues = ['Host: the release', 'date is final', "Café and don't", 'फ़िल्म का ट्रेलर', 'price price', '...'].map((text, id) => ({id, startMs: id * 1000, text}))
const ids = q => find(buildIndex(cues), q).map(h => h.cueId)
test('search', () => {
  assert.deepEqual(ids('release DATE'), [0])
  assert.deepEqual(ids('cafe'), [2]); assert.deepEqual(ids('dont'), [2])
  assert.deepEqual(ids('फिल्म'), [3]); assert.deepEqual(ids('movie'), [3]); assert.deepEqual(ids('trailer'), [3])
  assert.deepEqual(ids('price'), [4]); assert.deepEqual(ids('final cafe'), [1])
  assert.deepEqual(ids('pric'), [4]); assert.deepEqual(ids('  '), []); assert.deepEqual(ids('?!'), [])
  assert.deepEqual(ids('मूव'), [])
})

test('jobs: stale, cancelled and failed work', () => {
  const workers = [], got = []
  const jobs = createJobs(() => { const w = {postMessage(m) { this.m = m }, terminate() { this.dead = true }}; workers.push(w); return w })
  const start = v => jobs.start({cues: [], options: {}, sourceVersion: v}, {onDone: d => got.push(d.chapters), onError: e => got.push(e.message)})
  const reply = (w, extra = {}) => w.onmessage({data: {jobId: w.m.jobId, sourceVersion: w.m.sourceVersion, type: 'done', chapters: w.m.sourceVersion, ...extra}})
  start('a'); start('b')
  assert.ok(workers[0].dead)
  reply(workers[0]); reply(workers[1], {sourceVersion: 'a'})
  assert.deepEqual(got, [])
  reply(workers[1]); reply(workers[1])
  assert.deepEqual(got, ['b']); assert.equal(jobs.running, false)
  start('c'); jobs.cancel(); reply(workers[2]); workers[2].onerror({})
  assert.deepEqual(got, ['b'])
  start('d'); workers[3].onerror({})
  assert.match(got[1], /unexpectedly/)
})

test('storage: opt-in, no transcript, delete all gives the permission back', async () => {
  let allowed = false, data = {other: 1}
  const api = {
    permissions: {contains: async () => allowed, request: async () => allowed = true, remove: async () => { allowed = false; return true }},
    storage: {local: {get: async k => k === null ? {...data} : {[k]: data[k]}, set: async v => { Object.assign(data, v) }, remove: async k => { for (const x of [k].flat()) delete data[x] }}},
  }
  const store = createStore(api), id = 'abc12345678'
  assert.equal(await store.load(id), null)
  await store.request()
  await store.save(id, {chapters: loaded().chapters, sourceVersion: 's', engineVersion: 'e'})
  assert.doesNotMatch(JSON.stringify(data), /evidence|cues/)
  assert.equal((await store.load(id)).chapters.length, 3)
  data['draft:' + id].chapters[1].startMs = 0
  assert.equal(await store.load(id), null)
  assert.equal(await store.count(), 1)
  await store.removeAll()
  assert.deepEqual([data, allowed], [{other: 1}, false])
  await assert.rejects(store.save('', {chapters: []}), /Open Chapter Desk/)
})
test('a topic nobody phrased exactly still leads to the right part', () => {
  const said = ['welcome back everyone to the show', 'the battery in this phone lasts two days', 'charging the phone battery takes an hour', 'now the camera struggles at night', 'photos from the camera look soft', 'फिल्म का गाना अच्छा है']
  const index = buildIndex(said.map((text, id) => ({id, startMs: id * 30000, text})))
  assert.equal(find(index, 'phone battery life').length, 0)
  assert.deepEqual(closest(index, 'phone battery life').map(h => h.startMs).slice(0, 2).sort((a, b) => a - b), [30000, 60000])
  assert.equal(closest(index, 'night photography camera')[0].startMs, 90000)
  assert.equal(closest(index, 'film gaana song')[0].startMs, 150000)
  assert.deepEqual(closest(index, 'of the'), [])
  assert.deepEqual(closest(index, 'zebra'), [])
})

test('whole questions find the part that answers them', () => {
  const cue = (id, startMs, text) => ({id, startMs, text})
  const index = buildIndex([
    cue(1, 0, 'So what does it come to and why does anyone do what they do'),
    cue(2, 30000, 'Coming up, why people come and how they go about coming here'),
    cue(3, 60000, 'The monkey learned to press a button when it saw a light'),
    cue(4, 90000, 'And then they got a small reward'),
    cue(5, 150000, 'Rain is expected over the weekend'),
  ])
  assert.equal(closest(index, 'why do monkeys come to press the buttons')[0].cueId, 3)
  assert.equal(closest(index, 'how did they come here').length > 0, true)
  assert.ok(closest(index, 'why coming').length > 0, 'only filler words still search')
  assert.deepEqual(closest(buildIndex([]), 'monkey'), [])
  assert.deepEqual(closest(index, '???'), [])
})

test('word endings', () => {
  for (const [a, b] of [['monkeys', 'monkey'], ['sleeping', 'sleep'], ['stopped', 'stop'], ['studies', 'study'], ['crossing', 'cross'], ['glasses', 'glass'], ['houses', 'house']]) assert.equal(stem(a), stem(b), a)
  for (const word of ['bus', 'glass', 'king', 'कहानी', '2026']) assert.equal(stem(word), word)
})
