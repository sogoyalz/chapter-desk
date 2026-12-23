import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {importTranscript} from '../extension/lib/import/index.js'
import {analyze, findCuts, PROTOTYPE} from '../extension/lib/engine.js'
import {generate, parse} from '../eval/baseline-core.js'
import {episodes, build} from '../eval/fixtures.mjs'

const raw = readFileSync(new URL('../sample.txt', import.meta.url), 'utf8')
const {cues} = importTranscript(raw)
const at = (list, options) => analyze(list, options).map(c => c.startMs / 1000)

test('prototype settings reproduce the 0.1 cuts exactly', () => {
  assert.deepEqual(findCuts(cues, PROTOTYPE).map(c => [c.startMs / 1000, c.score]), generate(parse(raw)).map(c => [c.start, c.score]))
  for (const episode of episodes) for (const gap of [90, 150, 240]) {
    const {cues} = build(episode)
    const old = generate(cues.map(c => ({start: c.startMs / 1000, text: c.text})), gap)
    assert.deepEqual(findCuts(cues, {...PROTOTYPE, gapMs: gap * 1000}).map(c => [c.startMs / 1000, c.score]), old.map(c => [c.start, c.score]))
  }
})
test('sample has three sections with grounded titles', () => {
  const chapters = analyze(cues)
  assert.deepEqual(chapters.map(c => c.startMs), [0, 120000, 240000])
  assert.match(chapters[2].title, /फिल्म/)
  chapters.forEach((c, i) => {
    const section = cues.slice(i * 4, i * 4 + 4)
    const said = section.map(x => x.text.toLowerCase()).join(' ')
    for (const word of c.title.toLowerCase().split(/[ ·]+/)) assert.ok(said.includes(word), word)
    assert.ok(c.evidenceIds.length && c.evidenceIds.every(id => section.some(x => x.id === id)))
  })
})
test('filler shared by every section stays out of titles', () => {
  const talk = ['engine turbo gearbox torque', 'butter flour oven dough', 'goalkeeper striker penalty derby', 'passport hostel mountain train']
  const list = Array.from({length: 480}, (_, id) => ({id, startMs: id * 5000, text: `just really ${talk[Math.floor(id / 120)]} think so honestly`}))
  const chapters = analyze(list)
  assert.equal(chapters.length, 4)
  for (const c of chapters) assert.doesNotMatch(c.title, /just|really|think|honestly/i)
})
test('spacing', () => assert.deepEqual(at(cues, {gapMs: 240000}), [0]))
test('no split for one repeated phrase', () => assert.equal(at(cues.map(c => ({...c, text: 'same words repeated'}))).length, 1))
test('no split when every line is new vocabulary', () =>
  assert.equal(at(Array.from({length: 200}, (_, id) => ({id, startMs: id * 10000, text: `a${id} b${id} c${id} d${id}`}))).length, 1))
test('no invented cut across a missing middle', () => assert.equal(at(cues.filter(c => c.startMs < 90000 || c.startMs > 270000)).length, 1))
test('late start is preserved', () => assert.equal(at(cues.slice(1))[0], 30))
test('a brief teaser is not a chapter, a return to a topic is', () => {
  const say = words => i => words.map((w, k) => (k + i) % 3 ? w : 'just really think').join(' ')
  const cars = say(['engine', 'turbo', 'gearbox', 'torque', 'wheels', 'brakes']), food = say(['butter', 'recipe', 'flour', 'oven', 'dough', 'sugar'])
  const list = Array.from({length: 180}, (_, id) => ({id, startMs: id * 5000, text: id < 60 ? (id === 30 ? 'later butter recipe flour' : cars(id)) : id < 120 ? food(id) : cars(id)}))
  assert.deepEqual(at(list), [0, 300, 600])
})
test('spacing and order hold on every fixture', () => {
  for (const episode of episodes) for (const gapMs of [90000, 150000, 240000]) {
    const got = analyze(build(episode).cues, {gapMs})
    assert.ok(got.length <= 40)
    got.slice(1).forEach((c, i) => assert.ok(c.startMs - got[i].startMs >= gapMs))
    assert.ok(got.every(c => c.title.trim() && c.title.length <= 120))
  }
})
