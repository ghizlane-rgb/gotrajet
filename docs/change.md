# GOTRAJET — Changes

## 23 November 2026 — Local e-commerce delivery (merchants, drivers, clients)

A third business next to parcels and carpooling: shops deliver to their clients with nearby verified drivers. Two new spaces appear in the space switch: **Commerçant** and **Livreur**. The client follows the order from a link and needs no account.

| Rule | Detail |
| --- | --- |
| Choosing a driver | The merchant sees the drivers of the city **ranked by distance** from the pickup point (e.g. 340 m, 1.1 km, 2.5 km), as a list or on a to-scale radar map, with travel time, rating and deliveries. A **busy** driver shows "free in 25 min" and their time includes that wait. **Urgent** orders are sorted by arrival time instead. Offline drivers are hidden. |
| Driver verification | Phone, ID document and selfie (face check by the team), as for travellers. An unverified driver cannot go online. |
| Guarantee | Each driver locks a guarantee from their balance. They can only be chosen for, or accept, a parcel whose value (or cash to collect, if higher) their **free** guarantee covers. Guarantee covering current jobs cannot be withdrawn. |
| Modes | **Instant**: pickup at the shop. **Warehouse**: pickup at the GOTRAJET warehouse of the city. **Relay** (client in another city): 3 drivers, shop → motorway exit → destination city entrance → client. |
| Handoff codes | Each driver types the code shown by the giver (merchant, warehouse or previous driver). That closes and pays the previous leg. The last driver types the **client's code** (sent by SMS, shown on the tracking page). |
| Money | Fee per leg: 25 MAD local, 20 MAD from the warehouse, intercity 0.30 MAD/km (rounded to 5 MAD). It is paid by the merchant when ordering and refunded if cancelled before the first pickup. Drivers earn their leg's fee minus **10 %** commission. Cash collected from the client is booked against the driver (they hold it) and paid to the merchant **24 h** after delivery. All values can be changed with `SHOP_*` settings. |

**Screens:** `#space-shop`, `#shop-new`, `#shop-orders`, `#shop-order/{id}`, `#space-courier`, `#courier-job/{id}`, `#suivi/{token}` (public). They work in FR/EN/AR, light and dark, at 390–1440 px. In the static demo, demo drivers accept and deliver by themselves, and two shops offer jobs to your own driver profile.
**API** (`backend/app/routers/shop.py`): `GET/PUT /api/me/shop`, `POST /api/shop/orders`, `GET /api/shop/orders/{id}`, `GET …/legs/{seq}/couriers`, `POST …/legs/{seq}/request|withdraw`, `POST /api/shop/orders/{id}/cancel`, `GET/PUT /api/me/courier`, `POST /api/me/courier/status|position|guarantee|guarantee/release`, `GET /api/courier/legs/{id}`, `POST /api/courier/legs/{id}/accept|decline|pickup|deliver`, `GET /api/track/{token}`. New tables `shops`, `couriers`, `shop_orders`, `shop_legs`, created automatically. The dev seed makes Youssef B. and Salma E. drivers in Casablanca.
**Files:** `dist/js/shop.js`, `dist/css/shop.css` (new); small hooks in `app.js` (`SPACES`, `EXTRA_SPACE_PAGES`, `NAV_ALIAS`, `PAGE_TITLES`; the first render now waits for every script) and `server.js` (`#suivi` is public). City points, speeds and the fee formula exist in both `shop.js` and `shop.py`, so keep them identical.
**Tests:** `backend/tests/test_shop.py` (4 tests), `tests/shop_checks.py` (30 browser checks, static demo), `tests/server_shop_e2e.py` (merchant + driver + client on the real backend, 11 checks). `browser_checks.py` (318 screens + 24 flows) and `smart_checks.py` (47/47) still pass.
**Not done yet:** admin screens for warehouses and drivers' guarantees. Driver positions come from the phone's GPS when allowed, otherwise the city centre.

## 20 November 2026 — Design pass: readability, accessibility, RTL

An automated audit measured every route in light and dark mode at 1440px and 390px: the real contrast of every visible text element, its font size, touch-target size and horizontal overflow. The brand palette and fonts are unchanged. Only how the colours are used changed.

| Area | Before | After |
| --- | --- | --- |
| Text contrast (WCAG AA) | 167 failing element types | 0, apart from the Google "G" and GOTRAJET wordmark (logos) and text over the hero photo, which the script can't measure |
| Primary buttons | White on orange, 2.42:1 (fails) | Deep navy ink on the same orange, 6.96:1 (`--on-orange`) |
| Secondary text | `--muted` #7b8b9c, 3.25–3.49:1 | #5b6b7d, 4.8–5.5:1 on every light surface |
| Orange / green used as text | 2.42:1 / 4.45:1 | `--orange-text` #a84c00 (5.7:1), `--green-text` #136b55 (6:1); dark mode keeps the bright tones |
| Text size | 131 rules below 12px (some at 8–9px, including buttons) | 12px minimum; 10.5px only for the mobile tab bar labels, as on iOS and Android |
| Dark mode | Status badges, avatars, swap button, city chips and role choice kept light-mode colours (down to 1.28:1) | All follow the theme tokens |
| Touch targets | Top-bar icons, swap, favourite, carousel dots, text links: 8–29px | Invisible hit areas of at least 44px, with no visual change |
| Arabic (RTL) | Route arrows and "see all →" links pointed the wrong way | Direction-aware SVG arrows (`icon("arrow"/"back", "flip")`) |
| Mobile forms | Inputs under 16px made iOS zoom on focus | 16px inputs at ≤640px |
| Bugs fixed on the way | The mobile hero tagline covered the intro text; the results toolbar could overflow at 390px | Fixed |

**Files:** new `dist/css/design.css`, loaded last. It holds the cross-cutting fixes, and every rule explains why it exists. The tokens are in `style.css` (`--muted`) and `site.css` (`--orange-text`, `--on-orange`). Hard-coded colours were replaced with tokens where they're declared. In `app.js`, the text arrows became SVG icons.
**Checks:** `tests/browser_checks.py` (276 screens + 24 flows, no overflow or JS errors) and `tests/smart_checks.py` (47/47) pass. The mobile `www/` build includes and caches `design.css` offline.

## 18 November 2026 — Traveller pricing and account

| Rule | Detail |
| --- | --- |
| Commission | 10 % of the transport price on each delivered parcel (was 7 %). |
| Monthly subscription | 100 MAD, taken from the traveller's balance the first time they publish a trip or accept a parcel in the month, or with "Pay now". Balance too low → they can't publish or accept until they top up. Existing trips continue. |
| Cancellation fee | 2 % of the transport price, only when the **traveller** cancels a parcel they had accepted. Free when the client cancels, and free to decline a new request. The client is always refunded in full. |
| Monthly limit | At most 30 traveller cancellations per month; the 31st is refused. |
| Claims | After a cancellation the traveller can file a claim ("en cours de traitement"). The team refunds the fee or rejects it in the admin **Réclamations** tab; the traveller sees the answer. |

**Traveller home (`#space-traveler`):** an account panel showing the balance, "Top up my account" (bank card or Cash Plus), the month's subscription status, the 10 % commission, cancellations "n / 30", and the cancellation list with claim status.
**API:** `GET /api/me/plan`, `POST /api/me/subscription/pay`, `GET /api/me/cancellations`, `POST /api/me/cancellations/{id}/claim`, `GET /api/admin/cancel-claims`, `POST /api/admin/cancel-claims/{id}/refund|reject`; `POST /api/parcels/{id}/decline` returns `cancelFee`. New table `traveler_cancellations` (created automatically).
**Tests:** `backend/tests/test_pricing.py`; traveller-account checks in `tests/smart_checks.py`; `tests/server_e2e.py` and `tests/server_smart_e2e.py` cover top-up, subscription, cancellation, claim and admin refund on the real backend.

## 18 November 2026 — Smart features (competitive gaps)

Built after reviewing competitor platforms ([competitors.md](competitors.md)). Each feature works in the demo and with the real backend. Nothing is simulated.

| Feature | Where | What it does |
| --- | --- | --- |
| Along-the-way matching | Search, results, parcel form step 3, `GET /api/trips` | A search A → B also finds longer trips that pass through A then B on the road network (e.g. Rabat → Agadir for Casablanca → Agadir). Shown with an "On the way" chip and listed after direct trips. Booking pre-fills the pickup and drop-off with the sender's cities. |
| Route alerts | Results (empty state and toolbar), `GET/POST/DELETE /api/me/alerts`, new `route_alerts` table | "Alert me for this route": when a traveller publishes a matching trip (direct or passing through), the sender gets a `routeAlert` notification linking to the trip. Maximum 10 per account. |
| Trust facts on trips | Trip cards, results, trip detail, parcel form | "ID verified" and "N successful deliveries / New traveller", computed by the server from approved documents and delivered parcels. They are not shown when the data is not available, so they cannot be faked. |
| Prohibited-items check | Landing, parcel form step 1, booking form | The description is checked while typing (FR/EN/AR/Darija). Forbidden items (cash, jewellery, weapons, drugs, medicines, flammables, animals) block the step. Food, batteries, fragile items and perfume show packing advice. |
| Price guide | Landing "How much does it cost?", publish form | Distance-based range, plus the median price of trips actually listed on the route. "Use" fills the price field. |
| Distance and duration | Results, trip detail, tools | Road distance and ≈ driving time (80 km/h average) instead of "—". |
| "Before you send" section | Landing `#tools`, nav "Prices & rules" | The two tools above, open to visitors without an account. |

Files: `dist/js/smart.js` and `dist/css/smart.css` (new), `dist/js/app.js`, `dist/js/server.js`, `dist/index.html`, `backend/app/services.py`, `backend/app/routers/market.py`, `backend/app/models.py`.
Tests: `backend/tests/test_matching.py`, `tests/smart_checks.py` (static demo), `tests/server_smart_e2e.py` (real backend, two users).
The road network is in two places, `ROAD_LINKS` in `services.py` and in `smart.js`. Keep them identical.

---

All changes below were made on **11 November 2026**, grouped by topic.
The colour palette was kept as it was: navy `#0b3052`, blue `#1762a1`, orange `#ff8616`, green `#19876c`, background `#f5f7fa`.

---

## 1. New public website (`#welcome`)

The old splash screen was replaced by a full marketing website. It is the first page visitors see.

| Section | What it does |
| --- | --- |
| Header | Sticky; transparent over the hero, frosted white on scroll. Links: How it works, Routes, Map, Travel, Safety, FAQ. Language picker, Sign in, Create account. Burger menu below 1040px (Escape closes it). |
| Hero | Large headline, live trip search (Send / Travel tabs), "Continue as a guest", 4 key figures (8 cities, 3 languages, 4-digit code, 0 extra km). |
| How it works | Switch between the sender steps and the traveller steps, each with a call to action. |
| Popular routes | Real demo trips (same data as the app), "View all". |
| Across Morocco | Google Maps city explorer; clicking a city moves the map and pre-fills the search. |
| Why GOTRAJET | Six benefit cards. |
| Travellers | Earnings calculator with sliders (same 7% fee formula as `#publish`). |
| Trust & safety | Safety checklist and an illustration of the handoff code. |
| Community | Three reviews, clearly labelled "Demo reviews". |
| FAQ | Existing FAQ in accordion form + contact support. |
| Final CTA + footer | Call-to-action banner; four-column footer (service, company, support, legal), language picker, demo notice, back to top. |

Also:
- Scroll-reveal animations that respect `prefers-reduced-motion`.
- Works in light and dark mode, and mirrored in Arabic (RTL).

## 2. Google Maps

- Real driving routes (distance + travel time) on **search results**, **trip detail** and **parcel tracking**.
- A tab switches between Google Maps and the existing schematic map that shows the parcel's progress.
- Route preview on **Publish a trip** that updates when the cities change.
- Small map on each **saved address**.
- "Open in Google Maps" button on every map (official Google URLs, opens the app on phones).
- Maps follow the site language (French, English, Arabic).
- Works without an API key. If `GOOGLE_MAPS_API_KEY` is set in `dist/js/app.js`, the official Maps Embed API is used automatically.
- The privacy page (FR/EN/AR) now explains that maps load from Google's servers.

## 3. International

- **Language detection on first visit:** Arabic and French browsers get their language, all others get English. The visitor's choice is remembered.
- 375 interface phrases, every one available in French, English and Arabic.
- The page description, `lang`, `dir` and `og:locale` update with the language.
- **SEO and sharing:** description, Open Graph and Twitter card with a new 1200×630 image (`assets/og-image.jpg`), Organization structured data (JSON-LD).
- **Installable web app:** `manifest.webmanifest` with icons and shortcuts (Send, Publish, Track).
- New SVG favicon, Apple touch icon, 192/512 and maskable icons, all built from the existing logo.

## 4. Inside the app

- A "Back to website" link in the top bar (it replaces the developer-only "All screens" pill, which is now in the footer).
- The app footer links back to the website, and the copyright year updates automatically.
- Smoother hover states, shadows and transitions on buttons and cards, with zoom on route photos and clearer keyboard focus rings.

## 5. Performance

| Asset | Before | After |
| --- | --- | --- |
| Hero photo | 2.5 MB PNG | 178 KB WebP |
| Route photos | 404 KB JPG | 241 KB WebP |
| Fonts (13 files) | 1.4 MB TTF | 0.5 MB WOFF2 |
| Deployed `dist/` folder | about 4.5 MB | about 1.5 MB |

- The hero image and the main fonts are preloaded.
- The originals were moved (not deleted) to `source-assets/`.

## 6. Bug fixes

- The map's zoom-out and reset buttons, and the progress label, showed `?` because of a character-encoding error. They now show `−`, `⟲` and `·`.
- The app's global `footer` and `nav` styles leaked into the new website and hid its footer. App footer rules are now scoped to `.shell > footer`.

## 7. Code quality

- `app.js`, `i18n.js`, `style.css` and `features.css` were minified (squashed onto a few long lines). They are now formatted and readable; the code itself did not change.
- New stylesheet `dist/css/site.css` for the website, maps and global polish, built only on the existing colour tokens.
- New script `scripts/optimize_assets.py` regenerates the WebP images, WOFF2 fonts, social image and icons from `source-assets/`.

## 8. Tests

`tests/browser_checks.py` was extended. Result: **234 screens × 3 languages, 19 flows, 0 errors, 0 horizontal overflow.**

New checks:
- Website sections, sender/traveller switch, earnings calculator maths (4 × 100 MAD → 372 MAD), mobile menu and Escape, hero search.
- Coverage map city buttons.
- Browser-language detection (`ar-MA` → Arabic/RTL, `fr-FR` → French, `de-DE` → English).
- Google Maps routes on trip detail, publish preview, Google/schematic switch.
- Screenshots use reduced motion. New screenshots: `welcome-mobile.png` and `welcome-arabic.png`.

## 9. Files

**Added**
- `dist/css/site.css`
- `dist/manifest.webmanifest`
- `dist/assets/` images: `favicon.svg`, `og-image.jpg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`
- `dist/assets/` WebP photos and WOFF2 fonts
- `scripts/optimize_assets.py`
- `needs.md`, `change.md`, `future.md`

**Changed**
- `dist/index.html`, `dist/js/app.js`, `dist/js/i18n.js`, `dist/css/style.css`, `dist/css/features.css`, `dist/assets/fonts.css`
- `tests/browser_checks.py`, `README.md`, `ASSETS.md`

**Moved** to `source-assets/`
- `gotrajet-road.png`, the three route JPGs, all TTF fonts

---

## 10. Motion and dynamic design (update)

The public website now has movement, like large international product sites, using the same colours. Every effect is either CSS or light JavaScript that animates only transform and opacity, so it stays smooth. Visitors who turn on "reduce motion" in their device settings get a calm, fully visible static page.

| Where | Effect |
| --- | --- |
| Hero | Slow cinematic zoom on the photo, parallax while scrolling, headline words rising one by one, text and search box fading in in sequence |
| Hero | Floating glass **"Next departures"** card (real demo trips) with a pulsing **Live** dot, a parcel travelling along a dotted route, and a highlight that moves to the next departure every 2.6 s |
| Hero | Statistics count up when they come into view (the "0 extra km" counts down from 250); scroll cue with a moving wheel |
| Below the hero | Endless **city marquee** (Casablanca, Rabat, Marrakech…) that pauses on hover |
| Whole page | Orange **scroll-progress bar** under the header; sections reveal with a staggered rise; pulsing section markers |
| Cards | **3D tilt** that follows the mouse, with an orange spotlight, on step, benefit, route and review cards (mouse only, off on touch screens) |
| Buttons | Light **shine sweep** on orange buttons, arrows nudge forward, soft glow on "Create an account" |
| How it works | Marching dashed line linking the steps; step icons float gently |
| Trust & safety | The handoff code **types itself** (2-0-4-8), turns green and shows "Handoff confirmed", in a loop |
| Earnings calculator | The total **counts smoothly** to the new value and bumps slightly |
| Call to action | Orange and blue glows drifting behind the banner |
| Map and FAQ | City pins bounce when selected; maps fade in; FAQ answers slide open |
| Inside the app | Smooth fade-up transition between pages |

Tests: **234 screens, 20 flows, 0 errors.**
- The new motion test checks that departures rotate, the marquee moves and the counters land on the right values.
- It also checks that reduced-motion mode shows everything static and fully visible.

Fix found while testing: in reduced-motion mode the staggered delays were not removed, so some headline words stayed hidden for up to about a second. They now appear immediately.

---

## 11. Hero background video (update)

A short muted video now plays behind the hero headline, like large international brand sites. It tells the GOTRAJET story in 14.6 seconds, looping:

1. **The traveller loads the parcels** into the vehicle.
2. **The van drives a mountain road at dusk** (matching the brand's road photo).
3. **The parcel is handed over** through the window, with a thumbs-up.

Details:
- **Sources:** three Pexels clips (free licence), credited in [assets.md](assets.md). They are cross-faded, colour-matched and encoded by `scripts/make_hero_video.py`.
- **Light files:**
  - desktop: 1.2 MB WebM / 1.7 MB MP4, 1280×720
  - phones: 0.6 MB WebM / 0.7 MB MP4, 854×480
  - each browser downloads only the one it needs
- **Seamless:** the road photo shows first; the video fades in only once it is really playing, so there is no black flash.
- **Readable:** on desktop the full 16:9 frame sits across the top of the hero and fades into the navy. A lighter overlay keeps the text side dark and the action side visible. On phones it is a soft full-screen backdrop.
- **Respectful:**
  - a **pause/play button** sits next to the scroll cue (an accessibility requirement for auto-playing video)
  - the video pauses automatically when scrolled out of view
  - it never loads for visitors with "reduce motion" or data-saver turned on
- **Tests:** 234 screens, **21 flows**, 0 errors. A new flow checks muted autoplay, the pause/play button, and no video in reduced-motion mode.

---

## 12. Less white, more navy and orange (update)

The website now uses a strong colour rhythm based only on the brand navy `#0b3052` and orange `#ff8616`. White is kept only where it helps reading (form fields, route cards, FAQ answers, the earnings card).

| Section | Before | Now |
| --- | --- | --- |
| Header (when scrolling) | White frosted | **Navy** frosted glass, white text |
| Mobile menu | White | **Navy** |
| Hero search box | White block | **Navy glass**, white fields |
| How it works | White | **Light orange** background, **navy** step cards, orange switch |
| Popular routes | Light grey | **Navy** with an orange glow |
| Across Morocco (map) | White | Soft navy tint, **orange** active city |
| Why GOTRAJET | White | **Full orange**, **navy** cards with orange icons |
| Trust & safety | Light grey | **Light orange** |
| Reviews | White | **Navy**, glass cards, orange avatars |
| FAQ | Light grey | Soft navy tint |
| Final call to action | Navy card on grey | **Orange** card on navy, flowing into the footer |
| App side menu | White | **Navy**, orange active item |
| App top bar | White | **Navy** |
| App background | Near-white | Light navy tint |

- Dark mode keeps working: the light-orange and tinted sections switch to dark navy.
- Tests: 234 screens, 21 flows, 0 errors.

---

## 13. Project organisation (update)

The files are now grouped by purpose. The website works exactly as before.

| What | Before | Now |
| --- | --- | --- |
| Stylesheets | `dist/style.css`, `dist/features.css`, `dist/site.css` | `dist/css/` (image paths inside now use `../assets/…`) |
| JavaScript | `dist/app.js`, `dist/i18n.js` | `dist/js/` |
| 18 example images | `WhatsApp Image 2026-10-25 at ….jpeg` in the root | `references/mockups/01-…jpeg` to `18-…jpeg`, with clear names |
| Presentation | `GOTRAJET_presentation_detaillee (1).pptx` in the root | `references/presentation/GOTRAJET_presentation_detaillee.pptx` |
| Documentation | 6 `.md` files in the root | `README.md` stays in the root; the rest is in `docs/` with an index (`docs/README.md`) |

- File names in the docs were updated: `ASSETS.md` → `docs/assets.md`, `FEATURE_COVERAGE.md` → `docs/feature-coverage.md`.
- The feature-coverage table now links each row to its renamed image.
- All paths and links were updated in `index.html` and the docs.
- The README has a project-structure map.
- Checked:
  - no broken Markdown links
  - no missing files when loading the site
  - JavaScript syntax OK
  - tests: 234 screens, 21 flows, 0 errors

---

## 14. Two spaces: Espace Expéditeur and Espace Voyageur (update)

The same account now has two separate spaces, like "guest" and "host" on large platforms. A switch **Expéditeur ⇄ Voyageur** sits at the top of the side menu (in the top bar on phones). Each space has its own menu, and opening a page of the other space switches automatically.

### Espace Expéditeur (sender)

| Screen | Details shown |
| --- | --- |
| **Dashboard** (`#space-sender`) | Active shipments, parcels delivered, money spent this month, requests awaiting acceptance. The shipment to follow, with a progress stepper, traveller and handoff code. A table of all shipments, requests still without a traveller, and quick links (addresses, payments, wallet, reviews to give). |
| **My shipments** (`#parcels`) | One card per shipment: stepper, traveller and rating, parcel type and weight, recipient, price. |
| **Parcel detail** (`#parcel/…`) | **Everything:** the parcel (type, dimensions, weight, quantity, contents, instructions, insurance); the traveller and trip (rating, vehicle, departure, duration, reviews); the addresses and recipient (name, phone); the price breakdown (transport, service fee, insurance, total, payment method, payment status). Plus the 4-digit handoff code and actions: track, contact, rate, **download receipt**, cancel, report a problem. |

### Espace Voyageur (traveller)

| Screen | Details shown |
| --- | --- |
| **Dashboard** (`#space-traveler`) | Profile verification progress; earnings this month and pending; requests to handle; parcels delivered. Next trip with capacity bars (spaces and weight) and parcels on board; requests to accept or refuse; available earnings. |
| **My trips** (`#trips`) and **trip detail** (`#trip/…`) | Date, vehicle, capacity, price per parcel, meeting points and notes. Gross / 7% fee / net, and the Google Maps route. **Every parcel on board** with sender, recipient, contents, dimensions, weight, declared value, insurance, pickup and drop-off addresses. Actions: confirm pickup, and confirm handoff with the recipient's code. |
| **Requests** (`#requests`, `#request/…`) | Awaiting / accepted / declined. Full details of each request, accept or refuse. Phone numbers stay hidden until the request is accepted. |
| **Earnings** (`#earnings`) | Total, this month, pending, available. History per parcel (gross, fee, net) and **transfer to the wallet**. |
| **Verification** (`#verification`) | ID, phone, photo, driving licence and vehicle registration, each with status. Adding a document marks it "under review", then "verified" (demo); the file is not stored. |

### New booking flow

- A booking is now **"Awaiting acceptance"** until the traveller replies.
- In the demo, the traveller accepts after about 5 seconds, with a notification.
- The money is shown as "held until handoff", then "paid to the traveller" after delivery, or "refunded" if cancelled.
- Publishing a trip brings a first demo request to accept.

### Other

- About 110 new phrases (FR / EN / AR); everything works in Arabic (right-to-left), on phones and in dark mode.
- Tests: **276 screens, 23 flows, 0 errors**. New flows cover the switch, accept, pickup, coded handoff, decline, earnings transfer, the full parcel detail and the acceptance wait.

