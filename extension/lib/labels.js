import {isStop} from './tokenize.js'
import {LIMITS} from './schema.js'

// Words that are real speech but never name a topic. Titles only: they still
// count when looking for topic changes.
const PLAIN = new Set(`about above across actually after again against ago ahead all almost along already alright also although always am
among another any anybody anymore anyone anything anyway around ask asked away back bad basically because been before being believe best better
between big bit both bring bunch but call called came can cannot care come comes coming cool could couple course day days definitely did different do
does doing done down each easy either else end enough especially even ever every everybody everyone everything exactly example fact far feel few
figure find fine first folks forget four five found full gave get gets getting give given go goes going gone gonna good got gotta great guess guy guys had half
happen happened happening happens hard has have having he hear heard hello help helps her here hey hi him his hold honestly hope how however huge hundred
idea if inside instead into its itself just keep kind knew know known last later least leave left less let like likely line literally little long look looked looking looks lot
lots love made make makes making many matter may maybe me mean means might mind minute minutes moment month months more morning most move
much must my myself name need needs never new next nice nine no nobody none nope not nothing now number obviously off often oh ok okay old once one ones
only or other others our out over own part people perfect perhaps person pick place please point possible pretty probably problem put question quick quickly quite
rather read ready real really reason right run runs said same saw say saying says second see seem seems seen sense set seven several she should show side since
six small some somebody somehow someone something sometimes somewhere soon sorry sort sounds start started still stop stuff such super sure take taken takes taking
talk talked talking tell ten twenty thirty forty fifty than thank thanks their them themselves then there these they thing things think thinking third those though thought thousand
three through time times today together told tomorrow tonight too took totally tried true try trying turn two type under understand until up us use used uses using
usually very wait walk want wanted wants watch way ways week weeks well went were what whatever when where whether which while who whole why will
wish within without word words work worked working works world would wow wrong yeah year years yep yes yesterday yet you your yourself
aap aapko abhi accha achha achchha apna apne apni are bahut bas bohot chahiye diya dekho gaya gayi hoga hota hote hoti hua hue hui hum humko hun iska iske iski jab jaise jo
kaafi kaise kar karke karna karta karte karti kaun kiya koi kuch kya kyon kyun lekin liye log logon main matlab mera mere meri mujhe na nahi nahin par phir raha rahe rahi sab sabhi samajh
sirf tab tha thae thi thoda tum un unka unke unki usko uska uske uski wahi waise wala wale wali woh wo yaar yah yahan yaha yahi yeh
अच्छा अपना अपनी अपने अब अभी आप आपको इस इसके उस उसके एक ऐसा कर करके करते करना कि किया किसी कुछ कैसे कोई क्या क्यों गई गए गया चाहिए जब जैसे जो ठीक तक तब तो था थी थे दिया नहीं पर फिर बस बहुत बात भी मतलब मुझे मैं यह यहाँ या ये रहा रही रहे लिए लेकिन लोग वह वहाँ वाला वाली वाले वो सब सभी साथ से हम हमें हाँ हाल ही हुआ हुई हुए हूँ हो होता होती होते`.split(/\s+/))
const NUMBER = /^[\p{N}]+$/u
const words = text => text.normalize('NFC').match(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}]+)*/gu) || []
const base = word => word.toLowerCase().replace(/['’]s$/, '')

// Phrases that could name each section, best first. A good one is said often
// here and seldom elsewhere.
export function phrasesFor(sections, weights) {
  const lists = sections.map(section => candidates(section.cues, weights)), everywhere = new Map()
  for (const list of lists) for (const c of list.values()) everywhere.set(c.key, (everywhere.get(c.key) || 0) + c.cueIds.length)
  return lists.map(list => [...list.values()]
    .map(c => ({...c, text: wording(c), rank: c.score * c.cueIds.length / everywhere.get(c.key)}))
    .filter(c => sections.length < 3 || c.cueIds.length * 3 >= everywhere.get(c.key))
    .sort((a, b) => b.rank - a.rank || a.first - b.first).slice(0, 24))
}

// Titles only ever reuse words from the section's own cues.
export function labelSections(sections, phrases) {
  const used = new Set()
  return phrases.map((ranked, i) => {
    let picked = pick(ranked)
    if (picked.length && used.has(title(picked))) picked = pick(ranked.filter(c => !picked.includes(c)))
    if (!picked.length) return {title: 'Section ' + (i + 1), evidenceIds: sections[i].cues.slice(0, 1).map(c => c.id)}
    used.add(title(picked))
    return {title: title(picked), evidenceIds: [...new Set(picked.map(c => c.cueIds[0]))].sort((a, b) => a - b)}
  })
}

function candidates(cues, weights) {
  const found = new Map()
  cues.forEach((cue, order) => {
    const raw = words(cue.text), low = raw.map(base)
    const value = low.map(w => isStop(w) || PLAIN.has(w) || NUMBER.test(w) ? 0 : weights.get(w) ?? 0)
    for (let i = 0; i < low.length; i++) for (let n = 1; n <= 4 && i + n <= low.length; n++) {
      const part = low.slice(i, i + n), w = value.slice(i, i + n)
      if (!w[0] || !w.at(-1)) continue
      const key = part.join(' ')
      let c = found.get(key)
      if (!c) found.set(key, c = {key, parts: part, count: 0, names: 0, cueIds: [], forms: new Map(), first: order, weight: Math.sqrt(w.reduce((a, b) => a + b * b, 0))})
      c.count++
      // A capital in the middle of a sentence usually marks a name.
      if (i && /^\p{Lu}/u.test(raw[i]) && /^\p{Lu}/u.test(raw[i + n - 1])) c.names++
      if (c.cueIds.at(-1) !== cue.id) c.cueIds.push(cue.id)
      const form = raw.slice(i, i + n).join(' ').replace(/['’]s$/, '')
      c.forms.set(form, (c.forms.get(form) || 0) + 1)
    }
  })
  for (const [key, c] of found) {
    if (c.cueIds.length < 2) { found.delete(key); continue }
    c.score = c.weight * Math.log1p(c.cueIds.length) * (c.first < cues.length / 4 ? 1.2 : 1) * (c.names * 2 > c.count ? 1.3 : 1)
  }
  return found
}

function pick(ranked) {
  const out = [], used = new Set()
  for (const c of ranked) {
    if (c.rank < ranked[0].rank / 2) break
    // "payment" and "payments" say the same thing.
    const stems = c.parts.map(p => p.length > 3 ? p.replace(/s$/, '') : p)
    if (stems.some(p => used.has(p))) continue
    stems.forEach(p => used.add(p))
    out.push(c)
    if (out.length === 3) break
  }
  return out
}

const wording = c => [...c.forms].sort((a, b) => b[1] - a[1])[0][0]

function title(picked) {
  return picked.map(c => c.text).join(' · ').slice(0, LIMITS.title).replace(/^\p{Ll}/u, x => x.toUpperCase())
}
