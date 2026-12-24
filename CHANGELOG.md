# Changelog

## 0.4.3

- Search copes better with whole questions. When nobody said the exact words, it now ignores filler such as "why" and "come", joins word endings ("monkeys", "monkey"), and ranks with BM25. On held-out shows the right part is first for 70% of chapter titles (was 67%) and in the first five for 86% (was 84%). On 26 whole questions the result is about the same as before.
- New search benchmark with whole questions: `eval/search.mjs`.

## 0.4.2

- Keyboard and screen reader users land on the new chapters, not back at the top of the page.
- Screen readers hear progress in steps of ten percent, which chapter a control belongs to, and "check start" with its chapter.

## 0.4.1

- Shorten the name to Chapter Desk.
- Say what happens to your transcript before you paste it, and exactly what saving keeps.
- Give the store icon the margin it needs.

## 0.4.0

- Find topic changes at several sizes at once. About twice as accurate as 0.3 on real podcasts, but it now always proposes chapters.
- Choose fewer or more chapters. This replaces the shortest chapter setting.
- Search lists the nearest parts when nobody said the exact words.
- Paste or drop a transcript to start. Offer other titles for each chapter. Redo.
- Accept recordings up to 12 hours, headings, and a few damaged caption lines.
- Correct the accuracy claims. The 0.3 figures came from spliced books and do not hold for podcasts.

## 0.3.0

- Find topic changes by meaning with a language model that ships inside the extension. Turn it off to use word matching.
- Fall back to word matching, with a note, if the model cannot run.
- The extension is now about 143 MB, or 85 MB zipped.

## 0.2.0

- Find topic changes by playing down words used throughout the episode, comparing up to four minutes on each side, keeping only peaks, and never looking past an accepted cut.
- Move each cut to the nearby line where the vocabulary turns.
- Import SRT, WebVTT and bracketed times, from paste or file, with line numbers in errors and warnings about gaps.
- Remove the repeats in YouTube's rolling WebVTT captions.
- Name chapters with phrases from the transcript, and show the lines they came from.
- Move, add, merge, delete and undo. Ask before replacing a list you have edited.
- Search phrases across lines, ignoring accents, with a small Hindi and English alias list.
- Check YouTube's chapter rules, download as text, and optionally save chapters on the device.
- Optionally play in the YouTube tab you came from.
- Support packaged episodes with a rights ledger. None are included.

## 0.1.0

- Prototype.
