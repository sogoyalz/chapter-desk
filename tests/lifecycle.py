"""Refresh, in-page navigation, restart, a killed worker, impatient clicks and an update.
YouTube is faked locally.

Usage: python3 tests/lifecycle.py <path to chromium> [folder of the previous version]
"""
from pathlib import Path
from playwright.sync_api import Error, sync_playwright, expect
import os, re, shutil, sys, tempfile

root = Path(__file__).resolve().parents[1]
ext = Path(os.environ.get('CHAPTER_DESK_EXT', root / 'extension'))
previous = Path(sys.argv[2]) if len(sys.argv) > 2 else None
sample = (root / 'sample.txt').read_text(encoding='utf-8')
ID, OTHER = 'abc12345678', 'zzz12345678'

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    installed = Path(tmp) / 'extension'  # one folder, so an update keeps the same extension ID
    def install(source):
        if installed.exists(): shutil.rmtree(installed)
        shutil.copytree(source, installed)
    def launch():
        ctx = pw.chromium.launch_persistent_context(str(Path(tmp) / 'profile'), executable_path=sys.argv[1], headless=False, args=['--headless=new', 
            f'--disable-extensions-except={installed}', f'--load-extension={installed}', '--enable-unsafe-extension-debugging', '--host-resolver-rules=MAP * ~NOTFOUND'])
        ctx.set_default_timeout(15000)
        ctx.route(re.compile(r'^https?://'), lambda r: r.fulfill(content_type='text/html', body='<title>fake watch page</title>'))
        worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
        return ctx, worker.url.replace('launch.js', 'desk.html')
    def desk(ctx, base, video=ID):
        page = ctx.new_page(); page.goto(f'{base}#{video}')
        return page
    def generate(page):
        page.fill('#raw', sample); page.click('#run')
        expect(page.locator('#list input.title')).to_have_count(3)

    install(previous or ext)
    ctx, base = launch()
    page = desk(ctx, base); generate(page)
    page.locator('#list input.title').first.fill('Kept across versions')
    page.locator('#export > summary').click(); page.click('#save'); expect(page.locator('#notice')).to_have_text('Saved on this device.')
    page.reload(); expect(page.locator('#saved')).to_be_visible()
    assert page.locator('#list > li').count() == 0
    print('ok refresh offers the saved chapters')
    ctx.close()

    install(ext)
    ctx, base = launch()
    page = desk(ctx, base); page.click('#saved-open')
    expect(page.locator('#list input.title').first).to_have_value('Kept across versions')
    print('ok saved chapters survive a restart' + (' and an update' if previous else ''))
    assert not desk(ctx, base, OTHER).locator('#saved').is_visible()
    print('ok another video shows none of them')

    # YouTube changes videos without loading a new page.
    watch = ctx.new_page(); watch.goto(f'https://www.youtube.com/watch?v={ID}')
    watch.evaluate(f"history.pushState(null, '', '/watch?v={OTHER}')"); watch.bring_to_front()
    cdp = ctx.browser.new_browser_cdp_session()
    tab = next(t for t in cdp.send('Target.getTargets', {'filter': [{'type': 'tab'}]})['targetInfos'] if OTHER in t['url'])
    try:
        with ctx.expect_page() as opened: cdp.send('Extensions.triggerAction', {'id': base.split('/')[2], 'targetId': tab['targetId']})
        opened.value.wait_for_url(f'**#{OTHER}&tab=*')
        print('ok in-page navigation binds the video now on screen')
    except Error as error:
        if "wasn't found" not in str(error): raise
        print('-- skipped in-page navigation: this Chrome cannot press the button for a script')

    page = desk(ctx, base, OTHER); page.fill('#raw', sample)
    for _ in range(6): page.evaluate("document.getElementById('run').click()")
    expect(page.locator('#list input.title')).to_have_count(3)
    for _ in range(5): page.evaluate("document.getElementById('run').click(); document.getElementById('cancel').click()")
    expect(page.locator('#status')).to_have_text('Cancelled.'); page.wait_for_timeout(1500)
    expect(page.locator('#status')).to_have_text('Cancelled.'); expect(page.locator('#list input.title')).to_have_count(3)
    print('ok impatient clicks give one result, cancelling gives none')

    # Make the first worker die the way a crash looks to the page.
    page = ctx.new_page()
    page.add_init_script("const W = Worker; let n = 0; window.Worker = class extends W { constructor(...a) { super(...a); if (!n++) setTimeout(() => this.dispatchEvent(new ErrorEvent('error')), 200) } }")
    page.goto(base); page.fill('#raw', sample); page.click('#run')
    expect(page.locator('#status')).to_contain_text('word matching was used'); expect(page.locator('#list > li')).to_have_count(3)
    print('ok a worker that dies is replaced by word matching')

    page = desk(ctx, base); ctx.set_offline(True); generate(page); ctx.set_offline(False)
    expect(page.locator('#status')).not_to_contain_text('word matching')
    print('ok works offline, model included')
    print('Lifecycle checks passed', ctx.browser.version)
    ctx.close()
