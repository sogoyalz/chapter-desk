"""Loads the extension in a throwaway Chromium profile. YouTube is faked locally.

Usage: python3 tests/browser.py [path to chromium] [folder for screenshots]
"""
from pathlib import Path
from playwright.sync_api import Error, sync_playwright, expect
import os, re, shutil, sys, tempfile, time

root = Path(__file__).resolve().parents[1]
ext = Path(os.environ.get('CHAPTER_DESK_EXT', root / 'extension'))  # or an unzipped package
chromium = sys.argv[1] if len(sys.argv) > 1 else shutil.which('chromium')
shots = Path(sys.argv[2]) if len(sys.argv) > 2 else None
sample = (root / 'sample.txt').read_text(encoding='utf-8')
ID = 'abc12345678'
OFFLINE = '--host-resolver-rules=MAP * ~NOTFOUND'  # some new tabs open before the fake page is in place

def asked_for(ctx, page, end):
    """The address a tab was sent to, even when it could not load."""
    cdp = ctx.new_cdp_session(page)
    for _ in range(50):
        try: urls = [x for e in cdp.send('Page.getNavigationHistory')['entries'] for x in (e['url'], e['userTypedURL'])]
        except Error: urls = []  # Chrome 122 needs a moment to attach to a new tab
        if any(end in u for u in urls): return True
        page.wait_for_timeout(100)
    raise AssertionError(urls)

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    ctx = pw.chromium.launch_persistent_context(tmp, executable_path=chromium, headless=False, viewport={'width': 1100, 'height': 900}, args=['--headless=new', 
        f'--disable-extensions-except={ext}', f'--load-extension={ext}', OFFLINE])
    ctx.set_default_timeout(8000)
    outside = []
    def route(r):
        outside.append(r.request.url)
        r.fulfill(content_type='text/html', body='<title>fake watch page</title>')
    ctx.route(re.compile(r'^https?://'), route)
    worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker', timeout=5000)
    base = worker.url.replace('launch.js', 'desk.html')
    errors = []
    def desk(hash=''):
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.goto(base + hash)
        return page
    def open_source(p): p.evaluate("document.getElementById('source').open = true")
    def step(name): print('ok', name)
    def shot(page, name):
        if shots: page.screenshot(path=shots / f'{name}.png', full_page=True)

    page = desk('#' + ID)
    titles, times = page.locator('#list input.title'), page.locator('#list > li > .time')
    status, notice = page.locator('#status'), page.locator('#notice')
    shot(page, 'empty')
    page.fill('#raw', sample)
    page.click('#run')
    expect(titles).to_have_count(3)
    expect(status).to_have_text('3 draft chapters ready. Check the starts before sharing.')  # no fallback note
    assert times.all_inner_texts() == ['00:00', '02:00', '04:00']
    assert times.nth(1).get_attribute('href') == f'https://www.youtube.com/watch?v={ID}&t=120s'
    step('generate and links')

    titles.nth(0).fill('Edited')
    page.fill('#query', 'price')
    expect(page.locator('#hits > li')).to_have_count(1)
    expect(notice).to_have_text('1 match')
    page.fill('#query', 'movie')
    expect(page.locator('#hits > li')).to_have_count(4)
    shot(page, 'search')
    page.fill('#query', '')
    expect(titles.nth(0)).to_have_value('Edited')
    page.fill('#query', 'ticket price increase')
    expect(notice).to_contain_text('Nobody says exactly that'); assert page.locator('#hits > li').count() > 0
    page.fill('#query', '')
    step('search, aliases, closest parts, edits survive')

    page.get_by_role('button', name='Edit chapter 2').click()
    offered = page.locator('#list > li').nth(1).locator('.more .bar').first.get_by_role('button')
    wording, was = offered.last.inner_text(), titles.nth(1).input_value()
    offered.last.click(); assert titles.nth(1).input_value().lower() == wording.lower()
    page.click('#undo'); expect(titles.nth(1)).to_have_value(was)
    page.get_by_role('button', name='Edit chapter 2').click()
    page.get_by_role('button', name='+5 s').first.click()
    expect(times.nth(1)).to_have_text('02:05')
    page.locator('#list > li').nth(1).get_by_label('Starts at').fill('9:00')
    page.keyboard.press('Tab')
    expect(notice).to_contain_text('Must start before 04:00')
    shot(page, 'editing')
    page.get_by_role('button', name='Merge into previous').first.click()
    expect(titles).to_have_count(2)
    expect(titles.nth(0)).to_be_focused()
    page.click('#undo'); expect(titles).to_have_count(3)
    page.click('#redo'); expect(titles).to_have_count(2); page.click('#undo'); expect(titles).to_have_count(3)
    page.click('#undo'); expect(times.nth(1)).to_have_text('02:00')
    page.fill('#add-time', '1:00'); page.keyboard.press('Enter')
    expect(titles).to_have_count(4); expect(titles.nth(1)).to_be_focused()
    page.click('#copy'); expect(notice).to_contain_text('empty titles')
    titles.nth(1).fill('Added')
    step('move, limits, merge, undo, add')

    page.evaluate("() => { navigator.clipboard.writeText = async t => { window.copied = t } }")
    page.click('#copy'); expect(notice).to_have_text('Copied 4 chapters.')
    assert page.evaluate('copied').startswith('00:00 Edited\n01:00 Added\n02:00 ')
    page.evaluate("() => { navigator.clipboard.writeText = async () => { throw Error('no') } }")
    page.click('#copy'); expect(notice).to_contain_text('Copying was blocked')
    expect(page.locator('#plain')).to_be_focused()
    page.fill('#duration', '6:00'); page.keyboard.press('Tab')
    expect(page.locator('#creator li')).to_have_text('Ready to paste into a YouTube description.')
    with page.expect_download() as d: page.click('#download')
    assert Path(d.value.path()).read_text(encoding='utf-8').startswith('00:00 Edited\n')
    step('copy, blocked clipboard, creator check, download')

    open_source(page); page.click('#run'); expect(page.locator('#preview')).to_be_visible()
    page.click('#keep'); expect(titles).to_have_count(4)
    page.click('#run'); page.click('#replace'); expect(titles).to_have_count(3)
    step('regenerate asks first')

    titles.nth(0).fill('Saved title')
    assert not page.evaluate("chrome.permissions.contains({permissions: ['storage']})")
    page.click('#save'); expect(notice).to_have_text('Saved on this device.')
    again = desk('#' + ID)
    expect(again.locator('#saved')).to_be_visible(); shot(again, 'saved')
    again.click('#saved-open'); expect(again.locator('#list input.title').nth(0)).to_have_value('Saved title')
    expect(again.locator('#query')).to_be_disabled()
    again.locator('#export > summary').click(); again.click('#delete-all')
    expect(again.locator('#notice')).to_have_text('Deleted all saved chapters.')
    assert not again.evaluate("chrome.permissions.contains({permissions: ['storage']})")
    again.close()
    step('save, reopen, delete, permission returned')

    page.locator('#captions > summary').click(); expect(page.locator('#caption-list > li')).to_have_count(12)
    open_source(page); page.click('#clear')
    assert page.locator('#list > li').count() == 0 and page.input_value('#raw') == ''
    page.fill('#raw', '0:00 <img src=x onerror=alert(1)>\n0:05 hello'); page.click('#run')
    expect(titles).to_have_count(1)
    page.fill('#query', 'img')
    expect(page.locator('#hits > li')).to_have_count(1)
    assert page.locator('img').count() == 0 and '<img' in page.inner_text('#hits')
    open_source(page); page.click('#clear'); page.fill('#raw', '1\n00:00:99,000 --> x\nbad'); page.click('#run')
    expect(status).to_contain_text('Line 2'); shot(page, 'error')
    step('markup stays text, errors name the line')

    srt = ''.join(f'{i + 1}\n00:0{i // 2}:{"30" if i % 2 else "00"},500 --> 00:0{i // 2}:{"45" if i % 2 else "15"},000\n{line.split(" ", 1)[1]}\n\n' for i, line in enumerate(sample.strip().splitlines()))
    page.set_input_files('#file', {'name': 'a.srt', 'mimeType': 'text/plain', 'buffer': srt.encode()})
    expect(titles).to_have_count(3); expect(page.locator('#check-title')).to_have_text('Read 12 cues as SRT')
    step('file import')

    fresh = desk('#' + ID)
    paste = '''(text) => { const d = new DataTransfer(); d.setData('text/plain', text); document.body.dispatchEvent(new ClipboardEvent('paste', {clipboardData: d, bubbles: true, cancelable: true})) }'''
    fresh.evaluate(paste, 'Transcript\n' + sample)
    expect(fresh.locator('#list input.title')).to_have_count(3)
    assert not fresh.evaluate("document.getElementById('source').open")
    fresh.close(); fresh = desk('#' + ID)
    drop = '''(text) => { const d = new DataTransfer(); d.items.add(new File([text], 'a.srt')); for (const t of ['dragenter', 'drop']) document.body.dispatchEvent(new DragEvent(t, {dataTransfer: d, bubbles: true, cancelable: true})) }'''
    fresh.evaluate(drop, srt)
    expect(fresh.locator('#list input.title')).to_have_count(3); expect(fresh.locator('#drop')).to_be_hidden()
    fresh.close()
    step('one paste or one drop makes chapters')

    assert not outside, outside
    step('no network requests so far')

    # The launcher passes the tab it came from. Playwright cannot press the toolbar button, so open that tab here.
    watch = ctx.new_page(); watch.goto(f'https://www.youtube.com/watch?v={ID}')
    tab = page.evaluate("chrome.tabs.query({}).then(t => Math.max(...t.map(x => x.id)))")
    linked = desk(f'#{ID}&tab={tab}')
    linked.fill('#raw', sample); linked.click('#run'); expect(linked.locator('#list input.title')).to_have_count(3)
    linked.check('#reuse')
    with ctx.expect_page() as opened: linked.locator('#list .time').nth(1).click()
    asked_for(ctx, opened.value, f'watch?v={ID}&t=120s')
    expect(linked.locator('#notice')).to_contain_text('opened in a new tab')
    step('unverified tab falls back to a new tab')

    for p in (watch, linked, opened.value): p.close()
    before = len(outside)

    # A two-hour transcript must not freeze the page.
    talk = ['engine turbo gearbox torque', 'butter flour oven dough', 'goalkeeper striker penalty derby']
    big = '\n'.join(f'{t // 3600}:{t // 60 % 60:02}:{t % 60:02} just really {talk[t // 600 % 3]} think so honestly number{t}' for t in range(0, 7200, 5))
    open_source(page); page.click('#clear'); page.uncheck('#model'); page.evaluate("t => { document.getElementById('raw').value = t }", big)
    started = time.time(); page.click('#run'); expect(titles).to_have_count(12)
    print('ok two hours by word matching in', round((time.time() - started) * 1000), 'ms including rendering')
    open_source(page); page.check('#model'); started = time.time(); page.click('#run'); expect(page.locator('#cancel')).to_be_visible()
    expect(status).to_contain_text('Reading the transcript', timeout=20000); page.click('#cancel')
    expect(status).to_have_text('Cancelled.'); started = time.time(); page.click('#run')
    expect(status).to_contain_text('ready', timeout=90000)
    print('ok cancel, then two hours by model in', round(time.time() - started), 's')
    if page.locator('#preview').is_visible(): page.click('#replace')
    assert len(outside) == before, outside[before:]
    shot(page, 'long')

    page.set_viewport_size({'width': 360, 'height': 800}); shot(page, 'narrow')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'narrow page scrolls sideways'
    page.set_viewport_size({'width': 1100, 'height': 900}); page.emulate_media(color_scheme='dark'); shot(page, 'dark')
    assert not errors, errors
    ctx.close()

# Without its files, the model must give way to word matching and say so.
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    broken = Path(tmp) / 'extension'
    shutil.copytree(ext, broken, ignore=shutil.ignore_patterns('model'))
    ctx = pw.chromium.launch_persistent_context(str(Path(tmp) / 'profile'), executable_path=chromium, headless=False, args=['--headless=new', 
        f'--disable-extensions-except={broken}', f'--load-extension={broken}', OFFLINE])
    worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker', timeout=5000)
    page = ctx.new_page(); page.goto(worker.url.replace('launch.js', 'desk.html'))
    page.fill('#raw', sample); page.click('#run')
    expect(page.locator('#status')).to_contain_text('word matching was used', timeout=15000)
    expect(page.locator('#list > li')).to_have_count(3)
    print('ok missing model falls back')
    print('Browser checks passed', ctx.browser.version)
    ctx.close()
