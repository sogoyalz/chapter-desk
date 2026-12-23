export function videoId(raw) {
  try {
    const url = new URL(raw)
    const id = url.searchParams.get('v')
    return url.origin === 'https://www.youtube.com' && url.pathname === '/watch'
      && /^[a-zA-Z0-9_-]{11}$/.test(id ?? '') ? id : ''
  } catch { return '' }
}

export function clock(seconds) {
  const pad = x => String(x).padStart(2,'0')
  const hours = Math.floor(seconds / 3600)
  return (hours ? hours + ':' : '') + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60)
}

export function parse(raw) {
  if (raw.length > 500000) throw Error('Limit input to 500,000 characters.')
  const rows = []
  let start, words = []
  function flush() {
    if (start === undefined) return
    if (!words.length) throw Error('Missing text at ' + clock(start))
    const last = rows.at(-1)
    if (start < last?.start) throw Error('Out of order at ' + clock(start))
    if (last?.start === start) last.text += ' ' + words.join(' ')
    else rows.push({start,text:words.join(' ')})
    words = []
  }
  for (const line of raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)) {
    const match = /^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)(?:\s+|$)(.*)$/u.exec(line)
    if (!match) {
      if (start === undefined || /^\d+:\d/.test(line)) throw Error('Expected 0:00 followed by text. Check time formatting.')
      words.push(line)
      continue
    }
    flush()
    const [,h,m,s,body] = match
    start = Number(h || 0)*3600 + Number(m)*60 + Number(s)
    if ((h && Number(m)>59) || start >= 21600) throw Error('Invalid time or outside the six-hour limit.')
    if (body) words.push(body)
  }
  flush()
  if (rows.length < 2) throw Error('Supply at least two different timestamps.')
  return rows
}

const stop = new Set('a an and as at are be by for from in it is of on or that the this to was with you we i so hai hain ka ki ke ko aur mein toh bhi ye hai haan ab ek aur है और का की के में तो'.split(' '))
function terms(text) {
  return (text.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [])
    .filter(t=>!stop.has(t) && t.length>1)
}
function counts(tokens) {
  const map = new Map()
  for (const t of tokens) map.set(t,(map.get(t)||0)+1)
  return map
}
function similarity(a,b) {
  let dot=0,aa=0,bb=0
  for(const [k,v] of a) { dot+=v*(b.get(k)||0); aa+=v*v }
  for(const v of b.values()) bb+=v*v
  return aa && bb ? dot/Math.sqrt(aa*bb) : 0
}

export function generate(rows, gap=90) {
  const bins = []
  for (const row of rows) {
    const index = Math.floor(row.start/30)
    if (bins.at(-1)?.index !== index) bins.push({index,start:row.start,tokens:[]})
    const tokens = terms(row.text)
    for (const t of tokens) bins.at(-1).tokens.push(t)
  }
  const bag = list=>counts(list.flatMap(b=>b.tokens))
  const candidates=[]
  for(let i=2;i<=bins.length-2;i++) {
    const four=bins.slice(i-2,i+2)
    if(four[3].index-four[0].index!==3 || four.some(b=>b.tokens.length<3)) continue
    const [a,b,c,d]=four.map(x=>bag([x]))
    const within=(similarity(a,b)+similarity(c,d))/2
    const across=similarity(bag(four.slice(0,2)),bag(four.slice(2)))
    const score=within-across
    if(score>=0.22) candidates.push({start:bins[i].start,score})
  }
  const cuts=[{start:rows[0].start,score:null}]
  for (const cut of candidates.sort((a,b)=>b.score-a.score || a.start-b.start)) {
    if (rows.at(-1).start-cut.start>=gap-30 && cuts.every(x=>Math.abs(x.start-cut.start)>=gap))
      cuts.push(cut)
    if(cuts.length===40) break
  }
  cuts.sort((a,b)=>a.start-b.start)
  const bags=cuts.map((cut,i)=>bag(bins.filter(b=>b.start>=cut.start && b.start<(cuts[i+1]?.start??Infinity))))
  const df=counts(bags.flatMap(b=>[...b.keys()]))
  return cuts.map((cut,i)=>{
    const weight=([t,n])=>Math.log1p(n)*Math.log(1+cuts.length/df.get(t))
    const title=[...bags[i]].sort((a,b)=>weight(b)-weight(a)).slice(0,3).map(([t])=>t).join(' · ')
    return {...cut,title:title || 'Section '+(i+1)}
  })
}
