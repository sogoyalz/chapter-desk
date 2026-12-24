# Status, 23 December 2026

Version 0.4.2. The latest GitHub release may be older. Not in the Chrome Web Store.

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
| Playing a chapter on YouTube | ✅ | The owner tried 0.4.1 on real YouTube. Automated tests use a fake page |
| Hindi and Hinglish | 🟠 | Invented examples only |
| Accessibility | 🟡 | Automated checks pass: axe-core, keyboard only, 200% and 400% zoom, high contrast. No person has tried a screen reader |
| Recognising a one-topic recording | 🔴 | Always proposes chapters |
| Getting transcripts for any video | 🔴 | Not possible within the rules |
| Semantic search | ⚪ | Measured, not shipped |
| Tests with real users | ⚪ | Kit ready in `PRODUCT_VALIDATION.md` |

✅ works · 🟡 works, weak · 🟠 not verified for real · 🔴 does not work · ⚪ not built or not started

**Tests:** 61 unit tests and three browser suites run on GitHub for every push, on Linux and Windows with a current Chromium, and on Linux with Chrome 122, the oldest version allowed. A script cannot press the toolbar button in Chrome 122, so there the button itself and same-tab play are not covered. macOS is tested by hand.
