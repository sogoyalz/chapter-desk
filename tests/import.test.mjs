import test from 'node:test'
import assert from 'node:assert/strict'
import {detectFormat, importTranscript, readTranscriptFile} from '../extension/lib/import/index.js'
import {formatClockMs, parseClockMs} from '../extension/lib/time.js'
import {parseTarget, videoId, watchUrl} from '../extension/lib/video.js'
const starts = raw => importTranscript(raw).cues.map(c => c.startMs)
const texts = raw => importTranscript(raw).cues.map(c => c.text)

test('clock round trip and rejects', () => {
  for (let s = 0; s < 21600; s++) assert.equal(parseClockMs(formatClockMs(s * 1000)), s * 1000)
  assert.equal(formatClockMs(3599999), '59:59')
  assert.equal(formatClockMs(3600000), '1:00:00')
  assert.equal(parseClockMs('0:01.5'), 1500)
  for (const bad of ['', '5', '0:60', '1:60:00', '12:00:00', '-0:01', 'NaN', '0:01.1234']) assert.throws(() => parseClockMs(bad), RangeError, bad)
  for (const bad of [NaN, -1, 0.5, Infinity, 1e12]) assert.throws(() => formatClockMs(bad), RangeError)
})
test('video IDs', () => {
  const w = 'https://www.youtube.com/watch?v=abc12345678'
  assert.equal(videoId(w + '&list=PL1&t=3'), 'abc12345678')
  for (const bad of [undefined, '', 'https://www.youtube.com.example.org/watch?v=abc12345678', 'http://www.youtube.com/watch?v=abc12345678',
    'https://m.youtube.com/watch?v=abc12345678', 'https://www.youtube.com/shorts/abc12345678', 'https://www.youtube.com/watch?v=short']) assert.equal(videoId(bad), '')
  assert.equal(watchUrl('abc12345678', 61999), w + '&t=61s')
  assert.deepEqual(parseTarget('#abc12345678&tab=42'), {id: 'abc12345678', tabId: 42})
  assert.deepEqual(parseTarget('#abc12345678&tab=x'), {id: 'abc12345678', tabId: null})
  assert.deepEqual(parseTarget('#bad&tab=42'), {id: '', tabId: null})
})
test('plain: wrapped, duplicate, bracketed, BOM and CRLF', () => {
  assert.deepEqual(texts('0:01\nhi\n0:01 there\n0:02 hello'), ['hi there', 'hello'])
  assert.deepEqual(starts('\uFEFF[0:00] a\r\n(0:05) b\r\n[1:00:05] c'), [0, 5000, 3605000])
})
test('plain: spoken durations copied from YouTube are dropped only when they match', () => {
  assert.deepEqual(texts('0:00\n0 seconds\nhello\n1:05\n1 minute, 5 seconds\nworld'), ['hello', 'world'])
  assert.deepEqual(texts('0:00\n5 seconds\nhello\n0:09 x'), ['5 seconds hello', 'x'])
})
test('plain: headings copied with a transcript are ignored (F-02)', () => {
  const r = importTranscript('Transcript\nSearch in video\n0:00\nhello\n0:05\nworld')
  assert.deepEqual(r.cues.map(c => c.text), ['hello', 'world'])
  assert.match(r.warnings[0], /Ignored 2 lines/)
})
test('plain: a spoken time does not reject or split a transcript (F-03)', () => {
  const alone = Array.from({length: 30}, (_, i) => `0:${String(i).padStart(2, '0')}\n${i === 9 ? '7:30 tonight we start' : 'line ' + i}`).join('\n')
  assert.equal(texts(alone)[9], '7:30 tonight we start')
  const inline = Array.from({length: 40}, (_, i) => `10:${String(i).padStart(2, '0')} line ${i}` + (i === 9 ? '\n7:30 tonight' : '')).join('\n')
  assert.equal(texts(inline)[9], 'line 9 7:30 tonight')
})
for (const [name, value, pattern] of [
  ['blank', '', /Paste a transcript/], ['untimed', 'Just words here', /no times/], ['reversed', '0:02 a\n0:01 b', /Line 2: .*earlier/],
  ['bad seconds', '0:60 x', /Line 1/], ['missing text', '0:00\n0:01 y', /Line 1: .*no text/], ['oversize', 'x'.repeat(3000001), /too large/],
  ['too late', '0:00 a\n12:00:00 x', /Line 2: .*12 hours/], ['one time', '0:01 a', /two different/],
  ['JSON', '[{"start":1}]', /JSON files/], ['ASS', '[Script Info]\nTitle: x', /ASS/], ['SBV', '0:00:00.000,0:00:02.000\nhi', /SBV/], ['XML', '<?xml version="1.0"?><tt/>', /XML/],
]) test('rejects ' + name, () => assert.throws(() => importTranscript(value), pattern))

test('SRT: ids, multiline, tags, missing numbers and CRLF', () => {
  const r = importTranscript('\uFEFF1\r\n00:00:01,000 --> 00:00:04,000\r\n<i>hello</i>\r\nthere\r\n\r\n2\r\n00:00:05,250 --> 00:00:08,000 X1:40\r\n{\\an8}world 2 < 3\r\n\r\n00:00:09,000 --> 00:00:10,000\r\nend\r\n')
  assert.equal(r.format, 'srt')
  assert.deepEqual(r.cues, [
    {id: 0, startMs: 1000, text: 'hello there', endMs: 4000, sourceId: '1'},
    {id: 1, startMs: 5250, text: 'world 2 < 3', endMs: 8000, sourceId: '2'}, {id: 2, startMs: 9000, text: 'end', endMs: 10000}])
  assert.deepEqual(r.warnings, [])
})
test('SRT: numbers spoken as captions survive', () =>
  assert.deepEqual(texts('1\n00:00:01,000 --> 00:00:02,000\n42\n\n2\n00:00:03,000 --> 00:00:04,000\nb'), ['42', 'b']))
const srt = (n, bad) => Array.from({length: n}, (_, i) => `${i + 1}\n${bad[i] ?? `00:${String(i / 60 | 0).padStart(2, '0')}:${String(i % 60).padStart(2, '0')},000`} --> 00:59:59,000\nline ${i}\n`).join('\n')
test('SRT: seconds rounded up to 60 carry over (F-01)', () => assert.equal(importTranscript('00:31:57,558 --> 00:31:60,000\na\n\n01:29:60,000 --> 01:30:02,862\nb').cues[1].startMs, 5400000))
test('SRT: a few bad times are skipped with a warning, many are refused (F-01)', () => {
  const r = importTranscript(srt(300, {5: '0x:00:00'}))
  assert.equal(r.cues.length, 299)
  assert.match(r.warnings[0], /Skipped 1 cue .*line 22/)
  assert.ok(!r.cues.some(c => /line 5$/.test(c.text)))
  assert.throws(() => importTranscript(srt(300, Object.fromEntries(Array.from({length: 9}, (_, i) => [i, 'x'])))), /Line 2/)
})
test('SRT: corrupt time names its line', () => assert.throws(() => importTranscript('1\n00:00:01,000 --> 00:00:02,000\na\n\n2\n00:00:99,000 --> 00:01:02,000\nb'), /Line 6/))
test('SRT: overlap kept, exact overlapping repeat removed, bad end ignored', () => {
  const r = importTranscript('00:00:00,000 --> 00:00:05,000\na\n\n00:00:01,000 --> 00:00:06,000\na\n\n00:00:05,500 --> 00:00:04,000\nb\n\n00:00:09,000 -->\nc')
  assert.deepEqual(r.cues.map(c => [c.text, c.endMs]), [['a', 6000], ['b', undefined], ['c', undefined]])
  assert.equal(r.warnings.length, 3)
})
test('order: one slip is repaired with a warning, broken files are refused', () => {
  const cue = (s, t) => `00:00:${String(s).padStart(2, '0')},000 --> 00:00:59,000\n${t}\n\n`
  const r = importTranscript(cue(1, 'a') + cue(5, 'c') + cue(3, 'b') + cue(9, 'd'))
  assert.deepEqual(r.cues.map(c => c.text), ['a', 'b', 'c', 'd'])
  assert.match(r.warnings[0], /1 out-of-order cue was/)
  assert.throws(() => importTranscript(cue(9, 'a') + cue(5, 'c') + cue(7, 'b') + cue(1, 'd')), /backwards/)
})
test('VTT: notes, styles, settings, ids, entities, short times', () => {
  const r = importTranscript('WEBVTT - title\nKind: captions\n\nNOTE ignore\nthis --> too\n\nSTYLE\n::cue{}\n\nintro\n00:01.000 --> 00:04.000 align:start\n<v Asha>Hi &amp; &lt;b&gt;</v>\n\n01:00:05.000 --> 01:00:08.000\nend')
  assert.deepEqual(r.cues.map(c => [c.startMs, c.text, c.sourceId]), [[1000, 'Hi & <b>', 'intro'], [3605000, 'end', undefined]])
})
test('VTT: rejects comma times and broken blocks', () => {
  assert.throws(() => importTranscript('WEBVTT\n\n00:01,000 --> 00:04,000\na'), /Line 3/)
  assert.throws(() => importTranscript('WEBVTT\n\nhello\nworld'), /Line 3/)
})
test('VTT: YouTube rolling captions lose their repeats', () => {
  const r = importTranscript('WEBVTT\nKind: captions\nLanguage: en\n\n00:00:00.000 --> 00:00:02.000 align:start position:0%\n \nwelcome<00:00:00.500><c> back</c>\n\n'
    + '00:00:02.000 --> 00:00:02.010 align:start position:0%\nwelcome back\n \n\n00:00:02.010 --> 00:00:04.000 align:start position:0%\nwelcome back\nto<00:00:02.500><c> the show</c>\n\n'
    + '00:00:04.000 --> 00:00:04.010\nto the show\n \n')
  assert.deepEqual(r.cues.map(c => [c.startMs, c.text]), [[0, 'welcome back'], [2010, 'to the show']])
})
test('warnings: late start and long gap', () => {
  const {warnings} = importTranscript('3:09 a\n3:20 b\n9:00 c')
  assert.match(warnings[0], /starts at 03:09/)
  assert.match(warnings[1], /03:20 and 09:00/)
})
test('markup is kept as text in plain input', () => assert.equal(texts('0:00 <img src=x onerror=alert(1)>\n0:05 b')[0], '<img src=x onerror=alert(1)>'))
test('format detection', () => {
  assert.equal(detectFormat('[0:00] hi'), 'plain')
  assert.equal(detectFormat('\uFEFFWEBVTT\n'), 'vtt')
  assert.equal(detectFormat('0:00 an arrow --> here'), 'plain')
})
test('files: size and encoding', async () => {
  assert.equal(await readTranscriptFile(new Blob(['0:00 नमस्ते'])), '0:00 नमस्ते')
  await assert.rejects(readTranscriptFile({size: 6000001}), /6 MB/)
  await assert.rejects(readTranscriptFile(new Blob([new Uint8Array([0xff, 0xfe, 0x30, 0x00])])), /UTF-8/)
})
