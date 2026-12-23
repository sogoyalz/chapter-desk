# Status, 23 December 2026

Version 0.4.0, on the branch `real-world-review`. Not merged into `main` or released. The public release is 0.3.0, and its README and release notes now carry the corrected accuracy figures.

| Feature | Status | Evidence |
|---|---|---|
| Read pasted text, SRT and WebVTT | ✅ | Unit tests, 106 real transcripts |
| Search: exact, then nearest parts | ✅ | 771 held-out queries |
| Edit, add, merge, delete, undo, redo | ✅ | Browser tests |
| Copy, download, creator check | ✅ | Browser tests with a simulated clipboard |
| Save, reopen, delete | ✅ | Browser tests, with restart and update from 0.3 |
| Runs offline, sends nothing | ✅ | Browser test, security policy |
| Falls back when the model fails | ✅ | Model removed, worker killed |
| Finding chapters | 🟡 | 30–38% F1 on held-out shows |
| Titles | 🟡 | 35% can be matched to their chapter |
| Playing a chapter on YouTube | 🟠 | Tested against a fake YouTube page only |
| Hindi and Hinglish | 🟠 | Invented examples only |
| Screen reader, zoom, everyday Chrome | 🟠 | Not tested by a person |
| Recognising a one-topic recording | 🔴 | Always proposes chapters |
| Getting transcripts for any video | 🔴 | Not possible within the rules |
| Semantic search | ⚪ | Measured, not shipped |
| Tests with real users | ⚪ | Kit ready in `PRODUCT_VALIDATION.md` |

✅ works · 🟡 works, weak · 🟠 not verified for real · 🔴 does not work · ⚪ not built or not started

**Tests:** 61 unit tests and three browser suites pass on the packaged ZIP in Chrome for Testing 156.
