# What changed in 0.4, and what was tried

## Shipped

| Change | Effect |
|---|---|
| Topic scoring at three sizes, with centred vectors and words that arrive or leave | Held-out F1 15 → 30% and 11 → 38% |
| Choice of fewer, normal or more chapters | Replaces "shortest chapter", which people cannot judge |
| Nearest parts when no exact match | Right part first: 11 → 60% |
| Paste or drop starts the work | Two fewer clicks |
| Up to six other titles per chapter, redo | Fixes a bad title in one click |
| Tolerant import, up to 12 hours | All 34 real caption files open |

## Tried and rejected

| Idea | Result |
|---|---|
| Trained weights | 39% against 38% for a plain average on development shows. Not worth the risk of overfitting |
| Moving each cut to the best line | No gain at any distance. The 0.3 step was removed too |
| English marker words ("so", "next up") | No gain, and tied to one language |
| Choosing titles with the model | Up to 3 points on 404 chapters, near noise. Costs time |
| Smaller model batches | Same memory, about a tenth faster. Kept for speed only |
| Semantic search | 4–5 points more than ranked words. Needs the model kept in memory |

Ablation, development shows, average F1 at 12 chapters an hour: everything 39%, model and words without depth 38%, words only 35%.

**Is the model worth 143 MB?** It adds 1 to 4 points on held-out shows. That is a weak case. A words-only version would be under 200 KB, instant, and would not need 1 GB of memory.

## Ways to get a transcript

| Way | Allowed? | Verdict |
|---|---|---|
| Paste, drop or choose a file | Yes | **Built** |
| Captions through YouTube's API | Only for people who can edit the video ([docs](https://developers.google.com/youtube/v3/docs/captions/download)) | Possible later for creators. Needs sign-in and Google's review |
| Collect captions automatically | No. YouTube's [terms](https://www.youtube.com/static?template=terms) forbid automated access | Rejected |
| Podcast feeds with transcripts | Yes | 24 of 197 recent items from Apple's top charts had one. Needs network access. Not now |
| Agreements with creators | Yes | The catalogue code exists and is empty. Needs people, not code |
| Licensed transcript services | Yes | Costs money and sends data out |
| Transcribe on the device | Only with a file the user has | Viewers do not have the file |

**Universal automatic chapters for YouTube are not achievable within the rules.**
