# How Chapter Desk works, and how to explain it

Read it with the code open. Each part goes: the idea, then the maths, then where it lives.

## 1. The path of one transcript

You paste text. `lib/import/` turns it into **cues**: `{id, startMs, text}`. `worker.js` groups cues into half-minute **bins**, asks the language model for one vector per bin, scores every bin edge as a possible chapter start, picks the best set, and names each part. `desk.js` draws the list.

Everything heavy runs in a **Web Worker**, a second thread. The page stays responsive, and Cancel can kill the thread outright.

## 2. Finding a topic change

**Idea.** While people stay on a topic they reuse its words. When the topic changes, the words before and after differ. So at each half-minute edge, compare the text on both sides. Low similarity suggests a change.

**Word weights.** "Just" appears everywhere and says nothing. "Gearbox" appears in one stretch and says a lot. The weight of a word found in *n* of *N* bins is

    weight = log((N + 1) / n)

With N = 100: a word in 90 bins gets log(1.12) = 0.11. A word in 5 bins gets log(20.2) = 3.0. Words in only one bin get 0, because they cannot link two bins. This is the IDF half of TF-IDF. It needs no list of filler words, so it works the same in Hindi. (`score.js`, `topicWeights`)

**Cosine similarity.** Each side becomes a list of numbers, one per word. Cosine measures the angle between two lists:

    cos(a, b) = (a · b) / (|a| |b|)

Example: left = {engine 2, turbo 1}, right = {engine 1, flour 2}. The dot product is 2×1 = 2. The lengths are √5 and √5. Cosine = 2/5 = 0.4. No shared words gives 0. (`score.js`, `similarity`)

**Meaning.** Words miss "car" against "vehicle". The model, multilingual-e5-small, turns each bin into 384 numbers so that similar meanings point the same way. The same cosine then compares meanings. (`encoder.js`, `semantic.js`)

**Centring.** Every bin of one podcast sounds alike to the model, so raw cosines are all high. Subtracting the episode's average vector removes what they share and leaves what differs. (`topics.js`, `spanSums`)

**Several scales.** A story may last two minutes or twenty. We compare 1, 2 and 4 minutes on each side (`REACH = [2, 4, 8]` bins) and average.

**Words that arrive and leave.** A new topic brings words that then stay in use, and drops old ones. `comingsAndGoings` adds up the weights of words arriving or leaving at each edge.

**One scale for all.** These measurements have different units. Each is turned into a z-score: subtract its mean, divide by its standard deviation. 0 is ordinary for this episode and 1 is one deviation above. The final score is the plain average of eight z-scores (five without the model).

**Why no trained weights?** We trained a logistic regression on the same measurements, leaving one show out each time. It reached 39% against 38% for the plain average. The plain average has nothing to overfit and is easy to explain, so it shipped.

## 3. Choosing the chapters

Taking the top ten scores would pick neighbours of the same change. We want the set with the highest total score where every pair is at least 90 seconds apart.

This is **dynamic programming**, the weighted interval scheduling problem. Walk through the places in time order. At each one, the best total is the larger of:

- skip it: the best total so far
- take it: its value plus the best total among places at least 90 seconds earlier

Each place is subtracted by a "bar". A higher bar means fewer chapters. `choosePlaces` bisects the bar until the count matches the reader's setting (about 5, 10 or 18 an hour). A fixed floor of 0.5 means even talk is not split. (`topics.js`)

## 4. Naming a chapter

Collect phrases of one to four words that occur in at least two lines. Score each by word weight and by how often it is said *here* compared with *everywhere*. Skip plain words and contractions. Prefer phrases with capitals in mid-sentence, which are usually names. Join up to three. (`labels.js`)

Titles only reuse words from the transcript. That is why they are never invented, and also why they are not elegant.

## 5. Search

First an exact phrase search over the whole text, including phrases that run across lines. If nobody said the phrase, `closest` ranks half-minutes with BM25: rare words count more, repeats count less each time, and a word said in the half-minute before or after counts a little. Filler words in the question are ignored and English word endings are joined. On real chapter titles used as queries, exact search found nothing 85–88% of the time. With exact matches and ranking together, the right part comes first for 70% of held-out titles.

## 6. Running a model in a browser

- **ONNX** is a file format for models. **ONNX Runtime Web** runs it as **WebAssembly**, near-native code in the browser sandbox.
- **Quantized to 8 bits (q8)**: weights are stored as small integers, about a quarter of the size, with a small loss.
- **Mean pooling**: the model gives one vector per token. Averaging them gives one per passage.
- **Threads** need `SharedArrayBuffer`, which needs the page to be cross-origin isolated. That is what the COOP and COEP lines in the manifest do.
- **CSP** `connect-src 'self'` stops the page from sending anything anywhere. The privacy claim is enforced by the browser as well as promised.

## 7. Measuring it

A guess is right if it lies within 30 seconds of a publisher's chapter, one guess per chapter.

    precision = right guesses / guesses
    recall    = right guesses / real chapters
    F1        = 2PR / (P + R)

Example: 10 real chapters, 8 guesses, 4 right. P = 0.5, R = 0.4, F1 = 0.44.

- **Held-out data**: settings were chosen on some shows and scored on others.
- **Baseline**: a chapter every six minutes gets 17%. A score means nothing without this.
- **Ceiling**: two people marking the same episode would not agree fully either. We have not measured that yet. `eval/annotate.html` exists to do so.

## 8. The mistake worth telling

Version 0.3 reported 64–89%. That test glued together chapters of different books. The joins were far sharper than any change in real talk. On real podcasts 0.3 scored 11–15%, below evenly spaced chapters. The code was right and the test was wrong. The rebuilt test uses 106 real episodes from eight shows.

## Thirty questions

1. **What does it do?** Turns a timed transcript you supply into editable, searchable chapters, on your device.
2. **Does it work on any YouTube video?** No. You must supply the transcript. YouTube's API only gives captions to people who can edit the video, and its terms forbid automated collection.
3. **Why not read the transcript panel from the page?** It risks breaking YouTube's terms and store policy. The gain is a few clicks, and the risk is losing the extension.
4. **How accurate is it?** On held-out real shows, F1 within 30 s is 30–38%. Even spacing gets 17%. It is a draft, not an answer.
5. **Why is that low?** Talk drifts, publishers' choices are partly taste, and a half-minute model sees no structure or intent.
6. **Why not a large language model?** It would do better, but means sending transcripts to a server or a multi-gigabyte download. Both break the premise. Chrome's built-in Summarizer does not support Hindi.
7. **What does the embedding model add?** One to four points of F1 on held-out shows, for 143 MB. That is hard to justify, and I would say so.
8. **What is an embedding?** A list of numbers placed so that texts with similar meaning are close.
9. **Why cosine and not distance?** Direction carries the meaning. Length mostly reflects how much text there is.
10. **Why centre the vectors?** All parts of one show are similar. Subtracting the average exposes the differences.
11. **Why half-minute bins?** Short enough to place a cut, long enough to hold a topic's words. Finer placement was tested and gave no gain.
12. **Why z-scores?** They let unlike measurements be averaged, and adapt to each episode.
13. **What do z-scores cost you?** Every episode has some highest point, so a talk on one topic still gets cuts. We tested whether raw scores could tell. They could not (AUC 0.38, where 0.5 is guessing).
14. **What is the complexity?** Scoring is linear in length times vector size. Choosing is about n × neighbours within 90 s, repeated 24 times. The model takes nearly all the time.
15. **Why dynamic programming and not greedy?** Greedy can take a strong place that blocks two good ones. DP finds the best total.
16. **What bug did tests catch there?** With several equal scores, raising the bar dropped them all at once and gave no chapters. Now ties are kept up to the limit.
17. **How did you avoid tuning on the test set?** Settings came from development shows. Held-out shows were scored after they were fixed. The three episodes 0.3 could not open were added to both sets later, without changing settings.
18. **Is your reference data ground truth?** No. It is publishers' chapters, some probably machine-assisted. I call them references.
19. **What about the estimated times?** Changelog transcripts have a time only every minute or so. The words between are spread evenly. Median error is about 8 s, so they are reported apart.
20. **How does it handle Hinglish?** Word weights need no language list and the model is multilingual. In a small invented test the model ranked topic changes above language switches in 12 of 12 cases, words in 4 of 12. Both still also cut at the switches. There is no real Hindi benchmark.
21. **Why a worker?** Minutes of computation on the main thread would freeze the page. A worker can also be cancelled.
22. **What if you press Generate twice?** Each job has an ID. The old worker is stopped, and late messages with an old ID are ignored.
23. **What if the model fails?** Word matching runs instead and the page says so. That is tested by deleting the model and by killing the worker.
24. **What permissions does it need?** `activeTab`, used on click. `storage` only if you press Save, and it is given back when you delete everything.
25. **How do you prevent script injection?** Text is only ever set as text, never as HTML, and the CSP blocks inline scripts. A test pastes an `<img onerror>`.
26. **How do you know nothing is sent out?** The CSP blocks it, the package check rejects network calls in our code, and a browser test records requests.
27. **How is the model file trusted?** It is pinned by version and SHA-256 in `scripts/model-files.json`.
28. **How do search results work when nothing matches?** They are ranked by shared, weighted words and labelled as a guess, not a match.
29. **Did you try semantic search?** Yes. It put the right part first about 4–5 points more often than ranked words, but needs the model kept in memory. It was not shipped.
30. **What would you do next?** Measure how far two people agree, then watch five listeners use it. If they mostly search, drop the model and make a small search tool.
