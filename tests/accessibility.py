"""Automated accessibility checks: axe-core in every state, keyboard only, zoom, high contrast.
These find common faults. They do not replace a person using a screen reader.

Usage: python3 tests/accessibility.py <path to chromium> <path to axe.min.js>
"""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import atexit, os, sys, tempfile

root = Path(__file__).resolve().parents[1]
ext = Path(os.environ.get('CHAPTER_DESK_EXT', root / 'extension'))
axe = Path(sys.argv[2]).read_text(encoding='utf-8')
sample = (root / 'sample.txt').read_text(encoding='utf-8')
problems = []
atexit.register(lambda: print('\n'.join('PROBLEM ' + p for p in dict.fromkeys(problems)) or 'no problems recorded'))

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    ctx = pw.chromium.launch_persistent_context(tmp, executable_path=sys.argv[1], headless=False, viewport={'width': 1100, 'height': 900}, args=['--headless=new',
        f'--disable-extensions-except={ext}', f'--load-extension={ext}', '--host-resolver-rules=MAP * ~NOTFOUND'])
    ctx.set_default_timeout(10000)
    worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
    base = worker.url.replace('launch.js', 'desk.html#abc12345678&tab=1')
    page = ctx.new_page(); page.goto(base); page.evaluate(axe)
    titles, status = page.locator('#list input.title'), page.locator('#status')

    def audit(state):
        for scheme in ('light', 'dark'):
            page.emulate_media(color_scheme=scheme)
            result = page.evaluate("axe.run({runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']})")
            for v in result['violations']:
                problems.append(f"{state}, {scheme}: {v['id']} ({v['impact']}): {v['help']}: " + ' ; '.join(n['html'][:110] for n in v['nodes'][:3]))
            unsure = [v['id'] for v in result['incomplete']]
            if unsure and scheme == 'light': print(f'   {state}: a person should look at', unsure)
        page.emulate_media(color_scheme='light')
    def reflow(state):
        # 1280 pixels at 200% and at 400%
        for zoom, width in ((200, 640), (400, 320)):
            page.set_viewport_size({'width': width, 'height': 450})
            wide = page.evaluate("""() => document.documentElement.scrollWidth <= innerWidth ? [] :
              [...document.querySelectorAll('body *')].filter(e => e.checkVisibility() && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.tagName + '#' + e.id + '.' + e.className).slice(0, 5)""")
            if wide: problems.append(f'{state}: scrolls sideways at {zoom}% zoom: {wide}')
        page.set_viewport_size({'width': 1100, 'height': 900})
    def where():
        return page.evaluate("""() => { const e = document.activeElement, s = getComputedStyle(e); return {tag: e.tagName, id: e.id, text: (e.getAttribute('aria-label') || e.textContent || e.placeholder || '').trim().slice(0, 40),
          ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 || (e.type === 'file' && getComputedStyle(e.parentElement).outlineStyle !== 'none'), body: e === document.body} }""")
    def tab_to(test, limit=60):
        for _ in range(limit):
            page.keyboard.press('Tab'); at = where()
            if not at['body'] and not at['ring']: problems.append(f'no visible focus ring on {at}')
            if test(at): return at
        raise AssertionError('the keyboard never reached it')

    # Planted faults prove that the checker can fail.
    page.evaluate("document.querySelector('main').insertAdjacentHTML('beforeend', '<div id=bad><button></button><input><p style=\"color:#aaa;background:#fff\">faint</p><i style=\"display:block;width:2000px\">wide</i></div>')")
    audit('planted'); reflow('planted')
    found = ' '.join(problems); problems.clear(); page.evaluate("document.getElementById('bad').remove()")
    for fault in ('button-name', 'label', 'color-contrast', 'sideways at 200%', 'sideways at 400%'): assert fault in found, (fault, found)
    print('-- the checker catches planted faults')
    audit('empty'); reflow('empty')

    # Keyboard only, from the top of the page to a copied list.
    page.evaluate('document.activeElement.blur()')
    tab_to(lambda a: a['id'] == 'raw'); page.keyboard.insert_text(sample)
    tab_to(lambda a: a['id'] == 'run'); page.keyboard.press('Enter')
    expect(titles).to_have_count(3)
    at = where()
    if at['body']: problems.append('after generating, focus falls back to the top of the page')
    if at['id'] != 'results-title': problems.append(f'after generating, focus is on {at}')
    audit('chapters'); reflow('chapters')
    tab_to(lambda a: a['text'] == 'Edit chapter 2'); page.keyboard.press('Enter')
    assert page.locator('[aria-expanded=true]').count() == 1
    audit('editing'); reflow('editing')
    tab_to(lambda a: a['text'] == '+5 s'); page.keyboard.press('Enter')
    expect(page.locator('#list .time').nth(1)).to_have_text('02:05')
    if where()['text'] != '+5 s': problems.append(f'after +5 s focus moved to {where()}')
    tab_to(lambda a: a['text'] == 'Merge into previous'); page.keyboard.press('Enter'); expect(titles).to_have_count(2)
    if where()['body']: problems.append('after merging, focus is lost')
    page.evaluate("document.getElementById('copy').focus()"); page.keyboard.press('Shift+Tab')
    if where()['id'] == 'redo': page.keyboard.press('Shift+Tab')
    assert where()['id'] == 'undo', where(); page.keyboard.press('Enter'); expect(titles).to_have_count(3)
    if where()['body']: problems.append('after Undo, focus is lost')
    page.keyboard.press('Enter') if not where()['body'] else page.click('#undo')
    expect(page.locator('#list .time').nth(1)).to_have_text('02:00')
    if where()['id'] != 'redo': problems.append(f'after the last Undo, focus is on {where()}')
    page.evaluate("document.getElementById('query').focus()"); page.keyboard.insert_text('ticket price'); expect(page.locator('#hits > li').first).to_be_visible()
    audit('search'); reflow('search'); page.fill('#query', '')
    page.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)"); page.wait_for_timeout(200)
    audit('everything open'); reflow('everything open')
    titles.first.fill('My title')
    page.click('#run'); expect(page.locator('#preview')).to_be_visible()
    if page.evaluate("document.activeElement.id") != 'preview-title': problems.append('the replace question does not take focus')
    audit('replace question')
    page.focus('#keep'); page.keyboard.press('Enter')
    if where()['body']: problems.append('after Keep current, focus is lost')
    page.click('#clear'); page.fill('#raw', 'no times here'); page.click('#run'); expect(status).to_have_class('error'); audit('error')
    print('-- walked through by keyboard')

    page.emulate_media(forced_colors='active'); page.fill('#raw', sample); page.click('#run'); expect(titles).to_have_count(3)
    page.focus('#redo'); page.focus('#copy'); page.keyboard.press('Tab')
    if not where()['ring']: problems.append('no focus ring in high contrast')
    edge = page.evaluate("getComputedStyle(document.getElementById('copy')).borderTopStyle")
    if edge == 'none': problems.append('buttons have no edge in high contrast')
    live = page.evaluate("[...document.querySelectorAll('[role=status]')].map(e => [e.id, !e.closest('[hidden]')])")
    print('-- live regions', live)
    small = page.evaluate("""() => [...document.querySelectorAll('button, a, input:not([type=file]), select, summary')].filter(e => e.checkVisibility()).map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.height < 24 || r.width < 24)
      .map(([e, r]) => e.tagName + ' ' + (e.id || e.textContent.slice(0, 20)) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height))""")
    print('-- targets under 24 pixels', small)
    ctx.close()

if problems: sys.exit(1)
print('Accessibility checks passed')
