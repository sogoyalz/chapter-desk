"""Time and memory for transcripts of different lengths, by model and by words.

Usage: python3 tests/performance.py <path to chromium> <long .srt or timed .txt> [minutes ...]
"""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os, re, subprocess, sys, tempfile, threading, time

root = Path(__file__).resolve().parents[1]
ext = Path(os.environ.get('CHAPTER_DESK_EXT', root / 'extension'))
minutes = [int(x) for x in sys.argv[3:]] or [5, 15, 30, 60, 120, 180, 300]
raw = Path(sys.argv[2]).read_text(encoding='utf-8')
cues = [(int(h) * 3600 + int(m) * 60 + int(s), ' '.join(t.split())) for h, m, s, t in re.findall(r'(\d+):(\d\d):(\d\d),\d+ --> [^\n]*\n(.*?)(?=\n\n|\Z)', raw, re.S)]
end = cues[-1][0] + 5
cues += [(t + end, text) for t, text in cues]  # long enough for five hours
clip = lambda m: '\n'.join(f'{t // 3600}:{t // 60 % 60:02}:{t % 60:02} {text}' for t, text in cues if t < m * 60)

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    ctx = pw.chromium.launch_persistent_context(tmp, executable_path=sys.argv[1], headless=False, args=['--headless=new', 
        f'--disable-extensions-except={ext}', f'--load-extension={ext}', '--host-resolver-rules=MAP * ~NOTFOUND'])
    worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
    page = ctx.new_page(); page.goto(worker.url.replace('launch.js', 'desk.html'))
    def usage():
        """Memory in MB and CPU seconds of the busiest page process in this profile."""
        best = (0, 0.0)
        for line in subprocess.run(['ps', '-axo', 'rss=,time=,command='], capture_output=True, text=True).stdout.splitlines():
            if tmp in line and '--type=renderer' in line:
                rss, cpu = line.split(None, 2)[:2]; m, s = cpu.rsplit(':', 1)
                best = max(best, (int(rss) // 1024, int(m.split(':')[-1]) * 60 + float(s)))
        return best
    def run(text, model):
        page.evaluate("document.getElementById('source').open = true"); page.click('#clear')
        page.set_checked('#model', model); page.fill('#raw', text)
        peak, done = [0], threading.Event()
        def watch():
            while not done.wait(0.2): peak[0] = max(peak[0], usage()[0])
        thread = threading.Thread(target=watch); thread.start()
        cpu, started = usage()[1], time.time(); page.click('#run')
        expect(page.locator('#status')).to_contain_text(re.compile('ready|No clear'), timeout=240000)
        took = time.time() - started; assert 'word matching' not in page.inner_text('#status')
        used = usage()[1] - cpu; done.set(); thread.join()
        return took, peak[0], used
    print('idle page', usage()[0], 'MB;', page.evaluate('navigator.hardwareConcurrency'), 'cores')
    print('first run in a new browser, 5 min:', '%.1f s' % run(clip(5), True)[0])
    for m in minutes:
        text = clip(m); words, model = run(text, False), run(text, True)
        print(f'{m:4} min {len(text) // 1000:5}k characters | words {words[0]:.2f} s | model {model[0]:.1f} s, {model[2]:.0f} CPU s, peak {model[1]} MB', flush=True)
    grown = []
    for _ in range(6): run(clip(5), True); time.sleep(0.5); grown.append(usage()[0])
    print('after each of six more 5 min runs:', grown, 'MB'); time.sleep(5); print('five seconds later:', usage()[0], 'MB')
    ctx.close()
