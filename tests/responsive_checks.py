"""Responsive audit: every page of the app at laptop sizes (incl. Windows scaling at 125/150 %, also at the real
device pixel ratio), a tablet and two phones, in French, English and Arabic. For each screen it measures (tests/responsive_audit.js): sideways scroll,
elements off screen, text cut by a box that hides its overflow, overlapping text, text running out of its button, tab or chip,
unreachable fixed panels.
Run the static server first (python -m http.server 4173 --bind 127.0.0.1 --directory dist), then
    python tests/responsive_checks.py [report.json] [quick]      (GJ_URL sets another address)
Exits with 1 when a blocking issue is found, including a page that scrolls only because of empty space."""
import json, os, sys, time
from collections import defaultdict
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.getenv("GJ_URL", "http://127.0.0.1:4173").rstrip("/") + "/"
AUDIT = (Path(__file__).parent / "responsive_audit.js").read_text(encoding="utf-8")
ARGS = [a for a in sys.argv[1:] if a != "quick"]
OUT = ARGS[0] if ARGS else str(Path(__file__).resolve().parents[1] / "outputs" / "qa" / "responsive.json")
QUICK = "quick" in sys.argv[1:]
# CSS viewport sizes a maximized browser really gets (screen minus taskbar and browser bars), incl. Windows scaling
LAPTOPS = [
    (1024, 640),   # small laptop / 1280 at 125 %
    (1093, 560),   # 1366x768 at 125 %
    (1280, 600),   # 1920x1080 at 150 %
    (1366, 650),   # 1366x768 at 100 %
    (1440, 780),   # 1440x900
    (1536, 730),   # 1536x864 (1920x1080 at 125 %)
    (1680, 920),   # 1680x1050
    (1920, 950),   # 1920x1080
    (2560, 1300),  # 1440p / large
]
PHONES = [(360, 780), (390, 844), (768, 1024)]
# Windows display scaling for real: same CSS size, device pixel ratio 1.25 / 1.5 (fonts and borders rasterised as on
# a 1920x1080 laptop at 125 % and 150 %)
SCALED = [(1536, 730, 1.25), (1280, 600, 1.5), (1093, 560, 1.25)]
LANG_SIZES = {"fr": LAPTOPS + PHONES, "en": [(1280, 600), (1366, 650), (1920, 950)], "ar": [(1093, 560), (1366, 650), (1920, 950)]}
if QUICK:
    LANG_SIZES = {"fr": [(1093, 560), (1280, 600), (1366, 650), (1920, 950), (2560, 1300)]}
    SCALED = [(1280, 600, 1.5)]


def main():
    t0 = time.time()
    agg = defaultdict(lambda: {"n": 0, "max": 0, "where": []})
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        page = ctx.new_page()
        page.route("https://**/*", lambda r: r.abort())
        errors = []
        cur = {"r": "start"}
        page.on("pageerror", lambda e: errors.append(cur["r"] + ": " + str(e)))
        page.goto(BASE + "#welcome")
        page.wait_for_function("() => typeof pages !== 'undefined' && pages['space-shop'] && pages['ecom'] && pages['logistics']")
        keys = page.evaluate("Object.keys(pages)")
        # discover one example route with a parameter for each page, from the links the app renders
        samples = {}
        for k in keys:
            page.evaluate("(r) => go(r)", k)
            page.wait_for_timeout(40)
            links = page.evaluate(
                """() => [...document.querySelectorAll('a[href^="#"], [data-go]')].map(a => (a.getAttribute('href') || '#' + a.dataset.go).slice(1))"""
            )
            for l in links:
                if "/" in l:
                    pk = l.split("/")[0]
                    if pk in keys and pk not in samples:
                        samples[pk] = l
        routes = keys + sorted(samples.values())
        print(len(keys), "pages,", len(samples), "with parameters:", sorted(samples.values()), flush=True)
        runs = [(lang, w, h, 1) for lang, sizes in LANG_SIZES.items() for (w, h) in sizes] + [("fr", w, h, d) for (w, h, d) in SCALED]
        for lang, w, h, dpr in runs:
            if dpr != 1:  # a new browser context at this pixel ratio
                ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr, reduced_motion="reduce")
                page = ctx.new_page()
                page.route("https://**/*", lambda r: r.abort())
                page.on("pageerror", lambda e: errors.append(cur["r"] + ": " + str(e)))
                page.goto(BASE + "#welcome")
                page.wait_for_function("() => typeof pages !== 'undefined' && pages['space-shop'] && pages['ecom'] && pages['logistics']")
            page.evaluate("(l) => setLanguage(l)", lang)
            if True:
                page.set_viewport_size({"width": w, "height": h})
                tag = f"{lang}:{w}x{h}" + (f"@{dpr}x" if dpr != 1 else "")
                for r in routes:
                    cur["r"] = f"{tag}:{r}"
                    page.evaluate("(r) => { go(r); }", r)
                    page.wait_for_timeout(60)
                    page.evaluate("() => window.scrollTo(0, 0)")
                    try:
                        issues = page.evaluate("() => document.getAnimations().forEach(a => { try { a.finish() } catch (e) {} })") or page.evaluate(AUDIT)
                    except Exception as e:  # page navigated away
                        issues = [["audit-error", str(e)[:80], 0]]
                    for kind, s, amount in issues:
                        a = agg[(kind, s)]
                        a["n"] += 1
                        a["max"] = max(a["max"], amount or 0)
                        if len(a["where"]) < 400:
                            a["where"].append(f"{tag}:{r}")
                print(tag, "done", round(time.time() - t0), "s", flush=True)
        b.close()
    rows = sorted(({"kind": k, "sel": s, **v} for (k, s), v in agg.items()), key=lambda x: (x["kind"], -x["n"]))
    Path(OUT).write_text(json.dumps({"errors": errors[:60], "issues": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    cnt = defaultdict(int)
    for r in rows:
        cnt[r["kind"]] += r["n"]
    print(dict(cnt), "errors:", len(errors))
    # Blocking: sideways scroll, content off screen or cut, overlapping text, unreachable panels, JS errors.
    # The highlighted "next departures" row is shifted on purpose (sticks-out of 4px).
    blocking = [r for r in rows if r["kind"] in ("doc-overflow-x", "offscreen-x", "text-cut", "text-overlap", "text-spill", "fixed-cut", "fixed-unscrollable", "blank-vscroll")]
    for r in blocking:
        print("BLOCKING", r["kind"], r["n"], r["sel"][:140], "|", " ".join(r["where"][:4]))
    sys.exit(1 if blocking or errors else 0)


main()
