# Does anyone need this?

Nobody outside the project has used it yet. Everything here is a plan to find out, except the counts marked *measured*.

## The problem

A listener wants one part of a two-hour podcast: the bit about X. Without chapters they drag the bar, or open YouTube's transcript and search for an exact word.

| Step | Transcript panel | Chapter Desk |
|---|---|---|
| Get the text | Open the panel | Find a transcript elsewhere, copy it |
| Start | Type a word | Click the extension, paste once *(measured: 0.3 needed two more clicks)* |
| Find | Exact words | Exact words, then nearest parts, or read chapters |
| Go | Click | Click |

**The honest gap:** for most videos the listener has no transcript to paste. In a survey of recent items from four Apple top charts, 24 of 197 items came with a timed transcript. Chapter Desk helps after a step that YouTube already does in one click.

## Positioning

| Option | For | Against | View |
|---|---|---|---|
| A. Chapters for any YouTube video | Largest audience | Cannot be done within the rules | Drop |
| B. Chapter drafts for creators | They own the transcript and need chapters in the description | YouTube offers automatic chapters. About a third of our starts are right | Possible. Test with 3 creators |
| C. Find the part about X in a transcript you have | Search puts the right part in the first five about 80% of the time *(measured)* | Needs a transcript | **Best evidence** |
| D. Private transcript tool for lectures and meetings | Users own the text. Privacy matters | Strong competitors | Test after C |
| E. Portfolio project | Real measurements, real constraints | Not a business | True today |

## Test 1: first five minutes (5 people)

Give them the extension, a video and its transcript file. Say only: "Find where they talk about ___." Do not help.

Record: time to first chapter list, time to the right moment, wrong clicks, first thing they say. Pass: 4 of 5 reach the right moment within five minutes without help.

## Test 2: against ordinary search (same 5 people)

Six questions, two episodes. Half use Chapter Desk, half use YouTube's transcript panel, then swap. Write questions in your own words *before* reading the transcript, and avoid the exact phrase used.

Time from reading the question to playing within 30 seconds of the answer. Stop at three minutes and count a failure. Time saved = median panel time − median Chapter Desk time, **including** time spent getting the transcript, reported with and without it.

Pass: at least 85% success, and faster even with the transcript step included.

## Test 3: would they come back?

Leave it installed for two weeks. On day 14 ask: how many times did you open it, for what, what did you do instead the other times? Pass: 2 of 5 used it three times or more unprompted.

## Observation sheet

`Person | Task | Method | Start | Found | Right? | Wrong clicks | Said aloud | Gave up because`

## Questions afterwards

1. When did you last look for a part of a long video? What did you do?
2. What did you expect the chapters to be?
3. Which titles were useless? Which were misleading? (Mark each: useful, vague, wrong.)
4. Did you trust it? What changed that?
5. Would you have looked for a transcript yourself?
6. What would you miss if it were gone?

Do not ask "do you like it?"

## Marking episodes (about 40 minutes each)

1. Open `eval/annotate.html` through a local server: run `npx http-server .` or `python3 -m http.server`, then visit `/eval/annotate.html`.
2. Choose a file from `eval/private/real/`. Do not look at its chapters first.
3. Click each line where a new topic starts and name it. Save.
4. Put the file in `eval/private/human/` and run `node eval/real-run.mjs`.

Start with one short episode marked by two people. How far they agree is the real ceiling for the accuracy target.
