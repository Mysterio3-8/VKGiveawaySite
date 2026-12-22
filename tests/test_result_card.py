"""Offline Playwright tests: actually download PNGs, compare winner labels with JSON.
Optional test-only dependencies: playwright, Pillow; select Chromium via CHROMIUM_PATH.
"""
import io
import json
import mimetypes
import os
import time
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image, ImageStat
from playwright.sync_api import sync_playwright, expect

ASSETS = Path(__file__).resolve().parents[1] / 'docs'
SITE = 'https://draw.test/VKGiveawaySite/'
API = 'https://api.draw.test/api/'
POST = 'wall-1234_5678'
ROUND = '13723aaa-9cf1-4fe9-8eed-0c9943628e36'
TOKEN = 'organizer-fixture-not-public'
PRIVATE = 'fixture-private-evidence'
NAMES = ['Юлия Соловьёва', 'Аня 🪷', '李娜', 'Очень-длинное-имя-' * 11, 'Тёзка', 'Тёзка']

def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
        def newpage(live=False):
            ctx=browser.new_context(viewport={'width':320,'height':750}, reduced_motion='reduce')
            issues=[]
            ctx.add_init_script('''{
              const fn=CanvasRenderingContext2D.prototype.fillText;
              window.__cardText=[];
              CanvasRenderingContext2D.prototype.fillText=function(s,x,y,...args){
                if(this.canvas.width===1080) {
                  const w=this.measureText(s).width;
                  window.__cardText.push([s,this.textAlign==='right'?x-w:x,this.textAlign==='right'?x:x+w,y]);
                }
                return fn.call(this,s,x,y,...args);
              };
            }''')
            def intercept(route):
                url=route.request.url
                if url.startswith(SITE):
                    f=ASSETS/(urlparse(url).path.split('/')[-1] or 'index.html')
                    if f.name=='config.js' and live:
                        route.fulfill(content_type='application/javascript',body='window.VK_GIVEAWAY_CONFIG={apiBase:"https://api.draw.test"};');return
                    if f.is_file():
                        route.fulfill(content_type=mimetypes.guess_type(f.name)[0] or 'application/octet-stream',body=f.read_bytes());return
                elif live and url.startswith(API):
                    endpoint=url[len(API):]
                    head={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type'}
                    people=[{'id':i+101,'name':n,'status':'pass','checks':{'like':'yes'},'reasons':{'like':PRIVATE}} for i,n in enumerate(NAMES)]
                    people.append({'id':999,'name':'Неучастник_не_печатать','status':'fail','checks':{'like':'no'}})
                    winners=[{'id':p['id'],'name':p['name']} for p in people[:-1]]
                    responses={'public-stats':{'draws':0,'participants':0,'winners':0,'communities':0},
                        'preview':{'post':POST,'group_id':1234,'revision':'v1','suggested_rules':{'like':True}},
                        'history':{'draws':[]},
                        'collect':{'post':POST,'session_id':'session-only','complete':True,'participants':people,'rules':{'like':True}},
                        'draw':{'id':ROUND,'post':POST,'date':'2026-03-11T00:01:00Z','winners':winners,'pool_size':len(winners),'counts':{'total':7,'pass':6,'fail':1},'rules':{'like':True},'internal':PRIVATE}}
                    if route.request.method=='OPTIONS':
                        route.fulfill(status=204,headers=head);return
                    if endpoint in responses:
                        route.fulfill(json=responses[endpoint],headers=head);return
                issues.append(url)
                route.abort()
            ctx.route('**/*',intercept)
            page=ctx.new_page()
            page.on('pageerror',lambda e:issues.append(str(e)))
            page.goto(SITE)
            return ctx,page,issues
        def export(page,box,index=0):
            if box.locator('select').count():
                box.get_by_label('Лист карточки для VK').select_option(str(index))
            page.evaluate('window.__cardText=[]')
            # Do not simulate a burst of automatic downloads; Chromium limits them.
            time.sleep(.17)
            with page.expect_download() as job:
                box.get_by_role('button',name='Скачать карточку PNG').click()
            file=job.value
            assert file.failure() is None and file.suggested_filename.endswith('.png')
            buf=file.path().read_bytes()
            image=Image.open(io.BytesIO(buf))
            assert image.format=='PNG' and image.size==(1080,1080)
            image.load()
            assert min(ImageStat.Stat(image.convert('RGB')).stddev)>10
            # Verify actual rendered labels as well as downloaded bitmap, not merely UI.
            labels=page.evaluate('window.__cardText')
            assert labels and all(63.99<=left<=right<=1016.01 and 0<y<1080 for text,left,right,y in labels),labels
            if os.environ.get('CARD_PREVIEW') and any(v[0]=='Учебный пример' for v in labels):
                image.save(os.environ['CARD_PREVIEW'])
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            return [line[0] for line in labels],file.suggested_filename
        def json_record(box):
            with box.page.expect_download() as job:
                box.get_by_role('button',name='Скачать протокол JSON').click()
            return json.loads(job.value.path().read_text())

        ctx,p,issues=newpage()
        box=p.locator('#result')
        expect(box.get_by_role('button',name='Скачать карточку PNG')).to_have_count(0)
        p.locator('#demo').click();p.locator('#confirm').check()
        p.locator('#collect').click();p.locator('#draw').click()
        expect(box.locator('ol li')).to_have_count(1)
        demo=json_record(box);labels,_=export(p,box)
        assert demo['winners'][0]['name'] in labels and 'Учебный пример' in labels and 'Лист 1 из 1' in labels
        assert 'Раунд: '+demo['round'] in labels
        # The same immutable winners and mode are available after reopening history.
        p.reload();hist=p.locator('#history-list details').first;hist.locator('summary').click()
        again,_=export(p,hist);assert labels==again
        assert not issues,issues;ctx.close()

        ctx,p,issues=newpage()
        p.locator('#post-url').fill('https://vk.ru/'+POST);p.locator('#quantity').fill('100');p.locator('#prepare').click()
        p.locator('#manual summary').click();p.locator('#manual-rules').fill(PRIVATE)
        p.locator('#ids').fill('\n'.join(str(i) for i in range(5001,5101)))
        p.locator('#manual-confirm').check();p.locator('#import').click();p.locator('#draw').click()
        box=p.locator('#result');expect(box.locator('ol li')).to_have_count(100)
        record=json_record(box);names=[w['name'] for w in record['winners']]
        assert len(set(names))==100
        assert box.locator('select option').count()==13
        seen=[]
        for i in range(13):
            labels,filename=export(p,box,i)
            assert 'Лист %s из 13'%(i+1) in labels and 'Ручной список' in labels and PRIVATE not in str(labels)
            assert ('-%s-iz-13.png'%(i+1)) in filename
            page_names=[s for s in labels if s in names]
            assert page_names==names[i*8:i*8+8]
            seen.extend(page_names)
        assert seen==names and not issues,issues;ctx.close()

        ctx,p,issues=newpage(live=True)
        p.locator('#post-url').fill('https://vk.ru/'+POST);p.locator('#quantity').fill(str(len(NAMES)));p.locator('#prepare').click()
        p.locator('#key').fill(TOKEN);p.locator('#connect').click();p.locator('#confirm').check()
        p.locator('#collect').click();p.locator('#draw').click()
        box=p.locator('#result');expect(box.locator('ol li')).to_have_count(len(NAMES))
        labels,filename=export(p,box)
        assert 'Серверный розыгрыш' in labels and 'Раунд: '+ROUND in labels
        assert '11.03.2026, 00:01 UTC' in labels and NAMES[0] in labels and NAMES[1] in labels and NAMES[2] in labels
        assert any('…' in s and 'id104' in s for s in labels) and 'Полные имена в JSON' in labels
        assert 'Тёзка · id105' in labels and 'Тёзка · id106' in labels
        assert all(s not in str(labels)+filename for s in [PRIVATE,TOKEN,'Неучастник_не_печатать','session-only'])
        assert not issues,issues;ctx.close()
        browser.close()
        print('OK: 16 actual mobile PNG downloads; three source modes, history replay, 100/100 winners in 13 sheets, Unicode and private-field exclusion.')
if __name__=='__main__':
    run()
