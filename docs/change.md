# GOTRAJET — Changes

## 25 December 2026 — Demo members: a living test site

To show GOTRAJET working as a real service, the test server now has about fifty fictional members of every kind, with months of history. Nothing was removed and real accounts are never touched.

| Kind | Members | What they did |
| --- | --- | --- |
| Senders | 16 | Parcels at every stage (waiting for an answer, accepted, on the road, delivered, cancelled, refused), conversations with their travellers, reviews, route alerts, E-COM requests with offers, support tickets, top-ups by card or cash agency |
| Travellers | 14 | Verified identity, monthly subscription paid, past and upcoming trips (some with stops, estimated arrival, free volume), requests to answer, earnings and withdrawals, offers on E-COM requests, reviews received and given, one cancellation with a pending claim |
| Shops | 5 | A shop each (Casablanca, Agadir, Fès, Rabat, Marrakech) and orders: delivered (with cash on delivery paid back), on the way, waiting for a driver's answer, cancelled; same-city and intercity (relay) deliveries |
| Delivery drivers | 8 | Guarantee locked, positions in their city, deliveries done and paid, new requests to accept |
| Carriers | 4 | Trucks, "Honda" flatbeds and vans in the logistics directory, empty returns and space left, customers' loading requests (waiting, accepted, declined) |
| Companies | 3 | GOTRAJET Pro pass, loading requests, goods sent through E-COM |

Messages are in French, Moroccan Arabic and English. Every amount follows the real rules: money held when a parcel is booked, released minus the commission at delivery, refunded on cancellation; nobody's balance is negative; reviews only on delivered parcels, between the two people who shared them; contacts only between people who shared a parcel. A complaint is open, another settled.

- **Where:** loaded by itself when a Vercel test server starts (`SEED_DEMO_DATA`, on by default there), **never in production** (`ENV=prod`). Locally: `python -m backend.app.demo load` (or `remove`, `status`). `backend/app/demo.py`
- **Log in as a member:** admin panel → new tab **Données de démo**: counts, the most active member of each kind, and the shared password (`demo1234`). E-mails end with `@demo.gotrajet.test`.
- **Remove it:** the same tab, "Retirer les données de démo". Demo ids start with `U0`, which real ids never contain, so exactly the demo accounts and what is attached to them go (also a booking a real member made on a demo trip, with its payment). Once removed, it does not come back by itself; the button loads it again.
- **Always current:** when a demo trip, E-COM request or freight trip date has passed, it moves forward by whole weeks at the next start, so the market never looks empty.

Also added:

- **Real reviews for everyone** (server only): the home page shows the latest good reviews written by senders after a delivery (one per traveller and author) instead of the sample ones, and a trip's "Avis du voyageur" page lists that traveller's reviews; open to visitors. Authors appear by first name and initial. `GET /api/reviews/recent`, `GET /api/trips/{id}/reviews`, `js/community.js`, `routers/community.py`
- **Faster trip list:** the website reloads the list of trips every 30 seconds, and each trip cost about seven database queries (rating, load, verification, deliveries, options). The list is now built with six queries in all, whatever its length, with exactly the same result (checked trip by trip). Same for "My trips".
- **Mixed scripts in messages:** a French message in the Arabic layout (or the other way round) keeps its punctuation where it was written; same for names and reviews.
- **Breadcrumb** of the traveller reviews page showed its raw address ("traveler-reviews"); it now says "Avis du voyageur".

**Check:** backend tests 57/57 (new: `test_demo.py`: load, every kind of member logs in and finds their history, public reviews, removal leaves real accounts and balances as they were, start-up rules, dates moving forward). The demo data was also generated for every other hour of two days (including New Year's Day): nothing dated in the future, no negative balance, every parcel's steps in order. A walk through the site as a visitor and as each kind of member (French, Arabic on a phone, English) shows no error, no untranslated text and no overflow. All existing checks pass: `browser_checks.py` (456 screens, 25 flows), `smart_checks.py` 47/47, `shop_checks.py` 30/30, `ecom_checks.py`, `responsive_checks.py` (0 issues), `server_e2e.py`, `server_shop_e2e.py` 11/11, `server_smart_e2e.py`.

## 24 December 2026 — GOTRAJET CARGO specification: the missing features

The specification "GOTRAJET CARGO" (cahier des charges) was compared screen by screen with the app. The name stays GOTRAJET and nothing was removed: every feature below is **added** to the existing pages, in French, English and Arabic, on laptops and phones, in the local demo and with the real backend.

| Area (spec) | Added |
| --- | --- |
| Business / e-commerce space (screen 10) | Import orders from CSV or Excel (.xlsx), every line checked, then created with the same rules as the "New delivery" form; automatic assignment of the nearest driver; recipients address book; all shipments on one map; monthly invoices (printable to PDF); reports by city and mode with CSV export; returns (declare, received, close). `js/business.js` |
| Sender (screens 02–07, 11) | Quick actions on the home page and dashboard; send form: declared value, fragile, volume, up to 3 photos, delivery option (door / relay / hand to hand), insurance chosen up front, save as draft; shipments filtered by status (disputes and drafts included); parcel page: shipment QR code (number only), share, operations history with the spec's status codes (CREATED … COMPLETED, CANCELLED, DISPUTED) and who did each step; tracking: call once accepted, share, report a problem; notifications by category; offers: quick sorts, 48 h filter, professional carriers, compare up to 3. `js/cargo.js` |
| Edit a request not accepted yet (screen 07) | "Edit the request" on the parcel page while the traveller has not answered, and on open requests: contents, type, size, weight (up to the trip's limit), declared value, recipient, addresses, instructions. The amount paid does not change (number of parcels, insurance and payment stay). The traveller is notified. `js/tariffs.js`, `PATCH /api/parcels/{id}` |
| Traveller (screens 08–09) | Mission figures (received, accepted, delivered, revenue, rating); distance and duration on each mission; ask the sender a question (sent as a message); start the mission; scan the shipment QR code at pickup and delivery (the recipient's code is still required); publish: estimated arrival, free volume, maximum detour, stops, preview; pause / resume a listing, edit it while no request is waiting or accepted. `js/carrier.js`, `trip_options` table |
| Proof of delivery (§ 4.3) | The traveller adds a pickup photo, a delivery photo and the recipient's **signature drawn on the phone**; the sender sees them on the parcel page. The photos taken in the send form are sent to the server with the booking; the sender can add more while the parcel waits. Files are images only (JPEG/PNG/WebP, 5 MB, checked by their first bytes), 3 per kind, served only to the sender, the traveller and the team. `js/proof.js`, `routers/cargo.py`, `parcel_photos` table |
| Messages (§ 7) | Send a photo in a conversation (with the typed text as caption); call the other person once their number is shared (accepted parcel). `message_photos` table |
| Wallet (§ 8) | Summary: held in escrow, received, fees and commissions, refunds; history filtered by type (top-ups, payments, earnings, withdrawals, refunds); "Withdraw my earnings" for travellers. `js/wallet.js` |
| Splash screen (§ 11) | Logo, a parcel on the road and the slogan « Votre colis, notre priorité ! », once per visit, skipped when the system asks for reduced motion (and in automated browsers, unless the address has `?splash`). |
| Admin: zones and rates | New tab "Zones et tarifs": a default rule and rules per route (either direction): base + price per km × road distance, between a minimum and a maximum. The price hints shown to travellers and senders follow them; travellers still choose their price. Every change is in the audit log. `routers/tariffs.py`, `price_rules` table, `GET /api/pricing/rules` |
| Admin: reports | New tab "Rapports": shipments, delivered, cancelled, amount and platform revenue over a period, shipments per day and per route; CSV exports of shipments, money movements and routes (opens in Excel; cells that would run as formulas are neutralised; each export is in the audit log). |

The database only gains new tables (`trip_options`, `parcel_photos`, `message_photos`, `price_rules`): existing tables are unchanged, so no migration is needed.

Also fixed on the way: for visitors who ask for reduced motion, the words of the home page title now appear without any animation (they were animated for 0.01 ms, and stayed invisible in a page drawn in the background until that animation ran).

**Kept on the device** (not on the server yet): drafts, the delivery option and the "fragile" flag (sent to the traveller in the parcel notes), the business address book and returns, open requests, and in the static demo the photos and proof.

**Check:** backend tests 55/55 (new: `test_trip_options.py`, `test_photos.py`, `test_tariffs.py`). Scenario scripts for each part in the demo and on the real server (two accounts, admin panel, downloads). All existing checks pass: `browser_checks.py`, `smart_checks.py` 47/47, `shop_checks.py` 30/30, `ecom_checks.py`, `responsive_checks.py` (0 blocking issues), `server_e2e.py`, `server_shop_e2e.py` 11/11, `server_smart_e2e.py`.

## 23 December 2026 — Responsive pass: every laptop size and display scaling

The app was drawn for one window (1440 × 900). On other laptops it was cramped, cut off or stretched. With Windows display scaling the browser gets fewer CSS pixels than the screen has (a 1920 × 1080 laptop at 125 % gives about 1536 × 730, at 150 % about 1280 × 600), which explains "fine on one laptop, broken on another". Every page was measured automatically at 9 laptop sizes from 1024 × 640 to 2560 × 1300, three of them again with real display scaling (device pixel ratio 1.25 and 1.5), a tablet and two phones (360 and 390px), in French, English and Arabic, together with the dialogs, the shop and E-COM pages that need data, and the admin panel; the main screens were also checked by eye on screenshots.

| Problem found | Fix |
| --- | --- |
| Public website: "Créer un compte" cut off at every width from 1093 to 1920px (8 links + language + sign-in in a 1200px container; the menu button only appeared below 1040px) | The header uses up to 1440px, the links tighten with the window, and `fitSiteHeader()` (app.js) switches to the menu button whenever the links do not fit, in any language |
| Fixed shell: 238px side menu, 82px top bar, 42px margins, content capped at 1450px | New `css/responsive.css` (loaded last): menu 204–264px, top bar 60–82px from the window height, margins 20–56px, content up to 1880px on large screens. At 1440 × 900 the values are unchanged |
| Short windows (768px-high laptops): only 5 of 7 menu links visible, the profile out of reach; in Arabic the menu was up to 240px taller than the window (each link 65px high: the icon took the Arabic font's 44px line box) | Menu spacing follows the window height and the icon box keeps 28px (22px on short windows) in every language: the whole menu, help and profile included, fits from 560px high in all five spaces and three languages. On a window shorter still, only the link list would scroll |
| Side-menu space switch: five labels in three columns overlapped ("Commerçant" is 78px) | Two columns, icon above the label (three + two when the menu is wide enough, container query) |
| 2560px screens: 1450px strip in the middle, top bar not aligned with it | Content grows to 1880px; the breadcrumb and buttons line up with it |
| Breadcrumb cut at 1024px | "Retour au site" keeps only its globe from 801 to 1180px |
| Sign-in / register taller than a 650px window | Tighter vertical spacing on short windows |
| Earnings chart 180px high whatever its width (flat on a large screen) | Height and bar width follow the window |
| Messages box fixed 300–450px | Follows the window height |
| Admin panel: content capped at 1200px (wide tables scrolled sideways on 1920px screens); "Actions" cells broken (`display: flex` on a table cell misaligned the row borders) | Content up to 1760px; action cells stay table cells |
| Phones: "À propos" / "Contacter le voyageur" links and the "Ouvrir dans Google Maps" button cut off | Links wrap inside their width; the publish map no longer keeps a fixed height on phones |
| Pages that scrolled only to show empty space (wallet, parcels, notifications, shop orders, reviews…): bottom margin of the last block + page padding + footer padding | The last block has no bottom margin; page and footer padding shrink on windows up to 820px high |
| Progress stepper: 4 columns whatever the number of steps, so the 5-step city-to-city shop delivery put "Delivered" on a second row with its line pointing out of the card | One column per step |
| 360px phones: E-COM feed date field wider than its column; on the shop order page a long status chip ("Busy · free in 40 min") ran into the distance column | Fields shrink with their column; chips wrap inside the driver card |
| Phone tab bar (6–7 tabs): long words ("transporteurs", "portefeuille", "Messages") ran into the next tab, "E-COM" broke at its hyphen | Each tab is at least as wide as its longest word, label size 10px at 360px (10.5px from 375px as before) |

Also fixed on the way: the app footer kept the previous language after switching (it wrote into the first `<footer>` found, sometimes a card of the previous page); opening `#checkout` without a trip threw a JavaScript error.

**Check:** `tests/responsive_checks.py` (with `tests/responsive_audit.js`) runs the whole audit: 83 screens at 9 laptop sizes, 3 of them again at device pixel ratio 1.25 / 1.5, a tablet and phones at 360 and 390px (French), plus English and Arabic at three sizes each: 20 runs. Blocking: sideways scroll, anything off screen, text cut, overlapping text, text running out of its button / tab / chip, unreachable fixed panels, and a page that scrolls only to show empty space. Result: 0 blocking issues, 0 JavaScript errors (before: header cut on every laptop width, overlapping switch labels on every page, 24 cut texts). Dialogs (15), shop orders, E-COM requests and tracking pages with data, and the admin panel (12 tabs × 7 sizes) were checked the same way, and the main screens by eye. All existing checks pass: backend 51/51, `browser_checks.py` (420 screens + 25 flows), `shop_checks.py` 30/30, `smart_checks.py` 47/47, `ecom_checks.py`, `server_e2e.py` (11 steps), `server_smart_e2e.py` (10 steps), `server_shop_e2e.py` 11/11, logistics on the real server.

## 22 December 2026 — Moving & logistics (Déménagement & logistique)

A new space, **Logistique**, next to Expéditeur, Voyageur, Commerçant and Livreur. The space switch now has five buttons: 3 + 2 in the side menu, icons only in the top bar on phones (narrower at 440 px or less, so the balance, language and bell still fit at 360 px). It works in the local demo and with the real backend.

| Part | What it does |
| --- | --- |
| Empty returns (`#freight`) | A carrier declares a trip they make anyway: an **empty return** (coming back from a city, or driving empty to one) or a vehicle with **space left**. Anyone searches by cities, date (with the carrier's flexibility of ± days) and vehicle type. Longer trips that pass through both cities are found too ("On the way"). Each card shows the price for all the free space next to an estimate of a dedicated hire on that route (trip + the vehicle's way back, by vehicle type), and the saving. The carrier's trip is already paid for, so the customer pays less and every load is extra income for the carrier. |
| Load requests | The customer describes the goods (checked for prohibited items), weight, volume, pickup and drop-off and offers a price. The carrier accepts or declines; **phone numbers are exchanged only once the carrier accepts** (call or WhatsApp). The carrier can mark a trip full, reopen it, finish it or cancel it (open requests are declined and customers told). Payment for the transport is agreed between them. |
| Directory (`#fleet`) | Trucks, "Honda" small trucks and vans: payload, volume, home city, cities served, loading help, the carrier's **direct rates** (per day in town, per km) and the **GOTRAJET Pro rate**. Filter by type and city. Browsing is free; **contacts are paid**. |
| GOTRAJET Pro (`#logistics-pro`) | For companies and merchants (company name, activity, optional ICE): 199 MAD for 30 days, taken from the wallet. Every contact is open, and carriers agree to give Pro members at least 10 % less than their direct rate (they must accept this to be listed). Without Pro, one contact costs 15 MAD. Renewing early adds 30 days. Carriers see how many customers opened their contact. |
| Carriers (`#vehicle-edit`, `#freight-publish`, `#logistics-mine`) | Add / edit / hide / delete vehicles, declare trips with a suggested price (35–60 % of the dedicated-hire estimate), answer requests. Listing a vehicle or declaring a trip requires a verified account (phone + ID + selfie), like publishing a parcel trip. Free for carriers. |
| Public website | New section "Déménagement & logistique" (`#logistics` in the header menu), footer links. |
| Admin | New **Logistique** tab: vehicles (block / unblock: hidden from the directory, trips no longer bookable), empty returns with their number of requests, Pro accesses. Four new figures on the overview (vehicles, open returns, active Pro accounts, logistics revenue). |

**API:** `GET /api/logistics/config`, `GET /api/logistics/freight` (`from`, `to`, `date`, `type`), `GET /api/logistics/freight/{id}`, `POST /api/logistics/freight`, `POST /api/logistics/freight/{id}/requests`, `POST /api/logistics/freight/{id}/full|reopen|complete|cancel`, `POST /api/logistics/requests/{id}/accept|decline|cancel`, `GET /api/logistics/vehicles` (`type`, `city`), `GET /api/logistics/vehicles/{id}`, `POST /api/logistics/vehicles`, `PUT /api/logistics/vehicles/{id}`, `POST /api/logistics/vehicles/{id}/pause|activate|delete|unlock`, `POST /api/logistics/pro`, `GET /api/me/logistics`, `GET /api/admin/logistics`, `POST /api/admin/vehicles/{id}/block|activate`. New tables `vehicles`, `freight_trips`, `freight_requests`, `logistics_passes` (created automatically; existing databases need no migration). Dev test data: three vehicles and two empty returns for the test carriers (also added to an existing dev database).
**Settings:** `LOGISTICS_PRO_MONTHLY_MAD` (199), `LOGISTICS_CONTACT_FEE_MAD` (15), `LOGISTICS_PRO_DISCOUNT` (0.10), `LOGISTICS_PRO_DAYS` (30).
**Files:** `backend/app/routers/logistics.py`, `dist/js/logistics.js`, `dist/css/logistics.css`; wiring in `dist/js/app.js`, `dist/js/server.js`, `dist/index.html`, admin panel.
**Tests:** `backend/tests/test_logistics.py` (3 tests), backend 51/51. A logistics flow and the new screens in `tests/browser_checks.py` (420 screens + 25 flows; its address can now be set with `GJ_URL`, and it waits for shop.js and ecom.js before listing the pages, which it sometimes did too early). `shop_checks.py` 30/30 (now expects 5 spaces), `smart_checks.py` 47/47, `ecom_checks.py`, `server_e2e.py`, `server_smart_e2e.py` and `server_shop_e2e.py` 11/11 pass.

**Also:** the breadcrumb of a space's home page now reads "<space> / Dashboard" for every space (it repeated the space name for Commerçant and Livreur).
**Also fixed:** the earnings calculator form used an inline `onsubmit`, refused by the server's Content Security Policy (reported by `tests/server_e2e.py`); it is now handled like the other forms. A browser check read the menu just before it was redrawn; it now waits for it.
**Not yet:** online payment of the transport itself through GOTRAJET (escrow, as for parcels) and reviews of carriers after a move; the dedicated-hire estimate uses approximate market rates per km.

## 19 December 2026 — Forgotten password: new password by e-mail (Gmail)

Someone who forgot their password can now get back into their account through their e-mail (Gmail or any other address).

- **Mot de passe oublié ?** (`#forgot`): the person types the e-mail of their account. GOTRAJET sends an e-mail with a button **"Choisir un nouveau mot de passe"**, in the language of the site (French, English or Arabic, right to left). The link opens `#reset/<token>`, is valid for **1 hour** and **works only once**. Choosing the new password signs the account out on every other device.
- After sending, the screen says where the e-mail went, reminds the person to look in spam, and shows **"Ouvrir Gmail"** for a Gmail address.
- An expired or already used link shows "Ce lien a expiré…" with **"Recevoir un nouveau lien"**.
- The reset page now uses the full-screen sign-in layout, like the other sign-in pages.
- The SMS to the account's phone is still sent as a backup.
- **Security**: the answer is the same whether or not an account exists, so nobody can test which addresses are registered. At most 3 e-mails per address and 5 requests per connection each hour. Only a hash of the link is stored.
- **Sending** (`backend/app/messaging.py`, `send_email`): `EMAIL_PROVIDER=console` prints the e-mail in the server log (development). `smtp` really sends it, through Gmail (`smtp.gmail.com`, port 587, an app password) or any SMTP provider. A failed e-mail is logged and never blocks the request. The setup steps for Vercel are in `docs/test-server.md` §1b; the settings are in `backend/.env.example`.
- In local testing on a computer (no e-mail and no SMS really sent), the screen still shows the reset link so it can be tried. **Fixed:** the online test server (Vercel) also showed that link, so anyone could reset someone else's password by typing their address. Online it is never shown now: set up the Gmail sending (`docs/test-server.md` §1b) to receive the link.

**Tests:** `backend/tests/test_password_email.py`, 4 tests: the link from the e-mail sets a new password once; the link is never shown on screen online; the e-mail is in the person's language; an unknown address gets the same answer and no e-mail; at most 3 e-mails per address; and the Gmail SMTP path (STARTTLS, login, text and HTML parts, failure logged). Backend 48/48, and `browser_checks.py` passes. The full journey was also run in a browser against the real server, in French on a phone and in Arabic on a computer: request, e-mail, new password, reused link refused, sign-in with the new password.

## 19 December 2026 — E-COM mockups: driver and commercial spaces, carriers, balance in the header

This applies the new set of E-COM mockups and the notes on the phone screenshots.

| Mockup / note | What was built |
| --- | --- |
| "Solde" in the top bar (phone screenshot) | The top bar shows the **balance** (`Solde 250 MAD`), linked to the wallet. On phones it replaces the "Back to website" globe. The language picker becomes `FR / EN / AR`, and the brand keeps only its mark below 440px. The space switch, balance, language and notifications now fit in one row at 360px and 390px; before, the language and bell were pushed off the screen. |
| "Espace expéditeur" next to "Proposer un trajet" | On phones the two hero buttons of the sender and traveller spaces share one row, at equal width. |
| E-COM hub: "Livreurs locaux / Commerciaux" | `#ecom` has a section **"Une place, deux solutions pour vos livraisons"** with two cards: **Espace Livreur Local & National** (→ driver space) and **Espace Commercial** (→ `#ecom-pro`). It also has the list **"Pourquoi choisir GOTRAJET E-COM ?"** (local and national coverage, verified travellers, QR tracking, held payment, codes, ratings). |
| Home: "E-COM Local" + "Transport National" | The single E-COM card on `#home` and `#space-sender` is now **two cards**, E-COM Local and Transport national, each opening its publish form. |
| Espace Commercial: "Mes demandes / Transporteurs", "Transporteurs disponibles", "Publier une demande (Pro)" | New page **`#ecom-pro`**, in the merchant space (menu link "Transporteurs"). **Mes demandes** lists the client's E-COM requests. **Transporteurs** lists the verified travellers whose trip in the next 14 days serves the chosen route (directly or along the way; one city = local). Each card shows rating and reviews, deliveries, departure, estimated time, vehicle, maximum weight, "Suivi QR", "Paiement bloqué" and the price **"À partir de"**. The list can be sorted by **Prix / Délai / Avis**. **Choisir** opens the pro form with the route filled in. **Contacter** opens the chat; with the backend, the chat opens only once the carrier has made an offer. |
| "Type de marchandise: Colis / Marchandises / Palette / Documents / Autre" | Two new categories, **Marchandises** (×2.0) and **Palette** (×3.0), allowed up to **1,000 kg** (other categories stay at 100 kg). The category is now chosen with **icon tiles** instead of a list. Both coefficients are editable in the admin E-COM settings. The pro form (`#ecom-new/national/pro`, `#ecom-new/local/pro`) starts on Marchandises. |
| "1 Détails – 2 Trajet – 3 Validation" | The publish form has a **3-step indicator**. Each step turns green when its part is filled in, and tapping a step scrolls to that section. |
| Driver: "Mon portefeuille 520 MAD · Retirer", "Missions disponibles: Proche de moi / Nationales / Toutes" | The driver dashboard (`#space-courier`, once the driver space exists) shows a **wallet strip** with "Retirer". It also lists **E-COM missions**: Proche de moi (local requests in the driver's city), Nationales (from their city) and Toutes. Each mission shows the route, parcels, weight, distance, date, slot and "Jusqu'à {cap}", and opens the existing offer screen. |
| "Mes gains" chart | `#earnings` has a **bar chart of net earnings** over 7 days, 30 days or 12 months, with the period total. Bars can be focused with the keyboard and show the date and amount. The history table below stays the table view. The colour was checked with the dataviz validator in light and dark mode. |
| "Mon espace Voyageur": Mes trajets / Mes offres / Mes colis / Mon profil | Four quick tiles under the traveller hero. |
| "Votre sécurité, notre priorité" | A trust card on `#profile` (verified profiles, held payment, support and disputes) with "En savoir plus". |
| Desktop screenshot: "Publish" button off-centre in an empty list | Fixed for every empty state: the actions are centred under the text (`design.css` §22). |
| Label "Poids estimé (kg) (kg)" | The unit is no longer repeated. |

**API:** `GET /api/ecom/carriers?from=&to=&days=` (signed in, rate-limited) gives the carriers for the Espace Commercial. Categories `goods` and `pallet` are accepted in `/api/ecom/quote` and `/api/ecom/requests`. A load over 100 kg is refused (422) unless its category is one of these two. When the client books, these requests become a `large` parcel. New admin settings: `ECOM_CATEGORY_GOODS`, `ECOM_CATEGORY_PALLET`.

**Files:** `dist/js/ecom.js` (hub spaces, `#ecom-pro`, carriers, missions, tiles, steps), `dist/js/app.js` (balance chip, hero row, earnings chart, traveller tiles, trust card), `dist/js/i18n.js`, `dist/js/shop.js` (exposes `courierData`), `dist/css/ecom.css`, `dist/css/features.css`, `dist/css/design.css` §20–22, `dist/css/site.css` (`--chart-bar`), `backend/app/routers/ecom.py`, `backend/app/config.py`, `backend/app/overrides.py`.

**Tests:** backend 44/44 (2 new: commercial categories and weight limit, carriers per route). `tests/ecom_checks.py`, `shop_checks.py` 30/30, `smart_checks.py` 47/47 and `browser_checks.py` (366 screens, 24 flows, no overflow, no error) pass. In `browser_checks.py`, the space-switch step now waits for the menu to be redrawn, which removes an existing timing race. The mobile app builds and `tests/check_app.py` passes. The new screens were checked in FR light and AR dark at 390px and 1440px, with no overflow and no JavaScript error.

**Not built from the pictures:** the Vercel "Install Integration" dialog (connecting a database to the `gotrajet-test` project) is a setting in the Vercel dashboard, not code. The bank-transfer receipt is a payment, not a screen to build. Photos of people and trucks in the mockups were not added: the site uses initials and icons.

## 1 December 2026 — E-COM: tracking QR code that confirms the delivery

When the client books a traveller (the parcel is validated), the app **generates a tracking QR code**. The QR holds the public tracking link `#track/<token>`; scanning it at the door **confirms the delivery**.

- **Client** (`#ecom-request/<id>`): a "QR de suivi" panel with the QR, a button to open the tracking page and one to copy the link, and a warning not to stick the QR on the parcel. After delivery: "Livraison confirmée par scan du QR le …".
- **Recipient**: receives the tracking link by SMS at pickup. The public page `#track/<token>` needs no account. It shows the status, the timeline, the traveller's first name and estimated time, and the **QR to show at the door**. It never shows an address, a phone number or the contents. The QR disappears once the parcel is delivered.
- **Traveller** (`#ecom-job/<id>`, parcel collected): **Scanner le QR du destinataire** opens the camera. It reads the QR with the browser's `BarcodeDetector` (Chrome, Android) or with jsQR (Safari, Firefox), or from a photo of the QR. The 4-digit code still works as the fallback.
- **Rules** (`POST /api/ecom/requests/{id}/deliver-qr`): only the chosen traveller, only after pickup, the same photo or signature proof as the code when required, and 5 wrong attempts at most, shared with the code. A QR confirms one delivery only. The token is never sent to the traveller by the API.
- **API**: `GET /api/ecom/track/{token}` (public, rate-limited), `POST /api/ecom/requests/{id}/deliver-qr`, `tracking` on the client's request. New table `ecom_tracking`, created automatically. Requests booked before this change get their QR the next time the client opens them.
- **Libraries** (vendored, loaded only when needed, `dist/js/vendor/README.md`): qrcode-generator 1.4.4 (MIT) and jsQR 1.4.0 (Apache-2.0).
- **Android app**: camera permission added (optional feature) for live scanning.
- `market.py`: delivery checks and completion are shared by the code and the QR (`check_deliverable`, `finish_delivery`).

**Tests:** backend 42/42 (2 new: the full QR flow and its security, and the photo proof plus attempt limit). `tests/ecom_checks.py` covers the QR on the client page, the public tracking page and delivery by QR (a wrong QR refused first). `browser_checks.py` passes with the new page (360 screens), as do `smart_checks.py` 47/47 and `shop_checks.py` 30/30. Also run end to end in a browser against the real backend: client QR, public page without login, wrong then right scan, delivered.

## 30 November 2026 — E-COM: gaps found in a second read of the cahier

A second check of every section of the *cahier de proposition fonctionnelle* against the code found these gaps, now closed:

| Spec section | Gap | What was built |
| --- | --- | --- |
| §9, §12 Payment and disputes | The traveller was paid the moment the delivery code was entered, so a damaged or non-conforming parcel reported afterwards could not be refunded. | **Complaint period:** after an E-COM delivery the money stays held for `ECOM_RELEASE_HOURS` (48 h by default; 0 = paid at once). The client sees "paid to the traveller on … unless you complain" and can open a dispute, which freezes the money until the team refunds or pays. Afterwards the traveller is paid and the transaction closes (new timeline step "Transaction clôturée"). Payment happens on the next request (wallet, bootstrap, E-COM screens, admin) via `services.settle_ecom_escrows`. The wallet shows held earnings as pending. New stage `refunded` when a complaint is upheld after delivery. Other parcels (not E-COM) are still paid at delivery. |
| §12 Mutual ratings | Only the client could rate. | The traveller rates the client from the "Livraison réussie" screen; both ratings are returned as `rated`. |
| §5, §8 Capacity | Matching ignored the trip's capacity. | A trip is compatible only if the parcel's weight is within the trip's limit and a parcel slot is free (`has_room`), in the feed, the notifications and when attaching an offer to a trip. Same rule in `ecom.js`. |
| §6 Filters | Market filter only. | Feed filters: category, maximum weight, maximum longest side, a day the traveller is available (`/api/ecom/feed?category=&maxWeight=&maxSide=&day=`). |
| §4 Reliability | Not shown when comparing offers. | Each traveller card shows **reliability** = deliveries ÷ (deliveries + cancellations by the traveller), from 3 finished jobs; offers can be sorted by it. |
| §14 Moderation | Admin could not act on a request. | Travellers can **report** a request (`POST /api/ecom/requests/{id}/report`, kept as a support ticket). The admin E-COM tab has an "À traiter" list (reported, duplicate of the same client, late delivery) and a **Retirer** button for open requests (`POST /api/admin/ecom/requests/{id}/remove`, reason required, client and travellers notified, reports closed, logged in the audit). |
| §14 Paramétrage | Values only in environment variables. | The admin E-COM tab edits the cap scale, category coefficients, both commissions, the proof threshold, the max detour and the complaint period (`GET/POST /api/admin/ecom/settings`). Saved values go in the new `app_settings` table, replace the environment value, are reloaded by every server copy within 30 s (`backend/app/overrides.py`), and each change is logged. The website reads them through `/api/ecom/config`. |
| §14, §16 Reports | Missing indicators. | Added per market: late deliveries, refund rate, amount held in the complaint period, average rating of travellers, repeat clients; commission counts closed transactions only. Plus travellers registered/verified, trips published and active (Local / National, excluding the trips created for a single delivery), and activity per departure city. |

Also fixed: a background refresh of the page could wipe a signature being drawn (or a proof photo chosen but not sent). The page no longer refreshes in that case.

**Tests:** `backend/tests/test_ecom.py` now has 17 tests (complaint period then refund, both ratings, capacity, filters, reliability, report/duplicate/moderation, admin settings). Backend 40/40. `tests/ecom_checks.py` also checks reliability on offers, the feed filters, reporting a request, the pay date after delivery and the traveller rating the client; it passed 5 runs in a row. `browser_checks.py`, `smart_checks.py` 47/47 and `shop_checks.py` 30/30 pass. The admin E-COM tab was driven in a browser against the real backend (settings saved and reset).

**Still open in the cahier** (not built): verification of clients and recipients by risk level and limited retention of proof photos (§12); trip delays and incidents beyond late deliveries (§14); matching by proximity inside a city and by detour, and a map in tracking (§6, §7, §10 — Phase 3 of the roadmap, and maps would need a geocoding service). The §17 values remain placeholders to validate.

## 25 November 2026 — E-COM: requests, price cap and travellers' offers

This applies the *GOTRAJET E-COM — cahier de proposition fonctionnelle*. Until now a sender booked a traveller's trip at the traveller's price. E-COM adds the reverse marketplace from the spec: **the client publishes a request, GOTRAJET sets a maximum price, travellers bid at or under it, and the client chooses.**

| Spec section | What was built |
| --- | --- |
| §1, §18 Two markets | **E-COM Local** (same city) and **Transport national** (two cities) are separate cards on `#ecom`, a switch on the form, a chip on every request, a filter in the traveller feed and separate columns in the admin indicators. Local requires one city; national requires two cities linked by road. |
| §4 Client journey | `#ecom-new/{market}` collects category (documents, small, medium, large, fragile), contents (checked against the prohibited-items list), weight, dimensions, quantity, declared value and **up to 3 parcel photos**, which travellers see before offering. It also takes pickup and delivery **neighbourhood + exact address**, access instructions, date, flexibility (0–3 days), time slot, urgency and the recipient. Then come offers, choice, payment, follow-up and rating. |
| §5 Traveller journey | `#ecom-feed` lists open requests that fit one of the traveller's upcoming trips, within the flexibility window. National: direct or **along the way**. Local: the traveller leaves from or arrives in that city that day. On `#ecom-job/{id}` the traveller sets price, pickup time, estimated delivery time, vehicle, accepted detour (max 30 km), an optional link to their published trip and a message. A live line shows "you receive X after the 10 % commission". |
| §6 Local specifics | **GOTRAJET computes the distance** between the pickup and delivery neighbourhoods from a built-in table of 61 neighbourhoods in the 8 cities (approximate centres, street factor 1.3, e.g. Maârif → Aïn Diab ≈ 5.8 km). The neighbourhood fields suggest them, and no address is sent to any outside service. If a neighbourhood isn't in the table, the client's own estimate is used (default 8 km). Time slots and access instructions are included. Before the choice, travellers see only the neighbourhood; the exact address goes to the chosen traveller. |
| §8 Price cap | GOTRAJET computes the cap from distance (local km or road km), billable weight (real or volumetric L×W×H/5000), category, quantity and urgency, rounded up to 5 MAD. The form shows it live with its breakdown. **An offer above the cap is refused** by the server and flagged in the form, and the cap is checked again when the client accepts. Examples: Casablanca → Marrakech, 3 kg → 115 MAD; local, 12 km → 70 MAD. The scale is illustrative and labelled as such; every value is an `ECOM_*` setting. |
| §9 Commission | The price the client accepts is held in escrow. On delivery the traveller receives it minus the commission, e.g. 90 → 9 → 81 MAD; the split is shown before payment. Local and National have **their own rates**: Local uses `COMMISSION_RATE` (10 %) unless `ECOM_COMMISSION_LOCAL` is set; **Transport national (between cities) is 5 %** (`ECOM_COMMISSION_NATIONAL`, decided 26 November 2026), e.g. 90 → 4.50 → 85.50 MAD. |
| §10 Screens | Accueil E-COM, Publier une demande, Offres des voyageurs, Détail d'une offre (modal), Suivi du colis, Mes colis, Demandes compatibles, Détail d'une demande, Mes gains (the existing `#earnings`) and Administration (new tab). |
| §11 Statuses | Demande publiée → Offres reçues → Voyageur sélectionné / collecte planifiée → Colis récupéré → En cours de transport → Arrivé / en livraison → Livré → Transaction clôturée. A request can also be Annulée, Expirée or in Litige. Each step notifies the other party (by SMS for the important ones) and is timestamped in the timeline. |
| §12 Trust | Only verified travellers can make offers. The sender gives the traveller a **single-use pickup code**; the generic pickup route refuses E-COM parcels without it. The recipient gets the **delivery code** by SMS. **Photo or signature proof:** the traveller can add a pickup photo. For fragile parcels or parcels declared at 1,000 MAD or more, the code is accepted only after a handoff photo **or the recipient's signature**, drawn with a finger on the traveller's screen and saved as an image (`ECOM_PHOTO_PROOF_MIN_VALUE_MAD`). Photos are shown only to the sender, the chosen traveller and the team; parcel photos are visible to signed-in users only while the request is open. Payment is held until delivery. Ratings go both ways, and disputes use the existing parcel dispute flow. |
| §14, §16 Back office | The admin tab **E-COM**, split Local / National, shows requests, open requests, % with at least one offer, offers → bookings, average delay to first offer, offers per request, deliveries, delivery rate, cancel/expiry rate, volume and commission. It also lists the cap settings and the latest requests. |

**How it plugs in:** when the client accepts an offer, the request becomes a normal parcel. It goes on the traveller's published trip, or on a trip created for this delivery that is full, so it never appears in public search. Escrow, delivery code, disputes, reviews, earnings and the monthly traveller subscription therefore work as before. When a request's last acceptable day passes, it expires along with its offers.

**API** (`backend/app/routers/ecom.py`):
- `GET /api/ecom/config`, `POST /api/ecom/quote`
- `POST /api/ecom/requests`, `GET /api/me/ecom/requests`, `GET /api/ecom/requests/{id}` (sender or traveller view), `POST /api/ecom/requests/{id}/cancel`
- `POST /api/ecom/offers/{id}/accept`, `GET /api/ecom/feed?scope=compatible|all&market=local|national`, `GET /api/me/ecom/offers`
- `POST /api/ecom/requests/{id}/offers`, `POST /api/ecom/offers/{id}/withdraw`
- `POST /api/ecom/requests/{id}/pickup`, `POST /api/ecom/requests/{id}/arrived`
- `POST /api/ecom/requests/{id}/photos` (kind `parcel`, `pickup`, `delivery` or `signature`; JPEG, PNG or WebP, 5 MB, 3 per kind), `GET /api/ecom/photos/{id}`
- `GET /api/admin/ecom`

New tables `ecom_requests`, `ecom_offers` and `ecom_photos` are created automatically.

**Files:**
- New: `dist/js/ecom.js`, `dist/css/ecom.css`, `backend/app/routers/ecom.py`, `backend/app/ecom_districts.json` (neighbourhoods, also embedded in `ecom.js`).
- Changed: the models, settings and router registration; `market.py` (pickup moved into `do_pickup`); the admin panel (new tab).
- `design.css` §14: the sender and traveller menus now have 7 links, so on short desktop windows the sidebar scrolls and the eco card is hidden.
- E-COM entry cards on `#home`, `#space-sender` and `#space-traveler`, and an **E-COM** link in both menus.
- The cap formula exists in both `ecom.js` and `ecom.py`, so keep them identical.

**Tests:**
- New: `backend/tests/test_ecom.py`, with 11 tests: cap formula, market rules, the full national flow with an along-the-way match, the local flow with a dedicated trip, cancel/withdraw, validation, the neighbourhood distance, the neighbourhood table being identical on the website, photos and photo proof, the signature as proof, and commission per market.
- New: `tests/ecom_checks.py`, on the static demo in FR desktop, AR dark mobile and FR mobile, including the computed distance, a parcel photo, and a fragile delivery refused until a handoff photo (desktop) or the recipient's signature (mobile) is added.
- All pass: backend suite 34/34, `browser_checks.py` (354 screens + 24 flows), `shop_checks.py` 30/30, `smart_checks.py` 47/47, and the mobile app (`npm run build`, then `tests/check_app.py`).
- The full journey (sender, traveller, admin) was also run in a browser against the real backend.

**To decide with GOTRAJET (spec §17).** Each of these is a setting or a business decision; the platform supports any choice:
- The cap scale (the values above are placeholders).
- The Local commission rate (National is set at 5 %).
- The payment provider (card payment is sandbox only).
- The proof of delivery for each type of parcel (today: the code always, plus a photo or signature above a value or for fragile parcels).
- Insurance and liability.
- The pilot zone.

Distances come from approximate neighbourhood centres. Exact door-to-door distance would need a maps API, which would receive the addresses.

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

