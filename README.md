# Chapter Desk 0.4

A Chrome extension that turns a timed transcript you supply into chapters you can search, edit and copy. Everything runs on your device. It does not fetch transcripts from YouTube.

## Use it

1. Open `chrome://extensions`, turn on Developer mode, choose Load unpacked and select the `extension` folder.
2. Open a YouTube video and click the Chapter Desk button.
3. Paste timed text, SRT or WebVTT anywhere on the page, or drop a caption file. Chapters start by themselves.
4. Check the starts, or search for a topic. If nobody said your exact words, the nearest parts are listed.

To try it without a video, paste `sample.txt`. Expect chapters at 00:00, 02:00 and 04:00.

## Work on it

Node 24 or later. Run `npm run setup` once after cloning. It downloads the language model and its runtime (about 150 MB) into `extension/` and checks each file. Git ignores them because the model is over GitHub's 100 MB file limit.

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run eval` | Scores the engine on invented conversations |
| `npm run eval -- --prose` | Also scores it on spliced public-domain books (downloads 15 texts from Project Gutenberg once) |
| `node eval/real-run.mjs` | Scores it on real podcasts you have built locally. See `docs/REAL_WORLD_BENCHMARK.md` |
| `npm run package` | Audits `extension/` and writes the store ZIP to `dist/` |
| `python3 tests/browser.py <chromium>` | Drives the real extension. Needs Playwright for Python |
| `python3 tests/toolbar.py <chromium>` | Presses the real toolbar button. Same needs |
| `python3 tests/lifecycle.py <chromium>` | Refresh, restart, update, offline, a killed worker |
| `python3 tests/accessibility.py <chromium> <axe.min.js>` | axe-core, keyboard only, zoom, high contrast |
| `python3 tests/performance.py <chromium> <long .srt>` | Time and memory by length |

GitHub runs the unit and browser tests on every push (`.github/workflows/test.yml`). `tests/manual.md` lists what still needs a person. Branded Chrome ignores the flag these scripts use to load extensions, so give them Chromium or Chrome for Testing.

## Where things are

- `extension/desk.js` is the page. `worker.js` runs the analysis.
- `extension/lib/engine.js` holds the settings and the order of steps: `bins`, `topics`, `labels`.
- `extension/lib/encoder.js` loads the language model and `semantic.js` prepares its input. If the model cannot run, word matching takes over.
- `extension/lib/import/` reads each format.
- `extension/lib/catalog-data.js` is the packaged episode list. It is empty until a creator grants permission. `fixtures/catalog.js` shows the shape.
- `eval/baseline-core.js` and `eval/engine-0.3.mjs` are the older engines, kept for comparison.
- `docs/` holds the status, benchmark, known failures and a guide to how it works.
- `experiments/` is not part of the extension.

## How good is it?

It makes a draft. On real podcasts it was not tuned on, 30% (17 episodes with caption times) to 38% (36 episodes with estimated times) boundary F1 within 30 seconds of the publisher's chapters. A chapter every six minutes gets 17%. Version 0.3 got 11–15%.

An earlier version of this page said 64–89%. That came from spliced books, which are much easier, and does not hold for podcasts.

It always proposes chapters, even for a recording about one thing. It has not been measured on real Hindi or Hinglish. See `docs/REAL_WORLD_BENCHMARK.md`.

The model is multilingual-e5-small (MIT, quantized), run by Transformers.js (Apache-2.0) and ONNX Runtime Web (MIT). `experiments/` holds the scripts that compared it with word matching. They need `@huggingface/transformers` installed separately.

## License

MIT, see `LICENSE`. The language model and runtime that `npm run setup` downloads keep their own licenses, listed in `extension/vendor/NOTICES.txt`.
