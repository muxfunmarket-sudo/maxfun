"""A13 UI regression on a built checkout, served with local mocked APIs only."""
import argparse
import functools
import http.server
import json
import os
import threading
from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--dist", default="dist", help="QA build directory with VITE_API_BASE_URL=https://maxfun.invalid")
args = parser.parse_args()

class Fixture(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def json(self, status, value, cookie=False):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        if cookie:
            self.send_header("Set-Cookie", "staff_fixture=1; HttpOnly; SameSite=Strict; Path=/")
        self.end_headers()
        self.wfile.write(json.dumps(value).encode())

    def do_GET(self):
        if self.path == "/business":
            self.path = "/index.html"
        if self.path == "/api/v1/telegram/status":
            return self.json(200, {"ready": False})
        if self.path == "/api/v1/staff/me":
            if "staff_fixture=1" in self.headers.get("Cookie", ""):
                return self.json(200, {"role": "owner"})
            return self.json(401, {"error": "session_required"})
        if self.path in ("/api/v1/staff/orders", "/api/v1/staff/payments"):
            return self.json(200, [])
        return super().do_GET()

    def do_POST(self):
        if self.path == "/api/v1/staff/login":
            self.rfile.read(int(self.headers.get("Content-Length", 0)))
            return self.json(200, {"role": "owner"}, cookie=True)
        return self.json(404, {})

server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Fixture, directory=args.dist))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}"

def no_overflow(page, width, where):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, where)

NATIVE_BRIDGE = """() => {
    localStorage.lang = 'en';
    const props = (name, ...methods) => ({name, methods: methods.map(name=>({name,rtype:'promise'}))});
    window.CapacitorCustomPlatform = {name:'android'};
    window.Capacitor = {
      PluginHeaders:[
        props('MaxfunDevice','loadSession','clearSession','getSignerFingerprint','openApkUpdate'),
        props('App','getInfo','addListener','removeListener'),
        props('CapacitorHttp','request'),
      ],
      nativePromise(name, method, options) {
        if (name==='App' && method==='getInfo') return Promise.resolve({build:'1'});
        if (name==='App') return Object.assign(Promise.resolve({}),{remove:()=>Promise.resolve()});
        if (name==='MaxfunDevice' && method==='openApkUpdate') return Promise.reject(new Error('fixture'));
        if (name==='MaxfunDevice') return Promise.resolve({});
        const endpoint = new URL(options.url);
        if (endpoint.origin!=='https://maxfun.invalid') return Promise.reject(new Error('unexpected endpoint'));
        if (endpoint.pathname==='/api/v1/app/update') return Promise.resolve({status:200,data:{
          available:true,version:'1.0.9',versionCode:10,signerSha256:null,
          url:'https://github.com/muxfunmarket-sudo/maxfun/releases/download/maxfun-android-preview-abcdef123/MAXFUN-v1.0.9.apk',
        }});
        return Promise.resolve({status:200,data:{linked:false,ready:false}});
      },
    };
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("MAXFUN_CHROMIUM"), args=["--no-sandbox"])
    for width in (320, 360):
        page = browser.new_page(viewport={"width": width, "height": 740})
        page.emulate_media(color_scheme="dark")
        page.goto(url + "/business")
        business = page.locator(".business-shell")
        expect(business).to_have_attribute("data-resolved-theme", "dark", timeout=4000)
        dark_login = page.locator(".staff-welcome")
        expect(dark_login).to_have_css("background-color", "rgb(34, 29, 34)")
        no_overflow(page, width, "dark login")

        settings = page.get_by_text("Sozlamalar", exact=True)
        assert settings.bounding_box()["height"] >= 44
        settings.click()
        theme = page.get_by_role("combobox", name="Ko‘rinish")
        assert theme.bounding_box()["height"] >= 44
        theme.select_option("light")
        expect(business).to_have_attribute("data-resolved-theme", "light")
        expect(dark_login).not_to_have_css("background-color", "rgb(34, 29, 34)")
        no_overflow(page, width, "light preference sheet")
        page.get_by_role("combobox", name="Ilova tili").select_option("ru")
        expect(page.locator("html")).to_have_attribute("lang", "ru")
        expect(page.get_by_role("combobox", name="Оформление")).to_be_visible()
        page.get_by_role("combobox", name="Язык приложения").select_option("en")
        expect(page.locator("html")).to_have_attribute("lang", "en")
        expect(page.get_by_role("combobox", name="Appearance")).to_be_visible()
        page.get_by_role("combobox", name="App language").select_option("uz")
        page.get_by_role("combobox", name="Ko‘rinish").select_option("system")
        expect(business).to_have_attribute("data-resolved-theme", "dark")
        page.emulate_media(color_scheme="light")
        expect(business).to_have_attribute("data-resolved-theme", "light")
        page.emulate_media(color_scheme="dark")
        expect(business).to_have_attribute("data-resolved-theme", "dark")
        settings.click()

        page.get_by_text("Ega uchun zaxira kirish", exact=True).click()
        page.get_by_label("Login", exact=True).fill("fixture")
        page.get_by_label("Parol", exact=True).fill("synthetic-fixture-only")
        page.get_by_role("button", name="Kirish", exact=True).click()
        page.get_by_role("button", name="Mahsulot qo‘shish", exact=True).click()
        expect(page.locator(".workflow-form")).to_have_css("background-color", "rgb(34, 29, 34)")
        no_overflow(page, width, "dark product form")
        page.get_by_text("Sozlamalar", exact=True).click()
        page.get_by_role("combobox", name="Ko‘rinish").select_option("light")
        expect(business).to_have_attribute("data-resolved-theme", "light")
        no_overflow(page, width, "light product form")
        page.reload()
        expect(business).to_have_attribute("data-resolved-theme", "light")
        print(f"PASS {width}px business system/override theme, Uzbek/Russian/English controls and persisted preference", flush=True)
        page.close()

        native = browser.new_page(viewport={"width": width, "height": 515})
        native.add_init_script("(" + NATIVE_BRIDGE + ")()")
        native.emulate_media(color_scheme="dark")
        native.goto(url)
        notice = native.get_by_role("dialog", name="Update available")
        expect(notice).to_be_visible()
        expect(notice).to_have_css("background-color", "rgb(34, 29, 35)")
        no_overflow(native, width, "dark mocked Android update dialog")
        native.emulate_media(color_scheme="light")
        expect(notice).to_have_css("background-color", "rgb(255, 249, 242)")
        no_overflow(native, width, "light mocked Android update dialog")
        update = notice.get_by_role("button", name="Update", exact=True)
        assert update.bounding_box()["height"] >= 44
        update.click()
        expect(notice.get_by_role("link", name="Open APK in browser")).to_be_visible()
        notice.get_by_role("button", name="Later").click()
        expect(notice).not_to_be_visible()
        print(f"PASS {width}px mocked Android UpdateNotice in English, dark/light, and failure fallback", flush=True)
        native.close()
    browser.close()
server.shutdown()
