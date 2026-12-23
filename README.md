# Chapter Desk 0.3

A Chrome extension that turns a timed transcript you supply into chapters you can search, edit and copy. Everything runs on your device. It does not fetch transcripts from YouTube.

## Use it

1. Open `chrome://extensions`, turn on Developer mode, choose Load unpacked and select the `extension` folder.
2. Open a YouTube video and click the Chapter Desk button.
3. Paste timed text, SRT or WebVTT, or choose a file. Then press Generate chapters.

To try it without a video, paste `sample.txt`. Expect chapters at 00:00, 02:00 and 04:00.

## Work on it

Node 24 or later. Run `npm run setup` once after cloning. It downloads the language model and its runtime (about 150 MB) into `extension/` and checks each file. Git ignores them because the model is over GitHub's 100 MB file limit.

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run eval` | Scores the engine on invented conversations |
| `npm run eval -- --prose` | Also scores it on spliced public-domain books (downloads 15 texts from Project Gutenberg once) |
| `npm run package` | Audits `extension/` and writes the store ZIP to `dist/` |
| `python3 tests/browser.py <chromium>` | Drives the real extension. Needs Playwright for Python |
| `python3 tests/toolbar.py <chromium>` | Presses the real toolbar button. Same needs |

`tests/manual.md` lists what still needs a person. Branded Chrome ignores the flag these scripts use to load extensions, so give them Chromium or Chrome for Testing.

## Where things are

- `extension/desk.js` is the page. `worker.js` runs the analysis.
- `extension/lib/engine.js` holds the settings and the order of steps: `bins`, `score`, `select`, `refine`, `labels`.
- `extension/lib/encoder.js` loads the language model and `semantic.js` compares by meaning. If the model cannot run, word matching takes over.
- `extension/lib/import/` reads each format.
- `extension/lib/catalog-data.js` is the packaged episode list. It is empty until a creator grants permission. `fixtures/catalog.js` shows the shape.
- `eval/baseline-core.js` is the frozen 0.1 engine, kept for comparison.
- `experiments/` is not part of the extension.

## How good is it?

Boundary F1 within 30 seconds on held-out spliced books, 12 episodes each. Settings were chosen on other books. Full numbers are in `eval/model-report.json`.

| | Word matching | Language model |
|---|---:|---:|
| 5–15 minute topics | 78% | 89% |
| 2–5 minute topics | 64% | 77% |
| False cuts per hour on one book | 2.9 | 1.6 |

The 0.1 prototype scored about 10% on a larger set of the same kind (`eval/report.json`).

These are written English, not podcasts, and a change of book is a sharper change than most conversations make. Both methods found every change in the Hindi and Hinglish checks, but those are a few invented conversations. Accuracy on real episodes is unknown. False cuts are above the plan's target of one per hour.

The model is multilingual-e5-small (MIT, quantized), run by Transformers.js (Apache-2.0) and ONNX Runtime Web (MIT). `experiments/` holds the scripts that compared it with word matching. They need `@huggingface/transformers` installed separately.

## License

MIT, see `LICENSE`. The language model and runtime that `npm run setup` downloads keep their own licenses, listed in `extension/vendor/NOTICES.txt`.
