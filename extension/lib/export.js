import {formatClockMs} from './time.js'

export const serialize = chapters => chapters.map(c => formatClockMs(c.startMs) + ' ' + c.title.replace(/\s+/g, ' ').trim()).join('\n')

// YouTube's rules for chapters in a description. Links and copying work without them.
export function creatorProblems(chapters, durationMs) {
  const out = [], sec = ms => Math.floor(ms / 1000)
  if (chapters.some(c => !c.title.trim())) out.push('Every chapter needs a title.')
  if (chapters.length < 3) out.push('YouTube needs at least three chapters.')
  if (chapters.length && sec(chapters[0].startMs) !== 0) out.push('The first chapter must start at 00:00. Add an opening chapter.')
  chapters.slice(1).forEach((c, i) => {
    if (sec(c.startMs) - sec(chapters[i].startMs) < 10) out.push('The chapter at ' + formatClockMs(chapters[i].startMs) + ' is shorter than 10 seconds.')
  })
  if (durationMs === undefined) out.push('Enter the video length to check the last chapter.')
  else if (chapters.length && sec(durationMs) - sec(chapters.at(-1).startMs) < 10) out.push('The last chapter is shorter than 10 seconds or starts after the video ends.')
  return out
}
