"""E-COM browser checks on the static demo (run the static server on port 4173 first):
client publishes Local and National requests with the live cap (distance computed from neighbourhoods) and a parcel
photo, demo travellers offer, the client chooses and pays; the traveller is blocked above the cap, offers on a fragile
parcel, is chosen, enters the pickup code, cannot deliver without proof, adds a handoff photo (desktop) or the
recipient's signature (mobile) and enters the delivery code.
FR desktop, AR dark mobile and FR mobile; fails on JavaScript errors or horizontal overflow.
Screenshots: outputs/qa/ecom/."""
import struct
import zlib
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parents[1] / "outputs" / "qa" / "ecom"
OUT.mkdir(parents=True, exist_ok=True)
BASE = "http://127.0.0.1:4173/"


def _png(w=16, h=16, rgb=(255, 134, 22)):
    # a small valid PNG, decoded by the browser like a real photo
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    raw = b"".join(bytes([0]) + bytes(rgb) * w for _ in range(h))
    return (bytes([137]) + b"PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


PHOTO = {"name": "colis.png", "mimeType": "image/png", "buffer": _png()}
errors = []

def overflow(page):
    return page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")

with sync_playwright() as p:
    b = p.chromium.launch()
    for width, lang, dark in [(1440, "fr", False), (390, "ar", True), (390, "fr", False)]:
        ctx = b.new_context(viewport={"width": width, "height": 900})
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(f"pageerror {e}"))
        page.on("console", lambda m: m.type == "error" and errors.append(f"console {m.text}"))
        page.goto(BASE + "#home")
        page.evaluate(f"""() => {{ localStorage.setItem('gj-language', '{lang}'); const s = JSON.parse(localStorage.getItem('gj-v2') || 'null'); if (s) {{ s.preferences.dark = {str(dark).lower()}; localStorage.setItem('gj-v2', JSON.stringify(s)); }} }}""")
        page.reload()
        tag = f"{width}-{lang}{'-dark' if dark else ''}"
        def shot(name):
            page.wait_for_timeout(350)
            if overflow(page):
                errors.append(f"overflow {tag} {name}")
            page.screenshot(path=str(OUT / f"{tag}-{name}.png"), full_page=True)
        page.goto(BASE + "#home"); shot("home")
        page.goto(BASE + "#ecom"); shot("hub")
        page.goto(BASE + "#ecom-new/local"); shot("new-local")
        # fill the local form
        page.fill("[name=content]", "Robe et foulard")
        page.fill("[name=weight]", "4")
        page.fill("[name=pickupAddress]", "12 rue Ibn Batouta")
        page.fill("[name=dropoffAddress]", "45 avenue Hassan II")
        page.fill("[name=recipient]", "Hind A.")
        page.fill("[name=recipientPhone]", "0600000301")
        page.fill("[name=distanceKm]", "12")
        cap = page.inner_text("#ec-cap strong")
        assert "70" in cap, cap
        # both neighbourhoods known: GOTRAJET computes the distance (Maârif to Aïn Diab, about 5.7 km)
        page.fill("[name=pickupArea]", "Maârif")
        page.fill("[name=dropoffArea]", "Aïn Diab")
        assert "50" in page.inner_text("#ec-cap strong"), page.inner_text("#ec-cap strong")
        note = page.inner_text("#ec-km-note"); assert any(x in note for x in ("5,", "5.", "٥")), note
        page.set_input_files("#ecom-form [name=photos]", PHOTO)
        page.check("[name=acceptRules]")
        page.click("#ecom-form button.btn.wide")
        page.wait_for_timeout(500)
        assert "#ecom-request/" in page.url, page.url
        assert page.locator(".ec-gallery img").count() == 1
        shot("request-open")
        page.wait_for_timeout(4500)  # demo offers arrive
        page.evaluate("render()")
        page.wait_for_selector(".ec-offer", timeout=10000)  # demo travellers answer on a 3 s tick
        assert page.locator(".ec-offer .ec-reliable").count() == 3  # reliability shown to compare offers
        shot("request-offers")
        page.click("[data-action=ec-choose] >> nth=0")
        shot("choose-modal")
        page.check("input[name=payment][value=card]")
        page.click("#ec-choose-form button")
        page.wait_for_timeout(500)
        assert page.locator(".ec-codes .ec-code").count() == 2
        # the parcel is validated: its tracking QR is generated and drawn
        page.wait_for_selector(".ec-qr svg", timeout=5000)
        shot("request-booked")
        token = page.evaluate("GJEcom.demo().mine[0].tracking.token")
        page.goto(BASE + "#track/" + token)
        page.wait_for_selector(".track-hero", timeout=5000)
        page.wait_for_selector(".ec-qr svg", timeout=5000)
        shot("track-page")
        page.goto(BASE + "#track/unknown-token-123")
        page.wait_for_timeout(300)
        assert page.locator(".ec-qr").count() == 0
        page.goto(BASE + "#ecom-requests"); shot("requests")
        page.goto(BASE + "#ecom-new/national")
        page.select_option("select[name=from]", "Rabat")
        page.select_option("select[name=to]", "Rabat")
        warn = page.inner_text("#ec-cap")
        assert "E-COM" in warn and page.locator("#ec-cap .ec-warn").count() == 1
        page.select_option("select[name=to]", "Tanger")
        assert "115" in page.inner_text("#ec-cap strong")
        shot("new-national")
        # traveller side
        page.goto(BASE + "#ecom-feed"); shot("feed")
        page.click("text=" + ("Toutes" if lang == "fr" else "الكل"))
        page.wait_for_timeout(200)
        n = page.locator(".ec-feed-card").count()
        assert n == 5, n
        # filters: category, then weight; cleared afterwards
        page.select_option("[data-ec-f=category]", "documents")
        page.wait_for_timeout(200)
        assert page.locator(".ec-feed-card").count() == 1
        shot("feed-filtered")
        page.select_option("[data-ec-f=category]", "")
        page.select_option("[data-ec-f=maxWeight]", "5")
        page.wait_for_timeout(200)
        assert page.locator(".ec-feed-card").count() == 3, page.locator(".ec-feed-card").count()
        page.click("[data-action=ec-filter-reset]")
        page.wait_for_timeout(200)
        assert page.locator(".ec-feed-card").count() == 5
        # report a request to the moderation team
        page.locator(".ec-feed-card", has_text="Rabat").first.locator(".btn").click()
        page.wait_for_timeout(300)
        page.click("[data-action=ec-report]")
        page.fill("#ec-report-form [name=reason]", "Informations douteuses")
        page.click("#ec-report-form button.btn:not(.outline)")
        page.wait_for_timeout(300)
        assert page.locator("[data-action=ec-report]").count() == 0
        page.goto(BASE + "#ecom-feed")
        page.wait_for_timeout(200)
        page.locator(".ec-feed-card", has_text="Hivernage").locator(".btn").click()  # the fragile parcel
        page.wait_for_timeout(300)
        shot("job-offer")
        cap_attr = page.get_attribute("#ec-offer-form", "data-cap")
        page.fill("#ec-offer-form [name=price]", str(int(float(cap_attr)) + 10))
        assert page.locator("#ec-offer-live .ec-error").count() == 1
        page.fill("#ec-offer-form [name=price]", str(int(float(cap_attr)) - 5))
        page.click("#ec-offer-form button:not([type=button])")
        page.wait_for_timeout(7500)
        page.evaluate("render()")
        shot("job-selected")
        rid = page.url.split("/")[-1]
        code = page.evaluate(f"GJEcom.demo().feed.find(r => r.id === '{rid}')._pickupCode")
        page.fill("#ec-pickup-form [name=code]", code)
        page.click("#ec-pickup-form button")
        page.wait_for_timeout(300)
        assert page.locator(".ec-warn", has_text="photo").count() + page.locator(".ec-warn").count() >= 1
        page.click("[data-action=ec-arrived]")
        page.wait_for_timeout(300)
        code = page.evaluate(f"GJEcom.demo().feed.find(r => r.id === '{rid}')._deliveryCode")
        page.fill("#ec-deliver-form [name=code]", code)
        page.click("#ec-deliver-form button")
        page.wait_for_timeout(400)
        assert page.locator(".ec-success").count() == 0  # refused: the handoff photo is missing
        if width == 390:  # on phones the recipient signs on the screen
            page.click("[data-action=ec-sign-save]")  # empty pad: refused
            page.wait_for_timeout(200)
            # draw a stroke with pointer events sent to the pad (independent of scrolling and the fixed tab bar)
            page.eval_on_selector("canvas.ec-sign", """c => {
                const r = c.getBoundingClientRect(), at = (i) => ({ bubbles: true, pointerId: 1,
                    clientX: r.left + 10 + i * (r.width - 20) / 11, clientY: r.top + r.height / 2 + (i % 2 ? 12 : -12) });
                c.dispatchEvent(new PointerEvent("pointerdown", at(0)));
                for (let i = 1; i < 12; i++) c.dispatchEvent(new PointerEvent("pointermove", at(i)));
                c.dispatchEvent(new PointerEvent("pointerup", at(11)));
            }""")
            page.click("[data-action=ec-sign-save]")
        else:
            page.set_input_files("#ec-photo-form [name=file]", PHOTO)
            page.click("#ec-photo-form button")
        page.wait_for_selector(".ec-gallery img", timeout=5000)  # the proof is saved (asynchronous) before the code
        assert page.locator("[data-action=ec-scan]").count() == 1  # the traveller can scan the recipient's QR
        if width == 1440:
            # delivery confirmed by the tracking QR: a QR of another parcel is refused, the right one confirms
            assert page.evaluate(f"GJEcom.scanned('{rid}', 'https://x.ma/#track/not-this-parcel')") is False
            assert page.locator(".ec-success").count() == 0
            page.evaluate("closeModal()")
            page.click("[data-action=ec-scan-demo]")
        else:
            page.fill("#ec-deliver-form [name=code]", code)
            page.click("#ec-deliver-form button")
        page.wait_for_selector(".ec-success", timeout=5000)
        assert page.locator(".ec-success").count() == 1
        assert page.locator(".ec-gallery img").count() == 1
        # paid after the client's complaint period, not at once
        assert page.locator(".ec-success .ec-small").count() == 1
        shot("job-delivered")
        # the traveller rates the client (clicked in the page: the fixed sidebar / tab bar can overlap it)
        page.eval_on_selector_all(".ec-stars button", "b => b[4].click()")
        page.wait_for_selector(".ec-rated", timeout=5000)
        page.goto(BASE + "#space-traveler"); shot("space-traveler")
        ctx.close()
    b.close()
print("ERRORS:", errors or "none")
assert not errors, errors
print("E-COM checks passed")
