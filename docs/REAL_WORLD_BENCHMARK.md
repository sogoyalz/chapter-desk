# How well does it do on real podcasts?

**Not well enough to trust unseen.** About a third of its chapters match the publisher's within 30 seconds. That is about twice as good as version 0.3 or as chapters placed every six minutes.

F1 within 30 s. Settings were chosen on development shows, then scored on held-out shows.

| Held-out set | Every 6 min | Every 3 min | 0.1 | 0.3 words | 0.3 model | 0.4 words | **0.4 model** |
|---|---:|---:|---:|---:|---:|---:|---:|
| 17 episodes with caption times (45 h) | 17% | 23% | 3% | 15% | 15% | 29% | **30%** |
| 36 episodes with estimated times (42 h) | 17% | 25% | 1% | 13% | 11% | 34% | **38%** |

| 0.4 model, held-out | ±10 s | ±15 s | ±30 s | ±60 s | Precision | Recall | Median / P90 error | False per hour | Missed per hour |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Caption times | 16% | 21% | 30% | 44% | 28% | 31% | 16 / 50 s | 5.8 | 5.0 |
| Estimated times | 19% | 24% | 38% | 50% | 48% | 32% | 16 / 43 s | 3.4 | 8.1 |

Precision and recall are at ±30 s. Errors, false and missed counts use matches within 60 s. At ±60 s, chapters every three minutes score 41% and 45%, so most of our advantage is in placing starts closely with far fewer chapters.

- **By length:** 35% under one hour, 37% at 1–2 h, 29% over 2 h. The longest are all No Agenda, so this mixes length with show.
- **By show (held-out):** Changelog & Friends 39%, Go Time 39%, Ship It 37%, No Agenda 30%, Podcasting 2.0 29%.
- **How many chapters:** "Fewer" gives 2.3 and 1.4 false per hour, at 27% and 29% F1. "More" gives 32% and 41%.
- **Does the score mean anything?** On development shows, the strongest fifth of cuts were right 73% of the time (estimated times) and 36% (caption times). For the weakest fifth: 40% and 22%. "Check start" uses this.

## The data

106 English episodes, 168 hours, eight shows, 1,822 publisher chapters. `eval/dataset.json` lists each one with source, licence, length, density and split. No transcript is in the repository.

| Kind | What we have |
|---|---|
| Human ground truth | **None yet.** `eval/annotate.html` makes it, `eval/real-run.mjs` scores it separately |
| Publisher chapters | All 106. Changelog's are written by editors. No Agenda's and Podcasting 2.0's look machine-assisted |
| Synthetic | Invented talk and spliced books, in `eval/report.json`. Never mixed with the above |

Limits to keep in mind:

- No real Hindi or Hinglish episode. We found no open long recording with timed text.
- Six of the eight shows are about software.
- Changelog times are estimated between sparse stamps. Hiding every other stamp gave a median error of 7.9 s and a P90 of 73 s.
- No Agenda and Podcasting 2.0 are in both splits, separated by date. The other six shows are in one split only.
- The held-out sets were scored with 0.3 before 0.4 was designed, and again after one bug fix and after adding three episodes that 0.3 could not open. Settings did not change.

## Synthetic sets

On spliced books, word matching went from 75% to 64% (long topics) and 70% to 68% (short). On one unbroken book it now makes 10 false cuts an hour, up from 2.7. That is the price of finding changes in real talk: 0.4 always proposes chapters. It cannot tell when a recording has only one topic. The 89% that 0.3 advertised came from this set and did not carry over to podcasts.

## Titles

Titles were made for the publisher's own sections and compared with the publisher's titles, on held-out shows.

| | 0.3 | 0.4 |
|---|---:|---:|
| Shares a telling word with the publisher's title | 29% | 30% |
| Can be matched to its own chapter among all in the episode | 34% | 35% |
| One of six offered phrases shares a telling word | – | 38% |

Contractions and small talk are gone, but the measured gain is about one point. Nobody has judged usefulness yet.

## Search

Publisher titles used as queries on held-out shows (771). Right means inside that chapter, or up to 30 s before it.

| | First result | In first five |
|---|---:|---:|
| 0.3 exact search | 11% | 13% |
| **0.4, ranked words** | 60% | 81% |
| Meaning (not shipped) | 65% | 87% |
| Words and meaning (not shipped) | 66% | 87% |
| Chance | 8% | 26% |

Real queries may use other words than an editor who heard the episode, so expect less in use.

### 0.4.3: whole questions

`eval/search.mjs` scores what the page shows, exact matches included. It counts more titles than the table above, so compare only within this one. First result / in first five:

| | Before | After |
|---|---:|---:|
| Development titles (716) | 63% / 81% | 65% / 83% |
| Development questions (18, one lecture) | 72% / 94% | 83% / 100% |
| **Held-out titles (809)** | 67% / 84% | 70% / 86% |
| **Held-out questions (26, two lectures)** | 77% / 85% | 73% / 88% |

- The gain is small. On held-out questions it is one or two questions either way, which is no real change.
- The change began with one failed question, "why coming second can feel worse than coming third". It went from 7th to 4th. The list of all-purpose verbs was kept partly because it helped that question, so it is not independent evidence. "coming second" alone still misses: the lecturer says "silver medalist".
- Ranking by words and meaning together put the right part in the first five about 2 points more often on development titles, but moved that question down and must wait for the model. Not shipped.
- The questions and their answers were written by the project, from outlines, before the search was changed.

## Speed and memory

Packaged build, Chrome for Testing 156, 10-core Mac, one run each on a real No Agenda transcript. Slower computers were not tested.

| Length | Words only | With the model | Processor time |
|---|---:|---:|---:|
| 5 min | 0.03 s | 1.3 s | 3 s |
| 15 min | 0.04 s | 1.8 s | 5 s |
| 30 min | 0.11 s | 3.3 s | 12 s |
| 1 h | 0.09 s | 4.8 s | 17 s |
| 2 h | 0.10 s | 9.3 s | 35 s |
| 3 h | 0.12 s | 13.4 s | 52 s |
| 5 h | 0.25 s | 22.5 s | 89 s |

- First run in a new browser: 1.3 s for five minutes, model loading included.
- Memory of the page: 185 MB idle, about 1.1 GB at its peak in a fresh browser (four runs), up to 1.8 GB when runs follow each other, about 540 MB five seconds after.
- Six runs in a row did not make it grow.
- ZIP 89 MB, 143 MB installed (disk use).

## Repeat it

    python3 eval/build-real.py <changelog feed.xml> <clone of thechangelog/transcripts>
    node experiments/embed-real.mjs dev eval/private/vectors <transformers.js> <model cache>
    node experiments/embed-real.mjs held-out eval/private/vectors <transformers.js> <model cache>
    node eval/real-run.mjs --json eval/real-report.json
    node experiments/search.mjs held-out <transformers.js> <model cache>
    node eval/search.mjs held-out
