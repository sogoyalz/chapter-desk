// Does a change of language look like a change of topic? Hand-written, synthetic
// lines: enough to show a weakness, not to prove an accuracy.
// node experiments/languages.mjs <runtime> <model cache>
import {createEncoder} from './encoder.js'
import {makeBins} from '../extension/lib/bins.js'
import {passages} from '../extension/lib/semantic.js'
import {findCuts} from '../extension/lib/engine.js'
import {topicScores} from '../extension/lib/topics.js'

const LINES = {
  cooking: {
    en: ['Heat the oil and add the onions', 'Fry the onions until they turn golden', 'Now put in the tomatoes and salt', 'The masala is ready when the oil separates', 'Wash the rice and soak it for half an hour', 'Add the rice and water to the pot', 'Cook it on a low flame with the lid on', 'Serve the rice hot with curd'],
    hi: ['तेल गरम करो और प्याज डालो', 'प्याज को सुनहरा होने तक भूनो', 'अब टमाटर और नमक डाल दो', 'जब तेल अलग हो जाए तो मसाला तैयार है', 'चावल धोकर आधा घंटा भिगो दो', 'बर्तन में चावल और पानी डालो', 'ढक्कन लगाकर धीमी आंच पर पकाओ', 'गरम चावल दही के साथ परोसो'],
    mix: ['Pehle oil garam karo aur onion daalo', 'Onion ko golden hone tak fry karna hai', 'Ab tomato aur namak daal do', 'Jab tel alag ho jaye toh masala ready hai', 'Rice ko wash karke aadha ghanta soak karo', 'Pot mein chawal aur paani daalo', 'Lid laga ke low flame pe pakao', 'Garam chawal dahi ke saath serve karo'],
  },
  cricket: {
    en: ['The captain won the toss and chose to bat', 'The opener hit three fours in the first over', 'Then the spinner took two quick wickets', 'The run rate dropped in the middle overs', 'He reached his century with a six', 'The bowlers struggled with the wet ball', 'They needed twelve runs from the last over', 'The team won the match by four wickets'],
    hi: ['कप्तान ने टॉस जीतकर बल्लेबाजी चुनी', 'ओपनर ने पहले ओवर में तीन चौके मारे', 'फिर स्पिनर ने जल्दी दो विकेट ले लिए', 'बीच के ओवरों में रन रेट गिर गया', 'उसने छक्का मारकर शतक पूरा किया', 'गीली गेंद से गेंदबाज परेशान थे', 'आखिरी ओवर में बारह रन चाहिए थे', 'टीम ने चार विकेट से मैच जीत लिया'],
    mix: ['Captain ne toss jeeta aur batting li', 'Opener ne pehle over mein teen chauke maare', 'Phir spinner ne jaldi do wicket le liye', 'Middle overs mein run rate gir gaya', 'Usne six maar ke century poori ki', 'Wet ball se bowlers pareshan the', 'Last over mein barah run chahiye the', 'Team ne chaar wicket se match jeet liya'],
  },
}
const [runtime, cacheDir] = process.argv.slice(2), {encode} = await createEncoder({runtime, cacheDir})
const tally = {}
for (const [a, b] of [['cooking', 'cricket'], ['cricket', 'cooking']]) for (const [x, y] of [['en', 'hi'], ['hi', 'en'], ['hi', 'mix'], ['mix', 'hi'], ['en', 'mix'], ['mix', 'en']]) {
  // Four-minute blocks: language changes at 4:00, topic at 8:00, language at 12:00.
  const blocks = [LINES[a][x], LINES[a][y], LINES[b][y], LINES[b][x]]
  const cues = blocks.flatMap((lines, n) => Array.from({length: 32}, (_, i) => ({id: n * 32 + i, startMs: (n * 32 + i) * 7500, text: lines[(i * 3) % 8]})))
  const bins = makeBins(cues), vectors = await encode(passages(cues, bins).map(t => t.slice(7)))
  for (const [name, v] of [['words', undefined], ['model', vectors]]) {
    const score = at => topicScores(bins, v).find(p => p.startMs === at).score, row = tally[name] ??= {cases: 0, 'topic change is the top score': 0, 'cut at topic change': 0, 'cuts at language changes (of 24)': 0}
    const cuts = findCuts(cues, {vectors: v}).map(c => c.startMs)
    row.cases++
    if (score(480000) > score(240000) && score(480000) > score(720000)) row['topic change is the top score']++
    if (cuts.includes(480000)) row['cut at topic change']++
    row['cuts at language changes (of 24)'] += cuts.filter(t => t === 240000 || t === 720000).length
  }
}
console.table(tally)
