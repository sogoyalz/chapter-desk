"""Rebuilds the real episodes listed in eval/dataset.json into eval/private/.

Usage: python3 eval/build-real.py [<Changelog master feed .xml> <clone of github.com/thechangelog/transcripts>]

Without arguments it only downloads the No Agenda and Podcasting 2.0 caption and
chapter files, which their publishers link from their feeds. Never commit the output.
"""
from pathlib import Path
import html, json, re, sys, urllib.request

root = Path(__file__).resolve().parent
wanted = {e['id'] for e in json.loads((root / 'dataset.json').read_text(encoding='utf-8'))['episodes']}

real = root / 'private/real'; real.mkdir(parents=True, exist_ok=True)
for id in sorted(i for i in wanted if re.match(r'NA-|PC20-', i)):
    for name, end in (('Captions.srt', 'srt'), ('Chapters.json', 'json')):
        file = real / f'{id}.{end}'
        if file.exists(): continue
        ask = urllib.request.Request(f'https://mp3s.nashownotes.com/{id}-{name}', headers={'User-Agent': 'podcast-client'})
        file.write_bytes(urllib.request.urlopen(ask, timeout=60).read())
        print('fetched', file.name)
if len(sys.argv) < 3: sys.exit()

# Changelog transcripts carry a time only every minute or so. Words between two
# times are spread evenly, so these cue times are estimates.
feed, texts = Path(sys.argv[1]).read_text(encoding='utf-8'), Path(sys.argv[2])
names = {'podcast': 'the-changelog-', 'friends': 'changelog--friends-', 'jsparty': 'js-party-', 'gotime': 'go-time-', 'practicalai': 'practical-ai-', 'shipit': 'ship-it-'}
out = root / 'private/changelog'; out.mkdir(parents=True, exist_ok=True)
clock = lambda s: f'{s // 3600}:{s // 60 % 60:02}:{s % 60:02}' if s >= 3600 else f'{s // 60}:{s % 60:02}'
for item in feed.split('<item')[1:]:
    link = re.search(r'<link>https://changelog.com/(\w+)/(\d+)</link>', item)
    if not link or f'{link[1]}-{link[2]}' not in wanted: continue
    id, chapters = f'{link[1]}-{link[2]}', [(float(a), html.unescape(b)) for a, b in re.findall(r'<psc:chapter start="([\d.]+)" title="([^"]*)"', item)]
    text = re.sub(r'\*\*([^*\n]+):\*\*', '', (texts / link[1] / f'{names[link[1]]}{link[2]}.md').read_text(encoding='utf-8'))
    words, stamps, last = [], [], 0
    for m in re.finditer(r'\\?\[(?:(\d+):)?(\d+):(\d+)(?:\.\d+)?\\?\]', text):
        words += text[last:m.start()].split(); last = m.end()
        stamps.append((len(words), int(m[1] or 0) * 3600 + int(m[2]) * 60 + int(m[3])))
    lines = [f'{clock(int(a[1] + (b[1] - a[1]) * (i - a[0]) / (b[0] - a[0])))} ' + ' '.join(words[i:min(i + 12, b[0])])
             for a, b in zip(stamps, stamps[1:]) for i in range(a[0], b[0], 12)]
    (out / f'{id}.txt').write_text('\n'.join(lines), encoding='utf-8')
    (out / f'{id}.json').write_text(json.dumps({'chapters': [{'startTime': a, 'title': b} for a, b in chapters if a < stamps[-1][1]]}), encoding='utf-8')
