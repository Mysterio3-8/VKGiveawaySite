"""Public prelaunch notice, no hidden tracking, and scoped local erasure."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]/'docs'
BASE='https://konkurs.test/VKGiveawaySite/'
KEY='tirazh.vkGiveawaySite.rounds.v1'

def run():
    assert 'apiBase: ""' in (ROOT/'config.js').read_text()  # Production requires new disclosures and host.
    assert KEY in (ROOT/'app.js').read_text() and KEY in (ROOT/'privacy.js').read_text()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
        ctx=browser.new_context(viewport={'width':320,'height':844},reduced_motion='reduce')
        traffic=[]; errors=[]
        def serve(route):
            traffic.append(route.request.url)
            if route.request.url.startswith(BASE):
                p=ROOT/(urlparse(route.request.url).path.split('/')[-1] or 'index.html')
                if p.is_file():
                    route.fulfill(content_type=mimetypes.guess_type(p.name)[0] or 'application/octet-stream',body=p.read_bytes());return
            route.abort()
        ctx.route('**/*',serve)
        p=ctx.new_page()
        p.on('pageerror',lambda e: errors.append(str(e)))
        for file in ROOT.glob('*.html'):
            p.goto(BASE+file.name)
            for url in ('./privacy.html','./terms.html'):
                a=p.locator(f'footer a[href="{url}"]');expect(a).to_be_visible()
                assert a.bounding_box()['height']>=44
        p.goto(BASE+'terms.html')
        expect(p.get_by_text('149 ₽ за 30 дней',exact=False).first).to_be_visible()
        p.goto(BASE+'pro.html');expect(p.get_by_role('button',name='Подключить PRO')).to_be_disabled()
        p.goto(BASE+'index.html'); expect(p.get_by_text('Тестовая площадка:',exact=False)).to_be_visible()
        p.locator('#post-url').fill('https://vk.ru/kinobestfilms?z=photo-240120678_457240212%2F6ca21a39d982200a8f');p.locator('#prepare').click()
        expect(p.locator('#feedback')).to_contain_text('конкретная запись')
        p.locator('#post-url').fill('https://vk.ru/wall-240120678_1216');p.locator('#prepare').click()
        expect(p.locator('#post-card')).to_contain_text('Запись №1216')
        p.locator('#manual summary').click();p.locator('#ids').fill('1001\n1002\n1003')
        p.locator('#manual-rules').fill('Тест подписки');p.locator('#manual-confirm').check();p.locator('#import').click()
        p.locator('#people > summary').click()
        with p.expect_download() as e: p.locator('#export-people').click()
        assert e.value.suggested_filename.endswith('.csv')
        p.locator('#draw').click(); expect(p.locator('#draw-status')).to_contain_text('Раунд сохранён')
        stored=p.evaluate('(k)=>JSON.parse(localStorage.getItem(k))',KEY)
        assert len(stored)==1 and len(stored[0]['winners'])==1 and not ({'participants','roster'} & set(stored[0]))
        assert len({1001,1002,1003} & {w['id'] for w in stored[0]['winners']})==1
        p.evaluate("localStorage.setItem('other-project','keep');sessionStorage.setItem('unrelated','keep')")
        other=ctx.new_page();other.goto(BASE+'index.html')
        expect(other.locator('#history-list .record')).to_have_count(1)
        p.goto(BASE+'privacy.html#history-data');expect(p.locator('#clear-history')).to_be_visible()
        p.once('dialog',lambda dialog:dialog.dismiss())
        p.locator('#clear-history').click();expect(p.locator('#clear-status')).to_contain_text('отменено')
        assert p.evaluate('(k)=>!!localStorage.getItem(k)',KEY)
        p.once('dialog',lambda dialog:dialog.accept())
        p.locator('#clear-history').click();expect(p.locator('#clear-status')).to_contain_text('удалена')
        expect(other.locator('#history-list .record')).to_have_count(0)
        assert p.evaluate('(k)=>localStorage.getItem(k)===null',KEY)
        assert p.evaluate("localStorage.getItem('other-project')==='keep' && sessionStorage.getItem('unrelated')==='keep'")
        p.locator('#clear-history').click();expect(p.locator('#clear-status')).to_contain_text('нет сохранённой')
        assert not errors and all(url.startswith(BASE) for url in traffic) and ctx.cookies()==[]
        ctx.close();browser.close()
    print('OK: 8 footers, manual draw, CSV export, no traffic to third parties, target-only erase, cancel/no-op, cross-tab history refresh.')
if __name__=='__main__':run()
