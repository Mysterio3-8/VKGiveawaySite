"""Verify official community links without accessing VK or sending messages."""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]/'docs'
BASE='https://konkurs.test/VKGiveawaySite/'
PAGES=('index.html','pro.html','recommend.html','faq.html','contacts.html','account.html','privacy.html','terms.html')
VK='https://vk.ru/konkursklik'
def run():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
        n=0
        for js in (False,True):
            ctx=browser.new_context(java_script_enabled=js,viewport={'width':320,'height':844})
            def serve(route):
                if route.request.url.startswith(BASE):
                    p=ROOT/(urlparse(route.request.url).path.split('/')[-1] or 'index.html')
                    if p.is_file():
                        route.fulfill(content_type=mimetypes.guess_type(p.name)[0] or 'application/octet-stream',body=p.read_bytes());return
                route.abort()
            ctx.route('**/*',serve)
            p=ctx.new_page()
            for page in PAGES:
                for width in (320,390,1280):
                    p.set_viewport_size({'width':width,'height':844});p.goto(BASE+page)
                    link=p.locator('header a.vk-square');expect(link).to_be_visible();expect(link).to_have_attribute('href',VK)
                    expect(link).to_have_attribute('target','_blank');expect(link).to_have_attribute('rel','noopener noreferrer')
                    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    if page=='contacts.html':
                        links=p.locator('main a[data-vk-channel]');assert links.count()==2
                        for a in links.all():expect(a).to_be_visible();expect(a).to_have_attribute('href',VK)
                    n+=1
            ctx.close()
        browser.close();print(f'OK: {n} community-link page/viewport checks, JS on and off, no VK requests')
if __name__=='__main__':run()
