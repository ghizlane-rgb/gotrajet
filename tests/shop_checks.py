"""Browser checks for the local e-commerce delivery (static demo on port 4173):
merchant space → new delivery → nearest drivers → demo driver delivers → payout; relay order; driver space with
guarantee, accept, pickup and delivery codes; client tracking page; FR/AR × 1440/390 without overflow or JS errors.
Run: python -m http.server 4173 --bind 127.0.0.1 --directory dist   then   python tests/shop_checks.py
"""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "outputs" / "qa"
OUT.mkdir(parents=True, exist_ok=True)
URL = "http://127.0.0.1:4173"
errors, results = [], []


def check(name, ok):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name)


with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    page.route("https://**/*", lambda r: r.abort())
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL, wait_until="domcontentloaded")
    page.wait_for_selector(".welcome-content")
    page.evaluate("localStorage.clear(); setLanguage('fr')")
    page.reload(wait_until="domcontentloaded")
    page.wait_for_selector(".welcome-content")
    page.evaluate("state.balance = 3000; persist()")

    def go(r):
        page.evaluate("(r) => go(r)", r)
        page.wait_for_timeout(60)

    # ---------- Merchant ----------
    go("space-shop")
    check("shop setup form shown", page.locator("#shop-form").count() == 1)
    check("space switch has 5 spaces (with Logistique)", page.locator(".sidebar .space-switch button").count() == 5)
    page.fill("#shop-form [name=name]", "Boutique Zina")
    page.fill("#shop-form [name=address]", "rue Tarik Ibn Ziad")
    page.click("#shop-form button.btn.wide")
    page.wait_for_timeout(100)
    check("merchant dashboard after setup", page.locator(".space-hero.shop").count() == 1)
    page.screenshot(path=str(OUT / "shop-merchant-home.png"), full_page=True)

    go("shop-new")
    page.fill("[name=clientName]", "Leila Amrani")
    page.fill("[name=clientPhone]", "+212 600 111 222")
    page.fill("[name=clientAddress]", "8 rue Al Massira, Maârif")
    page.fill("[name=content]", "Robe et foulard")
    page.fill("[name=value]", "300")
    page.fill("[name=cod]", "450")
    check("instant fee 25", "25" in page.locator("#so-fee .payment-row.total").inner_text())
    page.click("#shop-order-form button.btn.wide")
    page.wait_for_timeout(150)
    check("order page opened", page.evaluate("route.page") == "shop-order")
    check("balance took the fee", page.evaluate("state.balance") == 2975)
    kms = page.evaluate("[...document.querySelectorAll('.cand-dist b')].map(e => e.textContent)")
    check("drivers listed", len(kms) >= 4)
    blocked = page.locator(".cand.is-blocked").count()
    check("driver whose guarantee is below 450 MAD is blocked", blocked == 1)  # Soukaina: 400 MAD
    page.click("[data-action=dispatch-view][data-value=map]")
    page.wait_for_timeout(60)
    check("radar map drawn", page.locator(".radar svg .radar-dot").count() >= 4)
    page.screenshot(path=str(OUT / "shop-dispatch-map.png"), full_page=True)
    page.locator(".cand:not(.is-blocked) [data-action=pick-courier]").first.click()
    page.wait_for_timeout(200)
    check("request sent", "Demande envoyée" in page.locator(".so-leg").first.inner_text())
    check("pickup code shown to merchant", page.locator(".code-box strong").count() == 1)
    # Demo driver: accepts (4 s), picks up (6 s), delivers (8 s); the demo ticks every 3 s.
    page.wait_for_function("GJShop.demo().orders[0].status === 'delivered'", timeout=45000)
    status = page.evaluate("GJShop.demo().orders[0].status")
    check("demo driver delivered", status == "delivered")
    page.evaluate("go('shop-order', GJShop.demo().orders[0].id)")
    page.wait_for_timeout(100)
    check("payout pending 24 h", page.evaluate("GJShop.demo().orders[0].payoutStatus") == "pending")
    page.click("[data-action=payout-now]")
    page.wait_for_timeout(100)
    check("payout paid to merchant", page.evaluate("state.balance") == 2975 + 450)

    # Relay order to Marrakech: 3 legs, intercity price from the road distance
    go("shop-new")
    page.fill("[name=clientName]", "Omar Benali")
    page.fill("[name=clientPhone]", "+212 600 333 444")
    page.fill("[name=clientAddress]", "Guéliz, rue de la Liberté")
    page.select_option("[name=toCity]", "Marrakech")
    page.wait_for_timeout(50)
    check("relay note when other city", page.locator(".so-relay-note").count() == 1)
    page.fill("[name=content]", "Babouches")
    page.fill("[name=value]", "200")
    page.click("#shop-order-form button.btn.wide")
    page.wait_for_timeout(150)
    fees = page.evaluate("GJShop.demo().orders[0].legs.map(l => l.fee)")
    check(f"relay legs and fees {fees}", fees == [25, 70, 25])
    check("relay order is labelled relay", page.evaluate("GJShop.demo().orders[0].mode") == "relay")
    page.screenshot(path=str(OUT / "shop-relay-order.png"), full_page=True)
    token = page.evaluate("GJShop.demo().orders[0].trackToken")

    # Prohibited item blocks the order
    go("shop-new")
    page.fill("[name=content]", "argent liquide")
    check("prohibited item warning", page.locator("#so-risk .risk-box.block").count() == 1)

    # ---------- Client tracking ----------
    go("suivi/" + token)
    check("tracking shows code", len(page.locator(".code-box.big strong").inner_text().strip()) == 4)
    page.screenshot(path=str(OUT / "shop-client-tracking.png"), full_page=True)
    go("suivi")
    page.fill("#track-form [name=token]", "https://x.test/#suivi/" + token)
    page.click("#track-form button")
    page.wait_for_timeout(80)
    check("tracking form accepts a pasted link", page.evaluate("route.param") == token)

    # ---------- Driver ----------
    go("space-courier")
    check("driver setup form", page.locator("#courier-form").count() == 1)
    page.click("#courier-form button.btn.wide")
    page.wait_for_timeout(100)
    page.click("[data-action=courier-status][data-value=available]")
    page.wait_for_timeout(150)
    check("demo jobs offered when online", page.locator(".so-job").count() == 2)
    page.locator(".so-job [data-action=job-accept]").first.click()
    page.wait_for_timeout(150)
    check("accept refused without guarantee", page.evaluate("GJShop.demo().jobs[0].status") == "requested")
    page.click("[data-action=guarantee][data-value=lock]")
    page.fill("#guarantee-form [name=amount]", "1000")
    page.click("#guarantee-form button")
    page.wait_for_timeout(150)
    check("guarantee locked", page.evaluate("GJShop.demo().courier.guarantee") == 1000)
    page.locator(".so-job [data-action=job-accept]").first.click()
    page.wait_for_timeout(150)
    check("job accepted -> job page", page.evaluate("route.page") == "courier-job")
    job = page.evaluate("GJShop.demo().jobs.find(j => j.id === route.param)")
    page.fill("#job-pickup-form [name=code]", "0000" if job["demoPickupCode"] != "0000" else "1111")
    page.click("#job-pickup-form button")
    page.wait_for_timeout(100)
    check("wrong pickup code refused", page.evaluate("GJShop.demo().jobs.find(j => j.id === route.param).status") == "accepted")
    page.fill("#job-pickup-form [name=code]", job["demoPickupCode"])
    page.click("#job-pickup-form button")
    page.wait_for_timeout(100)
    before = page.evaluate("state.balance")
    page.fill("#job-deliver-form [name=code]", job["demoClientCode"])
    page.screenshot(path=str(OUT / "shop-driver-deliver.png"), full_page=True)
    page.click("#job-deliver-form button")
    page.wait_for_timeout(100)
    after = page.evaluate("state.balance")
    check(f"driver paid 22.5 minus cash held {job['cod']} ({before} -> {after})", round(after - before, 2) == round(22.5 - job["cod"], 2))
    go("space-courier")
    page.click("[data-action=courier-status][data-value=busy]")
    page.click("[data-action=courier-busy][data-value='30']")
    page.wait_for_timeout(100)
    check("busy status with return time", "30" in page.locator(".so-status-line").inner_text())
    go("space-courier")
    page.screenshot(path=str(OUT / "shop-driver-home.png"), full_page=True)

    # ---------- Every new screen: FR/AR, light/dark, 1440/390, no overflow ----------
    oid = page.evaluate("GJShop.demo().orders[0].id")
    jid = page.evaluate("GJShop.demo().jobs[0].id")
    screens = ["space-shop", "shop-new", "shop-orders", "shop-order/" + oid, "space-courier", "courier-job/" + jid, "suivi/" + token, "suivi", "shop-order", "courier-job"]
    overflow = []
    for lang in ["fr", "en", "ar"]:
        page.evaluate("(l) => setLanguage(l)", lang)
        for dark in [False, True]:
            page.evaluate("(d) => { state.preferences.dark = d; persist(); }", dark)
            for width in [1440, 390]:
                page.set_viewport_size({"width": width, "height": 900})
                for s in screens:
                    go(s)
                    if page.evaluate("document.documentElement.scrollWidth > innerWidth + 2"):
                        overflow.append(f"{lang}:{'dark' if dark else 'light'}:{width}:{s}")
    check("no horizontal overflow " + ", ".join(overflow), not overflow)
    page.evaluate("setLanguage('ar'); state.preferences.dark = true; persist()")
    page.set_viewport_size({"width": 390, "height": 900})
    go("shop-order/" + oid)
    page.screenshot(path=str(OUT / "shop-order-mobile-ar-dark.png"), full_page=True)
    go("space-courier")
    page.screenshot(path=str(OUT / "shop-driver-mobile-ar-dark.png"), full_page=True)
    page.evaluate("setLanguage('fr'); state.preferences.dark = false; persist()")
    check("no JavaScript errors " + " | ".join(errors[:3]), not errors)
    browser.close()

failed = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
raise SystemExit(1 if failed else 0)
