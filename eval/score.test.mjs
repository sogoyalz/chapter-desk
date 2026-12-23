import test from 'node:test'
import assert from 'node:assert/strict'
import {checkSplits, match, summarize} from './match.mjs'
import {episodes} from './fixtures.mjs'
const s = list => list.map(x => x * 1000)

test('the worked example from the plan', () => {
  const m = match(s([180, 600]), s([175, 185, 640]), 15000), r = summarize([m])
  assert.equal(m.matched, 1); assert.equal(r.precision, 1 / 3); assert.equal(r.recall, 1 / 2)
  assert.ok(Math.abs(r.f1 - 0.4) < 1e-12)
})
test('prefers more matches, then less error', () => {
  assert.deepEqual(match(s([10, 20]), s([18, 30]), 10000).errors.sort(), s([10, 8]).sort())
  assert.deepEqual(match(s([10]), s([4, 9, 14]), 10000).errors, s([1]))
})
test('empty lists', () => {
  assert.equal(match([], [], 1).matched, 0)
  const r = summarize([match([], [], 1)])
  assert.deepEqual([r.f1, r.bothEmpty], [null, 1])
  assert.equal(summarize([match([], [5], 9)]).precision, 0)
})
test('tolerance is inclusive', () => assert.equal(match([0], [15000], 15000).matched, 1))
test('split leakage', () => {
  assert.deepEqual(checkSplits(episodes), [])
  assert.equal(checkSplits([{id: 'a', group: 'g', split: 'dev'}, {id: 'b', group: 'g', split: 'held-out'}]).length, 1)
})
