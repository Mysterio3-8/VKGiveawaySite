"""Static browser regression tests. No real VK hosts, users, keys or draws.

Optional dependencies (not required to use the website): pip install playwright;
python -m playwright install chromium; python tests/test_frontend.py
Use CHROMIUM_PATH to select an already installed Chromium.
"""
import json
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
ASSETS=ROOT/'docs'
BASE='https://tirazh.test/VKGiveawaySite/'
def run():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
        ctx=browser.new_context(viewport={'width':390,'height':844}, reduced_motion='reduce')
        unexpected=[]
        def intercept(route):
            req=route.request
            if req.url.startswith(BASE):
                p=ASSETS/(urlparse(req.url).path.split('/')[-1] or 'index.html')
                if p.is_file() and p.name in {'index.html','app.js','style.css','config.js','channel.js','brand.svg','guide.js','guide.css'}:
                    route.fulfill(content_type=mimetypes.guess_type(p.name)[0],body=p.read_bytes())
                    return
            unexpected.append(req.url)
            route.abort()
        ctx.route('**/*',intercept)
        def newpage():
            p=ctx.new_page()
            p.goto(BASE)
            return p
        p=newpage()
        for width in (320,390,768,870,960,1280):
            p.set_viewport_size({'width':width,'height':844})
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
            for sel in ('#post-url','#quantity','[data-rule=like]','[data-rule=repost]','#prepare'):
                expect(p.locator(sel)).to_be_visible()
            expect(p.locator('header .brand')).to_have_text('КонкурсКлик')
            menu=p.locator('header .menu-toggle')
            if width <= 820:
                expect(menu).to_be_visible()
                expect(p.locator('header .site-menu')).not_to_be_visible()
                menu.click()
                expect(p.locator('header .site-menu')).to_be_visible()
                p.keyboard.press('Escape')
                expect(menu).to_be_focused()
            else:
                expect(menu).not_to_be_visible()
                expect(p.locator('header .site-menu')).to_be_visible()
            # Non-overflowing pages can still have overlapping hit areas, notably on narrow phones.
            hits=[el.bounding_box() for el in p.locator('header .brand, header .menu-toggle, header .site-menu a, header .vk-square').all() if el.is_visible()]
            for pos,box in enumerate(hits):
                assert box['x']>=-0.1 and box['x']+box['width']<=width+0.1
                for other in hits[pos+1:]:
                    x_overlap=min(box['x']+box['width'],other['x']+other['width'])-max(box['x'],other['x'])
                    y_overlap=min(box['y']+box['height'],other['y']+other['height'])-max(box['y'],other['y'])
                    assert x_overlap<=0.1 or y_overlap<=0.1,(width,box,other)
            expect(p.locator('#stat-rounds')).to_have_text('0')
            expect(p.locator('#trust-note')).to_contain_text('когда будет доступна')
        p.set_viewport_size({'width':390,'height':844})
        p.locator('#post-url').fill('https://vk.example/wall-77777_88888')
        p.locator('#prepare').click()
        expect(p.locator('#setup')).not_to_be_visible()
        expect(p.locator('#feedback')).not_to_be_empty()
        def manual(p):
            p.locator('#post-url').fill('https://vk.ru/draw_fixture?w=wall-77777_88888')
            p.locator('#prepare').click()
            expect(p.locator('#post-card')).to_contain_text('77777')
            expect(p.locator('#rules-block')).not_to_be_visible()
            p.locator('#manual summary').click()
            p.locator('#manual-rules').fill('Синтетическое условие')
            p.locator('#ids').fill('771000001\nhttps://vk.ru/id771000001')
            p.locator('#import').click()
            expect(p.locator('#roster')).not_to_be_visible()
            p.locator('#manual-confirm').check()
            p.locator('#import').click()
            expect(p.locator('#metrics .metric b').first).to_have_text('1')
            expect(p.locator('#roster-source')).to_contain_text('Ручной список')
        manual(p)
        p2=newpage()
        manual(p2)
        p.locator('#draw').evaluate('(b)=>b.click()')
        p2.locator('#draw').evaluate('(b)=>b.click()')
        expect(p.locator('#draw-status')).not_to_have_text('Выбираем случайно, без повторов…')
        expect(p2.locator('#draw-status')).not_to_have_text('Выбираем случайно, без повторов…')
        records=p.evaluate("JSON.parse(localStorage.getItem('tirazh.vkGiveawaySite.rounds.v1'))")
        assert len(records)==1 and records[0]['winners'][0]['id']==771000001
        assert sorted([p.locator('#result').inner_text()=='',p2.locator('#result').inner_text()==''])==[False,True]
        won=p if p.locator('#result').inner_text() else p2
        with won.expect_download() as job:
            won.locator('#result').get_by_role('button',name='Скачать протокол JSON').click()
        proof=json.loads(job.value.path().read_text())
        expect(won.locator('#stat-rounds')).to_have_text('1')
        expect(won.locator('#stat-winners')).to_have_text('1')
        expect(won.locator('#stat-entries')).to_have_text('1')
        expect(won.locator('#stat-groups')).to_have_text('1')
        assert 'participants' not in proof and proof['conditions']['manual_condition']=='Синтетическое условие'
        assert proof['winners']==[{'id':771000001,'name':'id771000001'}]
        won.locator('#people summary').first.click()
        with won.expect_download() as job2:
            won.locator('#export-people').click()
        assert '771000001' in job2.value.path().read_text(encoding='utf-8-sig')
        p.locator('#demo').click()
        p.locator('#extras summary').click()
        p.locator('#manual-condition').fill('Учебная отметка')
        p.locator('#confirm').check()
        p.locator('#collect').click()
        expect(p.locator('#draw')).to_be_disabled()
        expect(p.locator('#warnings')).to_contain_text('До выбора нужно проверить')
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
        # A separately configured mock public count endpoint uses no credential.
        auth_headers=[]
        p.route('**/config.js',lambda route:route.fulfill(content_type='application/javascript',body='window.VK_GIVEAWAY_CONFIG={apiBase:"https://api.test"}'))
        def pubstat(route):
            auth_headers.append(route.request.headers.get('authorization'))
            route.fulfill(json={'draws':6,'participants':42,'winners':8,'communities':3},headers={'access-control-allow-origin':'*'})
        p.route('https://api.test/api/public-stats',pubstat)
        p.reload()
        expect(p.locator('#stat-rounds')).to_have_text('6')
        expect(p.locator('#stat-entries')).to_have_text('42')
        expect(p.locator('#stat-winners')).to_have_text('8')
        expect(p.locator('#stat-groups')).to_have_text('3')
        expect(p.locator('#trust-note')).to_contain_text('3')
        assert auth_headers==[None]
        assert not unexpected, unexpected
        browser.close()
        print('OK: URL validation, true collection gate, manual attestation, deduplication, cross-tab exclusivity, JSON and CSV downloads, unknown eligibility, mobile width.')
if __name__=='__main__':
    run()

