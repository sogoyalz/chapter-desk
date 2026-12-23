import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {importTranscript} from '../extension/lib/import/index.js'
import {analyze, findCuts as cutsNow, PER_HOUR} from '../extension/lib/engine.js'
import {makeBins} from '../extension/lib/bins.js'
import {topicScores} from '../extension/lib/topics.js'
import {findCuts, PROTOTYPE} from '../eval/engine-0.3.mjs'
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

// Two hours of talk that drifts through eight subjects with much shared chatter.
const subjects = ['engine turbo gearbox torque wheels', 'butter flour oven dough recipe', 'goalkeeper striker penalty derby league', 'passport hostel mountain train ticket',
  'guitar chorus melody drummer studio', 'mortgage interest savings pension tax', 'planet orbit telescope rocket crater', 'vaccine doctor clinic fever nurse'].map(s => s.split(' '))
const long = Array.from({length: 1440}, (_, id) => ({id, startMs: id * 5000,
  text: `we just think ${subjects[Math.floor(id / 180)][id % 5]} is ${['fine', 'odd', 'big', 'new'][id % 4]} and ${subjects[Math.floor(id / 180)][(id * 3 + 1) % 5]}`}))
test('every real change is found at every setting that allows enough chapters', () => {
  const want = Array.from({length: 8}, (_, i) => i * 900)
  for (const perHour of [PER_HOUR.normal, PER_HOUR.more]) {
    const got = at(long, {perHour})
    assert.ok(want.every(t => got.includes(t)), String(got))
  }
})
test('the chapter count follows the setting', () => {
  const count = perHour => cutsNow(long, {perHour, floor: -10}).length - 1
  assert.equal(count(2), 4)
  assert.equal(count(5), 10)
  assert.ok(count(18) > count(10))
})
test('vectors can move a cut that words cannot see', () => {
  const same = Array.from({length: 120}, (_, id) => ({id, startMs: id * 5000, text: `alpha${id} beta${id} gamma${id}`}))
  const vectors = makeBins(same).map((_, i) => Float32Array.from(i < 10 ? [1, 0, 0.1] : [0, 1, 0.1]))
  assert.deepEqual(at(same), [0])
  assert.deepEqual(at(same, {vectors}), [0, 300])
  assert.throws(() => analyze(same, {vectors: vectors.slice(1)}), /wrong number/)
})
test('scores never compare across a hole', () => {
  const places = topicScores(makeBins(long.filter(c => c.startMs < 600000 || c.startMs > 900000)))
  assert.ok(places.every(p => Math.abs(p.startMs - 600000) > 30000 && Math.abs(p.startMs - 905000) > 30000))
})
test('titles skip small talk, contractions and bare numbers, and offer other wordings', () => {
  const lines = ["so I'm just saying it's twenty 20 good things", "we'll get Pocket Casts working", 'yeah those people think Pocket Casts is great', "don't they, 20 of them, transcript search in Pocket Casts", 'transcript search is what we want']
  const list = Array.from({length: 40}, (_, id) => ({id, startMs: id * 5000, text: lines[id % 5]}))
  const [first] = analyze(list)
  assert.match(first.title, /Pocket Casts|[Tt]ranscript search/)
  assert.doesNotMatch(first.title, /\b(20|ll|things|good|don)\b/)
  assert.ok(first.options.length && first.options.every(o => list.some(c => c.text.includes(o))))
})
