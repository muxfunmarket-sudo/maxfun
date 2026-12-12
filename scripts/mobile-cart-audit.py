"""Run A11 in local Playwright only, after starting scripts/mobile-check QA fixtures.

Set MAXFUN_TEST_DB to an isolated .runtime/qa-* fixture and provide the matching
OWNER_PASSWORD. Override the local test port with MAXFUN_AUDIT_TEST_PORT if needed.
This test changes one synthetic catalog item using the local staff API.
"""
import os
from playwright.sync_api import expect, sync_playwright

assert os.environ.get("NODE_ENV") == "test"
assert not os.environ.get("DATABASE_URL")
assert os.environ.get("MAXFUN_TEST_DB", "").startswith(".runtime/qa-")
port = int(os.environ.get("MAXFUN_AUDIT_TEST_PORT", "38127"))
url = f"http://127.0.0.1:{port}"
api = url + "/api/v1/"
fixture_id = "11111111-1111-4111-8111-111111111111"

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("MAXFUN_CHROMIUM"), args=["--no-sandbox"])
    operator = pw.request.new_context(base_url=url)
    login = operator.post(api + "staff/login", max_redirects=0, data={"username": "owner", "password": os.environ["OWNER_PASSWORD"]})
    assert login.ok
    current = operator.get(api + "staff/catalog/products?q=QA-BREAD", max_redirects=0).json()
    assert len(current) == 1 and current[0]["id"] == fixture_id and current[0]["available"]
    product = current[0]
    buyer = browser.new_context(viewport={"width": 320, "height": 700}, color_scheme="dark")
    buyer.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url + "/") else route.abort())
    page = buyer.new_page()
    page.goto(url)
    page.get_by_placeholder("Mahsulot qidirish...").fill("Sinov non")
    page.get_by_role("button", name="Savatga", exact=True).click()
    assert operator.post(
        api + f"staff/catalog/products/{fixture_id}/update", max_redirects=0,
        data={"price": product["price"], "expected_price": product["price"],
              "available": False, "expected_available": True, "category": product["category"]},
    ).ok
    with page.expect_response(lambda response: response.url == api + "checkout/quote") as pending:
        page.get_by_role("button", name="Savat · 1", exact=True).click()
    quote = pending.value
    assert quote.status == 409
    assert quote.json() == {"error": "product_unavailable", "ids": [fixture_id]}
    line = page.locator(".mf-cart-line").filter(has_text="Sinov non")
    expect(line.get_by_role("button", name="Olib tashlash", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Buyurtma berish", exact=True)).to_be_disabled()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    line.get_by_role("button", name="Olib tashlash", exact=True).click()
    expect(page.get_by_role("heading", name="Savat bo‘sh", exact=True)).to_be_visible()
    print("PASS 320px dark storefront: opening an outdated cart flags one unavailable item, blocks checkout and offers removal")
    browser.close()
