"""Offline checks for crawlable public pages. No search engine credentials."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
import xml.etree.ElementTree as ET

BASE='https://mysterio3-8.github.io/VKGiveawaySite/'
PAGES=('index.html','pro.html','recommend.html','faq.html','contacts.html','account.html','privacy.html','terms.html')
ROOT=Path(__file__).resolve().parents[1]/'docs'
class Page(HTMLParser):
    def __init__(self):
        super().__init__(); self.meta={};self.links=[];self.hrefs=[];self.titles=[];self.title_open=False;self.h1=0
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='meta': self.meta[a.get('name',a.get('property',''))]=a.get('content','')
        if tag=='link': self.links.append(a)
        if tag=='a' and 'href' in a:self.hrefs.append(a['href'])
        if tag=='title': self.title_open=True
        if tag=='h1': self.h1+=1
    def handle_endtag(self,tag):
        if tag=='title': self.title_open=False
    def handle_data(self,data):
        if self.title_open:self.titles.append(data)

def run():
    seen_title=set();seen_description=set(); sitemap=set();
    for fname in PAGES:
        p=Page();p.feed((ROOT/fname).read_text(encoding='utf-8'))
        canonical=BASE if fname=='index.html' else BASE+fname
        assert [x.get('href') for x in p.links if x.get('rel')=='canonical']==[canonical],fname
        title=''.join(p.titles).strip(); desc=p.meta.get('description','').strip()
        assert title and title not in seen_title and desc and desc not in seen_description and p.h1==1, fname
        seen_title.add(title);seen_description.add(desc)
        robots=p.meta.get('robots','').lower()
        if fname=='account.html':assert 'noindex' in robots
        else:
            assert 'noindex' not in robots and p.meta.get('og:url')==canonical,fname
            assert p.meta.get('og:title')==title and p.meta.get('og:description')==desc,fname
            sitemap.add(canonical)
        for href in p.hrefs:
            url=urlsplit(urljoin(canonical,href))
            if url.scheme=='https' and url.netloc=='mysterio3-8.github.io' and url.path.startswith('/VKGiveawaySite/'):
                relative=url.path.removeprefix('/VKGiveawaySite/') or 'index.html'
                assert (ROOT/relative).is_file(),(fname,href)
    root=ET.parse(ROOT/'sitemap.xml').getroot()
    urls={x.text for x in root.findall('.//{http://www.sitemaps.org/schemas/sitemap/0.9}loc')}
    assert urls==sitemap,(urls,sitemap)
    print('OK: 8 unique pages, canonical SEO and social metadata, public sitemap, private account excluded, internal navigation.')
if __name__=='__main__':run()
