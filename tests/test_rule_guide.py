"""No backend, clipboard, real accounts or VK traffic. Run: python tests/test_rule_guide.py"""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

DOCS = Path(__file__).resolve().parents[1] / 'docs'
BASE = 'https://guide.test/VKGiveawaySite/'
def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
        ctx = browser.new_context(viewport={'width':320,'height':750}, reduced_motion='reduce')
        traffic,errors = [],[]
        def intercept(route):
            url = route.request.url
            name = urlsplit(url).path.removeprefix('/VKGiveawaySite/') or 'index.html'
            local = DOCS / name
            if (url.startswith(BASE) and local.is_file() and local.resolve().parent == DOCS):
                route.fulfill(content_type=mimetypes.guess_type(name)[0],body=local.read_bytes())
            else:
                traffic.append(url)
                route.abort()
        ctx.route('**/*',intercept)
        ctx.add_init_script("""Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
              if(window.deny) throw new Error('test denied'); window.captured=text;
        }}})""")
        p = ctx.new_page()
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.goto(BASE)
        panel=p.locator('#rule-guide'); panel.locator('summary').click()
        button=p.locator('#guide-copy')
        expect(button).to_be_disabled()
        p.locator('#post-url').fill('https://vk.ru/kinobestfilms?w=wall-240120678_1216')
        p.locator('#quantity').fill('3')
        p.locator('[data-rule=like]').check()
        p.locator('[data-rule=repost]').check()
        p.locator('[data-rule=member]').check()
        p.locator('[data-rule=text]').check()
        expect(button).to_be_disabled()
        p.locator('#phrase').fill('Участвую <лес>')
        p.locator('#extras summary').click()
        p.locator('#extra1').fill('https://vk.com/club123')
        p.locator('#extra2').fill('https://vk.com/club123?access_token=EXAMPLE')
        expect(button).to_be_disabled()
        assert 'EXAMPLE' not in panel.inner_text()
        p.locator('#extra2').fill('')
        p.locator('#manual-condition').fill('Приложить фото '+ 'Ф'*220)
        expect(p.locator('#guide-check')).to_contain_text('закрытой стене')
        expect(p.locator('#guide-check')).to_contain_text('вручную')
        for width in (320,390,1280):
            p.set_viewport_size({'width':width,'height':844})
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
            b=button.bounding_box()
            assert 0<=b['x'] and b['x']+b['width']<=width+0.1 and b['height']>=44
        button.click()
        expect(p.locator('#guide-status')).to_have_text('Условия скопированы.')
        copied=p.evaluate('window.captured')
        assert 'Количество победителей: 3.' in copied and 'https://vk.ru/club123' in copied
        assert '«Участвую <лес>»' in copied and copied.count('комментарий')==1
        assert 'EXAMPLE' not in copied and 'кинобест' not in copied
        p.evaluate('window.deny=true')
        button.click()
        fb=p.locator('#guide-fallback'); expect(fb).to_be_visible(); expect(fb).to_be_focused()
        assert fb.input_value()==copied
        assert fb.evaluate('(x)=>x.selectionEnd-x.selectionStart===x.value.length')
        p.locator('#quantity').fill('101')
        expect(button).to_be_disabled(); expect(fb).to_be_hidden()
        p.locator('#quantity').fill('1')
        p.locator('#prepare').click()
        expect(p.locator('#post-card')).to_contain_text('240120678')
        expect(p.locator('#post-card')).to_contain_text('1216')
        expect(p.locator('#setup-msg')).to_contain_text('ручной список')
        p.locator('#demo').click()
        expect(p.locator('#guide-check')).to_contain_text('вымышленными')
        expect(p.locator('#guide-list li')).to_have_count(2)
        p.locator('#confirm').check()
        p.locator('#collect').click()
        expect(p.locator('#roster-source')).to_contain_text('Демо')
        panel.locator('a').click()
        expect(p).to_have_url(BASE+'faq.html#unconfirmed')
        expect(p.locator('#unconfirmed p').first).to_be_visible()
        assert not traffic and not errors,(traffic,errors)
        browser.close()
        print('OK: guide state, safe text, copy/fallback, manual/demo provenance, VK link parsing, FAQ and 320/390/1280 layout; no external traffic.')
if __name__=='__main__':
    run()
