"""Deterministic mobile preview; static compiled assets and synthetic API, no live services."""
import argparse, os, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

def main():
    arg = argparse.ArgumentParser()
    arg.add_argument('--dist', default='dist')
    arg.add_argument('--shots', type=Path)
    options = arg.parse_args()
    if options.shots:
        options.shots.mkdir(parents=True,exist_ok=True)
    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self,*_args): pass
    server = ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=options.dist))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    products = [
      {'id':'21111111-1111-4111-8111-111111111111','sku':'DEMO-WATER','name_uz':'Namuna suv','name_ru':'Тестовая вода','available':True,'price':3500,'category':'water'},
      {'id':'22222222-2222-4222-8222-222222222222','sku':'DEMO-APPLE','name_uz':'Namuna olma','name_ru':'Тестовые яблоки','available':True,'price':12000,'category':'fresh'},
      {'id':'23333333-3333-4333-8333-333333333333','sku':'DEMO-NON','name_uz':'Namuna non','name_ru':'Тестовый хлеб','available':True,'price':6000,'category':'bakery'},
      {'id':'24444444-4444-4444-8444-444444444444','sku':'DEMO-CHOC','name_uz':'Namuna shokolad','name_ru':'Тестовый шоколад','available':True,'price':8500,'category':'chocolate'},
    ]
    def api(route):
        path = route.request.url.split('/api/v1/',1)[1]
        if path.startswith('products?'):
            result = products[:1] if 'category=drinks' in path else products
        elif path.startswith('store/contact'):
            result = {'name':'Oken Market','address':'Oltiariq, Farg‘ona viloyati'}
        elif path.startswith('delivery/options'):
            result = {'enabled':True,'fee':0,'customer_pays_taxi':True}
        elif path.startswith('payment-options'):
            result = {'cash':True,'click':False}
        elif path == 'orders':
            result = []
        elif path == 'checkout/quote':
            lines = [{**item,'price':next(p['price'] for p in products if p['id']==item['id'])} for item in route.request.post_data_json['items']]
            result = {'total':sum(line['price']*line['quantity'] for line in lines),'lines':lines}
        elif path.endswith('offers'):
            result = []
        else:
            result = {'ok':True}
        route.fulfill(json=result)
    with sync_playwright() as pw:
        binary = os.getenv('MAXFUN_CHROMIUM')
        browser = pw.chromium.launch(**({'executable_path':binary} if binary else {}),args=['--no-sandbox'])
        for width, theme in [(320,'dark'),(360,'light'),(390,'light')]:
            page = browser.new_page(viewport={'width':width,'height':820}, color_scheme=theme)
            page.route('**/api/v1/**',api)
            page.goto(base,wait_until='networkidle')
            dock = page.get_by_role('navigation',name='Asosiy bo‘limlar')
            assert dock.get_by_role('button').count() == 4
            box = dock.bounding_box()
            assert abs(box['x'])<1 and abs(box['width']-width)<1 and abs(box['y']+box['height']-820)<1,box
            for button in dock.get_by_role('button').all():
                dimensions = button.bounding_box()
                assert dimensions['height'] >= 60 and dimensions['width'] >= 44,dimensions
            assert dock.locator('svg[aria-hidden=true]').count() == 4
            assert dock.get_by_role('button',name='Bosh sahifa').get_attribute('aria-current')=='page'
            category=page.get_by_role('button',name='Suvlar',exact=True)
            category.click()
            assert category.get_attribute('aria-pressed')=='true'
            page.get_by_text('Namuna suv',exact=True).wait_for()
            assert not page.get_by_text('Namuna olma',exact=True).count()
            page.get_by_role('button',name='Savatga').click()
            dock.get_by_role('button',name='Savat · 1',exact=True).click()
            assert dock.get_by_role('button',name='Savat · 1',exact=True).get_attribute('aria-current')=='page'
            dock.get_by_role('button',name='Buyurtmalarim',exact=True).click()
            page.get_by_text('Hozircha buyurtma yo‘q',exact=True).wait_for()
            dock.get_by_role('button',name='Profil').click()
            page.get_by_role('button',name='English',exact=True).click()
            page.get_by_role('navigation',name='Main navigation').get_by_role('button',name='Home',exact=True).click()
            page.get_by_role('button',name='All',exact=True).click()
            page.get_by_text('Namuna olma',exact=True).wait_for()
            assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
            if options.shots and width in (320,390):
                page.get_by_role('navigation',name='Main navigation').get_by_role('button',name='Profile').click()
                page.get_by_role('button',name='O‘zbekcha',exact=True).click()
                page.get_by_role('navigation',name='Asosiy bo‘limlar').get_by_role('button',name='Bosh sahifa').click()
                page.get_by_text('Namuna olma',exact=True).wait_for()
                page.screenshot(path=options.shots/f'maxfun-{theme}.png',animations='disabled')
            print(f'PASS {width}px {theme}: full-width dock, four large tabs, category selection, cart badge, locale, no overflow')
            page.close()
        browser.close()
    server.shutdown()

if __name__=='__main__':
    main()
