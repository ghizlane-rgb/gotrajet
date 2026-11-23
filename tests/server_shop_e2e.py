"""Local e-commerce delivery on the REAL backend, in three browsers: merchant, driver, client.
1. Start a fresh dev server on an empty database (test accounts and two seed drivers are created), e.g.:
     DATABASE_URL=sqlite:///C:/tmp/shop-e2e.db PORT=8031 python backend/run.py
2. Run:  GJ_URL=http://127.0.0.1:8031 python tests/server_shop_e2e.py
"""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = os.getenv("GJ_URL", "http://127.0.0.1:8000")
OUT = Path(__file__).resolve().parents[1] / "outputs" / "qa"
OUT.mkdir(parents=True, exist_ok=True)
results, errors = [], []


def check(name, ok):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name)


def login(browser, email):
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000}, bypass_csp=True)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL + "/#login", wait_until="domcontentloaded")
    page.wait_for_selector("#auth-form")
    page.evaluate("setLanguage('fr')")
    page.fill("#auth-form [name=email]", email)
    page.fill("#auth-form [name=password]", "test1234")
    page.locator("#auth-form button.btn.wide, #auth-form button[type=submit]").first.click()
    # Signed in AND sent to the home space (sign-in navigates once the account is loaded).
    page.wait_for_function("window.GJ && GJ.S.me && route.page !== 'login'", timeout=15000)
    page.wait_for_timeout(300)
    return page


def go(page, r, wait=400):
    page.evaluate("(r) => go(r)", r)
    page.wait_for_timeout(wait)


with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True)
    m = login(browser, "sender.test@example.com")

    # Merchant: shop, then an order with 400 MAD to collect
    go(m, "space-shop", 900)
    m.wait_for_selector("#shop-form")
    m.fill("#shop-form [name=name]", "Boutique E2E")
    m.fill("#shop-form [name=address]", "boulevard Anfa")
    m.click("#shop-form button.btn.wide")
    m.wait_for_selector(".space-hero.shop", timeout=10000)
    check("shop saved on the server", m.evaluate("GJShop.SV.shop && GJShop.SV.shop.name") == "Boutique E2E")
    start = m.evaluate("state.balance")
    go(m, "shop-new")
    m.fill("[name=clientName]", "Leila Amrani")
    m.fill("[name=clientPhone]", "+212600111222")
    m.fill("[name=clientAddress]", "8 rue Al Massira")
    m.fill("[name=content]", "Robe et foulard")
    m.fill("[name=value]", "300")
    m.fill("[name=cod]", "400")
    m.click("#shop-order-form button.btn.wide")
    m.wait_for_function("route.page === 'shop-order'", timeout=10000)
    check(f"fee taken from the merchant ({start} -> {m.evaluate('state.balance')})", m.evaluate("state.balance") == start - 25)
    m.wait_for_selector(".cand", timeout=15000)
    names = m.evaluate("[...document.querySelectorAll('.cand-main b')].map(e => e.textContent)")
    kms = m.evaluate("[...document.querySelectorAll('.cand-dist b')].map(e => e.textContent)")
    check(f"seed drivers ranked nearest first {names} {kms}", names[:2] == ["Youssef B.", "Salma E."])
    m.screenshot(path=str(OUT / "shop-server-dispatch.png"), full_page=True)
    m.locator(".cand [data-action=pick-courier]").first.click()
    m.wait_for_selector(".code-box strong", timeout=10000)
    pickup = m.locator(".code-box strong").inner_text().strip()
    order = m.evaluate("GJShop.SV.orders[0]")
    check("pickup code shown to the merchant", len(pickup) == 4)

    # Driver (seed account Youssef): sees the job, accepts, picks up, delivers
    d = login(browser, "youssef@example.com")
    go(d, "space-courier", 1200)
    d.wait_for_selector(".so-job", timeout=10000)
    check("driver received the job", d.locator(".so-job [data-action=job-accept]").count() == 1)
    d.locator(".so-job [data-action=job-accept]").first.click()
    d.wait_for_selector("#job-pickup-form", timeout=10000)
    d.fill("#job-pickup-form [name=code]", pickup)
    d.click("#job-pickup-form button")
    d.wait_for_selector("#job-deliver-form", timeout=10000)
    check("cash to collect shown to the driver", "400" in d.locator(".so-action").inner_text())

    # Client: tracking link without an account
    c = browser.new_context(viewport={"width": 390, "height": 844}, bypass_csp=True).new_page()
    c.on("pageerror", lambda e: errors.append(str(e)))
    c.goto(f"{URL}/#suivi/{order['trackToken']}", wait_until="domcontentloaded")
    c.wait_for_selector(".code-box.big strong", timeout=15000)
    c.evaluate("setLanguage('fr')")
    client_code = c.locator(".code-box.big strong").inner_text().strip()
    check("client sees their code, signed out", len(client_code) == 4 and c.evaluate("!GJ.S.me"))
    c.screenshot(path=str(OUT / "shop-server-client.png"), full_page=True)

    before = d.evaluate("state.balance")
    d.fill("#job-deliver-form [name=code]", client_code)
    d.click("#job-deliver-form button")
    d.wait_for_function("GJShop.SV.jobs.some(j => j.status === 'done')", timeout=10000)
    d.wait_for_timeout(500)
    check(f"driver earned 22.5 and holds the 400 collected ({before} -> {d.evaluate('state.balance')})", round(d.evaluate("state.balance") - before, 2) == round(22.5 - 400, 2))

    go(m, "shop-orders", 300)
    go(m, "shop-order/" + order["id"], 300)
    m.evaluate("GJShop.SV.at.shop = 0")
    go(m, "shop-order/" + order["id"], 1500)
    o = m.evaluate("GJShop.SV.orders.find(x => x.id === route.param)")
    check("merchant sees it delivered, payout due in 24 h", o["status"] == "delivered" and o["payoutStatus"] == "pending")
    c.reload(wait_until="domcontentloaded")
    c.wait_for_timeout(2500)
    check("client page says delivered", c.locator(".track-hero h1").inner_text().strip() == "Livrée")
    check("no JavaScript errors " + " | ".join(errors[:3]), not errors)
    browser.close()

failed = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
raise SystemExit(1 if failed else 0)
