"""Makes the store icon, screenshots and promo tile. Screenshots show the real extension.

Usage: python3 store/images.py <path to chromium>
"""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import sys, tempfile

root = Path(__file__).resolve().parents[1]
ext, out = root / 'extension', root / 'store/images'
svg = (root / 'design/icon.svg').read_text(encoding='utf-8')
talk = (root / 'store/demo-transcript.txt').read_text(encoding='utf-8')

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    # 1024 x 640 at 1.25 gives 1280 x 800, with text that survives being shrunk.
    ctx = pw.chromium.launch_persistent_context(tmp, executable_path=sys.argv[1], headless=True, viewport={'width': 1024, 'height': 640}, device_scale_factor=1.25,
        color_scheme='light', args=[f'--disable-extensions-except={ext}', f'--load-extension={ext}', '--host-resolver-rules=MAP * ~NOTFOUND'])
    worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
    page = ctx.new_page(); page.goto(worker.url.replace('launch.js', 'desk.html#abc12345678'))
    def shot(name, at=None):
        if at: page.evaluate("([s, y]) => scrollTo(0, document.querySelector(s).getBoundingClientRect().top + scrollY - y)", [at, 24])
        else: page.evaluate('scrollTo(0, 0)')
        page.wait_for_timeout(150); page.screenshot(path=out / f'{name}.png')
    page.select_option('#amount', 'more'); page.fill('#raw', talk); page.evaluate("document.activeElement.blur(); document.getElementById('raw').scrollTop = 0"); shot('1-paste')
    page.click('#run'); expect(page.locator('#status')).to_contain_text('ready', timeout=30000)
    print(page.locator('#list > li .time').all_inner_texts(), page.locator('#list input.title').evaluate_all('e => e.map(x => x.value)'))
    shot('2-chapters', '#source')
    page.fill('#query', 'what food to cook'); expect(page.locator('#notice')).to_contain_text('Nobody says'); shot('3-search', '#results')
    page.fill('#query', ''); page.get_by_role('button', name='Edit chapter 2').click(); shot('4-edit', '#results')
    page.locator('#export > summary').click(); page.fill('#duration', '14:00'); page.keyboard.press('Tab'); page.evaluate('document.activeElement.blur()'); shot('5-export', '#export')
    ctx.close()

    browser = pw.chromium.launch(executable_path=sys.argv[1])
    icon = browser.new_page(viewport={'width': 128, 'height': 128})  # 96 pixels of art, 16 of clear margin
    icon.set_content(f'<style>body{{margin:16px}}svg{{display:block;width:96px;height:96px}}</style>{svg}')
    icon.screenshot(path=ext / 'icons/128.png', omit_background=True)
    for name, w, h, size in (('promo-440x280', 440, 280, 128), ('marquee-1400x560', 1400, 560, 260)):
        rows = ''.join(f'<i style="width:{x}%;background:{c}"></i>' for x, c in ((78, '#f7f6ef'), (52, '#f2b84b'), (66, '#f7f6ef'), (40, '#f7f6ef')))
        tile = browser.new_page(viewport={'width': w, 'height': h})
        tile.set_content(f'''<style>body{{margin:0;height:{h}px;background:#10594d;display:flex;align-items:center;gap:{size // 3}px;padding:0 {w // 11}px;box-sizing:border-box}}
          svg{{width:{size}px;height:{size}px;flex:none;border-radius:{size // 5}px;outline:{max(3, size // 32)}px solid #f7f6ef}}div{{flex:1;display:grid;gap:{size // 7}px}}i{{display:block;height:{size // 8}px;border-radius:9px;opacity:.9}}</style>{svg}<div>{rows}</div>''')
        tile.screenshot(path=out / f'{name}.png')
    browser.close()
