const STOP = new Set('a an and as at are be by for from in it is of on or that the this to was with you we i so hai hain ka ki ke ko aur mein toh bhi ye hai haan ab ek aur है और का की के में तो'.split(' '))

export const isStop = word => STOP.has(word) || word.length < 2
export const words = text => text.normalize('NFC').match(/[\p{L}\p{M}\p{N}]+/gu) || []
export const terms = text => words(text.toLowerCase()).filter(word => !isStop(word))

export function counts(tokens) {
  const map = new Map()
  for (const token of tokens) map.set(token, (map.get(token) || 0) + 1)
  return map
}
