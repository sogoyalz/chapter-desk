export const MAX_CHAPTERS = 40

// Takes the strongest cut, then repeats. scorer(i, fromMs, toMs) scores bin i.
export function selectCuts(cues, bins, scorer, {gapMs, threshold, peakMs = 0, walls = false}) {
  const cuts = [{startMs: cues[0].startMs, score: null}], lastStart = cues.at(-1).startMs
  const all = bins.map((bin, i) => ({i, startMs: bin.startMs, score: scorer(i)})).filter(x => x.score !== null)
  let open = all.filter((x, n) => x.score >= threshold && isPeak(all, n, peakMs) && lastStart - x.startMs >= gapMs - 30000)
  const far = x => cuts.every(cut => Math.abs(cut.startMs - x.startMs) >= gapMs)
  open = open.filter(far)
  while (open.length && cuts.length < MAX_CHAPTERS) {
    const best = open.reduce((a, b) => b.score > a.score ? b : a)
    cuts.push({startMs: best.startMs, score: best.score})
    open = open.filter(far)
    if (!walls) continue
    // A window reaching past an accepted cut mixes two topics, so score again
    // using only the text between the neighbouring cuts.
    open = open.map(x => {
      const from = Math.max(0, ...cuts.filter(c => c.startMs < x.startMs).map(c => c.startMs))
      const to = Math.min(Infinity, ...cuts.filter(c => c.startMs > x.startMs).map(c => c.startMs))
      return from !== best.startMs && to !== best.startMs ? x : {...x, score: scorer(x.i, from, to)}
    }).filter(x => x.score !== null && x.score >= threshold)
  }
  return cuts.sort((a, b) => a.startMs - b.startMs)
}

// A wide window also raises the slopes beside a real change. Keep the tops only.
function isPeak(all, n, peakMs) {
  for (const step of [-1, 1])
    for (let j = n + step; all[j] && Math.abs(all[j].startMs - all[n].startMs) <= peakMs; j += step)
      if (all[j].score > all[n].score) return false
  return true
}
