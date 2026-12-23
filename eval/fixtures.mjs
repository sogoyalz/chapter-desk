// Invented mock conversations. Sentence order is shuffled from a fixed seed, so
// these check behaviour. They are not evidence of accuracy on real podcasts.
import {readFileSync} from 'node:fs'
export const episodes = JSON.parse(readFileSync(new URL('./episodes.json', import.meta.url), 'utf8'))
const split = text => text.trim().split('\n').map(x => x.trim())
const FILLER = {
  en: split(`yeah no I think that is just how it goes you know
    and honestly I was like okay what is even happening right now
    right right but they really did not have to do it like that
    I mean people will say anything but let us see what happens
    so that was the thing and I do not know what else to say
    okay okay wait let me finish because this is actually important`),
  hinglish: split(`matlab yaar sach bolu toh mujhe laga nahi tha aisa hoga
    haan bhai bilkul sahi baat hai but dekho na kya hota hai
    arre nahi nahi main bata raha hu tum suno pehle
    toh basically wahi hai jo humne pehle bola tha na
    acha theek hai lekin log kuch bhi bolte rehte hain yaar
    mujhe toh lagta hai ki yeh sab chalta rahega abhi`),
  hi: split(`मतलब सच बोलूं तो मुझे लगा नहीं था ऐसा होगा
    अच्छा ठीक है लेकिन लोग कुछ भी बोलते रहते हैं
    अरे नहीं नहीं मैं बता रहा हूं तुम पहले सुनो
    देखो ना आगे क्या होता है अभी कुछ कह नहीं सकते
    हां बिल्कुल सही बात है वही जो हमने पहले बोला था
    मुझे तो लगता है यह सब चलता रहेगा अभी`),
}
const TOPIC = {
  en: {
    trailer: split(`the trailer opens with that long desert shot and no music
      the villain mask in the trailer looks cheaper than the poster
      every frame of the trailer is hiding the villain reveal
      the desert chase is clearly the big trailer moment
      they cut the music right before the mask comes off
      that poster promised a desert war and the trailer delivers`),
    kitchen: split(`my sourdough starter died because the kitchen was freezing
      you feed the starter flour and water every single morning
      the oven has to be hot before the dough goes in
      I burned the crust and the kitchen smelled for a week
      rye flour makes the dough sticky but the crust is better
      a baker told me to fold the dough and never knead it`),
    football: split(`the goalkeeper came off his line for that penalty
      two midfielders got injured before the derby
      the referee watched the penalty replay for five minutes
      their striker has not scored since the derby in March
      the coach benched the striker and the midfield collapsed
      a clean sheet for the goalkeeper and the coach looks smug`),
    travel: split(`the night train to the mountains was four hours late
      our hostel lost the booking and the passport photocopy
      we hiked the ridge with one bottle of water
      the mountain village has one bus and one guesthouse
      my backpack stayed on the train without me
      the border guard stamped the wrong passport page`),
  },
  hinglish: {
    trailer: split(`trailer ka pehla shot hi goosebumps de gaya desert wala
      villain ka mask trailer mein poster se alag dikh raha hai
      background music trailer ke end mein achanak band hota hai
      hero ka entry shot unhone trailer mein chhupa ke rakha
      poster dekh ke lagta hai villain hi asli hero hai
      desert chase sequence pe sabse zyada budget gaya hoga`),
    cricket: split(`last over mein bumrah ne yorker pe yorker daali
      captain ne toss jeet ke bowling kyun li samajh nahi aaya
      pitch pe turn tha isliye spinner ko jaldi laana tha
      wicket girte hi stadium ekdum shaant ho gaya
      opener ne powerplay mein bas dot ball kheli
      captain ka review galat tha aur wicket bach gaya`),
    khana: split(`dilli ke chole bhature ka masala ghar pe nahi banta
      biryani mein aloo daalna hai ya nahi yahi jhagda hai
      dadi ka achaar dhoop mein teen hafte sukhta tha
      street food khane ke baad pet kharab hona normal hai
      masala bhunne mein time lagta hai tabhi biryani banti hai
      chole raat bhar bhigo ke rakhna padta hai`),
    phone: split(`naye phone ki battery ek din bhi nahi chalti
      camera update ke baad photo aur dhundhli aa rahi hai
      charger box mein nahi dete aur price badha dete hain
      software update ne phone ki screen freeze kar di
      battery percentage dekh ke hi tension ho jaati hai
      camera ka night mode sirf ads mein accha lagta hai`),
  },
  hi: {
    film: split(`इस फिल्म का संगीत सुनकर पुराने गाने याद आ गए
      निर्देशक ने कहानी को बहुत धीमा रखा है
      नायक का किरदार फिल्म के अंत में बदल जाता है
      गाने की धुन लोकसंगीत से ली गई है
      कहानी का दूसरा भाग निर्देशक ने जल्दी में निपटाया
      फिल्म के संवाद दर्शकों को सबसे ज्यादा पसंद आए`),
    kheti: split(`इस साल बारिश देर से आई और फसल सूख गई
      किसान को मंडी में गेहूं का सही दाम नहीं मिलता
      ट्यूबवेल का पानी हर साल और नीचे जा रहा है
      बीज और खाद का खर्च फसल से ज्यादा हो गया
      गेहूं की कटाई के समय मजदूर नहीं मिलते
      मंडी तक ट्रैक्टर ले जाने में पूरा दिन लगता है`),
    padhai: split(`परीक्षा से एक रात पहले पूरी किताब पढ़ते थे
      गणित के अध्यापक कॉपी पर लाल निशान लगाते थे
      स्कूल की छुट्टी के बाद कोचिंग जाना पड़ता था
      परिणाम आने पर घर में सन्नाटा हो जाता था
      अध्यापक ने कक्षा के बाहर खड़ा कर दिया था
      गणित की परीक्षा में आधे सवाल छूट गए`),
  },
}

export function build(episode) {
  let s = episode.seed
  const random = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
  const cues = [], boundaries = []
  let at = 0, end = 0
  episode.plan.forEach(([topic, seconds], n) => {
    if (n) boundaries.push(at)
    end += seconds * 1000
    const bank = TOPIC[episode.language][topic], filler = FILLER[episode.language]
    let deck = []
    for (; at < end; at += 5000) {
      let text
      if (cues.length && random() < 0.5) text = filler[Math.floor(random() * filler.length)]
      else {
        if (!deck.length) deck = [...bank]
        text = deck.splice(Math.floor(random() * deck.length), 1)[0]
      }
      cues.push({id: cues.length, startMs: at, text})
    }
  })
  return {cues, boundaries, durationMs: end}
}
