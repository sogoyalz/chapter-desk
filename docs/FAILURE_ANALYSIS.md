# What failed, and what was done

| ID | Severity | What happened | Cause | Status | Evidence |
|---|---|---|---|---|---|
| F-01 | High | 3 of 34 real caption files were refused | Times like `00:31:60,000`, one unreadable line, recordings over 6 h | Fixed | `tests/import.test.mjs` |
| F-02 | Medium | A heading above the transcript caused an error | Text before the first time was refused | Fixed | same |
| F-03 | Medium | "7:30 tonight" in speech was read as a time | Any time at a line start counted | Fixed | same |
| F-04 | **Critical** | On real podcasts 0.3 did no better than even spacing (11–15% F1) | Tuned on spliced books, where changes are sharp. It hardly ever cut real talk | Improved to 30–38%. Target 75% **not met** | `eval/real-report.json` |
| F-05 | **Critical** | The README claimed 64–89% accuracy | The test did not resemble podcasts | Corrected | `README.md` |
| F-06 | High | Search found nothing for 85–88% of topic queries | Exact phrases only | Fixed: ranks nearest parts, labelled as such | `experiments/search.mjs`, unit test |
| F-07 | Medium | Titles such as "Ll address", "Am · load · guys" | Split contractions, rare small words | Improved. Titles are still weak | unit test |
| F-08 | High | Several equally strong changes gave no chapters | Raising the bar dropped ties together. Found in 0.4 before release | Fixed | "chapter count follows the setting" |
| F-09 | Medium | Memory peaks at about 1.1 GB, or up to 1.8 GB when runs follow each other closely | The model runtime. Smaller batches made no difference in eight fresh runs | **Open.** Freed after a run, no growth over six runs. Turning the model off avoids it | `tests/performance.py` |
| F-10 | High | One-topic recordings are cut about 10 times an hour | Scores are relative to the episode. Raw scores could not tell (AUC 0.38) | **Open.** Use "Fewer", or delete | `eval/report.json` |
| F-11 | Medium | A language switch looks like a topic change | Words and vectors both shift | **Open.** The model ranks real changes higher (12 of 12), but both still cut | `experiments/languages.mjs` |
| F-12 | Low | The toolbar test sometimes timed out | It clicked before the background script was ready, just after install | Test fixed. A second click always worked | `tests/toolbar.py` |
| F-14 | Medium | On Windows, `npm run setup` failed and `npm test` ran nothing but reported success | Node cannot start npm's script there, and quotes are read differently | Fixed | `.github/workflows/test.yml` |
| F-15 | Medium | After making chapters, keyboard focus went back to the top of the page | The button in use was hidden | Fixed | `tests/accessibility.py` |
| F-13 | **Critical** | Most viewers have no transcript to paste | YouTube gives captions only to people who can edit the video | **Open. Cannot be fixed by code** | `docs/IMPROVEMENTS.md` |
