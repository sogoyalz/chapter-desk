"""Presses the real toolbar action through Chrome's debugging protocol. YouTube is faked locally.
Chrome before 140 or so cannot press it that way. There, the click is sent to our listener instead, which
opens the page but does not grant access to the tab, so same-tab play is not checked.

Usage: python3 tests/toolbar.py <path to chromium>
"""
from pathlib import Path
from playwright.sync_api import Error, sync_playwright, expect
import os, re, sys, tempfile

root = Path(__file__).resolve().parents[1]
ext = Path(os.environ.get('CHAPTER_DESK_EXT', root / 'extension'))  # or an unzipped package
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
    ctx = pw.chromium.launch_persistent_context(tmp, executable_path=sys.argv[1], headless=False, args=['--headless=new', 
        f'--disable-extensions-except={ext}', f'--load-extension={ext}', '--enable-unsafe-extension-debugging', '--host-resolver-rules=MAP * ~NOTFOUND'])
    ctx.route(re.compile(r'^https?://'), lambda r: r.fulfill(content_type='text/html', body='<title>fake watch page</title>'))
    worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker', timeout=5000)
    ext_id = worker.url.split('/')[2]
    # A click in the first instant after install is lost, so wait for the listener.
    for _ in range(50):
        if worker.evaluate('!!globalThis.chrome?.action?.onClicked.hasListeners()'): break
        ctx.pages[0].wait_for_timeout(100)
    else: raise AssertionError('the toolbar button has no listener')
    simulated = []
    def click(url):
        page = ctx.new_page(); page.goto(url); page.bring_to_front()
        cdp = ctx.browser.new_browser_cdp_session()
        targets = cdp.send('Target.getTargets', {'filter': [{'type': 'tab'}]})['targetInfos']
        target = next(t for t in targets if t['url'] == url)['targetId']
        with ctx.expect_page() as opened:
            try: cdp.send('Extensions.triggerAction', {'id': ext_id, 'targetId': target})
            except Error as error:
                if "wasn't found" not in str(error): raise
                simulated.append(url)
                worker.evaluate('url => chrome.tabs.query({active: true, lastFocusedWindow: true}).then(([tab]) => chrome.action.onClicked.dispatch({id: tab.id, url}))', url)
        desk = opened.value; desk.wait_for_load_state()
        return page, desk
    watch, desk = click('https://www.youtube.com/watch?v=abc12345678&list=PLx')
    assert re.search(r'desk\.html#abc12345678&tab=\d+$', desk.url), desk.url
    if simulated:
        _, offline = click('https://example.com/')
        assert offline.url.endswith('desk.html'), offline.url
        print('ok simulated click opens the right page. The real button and same-tab play were not checked')
        ctx.close(); sys.exit()
    desk.fill('#raw', (root / 'sample.txt').read_text(encoding='utf-8')); desk.click('#run')
    expect(desk.locator('#list input.title')).to_have_count(3)
    desk.check('#reuse')
    count = len(ctx.pages)
    desk.locator('#list .time').nth(1).click()
    watch.wait_for_url('**&t=120s'); assert len(ctx.pages) == count
    print('ok action binds the video and plays in the same tab')
    watch.goto('https://www.youtube.com/watch?v=zzz12345678')
    with ctx.expect_page() as opened: desk.locator('#list .time').nth(1).click()
    asked_for(ctx, opened.value, 'abc12345678&t=120s'); assert 'zzz' in watch.url
    print('ok a changed tab is left alone')
    _, offline = click('https://example.com/')
    assert offline.url.endswith('desk.html'), offline.url
    print('ok other sites open offline mode')
    ctx.close()
