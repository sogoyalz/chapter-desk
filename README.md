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

Not accurate enough to rely on. Treat the chapters as a rough draft and check every start.

Version 0.3 was scored on 53 real podcast episodes that were not used to choose its settings. The score is boundary F1 within 30 seconds of the publisher's own chapters.

| | Word matching | Language model | A chapter every 6 minutes |
|---|---:|---:|---:|
| 17 episodes with caption times | 15% | 15% | 17% |
| 36 episodes with estimated times | 13% | 11% | 17% |

**Correction:** this page used to say 64–89%. Those figures came from books spliced together (`eval/model-report.json`), where the changes of topic are much sharper than in conversation. They do not hold for podcasts.

All of these episodes are in English. Hindi and Hinglish were only checked on a few invented conversations.

The model is multilingual-e5-small (MIT, quantized), run by Transformers.js (Apache-2.0) and ONNX Runtime Web (MIT). `experiments/` holds the scripts that compared it with word matching. They need `@huggingface/transformers` installed separately.

## License

MIT, see `LICENSE`. The language model and runtime that `npm run setup` downloads keep their own licenses, listed in `extension/vendor/NOTICES.txt`.
