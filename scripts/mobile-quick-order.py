"""Single-step checkout: synthetic browser journeys against locally compiled assets."""
import os, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import expect, sync_playwright

ITEM="b4f79701-30f3-4cea-b14b-048a441fae69"
ORDER="6d9b981d-a29f-4d9e-a2ba-f1b7617549bd"
PRODUCT={"id":ITEM,"name_uz":"Sinov non","name_ru":"Тестовый хлеб","price":3500,"available":True,"category":"bakery"}

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*_args): pass

server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='dist'))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}'

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('MAXFUN_CHROMIUM') or None,args=['--no-sandbox'])
    labels={
        'uz':('Savatga','Savat','Ism','Telefon','Buyurtma berish','Buyurtma yuborildi','Taxi orqali yetkazish','Manzil va mo‘ljal'),
        'ru':('В корзину','Корзина','Имя','Телефон','Оформить заказ','Заказ отправлен','Доставка на такси','Адрес и ориентир'),
        'en':('Add to cart','Cart','Name','Phone','Place order','Order sent','Taxi delivery','Address and landmark')
    }
    def scenario(mode,width=320,scheme='light',language='uz'):
        page=browser.new_page(viewport={'width':width,'height':780},color_scheme=scheme)
        page.add_init_script(f"localStorage.lang='{language}'")
        requests,data=[],{"price":3500,"records":{}}
        def route_handler(route):
            path=route.request.url.split('/api/v1/')[1].split('?')[0]
            method=route.request.method
            if path=='orders' and method=='POST':
                body=route.request.post_data_json
                requests.append(body)
                assert body['quoted_prices']==[{'id':ITEM,'price':data['price']}]
                if mode=='click-disabled' and body['payment_method']=='click':
                    route.fulfill(status=409,json={'error':'click_unavailable'})
                    return
                if mode=='price' and data['price']==3500:
                    data['price']=4200
                    route.fulfill(status=409,json={"error":"price_changed"})
                    return
                assert body['total']==data['price']
                if body['key'] in data['records']:
                    assert data['records'][body['key']]==body
                else:
                    data['records'][body['key']]=body
                if mode=='loss' and len(requests)==1:
                    route.abort()
                    return
                route.fulfill(json={"id":ORDER,"status":"new","total":body["total"]})
                return
            if path=='checkout/quote':
                body=route.request.post_data_json
                assert list(body)==["items"],body
                route.fulfill(json={"total":data['price'],"lines":[{"id":ITEM,"quantity":1,"price":data['price']}]})
                return
            fixed={
                "products":[PRODUCT],"orders":[{"id":ORDER,"status":"new","total":data['price']}] if data['records'] else [],
                "auth/profile":{"connected":False},"payment-options":{"cash":True,"click":mode=='click-disabled'},
                "delivery/options":{"enabled":True,"fee":0,"customer_pays_taxi":True},
                "offers":{"promotions":[],"bundles":[]},"store/contact":{"name":"Oken Market"}
            }
            route.fulfill(json=fixed.get(path,{"ok":True}))
        page.route('**/api/v1/**',route_handler)
        page.goto(url)
        page.get_by_role('button',name=labels[language][0],exact=True).click()
        page.get_by_role('button',name=labels[language][1]+' · 1',exact=True).click()
        return page,requests,data
    def contact(page):
        page.get_by_label("Ism",exact=True).fill("Test mijoz")
        page.get_by_label("Telefon",exact=True).fill("00 000-00-00")
    def place(page):
        expect(page.get_by_role('button',name='Tekshirish',exact=True)).to_have_count(0)
        page.get_by_role('button',name='Buyurtma berish',exact=True).click()

    one,req,data=scenario('manual',360)
    one.get_by_role('radio',name='Taxi orqali yetkazish',exact=True).check()
    one.get_by_label('Manzil va mo‘ljal').fill('Sintetik manzil, uy 5')
    contact(one)
    expect(one.locator('.mf-quoted-total strong')).to_contain_text('500')
    expect(one.get_by_text('Jami summa faqat mahsulotlar uchun.',exact=False)).to_be_visible()
    assert one.evaluate('document.documentElement.scrollWidth === innerWidth')
    place(one)
    expect(one.get_by_text('Buyurtma yuborildi · #6d9b981d')).to_be_visible()
    assert len(req)==1 and req[0]['shipping']=={'mode':'delivery','address':'Sintetik manzil, uy 5'}
    assert req[0]['phone']=='+998000000000'
    print('PASS: one submit, quoted goods total and separate taxi charge, optional GPS/manual address')

    two,req,data=scenario('price',320,'dark')
    contact(two);place(two)
    expect(two.get_by_text('Narx yangilandi.',exact=False)).to_be_visible()
    expect(two.locator('.mf-quoted-total strong')).to_contain_text('200')
    assert len(req)==1 and not data['records']
    place(two)
    expect(two.get_by_text('Buyurtma yuborildi · #6d9b981d')).to_be_visible()
    assert len(req)==2 and req[0]['total']==3500 and req[1]['total']==4200 and req[0]['key']!=req[1]['key']
    print('PASS: changed price is shown inline and a new user tap is required')

    three,req,data=scenario('loss')
    contact(three);place(three)
    expect(three.get_by_text('Buyurtma holati hali noma’lum.',exact=False)).to_be_visible()
    assert len(req)==1 and len(data['records'])==1
    assert three.evaluate("localStorage.getItem('checkoutKey')") is None
    three.reload()
    three.get_by_role('button',name='Savat · 1',exact=True).click()
    expect(three.get_by_label('Telefon',exact=True)).to_be_disabled()
    three.get_by_role('button',name='Buyurtmani qayta tekshirish',exact=True).click()
    expect(three.get_by_text('Buyurtma yuborildi · #6d9b981d')).to_be_visible()
    assert len(req)==2 and req[0]==req[1] and len(data['records'])==1
    assert three.evaluate("sessionStorage.getItem('maxfun.pendingCheckout.v1')") is None
    print('PASS: unknown response + browser reload preserve exact payload/key; retry returns a single ID')

    four,req,data=scenario('click-disabled')
    contact(four)
    four.get_by_role('radio',name='CLICK orqali o‘tkazma').check()
    place(four)
    expect(four.get_by_text('CLICK hozir ishlamayapti.',exact=False)).to_be_visible()
    expect(four.get_by_label('Telefon',exact=True)).to_be_editable()
    assert len(req)==1 and not data['records']
    place(four)
    expect(four.locator('.mf-order-receipt')).to_be_visible()
    assert [r['payment_method'] for r in req]==['click','cash'] and req[0]['key']!=req[1]['key']
    print('PASS: unavailable CLICK unlocks the cart, cash requires a new tap')

    for lang,(_,_,name,phone,cta,sent,taxi,address) in labels.items():
        for width in (320,360):
            for scheme in ('light','dark'):
                page,req,data=scenario('matrix',width,scheme,lang)
                if scheme=='dark':
                    page.get_by_role('radio',name=taxi,exact=True).check()
                    page.get_by_label(address,exact=True).fill('Synthetic street 5')
                page.get_by_label(name,exact=True).fill('QA')
                page.get_by_label(phone,exact=True).fill('+998000000000')
                action=page.get_by_role('button',name=cta,exact=True)
                expect(action).to_be_enabled()
                assert action.bounding_box()['height']>=48
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(lang,width,scheme)
                action.click()
                expect(page.get_by_text(sent+' · #6d9b981d',exact=True)).to_be_visible()
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                assert len(req)==1 and req[0]['shipping']['mode']==('delivery' if scheme=='dark' else 'pickup')
                page.close()
    print('PASS: 12 checkout combinations across uz/ru/en, 320/360 px, light/pickup and dark/taxi')
    browser.close()

server.shutdown()
