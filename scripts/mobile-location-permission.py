"""Mobile permission smoke test against a local MAXFUN preview, no real Telegram or location."""
import os
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

url=os.environ.get("MAXFUN_LOCATION_TEST_URL","http://127.0.0.1:4174")
assert urlsplit(url).hostname in {"127.0.0.1","localhost","::1"}
fake_tg="""() => {
 const manager = {
   isInited:false,isLocationAvailable:true,isAccessGranted:false,isAccessRequested:false,
   init(cb){this.isInited=true;cb()},
   getLocation(cb){
    window.qaAsks++;
    this.isAccessRequested=true;
    if(!window.qaAllow){cb(null);return}
    this.isAccessGranted=true;
    cb({latitude:42.654321,longitude:70.345678,horizontal_accuracy:35});
   },
   openSettings(){window.qaSettings++;}
 };
 window.qaAsks=0;window.qaSettings=0;window.qaAllow=true;
 window.Telegram={WebApp:{LocationManager:manager,isVersionAtLeast:v=>v==='8.0'}};
 }"""
product={"id":"b4f79701-30f3-4cea-b14b-048a441fae69","name_uz":"Sinov non","name_ru":"Тест хлеб","price":3500,"available":True,"category":"bread"}
bodies=[]
def api(route):
    path=route.request.url.split("/api/v1/")[1].split("?")[0]
    if route.request.method=="POST":
        bodies.append((path,route.request.post_data_json))
    result={"products":[product],"orders":[],"promotions":[],"catalog/offers":{"offers":[],"bundles":[]},
        "delivery/options":{"enabled":True,"fee":0,"customer_pays_taxi":True},"payment-options":{"cash":True,"click":False},
        "auth/profile":{"connected":True},"store/contact":{"name":"Oken Market"}}.get(path,{"ok":True})
    route.fulfill(json=result)

with sync_playwright() as play:
    browser=play.chromium.launch(executable_path=os.environ.get("MAXFUN_CHROMIUM") or None,args=["--no-sandbox"])
    def page(fake=True,color="light",external_sdk=False):
        context=browser.new_context(viewport={"width":320,"height":660},is_mobile=True,has_touch=True,color_scheme=color)
        context.route("**/api/v1/**",api)
        context.route("https://telegram.org/js/telegram-web-app.js*", lambda route: route.fulfill(content_type="application/javascript",body="("+fake_tg+")()") if external_sdk else route.abort())
        if fake and not external_sdk: context.add_init_script("("+fake_tg+")()")
        return context.new_page()
    def open_app(p): p.goto(url+"/#tgWebAppPlatform=android&tgWebAppData=synthetic")
    def checkout(p):
        p.get_by_role("button",name="Savatga",exact=True).first.click()
        p.get_by_role("button",name="Savat · 1",exact=True).click()
        p.get_by_role("radio",name="Taxi orqali yetkazish",exact=True).check()
        return p.get_by_role("button",name="Joylashuvimni belgilash")
    one=page(color="dark");open_app(one)
    dialog=one.get_by_role("dialog",name="Yetkazish manzilini belgilang")
    expect(dialog).to_be_visible()
    assert one.evaluate("qaAsks")==0
    assert one.evaluate("document.documentElement.scrollWidth <= innerWidth")
    dialog.get_by_role("button",name="Keyinroq").click();expect(dialog).not_to_be_visible()
    assert one.evaluate("qaAsks")==0
    open_app(one);expect(dialog).not_to_be_visible()
    checkout(one).click()
    expect(one.get_by_text("Joylashuv belgilandi",exact=False)).to_be_visible()
    assert one.evaluate("qaAsks")==1
    print("PASS 320px dark: skip persists, checkout still asks, precise GPS attached only there")
    two=page(external_sdk=True);open_app(two)
    expect(two.get_by_role("dialog")).to_be_visible()
    if os.environ.get("MAXFUN_LOCATION_SCREENSHOT"): two.screenshot(path=os.environ["MAXFUN_LOCATION_SCREENSHOT"])
    two.get_by_role("button",name="Ruxsat berish",exact=True).click()
    expect(two.get_by_role("dialog")).not_to_be_visible()
    assert two.evaluate("qaAsks")==1
    assert not any("42.654321" in str(body) for _,body in bodies)
    assert "42.654321" not in str(two.evaluate("JSON.stringify(localStorage)"))
    print("PASS Telegram consent via real API adapter shape; onboarding coordinates neither stored nor sent")
    three=page();open_app(three);expect(three.get_by_role("dialog")).to_be_visible()
    three.evaluate("window.qaAllow=false")
    three.get_by_role("button",name="Ruxsat berish",exact=True).click()
    expect(three.get_by_role("button",name="Sozlamalar",exact=True)).to_be_visible()
    three.get_by_role("button",name="Sozlamalar",exact=True).click()
    assert three.evaluate("qaSettings")==1
    three.get_by_role("button",name="Davom etish",exact=True).click()
    checkout(three).click()
    expect(three.get_by_label("Manzil va mo‘ljal")).to_be_editable()
    expect(three.get_by_role("button",name="Telegram sozlamalari",exact=True)).to_be_visible()
    print("PASS denial keeps manual checkout, settings opens only by user button")
    four=page(False);four.goto(url)
    expect(four.get_by_role("button",name="Savatga",exact=True).first).to_be_visible()
    expect(four.get_by_role("dialog")).not_to_be_visible()
    print("PASS ordinary web shop has no unsolicited location prompt")
