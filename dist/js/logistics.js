/* GOTRAJET — Déménagement & logistique (loaded after smart.js, before app.js).

   1. Retours à vide (freight trips): a carrier declares a trip they make anyway — an empty return or a
      vehicle with space left. Anyone who needs to move goods asks to load them and pays far less than hiring
      a vehicle for the job (the carrier's trip is already paid for: whatever they earn on it is extra).
      Phone numbers are exchanged once the carrier accepts; payment is agreed between them.
   2. Annuaire (directory): trucks, "Honda" small trucks and vans with their carriers' contacts. Browsing is
      free; contacts are paid for — a monthly Pro pass for companies and merchants (every contact + the Pro
      rate, lower than calling the carrier directly), or one contact at a time.

   Works in both modes: browser-local demo (state.logistics) and with the backend (/api/logistics/*).
   The pages, actions and submits defined here are merged into app.js's own tables. */

/* ---------- Pages of the "Logistique" space ---------- */
const LOGISTICS_PAGES = ["logistics", "freight", "freight-detail", "freight-publish", "fleet", "vehicle", "vehicle-edit", "logistics-mine", "logistics-pro"];
const LOGISTICS_PUBLIC = ["logistics", "freight", "freight-detail", "fleet", "vehicle"];
const LOGISTICS_NAV = [
  ["logistics", "home", "dashboard"],
  ["freight", "route", "navFreight"],
  ["fleet", "truck", "navFleet"],
  ["freight-publish", "plus", "navFreightPublish"],
  ["logistics-mine", "box", "navLogiMine"],
  ["logistics-pro", "star", "navLogiPro"],
];
/* Which nav entry stays highlighted on a sub-page */
const LOGISTICS_ACTIVE = { "freight-detail": "freight", vehicle: "fleet", "vehicle-edit": "logistics-mine" };

/* ---------- Usual price estimate ----------
   Hiring a vehicle for the job, the customer pays the trip and the vehicle's way back, so about twice the road
   distance. MAD per km (approximate market rates) and a minimum per job. Shown as an estimate only. */
const LOGI_TYPES = {
  truck: { icon: "truck", km: 5, min: 800 },
  honda: { icon: "truck", km: 2.5, min: 300 },
  van: { icon: "car", km: 2.2, min: 250 },
};
function usualPrice(type, from, to, capacityKg = 0) {
  const km = roadKm(from, to);
  const ty = LOGI_TYPES[type];
  if (!km || !ty) return 0;
  const rate = ty.km * (type === "truck" && capacityKg > 10000 ? 1.8 : 1); // semi-trailers cost more
  return round5(Math.max(ty.min, km * 2 * rate));
}
const savingPct = (price, usual) => (usual > price ? Math.round((1 - price / usual) * 100) : 0);

/* ---------- Demo data (fictional carriers; dates relative to today) ---------- */
function logiDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
}
const SAMPLE_VEHICLES = [
  { id: "VD1", owner: "Hassan T.", type: "truck", model: "Isuzu NPR · 7,5 t", capacityKg: 5000, volumeM3: 30, baseCity: "Tanger", zones: [], helpers: true, day: 1200, km: 9, phone: "+212600000301", rating: 4.8, reviews: 52 },
  { id: "VD2", owner: "Abdelali M.", type: "honda", model: "Hyundai H100 plateau", capacityKg: 1500, volumeM3: 8, baseCity: "Casablanca", zones: ["Casablanca", "Rabat", "Marrakech"], helpers: true, day: 450, km: 4, phone: "+212600000302", rating: 4.9, reviews: 87 },
  { id: "VD3", owner: "Karim E.", type: "van", model: "Renault Master L2H2", capacityKg: 1200, volumeM3: 11, baseCity: "Marrakech", zones: ["Marrakech", "Agadir", "Casablanca"], helpers: false, day: 600, km: 4.5, phone: "+212600000303", rating: 4.7, reviews: 31 },
  { id: "VD4", owner: "Mustapha R.", type: "honda", model: "Kia K2500", capacityKg: 1200, volumeM3: 7, baseCity: "Fès", zones: ["Fès", "Meknès", "Oujda"], helpers: true, day: 400, km: 3.5, phone: "+212600000304", rating: 4.6, reviews: 24 },
  { id: "VD5", owner: "Transports Atlas", type: "truck", model: "Mercedes Actros · semi-remorque 25 t", capacityKg: 25000, volumeM3: 90, baseCity: "Agadir", zones: [], helpers: false, day: 3500, km: 14, phone: "+212600000305", rating: 4.8, reviews: 140 },
  { id: "VD6", owner: "Nadia L.", type: "van", model: "Peugeot Boxer", capacityKg: 1000, volumeM3: 10, baseCity: "Rabat", zones: ["Rabat", "Casablanca", "Tanger", "Meknès"], helpers: true, day: 500, km: 4, phone: "+212600000306", rating: 5, reviews: 18 },
];
const SAMPLE_FREIGHT = [
  { id: "FD1", vehicleId: "VD1", kind: "empty", from: "Tanger", to: "Casablanca", days: 2, time: "14:00", flexDays: 1, freeKg: 5000, freeM3: 30, price: 1400, notes: "Retour après une livraison au port de Tanger Med. Camion bâché, sangles fournies." },
  { id: "FD2", vehicleId: "VD3", kind: "empty", from: "Agadir", to: "Marrakech", days: 1, time: "08:00", flexDays: 0, freeKg: 1200, freeM3: 11, price: 450, notes: "" },
  { id: "FD3", vehicleId: "VD2", kind: "partial", from: "Casablanca", to: "Marrakech", days: 3, time: "07:30", flexDays: 0, freeKg: 700, freeM3: 4, price: 380, notes: "La moitié du plateau est libre." },
  { id: "FD4", vehicleId: "VD4", kind: "empty", from: "Oujda", to: "Fès", days: 4, time: "06:00", flexDays: 2, freeKg: 1200, freeM3: 7, price: 500, notes: "" },
  { id: "FD5", vehicleId: "VD5", kind: "empty", from: "Casablanca", to: "Agadir", days: 5, time: "20:00", flexDays: 1, freeKg: 20000, freeM3: 80, price: 2900, notes: "Semi-remorque vide au retour, idéal pour palettes." },
];
const LOGI_DEMO_PLAN = { proFee: 199, contactFee: 15, discount: 0.1, proDays: 30 };

/* ---------- Data layer ---------- */
const LG = { at: 0, loading: false, json: "", freight: [], vehicles: [], mine: null, pass: null, extra: {} };
const lgServer = () => !!window.GJ_SERVER;
const lgSignedIn = () => !lgServer() || !!state.session;
let lgSearch = { from: "", to: "", date: "", type: "" };
let lgFleet = { type: "", city: "" };
let lgTab = "vehicles";

function lgDemo() {
  state.logistics ??= { vehicles: [], freight: [], sent: [], incoming: [], unlocked: [], proUntil: null, company: "", activity: "" };
  return state.logistics;
}
const withPro = (v, discount) => ({
  ...v,
  rates: v.rates || { day: v.day, km: v.km },
  proRates: v.proRates || { day: round2l(v.day * (1 - discount)), km: round2l(v.km * (1 - discount)) },
});
const round2l = (n) => Math.round(Number(n) * 100) / 100;

function lgPass() {
  if (lgServer()) return LG.pass || { proActive: false, proUntil: null, company: "", proFee: 199, contactFee: 15, discount: 0.1, proDays: 30 };
  const d = lgDemo();
  const active = !!d.proUntil && d.proUntil > Date.now();
  return { ...LOGI_DEMO_PLAN, proActive: active, proUntil: active ? new Date(d.proUntil).toISOString() : null, company: d.company, activity: d.activity };
}
/* Directory: every listed vehicle (other carriers' and, in the demo, my own) */
function lgVehicles() {
  if (lgServer()) return LG.vehicles;
  const d = lgDemo(),
    pass = lgPass();
  const samples = SAMPLE_VEHICLES.map((v) => {
    const unlocked = d.unlocked.includes(v.id);
    return withPro({ ...v, ownerId: "demo-" + v.id, verified: true, zones: v.zones, mine: false, unlocked, proViewer: pass.proActive, contactName: unlocked ? v.owner : "", phone: unlocked ? v.phone : "", status: "active", description: "" }, pass.discount);
  });
  return [...d.vehicles.filter((v) => v.status === "active").map((v) => withPro(v, pass.discount)), ...samples];
}
function lgVehicle(vid) {
  return lgVehicles().find((v) => v.id === vid) || lgMine().vehicles.find((v) => v.id === vid) || LG.extra["v" + vid];
}
/* Load accepted on a freight trip (kg), in the demo */
function lgDemoBooked(fid) {
  const d = lgDemo();
  return [...d.sent, ...d.incoming].filter((r) => r.freightId === fid && r.status === "accepted").reduce((n, r) => n + Number(r.weight), 0);
}
function lgDemoFreight(f, mine) {
  const v = mine ? lgDemo().vehicles.find((x) => x.id === f.vehicleId) : SAMPLE_VEHICLES.find((x) => x.id === f.vehicleId);
  if (!v) return null;
  return {
    ...f,
    date: f.date || logiDate(f.days),
    name: mine ? state.profile.name : v.owner,
    verified: true,
    rating: mine ? 0 : v.rating,
    reviews: mine ? 0 : v.reviews,
    vehicleType: v.type,
    vehicleModel: v.model,
    capacityKg: v.capacityKg,
    helpers: v.helpers,
    status: f.status || "open",
    leftKg: Math.max(0, Number(f.freeKg) - lgDemoBooked(f.id)),
    mine,
    pending: mine ? lgDemo().incoming.filter((r) => r.freightId === f.id && r.status === "pending").length : 0,
  };
}
/* Open freight trips anyone can ask to load on */
function lgFreight() {
  if (lgServer()) return LG.freight;
  const d = lgDemo();
  return [...d.freight.map((f) => lgDemoFreight(f, true)), ...SAMPLE_FREIGHT.map((f) => lgDemoFreight(f, false))].filter(
    (f) => f && f.status === "open" && f.date >= today() && f.leftKg > 0,
  );
}
function lgFreightById(fid) {
  if (lgServer()) return LG.freight.find((f) => f.id === fid) || LG.mine?.freight.find((f) => f.id === fid) || LG.extra["f" + fid];
  const d = lgDemo();
  const mine = d.freight.find((f) => f.id === fid);
  if (mine) return lgDemoFreight(mine, true);
  const s = SAMPLE_FREIGHT.find((f) => f.id === fid);
  return s ? lgDemoFreight(s, false) : null;
}
function lgMine() {
  if (lgServer()) return LG.mine || { vehicles: [], freight: [], incoming: [], sent: [] };
  const d = lgDemo(),
    pass = lgPass();
  return {
    vehicles: d.vehicles.filter((v) => v.status !== "deleted").map((v) => withPro(v, pass.discount)),
    freight: d.freight.map((f) => lgDemoFreight(f, true)).filter(Boolean),
    incoming: d.incoming,
    sent: d.sent,
  };
}

/* Server calls (same rules as js/server.js: cookie session, JSON errors as {status, detail}) */
async function lapi(path, { method = "GET", body } = {}) {
  const opts = { method, credentials: "same-origin", headers: {} };
  if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(path, opts);
  } catch {
    throw { status: 0, detail: "network" };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw { status: res.status, detail: Array.isArray(data.detail) ? "invalid_value" : data.detail || "error" };
  return data;
}
function lgFail(e) {
  if (e?.detail === "traveler_not_verified") {
    toast(t("err_traveler_not_verified"));
    return go("verification");
  }
  if (e?.status === 401) {
    sessionStorage.setItem("gj-after-login", location.hash);
    return go("login");
  }
  const key = "err_" + (e?.detail || "error");
  toast(COPY[key] ? t(key) : t("err_error"));
}
async function lgRun(fn) {
  try {
    return await fn();
  } catch (e) {
    lgFail(e);
    return null;
  }
}
/* Loads the lists from the server (at most every 20 s unless forced). Returns true when something changed. */
async function lgLoad(force = false) {
  if (!lgServer() || LG.loading) return false;
  const sess = state.session?.userId || "";
  if (!force && sess === LG.sess && Date.now() - LG.at < 20000) return false;
  LG.loading = true;
  LG.sess = sess;
  try {
    const [f, v, mine] = await Promise.all([
      lapi("/api/logistics/freight"),
      lapi("/api/logistics/vehicles"),
      state.session ? lapi("/api/me/logistics").catch(() => null) : Promise.resolve(null),
    ]);
    LG.freight = f.freight;
    LG.vehicles = v.vehicles;
    LG.pass = mine?.pass || v.pass;
    LG.mine = mine;
    LG.at = Date.now();
    const json = JSON.stringify([f, v, mine]);
    const changed = json !== LG.json;
    LG.json = json;
    return changed;
  } catch {
    return false;
  } finally {
    LG.loading = false;
  }
}
function lgRerenderIfIdle() {
  const typing = document.activeElement?.matches?.("input, textarea, select");
  if ($("#modal").hidden && !typing && LOGISTICS_PAGES.includes(route.page)) render();
}
/* Called by every logistics page: refreshes server data in the background, or runs the demo simulation. */
function lgEnsure() {
  if (lgServer()) {
    lgLoad().then((changed) => changed && lgRerenderIfIdle());
    if (route.param && route.page === "freight-detail" && !lgFreightById(route.param) && !LG.extra["f" + route.param + "-tried"]) {
      LG.extra["f" + route.param + "-tried"] = true;
      const fid = route.param;
      lapi(`/api/logistics/freight/${encodeURIComponent(fid)}`).then((r) => {
        LG.extra["f" + fid] = r.freight;
        lgRerenderIfIdle();
      }).catch(() => {});
    }
    if (route.param && route.page === "vehicle" && !lgVehicle(route.param) && !LG.extra["v" + route.param + "-tried"]) {
      LG.extra["v" + route.param + "-tried"] = true;
      const vid = route.param;
      lapi(`/api/logistics/vehicles/${encodeURIComponent(vid)}`).then((r) => {
        LG.extra["v" + vid] = r.vehicle;
        lgRerenderIfIdle();
      }).catch(() => {});
    }
    return;
  }
  lgDemoSimulate();
}
/* Demo only: carriers answer the user's requests after ~15 s, and a customer asks to load on the user's trips. */
function lgDemoSimulate() {
  const d = lgDemo();
  let changed = false;
  d.sent.forEach((r) => {
    if (r.status === "pending" && Date.now() - r.at > 15000) {
      const f = lgFreightById(r.freightId);
      r.status = "accepted";
      r.carrierPhone = SAMPLE_VEHICLES.find((v) => v.id === f?.vehicleId)?.phone || "";
      notify("freightAccepted", `${r.from} → ${r.to} · ${r.carrierPhone}`, "logistics-mine");
      changed = true;
    }
  });
  d.freight.forEach((f) => {
    if (f.status === "open" && !f.simulated && Date.now() - f.at > 20000) {
      f.simulated = true;
      d.incoming.unshift({
        id: id("FQ"), freightId: f.id, from: f.from, to: f.to, date: f.date, time: f.time,
        goods: t("demoGoods"), weight: Math.min(300, Number(f.freeKg)), volume: 2, pickup: f.from + " · Centre", dropoff: f.to + " · Quartier industriel",
        offer: Math.round(Number(f.price) * 0.4), price: f.price, message: t("demoMessage"), status: "pending",
        clientName: "Sanae B.", clientPhone: "", demoPhone: "+212600000399", carrierName: state.profile.name, role: "carrier",
        createdAt: new Date().toISOString(),
      });
      notify("freightRequest", `Sanae B. · ${f.from} → ${f.to}`, "logistics-mine");
      changed = true;
    }
  });
  if (changed) persist();
}
/* After a change on the server: reload the lists and the account (balance, notifications), then show. */
async function lgAfter(target) {
  await lgLoad(true);
  if (window.GJ?.refresh) await window.GJ.refresh();
  closeModal();
  if (target) go(target);
  else render();
}
function lgNeedsAccount() {
  if (lgSignedIn()) return false;
  sessionStorage.setItem("gj-after-login", location.hash);
  toast(t("logiNeedsAccount"));
  go("login");
  return true;
}

/* ---------- Small views ---------- */
const kg = (n) => ltr(`${new Intl.NumberFormat(locale()).format(Number(n) || 0)} kg`);
const m3 = (n) => (n ? ltr(`${new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(n)} m³`) : "");
function typeIcon(type) {
  return `<span class="lg-type-icon type-${esc(type)}">${icon(LOGI_TYPES[type]?.icon || "truck")}</span>`;
}
function kindBadge(kind) {
  return `<span class="badge lg-kind ${kind === "partial" ? "kind-partial" : "kind-empty"}">${t(kind === "partial" ? "kindPartial" : "kindEmpty")}</span>`;
}
function lgStatus(s) {
  const cls = { open: "upcoming", full: "pending", pending: "awaiting", active: "completed", paused: "pending", blocked: "declined" }[s] || s;
  return `<span class="badge status-${esc(cls)}">${t("lgStatus_" + s)}</span>`;
}
function verifiedChip(x) {
  return x.verified ? `<span class="chip chip-trust">${icon("shield")}${t("idVerified")}</span>` : "";
}
function rateText(r) {
  const parts = [];
  if (Number(r.day) > 0) parts.push(`${money(r.day)} ${t("perDayShort")}`);
  if (Number(r.km) > 0) parts.push(`${money(r.km)} ${t("perKmShort")}`);
  return parts.length ? ltr(parts.join(" · ")) : "—";
}
function zonesText(v) {
  return v.zones?.length ? v.zones.map(esc).join(", ") : t("allMorocco");
}
function priceBlock(f) {
  const usual = usualPrice(f.vehicleType, f.from, f.to, f.capacityKg);
  const pct = savingPct(Number(f.price), usual);
  return `<div class="lg-price">${pct ? `<small class="lg-usual">${t("usualHire")} <s>${money(usual)}</s></small>` : ""}<strong>${money(f.price)}</strong>${pct ? `<span class="lg-save">−${ltr(pct + " %")}</span>` : ""}<small class="muted">${t("forFreeSpace")}</small></div>`;
}
function freightCard(f) {
  const along = lgSearch.from && lgSearch.to ? matchChip(f, lgSearch.from, lgSearch.to) : "";
  return `<article class="lg-card ${along ? "is-along" : ""}">${typeIcon(f.vehicleType)}<div class="lg-card-body"><div class="lg-card-top"><h3>${esc(f.from)} → ${esc(f.to)}</h3>${kindBadge(f.kind)}</div><p class="muted">${dateText(f.date)} · ${esc(f.time)}${f.flexDays ? ` · ${fill("flexDaysText", { n: f.flexDays })}` : ""} · ${routeFacts(f.from, f.to)}</p><div class="chip-row">${along}<span class="chip">${icon(LOGI_TYPES[f.vehicleType]?.icon || "truck")}${t("vt_" + f.vehicleType)}${f.vehicleModel ? " · " + esc(f.vehicleModel) : ""}</span><span class="chip">${icon("box")}${kg(f.leftKg ?? f.freeKg)}${f.freeM3 ? " · " + m3(f.freeM3) : ""}</span>${f.helpers ? `<span class="chip">${icon("user")}${t("helpersShort")}</span>` : ""}</div><div class="lg-carrier">${avatar(f.name)}<span>${esc(f.name)}</span>${f.reviews ? stars(f.rating) : ""}${verifiedChip(f)}</div></div><div class="lg-card-side">${priceBlock(f)}${btn(t("viewOffer") + icon("arrow"), "freight-detail/" + f.id)}</div></article>`;
}
function contactBlock(v) {
  if (v.unlocked && v.phone) {
    const digits = String(v.phone).replace(/\D/g, "");
    return `<div class="lg-contact"><span class="lg-contact-name">${icon("user")}${esc(v.contactName || v.owner)}</span><a class="btn" href="tel:${esc(v.phone)}">${icon("phone")}<span dir="ltr">${esc(v.phone)}</span></a><a class="btn outline" href="https://wa.me/${esc(digits)}" target="_blank" rel="noopener">${icon("chat")}WhatsApp</a></div>`;
  }
  const pass = lgPass();
  return `<button class="btn" data-action="lg-unlock" data-value="${esc(v.id)}">${icon("eye")}${pass.proActive ? t("showContact") : fill("showContactFee", { fee: ltr(money(pass.contactFee)) })}</button>`;
}
function vehicleCard(v) {
  const pass = lgPass();
  return `<article class="lg-vehicle"><header>${typeIcon(v.type)}<div><h3>${t("vt_" + v.type)}${v.model ? " · " + esc(v.model) : ""}</h3><small>${icon("pin")}${esc(v.baseCity)} · ${zonesText(v)}</small></div></header><div class="lg-specs"><span><b>${kg(v.capacityKg)}</b><small>${t("capacityShort")}</small></span><span><b>${v.volumeM3 ? m3(v.volumeM3) : "—"}</b><small>${t("volume")}</small></span><span><b>${t(v.helpers ? "yes" : "no")}</b><small>${t("helpersShort")}</small></span></div><div class="lg-rates"><div><small>${t("directRate")}</small><span class="${pass.proActive ? "struck" : ""}">${rateText(v.rates)}</span></div><div class="pro"><small>${icon("star")}${fill("proRateLabel", { pct: ltr(Math.round(pass.discount * 100) + " %") })}</small><b>${rateText(v.proRates)}</b></div></div><div class="lg-carrier">${avatar(v.owner)}<span>${esc(v.owner)}</span>${v.reviews ? stars(v.rating) : ""}${verifiedChip(v)}</div><footer>${v.mine ? `<span class="badge">${t("yourVehicle")}</span>` : contactBlock(v)}${btn(t("allDetails"), "vehicle/" + v.id, "light")}</footer></article>`;
}
function proBanner() {
  const pass = lgPass();
  if (pass.proActive)
    return `<div class="lg-pro-banner active">${icon("star")}<div><b>${t("proActiveTitle")}${pass.company ? " · " + esc(pass.company) : ""}</b><small>${fill("proUntilText", { date: dateText(String(pass.proUntil).slice(0, 10)) })}</small></div>${btn(t("manage"), "logistics-pro", "outline")}</div>`;
  return `<div class="lg-pro-banner">${icon("star")}<div><b>${t("proPitchTitle")}</b><small>${fill("proPitchSub", { fee: ltr(money(pass.proFee)), pct: ltr(Math.round(pass.discount * 100) + " %"), contact: ltr(money(pass.contactFee)) })}</small></div>${btn(t("becomePro") + icon("arrow"), "logistics-pro", "")}</div>`;
}
function lgHero() {
  return `<section class="space-hero logistics"><div><span class="eyebrow">GOTRAJET · ${t("asLogistics")}</span><h1>${t("logisticsSpace")}</h1><p>${t("logisticsSpaceSub")}</p></div><div class="space-hero-actions">${btn(icon("route") + t("findFreight"), "freight", "")}${btn(icon("truck") + t("navFleet"), "fleet", "ghost")}</div></section>`;
}
function cityOptions(value, anyKey) {
  return `${anyKey ? `<option value="">${t(anyKey)}</option>` : ""}${CITIES.map((c) => `<option value="${esc(c)}" ${c === value ? "selected" : ""}>${esc(c)}</option>`).join("")}`;
}
function typeOptions(value, anyKey) {
  return `${anyKey ? `<option value="">${t(anyKey)}</option>` : ""}${Object.keys(LOGI_TYPES).map((k) => `<option value="${k}" ${k === value ? "selected" : ""}>${t("vt_" + k)}</option>`).join("")}`;
}
function lgNote() {
  return `<p class="map-note">${icon("shield")} ${t(lgServer() ? "logiPayNote" : "logiDemoNote")}</p>`;
}

/* ---------- Pages ---------- */
function logisticsHub() {
  lgEnsure();
  const freight = lgFreight().slice().sort((a, b) => a.date.localeCompare(b.date));
  const mine = lgMine();
  const pending = mine.incoming.filter((r) => r.status === "pending").length;
  const pass = lgPass();
  const ex = SAMPLE_FREIGHT[0];
  const exUsual = usualPrice("truck", ex.from, ex.to, 5000);
  return (
    lgHero() +
    `<div class="kpi-grid">${kpi("route", freight.length, t("kpiOpenFreight"), "blue")}${kpi("truck", lgVehicles().length, t("kpiVehicles"), "orange")}${kpi("bell", pending, t("kpiFreightRequests"), pending ? "alert" : "")}${kpi("star", pass.proActive ? t("lgStatus_active") : "—", t("kpiPro"), pass.proActive ? "green" : "")}</div>` +
    `<div class="lg-explain">${panel(`<span class="lg-explain-icon">${icon("route")}</span><h2>${t("emptyReturnsTitle")}</h2><p>${t("emptyReturnsSub")}</p><div class="lg-example">${icon("truck")}<span>${fill("emptyReturnExample", { route: `${esc(ex.from)} → ${esc(ex.to)}`, usual: ltr(money(exUsual)), price: ltr(money(ex.price)) })}</span></div><div class="detail-actions">${btn(t("findFreight") + icon("arrow"), "freight", "")}${btn(t("navFreightPublish"), "freight-publish", "outline")}</div>`)}${panel(`<span class="lg-explain-icon orange">${icon("truck")}</span><h2>${t("fleetTitle")}</h2><p>${fill("fleetSub", { pct: ltr(Math.round(pass.discount * 100) + " %") })}</p><ul class="lg-checks"><li>${icon("check")}${t("fleetPoint1")}</li><li>${icon("check")}${fill("fleetPoint2", { fee: ltr(money(pass.proFee)) })}</li><li>${icon("check")}${fill("fleetPoint3", { fee: ltr(money(pass.contactFee)) })}</li></ul><div class="detail-actions">${btn(t("navFleet") + icon("arrow"), "fleet", "")}${btn(t("becomePro"), "logistics-pro", "outline")}</div>`)}</div>` +
    `<div class="space-columns"><div>${panel(`<div class="section-heading"><h2>${t("nextFreight")}</h2><a class="text-link" href="#freight">${t("seeAll")} →</a></div>${freight.length ? freight.slice(0, 3).map(freightCard).join("") : `<p class="muted">${t("noFreight")}</p>`}`)}</div><div>${panel(`<div class="section-heading"><h2>${t("forCarriers")}</h2><a class="text-link" href="#logistics-mine">${t("seeAll")} →</a></div><p>${t("forCarriersSub")}</p><div class="payment-row"><span>${t("myVehicles")}</span><strong>${mine.vehicles.length}</strong></div><div class="payment-row"><span>${t("myFreightTrips")}</span><strong>${mine.freight.filter((f) => ["open", "full"].includes(f.status)).length}</strong></div><div class="payment-row"><span>${t("kpiFreightRequests")}</span><strong>${pending}</strong></div><div class="detail-actions">${btn(icon("plus") + t("addVehicle"), "vehicle-edit", "outline")}${btn(icon("plus") + t("navFreightPublish"), "freight-publish", "")}</div>`)}</div></div>` +
    lgNote()
  );
}

function freightPage() {
  lgEnsure();
  const s = lgSearch;
  let list = lgFreight().filter((f) => !f.mine);
  if (s.from && s.to) list = list.filter((f) => tripServes(f.from, f.to, s.from, s.to));
  else {
    if (s.from) list = list.filter((f) => f.from === s.from);
    if (s.to) list = list.filter((f) => f.to === s.to);
  }
  if (s.type) list = list.filter((f) => f.vehicleType === s.type);
  if (s.date) list = list.filter((f) => f.date <= s.date && (new Date(s.date) - new Date(f.date)) / 86400000 <= Number(f.flexDays || 0));
  list.sort((a, b) => a.date.localeCompare(b.date) || String(a.time).localeCompare(String(b.time)));
  return (
    head("navFreight", t("freightSub"), btn(icon("plus") + t("navFreightPublish"), "freight-publish", "outline")) +
    `<form id="freight-search-form" class="panel lg-search"><label class="form-label">${t("from")}<select name="from">${cityOptions(s.from, "anyCity")}</select></label><label class="form-label">${t("to")}<select name="to">${cityOptions(s.to, "anyCity")}</select></label><label class="form-label">${t("date")}<input type="date" name="date" value="${esc(s.date)}" min="${today()}"></label><label class="form-label">${t("vehicleType")}<select name="type">${typeOptions(s.type, "anyVehicle")}</select></label><button class="btn">${icon("search")}${t("search")}</button></form>` +
    `<div class="results-bar"><span>${list.length} · ${s.from || s.to ? `${esc(s.from || t("anyCity"))} → ${esc(s.to || t("anyCity"))}${s.from && s.to ? ` <small class="muted">· ${routeFacts(s.from, s.to)}</small>` : ""}` : t("allRoutes")}</span>${s.from || s.to || s.date || s.type ? `<button class="btn outline" data-action="lg-clear-search">${t("clearFilters")}</button>` : ""}</div>` +
    (list.length
      ? `<div class="lg-list">${list.map(freightCard).join("")}</div>`
      : `<div class="empty-alert panel"><span class="empty-alert-icon">${icon("truck")}</span><h3>${t("noFreight")}</h3><p class="muted">${t("noFreightSub")}</p><div class="detail-actions">${btn(t("navFleet") + icon("arrow"), "fleet", "")}</div></div>`) +
    `<div class="lg-how">${[
      ["route", "howFreight1", "howFreight1Sub"],
      ["chat", "howFreight2", "howFreight2Sub"],
      ["phone", "howFreight3", "howFreight3Sub"],
    ].map(([i, k, sub], n) => `<div><span class="lg-step">${n + 1}</span>${icon(i)}<b>${t(k)}</b><small>${t(sub)}</small></div>`).join("")}</div>` +
    lgNote()
  );
}

function requestLine(r, asCarrier) {
  const phone = asCarrier ? r.clientPhone || r.demoPhone : r.carrierPhone;
  const showPhone = r.status === "accepted" && phone;
  const who = asCarrier ? r.clientName : r.carrierName;
  const actions = asCarrier
    ? r.status === "pending"
      ? `<button class="btn" data-action="lg-req" data-op="accept" data-value="${esc(r.id)}">${t("accept")}</button><button class="btn outline danger" data-action="lg-req" data-op="decline" data-value="${esc(r.id)}">${t("decline")}</button>`
      : ""
    : ["pending", "accepted"].includes(r.status)
      ? `<button class="btn outline danger" data-action="lg-req" data-op="cancel" data-value="${esc(r.id)}">${t("cancel")}</button>`
      : "";
  return `<article class="lg-request"><header><div><h3>${esc(r.from)} → ${esc(r.to)} <small class="muted">· ${dateText(r.date)}</small></h3><small>${avatar(who, "small")}${esc(who)}${r.vehicleModel ? " · " + esc(r.vehicleModel) : ""}</small></div>${badge(r.status === "pending" ? "awaiting" : r.status)}</header>${infoList([
    ["goods", esc(r.goods)],
    ["weight", kg(r.weight) + (r.volume ? " · " + m3(r.volume) : "")],
    ["pickup", esc(r.pickup)],
    ["dropoff", esc(r.dropoff)],
    ["offeredPrice", `<b>${money(r.offer)}</b>${Number(r.offer) !== Number(r.price) ? ` <small class="muted">(${t("askedPrice")} ${money(r.price)})</small>` : ""}`],
    ["message", esc(r.message)],
  ])}${showPhone ? `<div class="notice lg-phone-ok">${icon("phone")}<span>${t(asCarrier ? "callCustomer" : "callCarrier")} <a href="tel:${esc(phone)}" dir="ltr"><b>${esc(phone)}</b></a> · <a href="https://wa.me/${esc(String(phone).replace(/\D/g, ""))}" target="_blank" rel="noopener">WhatsApp</a></span></div>` : r.status === "pending" ? `<p class="muted">${t(asCarrier ? "acceptToSeePhone" : "phoneAfterAccept")}</p>` : ""}${actions ? `<footer class="detail-actions">${actions}</footer>` : ""}</article>`;
}

function freightDetail() {
  lgEnsure();
  const f = lgFreightById(route.param);
  if (!f) return head("freight-detail") + empty(btn(t("navFreight"), "freight"));
  const usual = usualPrice(f.vehicleType, f.from, f.to, f.capacityKg);
  const mine = lgMine();
  const myReq = mine.sent.find((r) => r.freightId === f.id && ["pending", "accepted"].includes(r.status));
  const incoming = mine.incoming.filter((r) => r.freightId === f.id);
  const isMine = f.mine;
  const ops = isMine && !["completed", "cancelled"].includes(f.status)
    ? `<div class="detail-actions">${f.status === "open" ? `<button class="btn outline" data-action="lg-freight" data-op="full" data-value="${esc(f.id)}">${t("markFull")}</button>` : `<button class="btn outline" data-action="lg-freight" data-op="reopen" data-value="${esc(f.id)}">${t("reopen")}</button>`}<button class="btn" data-action="lg-freight" data-op="complete" data-value="${esc(f.id)}">${t("finishTrip")}</button><button class="btn outline danger" data-action="lg-freight" data-op="cancel" data-value="${esc(f.id)}">${t("cancelTrip")}</button></div>`
    : "";
  let side;
  if (isMine) side = panel(`<h2>${icon("bell")}${t("requestsOnTrip")}</h2>${incoming.length ? incoming.map((r) => requestLine(r, true)).join("") : `<p class="muted">${t("noRequests")}</p>`}`);
  else if (myReq) side = panel(`<h2>${icon("check")}${t("yourRequest")}</h2>${requestLine(myReq, false)}`);
  else if (f.status !== "open" || !(f.leftKg > 0)) side = panel(`<p class="muted">${t("freightClosed")}</p>${btn(t("navFreight"), "freight", "outline")}`);
  else
    side = `<form class="panel" id="freight-request-form" data-id="${esc(f.id)}"><h2>${icon("box")}${t("askToLoad")}</h2><p class="muted">${t("askToLoadSub")}</p><div class="form-grid">${field(t("goods"), "goods", "", "text", `required minlength="2" maxlength="200" placeholder="${esc(t("goodsPlaceholder"))}" data-risk="freight-risk"`)}${field(t("weight") + " (kg)", "weight", "", "number", `required min="1" max="${esc(f.leftKg)}" step="1"`)}${field(t("volume") + " (m³)", "volume", "", "number", 'min="0" max="120" step="0.5"')}${field(t("offeredPrice") + " (MAD)", "offer", f.price, "number", 'required min="1" max="100000"')}${field(t("pickup"), "pickup", f.from + " · ", "text", 'maxlength="200"')}${field(t("dropoff"), "dropoff", f.to + " · ", "text", 'maxlength="200"')}<label class="form-label full">${t("message")}<textarea name="message" maxlength="1000" rows="3" placeholder="${esc(t("messagePlaceholder"))}"></textarea></label></div><div id="freight-risk" aria-live="polite"></div><button class="btn wide">${t("sendRequest")}${icon("arrow")}</button><p class="map-note">${t("phoneAfterAccept")}</p></form>`;
  return (
    head("freight-detail", `${esc(f.from)} → ${esc(f.to)} · ${dateText(f.date)}`, isMine ? lgStatus(f.status) : kindBadge(f.kind)) +
    `<div class="space-columns"><div>${panel(`<div class="lg-detail-top">${typeIcon(f.vehicleType)}<div><h2>${esc(f.from)} → ${esc(f.to)}</h2><p class="muted">${routeFacts(f.from, f.to)}</p></div>${priceBlock(f)}</div>${infoList([
      ["date", `${dateText(f.date)} · ${esc(f.time)}${f.flexDays ? ` · ${fill("flexDaysText", { n: f.flexDays })}` : ""}`],
      ["tripKind", t(f.kind === "partial" ? "kindPartialLong" : "kindEmptyLong")],
      ["vehicle", `${t("vt_" + f.vehicleType)}${f.vehicleModel ? " · " + esc(f.vehicleModel) : ""}`],
      ["freeSpace", `${kg(f.leftKg ?? f.freeKg)}${f.freeM3 ? " · " + m3(f.freeM3) : ""}`],
      ["helpersShort", t(f.helpers ? "helpersYes" : "no")],
      ["usualHire", usual ? `${money(usual)} <small class="muted">${t("usualHireNote")}</small>` : "—"],
      ["notes", esc(f.notes)],
    ])}<div class="lg-carrier">${avatar(f.name)}<span>${esc(f.name)}</span>${f.reviews ? stars(f.rating) : ""}${verifiedChip(f)}</div>${ops}`)}<div class="publish-map">${googleMap({ from: f.from, to: f.to })}</div></div><div>${side}${lgNote()}</div></div>`
  );
}

function freightPublish() {
  lgEnsure();
  const vehicles = lgMine().vehicles.filter((v) => v.status === "active");
  if (!vehicles.length)
    return head("navFreightPublish", t("freightPublishSub")) + panel(`<div class="empty">${icon("truck")}<p>${t("addVehicleFirst")}</p>${btn(icon("plus") + t("addVehicle"), "vehicle-edit", "")}</div>`) + lgNote();
  const v = vehicles[0];
  return (
    head("navFreightPublish", t("freightPublishSub")) +
    `<form class="panel" id="freight-publish-form"><div class="notice">${icon("leaf")}${t("freightPublishPitch")}</div><div class="form-grid"><label class="form-label full">${t("vehicle")}<select name="vehicleId" data-lg-calc>${vehicles.map((x) => `<option value="${esc(x.id)}" data-type="${esc(x.type)}" data-cap="${esc(x.capacityKg)}" data-m3="${esc(x.volumeM3 || "")}">${t("vt_" + x.type)} · ${esc(x.model || x.baseCity)} · ${kg(x.capacityKg)}</option>`).join("")}</select></label><fieldset class="lg-kind-pick full"><legend>${t("tripKind")}</legend><label class="payment-option"><input type="radio" name="kind" value="empty" checked>${icon("route")}<span><b>${t("kindEmpty")}</b><small class="block">${t("kindEmptyLong")}</small></span></label><label class="payment-option"><input type="radio" name="kind" value="partial">${icon("box")}<span><b>${t("kindPartial")}</b><small class="block">${t("kindPartialLong")}</small></span></label></fieldset><label class="form-label">${t("from")}<select name="from" data-lg-calc>${cityOptions("Tanger")}</select></label><label class="form-label">${t("to")}<select name="to" data-lg-calc>${cityOptions("Casablanca")}</select></label>${field(t("departureDate"), "date", logiDate(1), "date", `min="${today()}" required`)}${field(t("time"), "time", "08:00", "time", "required")}<label class="form-label">${t("flexDays")}<select name="flexDays">${[0, 1, 2, 3, 5, 7].map((n) => `<option value="${n}">${n ? fill("flexDaysText", { n }) : t("exactDate")}</option>`).join("")}</select></label>${field(t("freeSpace") + " (kg)", "freeKg", v.capacityKg, "number", `required min="1" max="${esc(v.capacityKg)}"`)}${field(t("volume") + " (m³)", "freeM3", v.volumeM3 || "", "number", 'min="0" max="120" step="0.5"')}${field(t("askedPrice") + " (MAD)", "price", "", "number", 'required min="1" max="100000" data-lg-calc')}<label class="form-label full">${t("notes")}<textarea name="notes" maxlength="1000" rows="3" placeholder="${esc(t("freightNotesPlaceholder"))}"></textarea></label></div><div class="price-hint" id="lg-price-hint" aria-live="polite">${freightPriceHint(v.type, "Tanger", "Casablanca", v.capacityKg)}</div>${lgNote()}<button class="btn wide">${t("publishFreight")}${icon("arrow")}</button></form>`
  );
}
function freightPriceHint(type, from, to, cap, price = 0) {
  const usual = usualPrice(type, from, to, cap);
  if (!usual || from === to) return "";
  const low = round5(usual * 0.35),
    high = round5(usual * 0.6),
    pick = round5(usual * 0.45);
  const pct = price ? savingPct(price, usual) : 0;
  return `${icon("wallet")}<span>${fill("freightHint", { usual: ltr(money(usual)), low: ltr(money(low)), high: ltr(money(high)) })}${pct ? ` <b>${fill("freightHintSave", { pct: ltr(pct + " %") })}</b>` : ""} <small>${routeFacts(from, to)}</small></span><button type="button" class="btn outline" data-action="lg-use-price" data-value="${pick}">${t("useSuggested")} · ${ltr(money(pick))}</button>`;
}
function updateFreightHint() {
  const form = $("#freight-publish-form");
  if (!form) return;
  const opt = form.elements.vehicleId.selectedOptions[0];
  const cap = Number(opt?.dataset.cap || 0);
  form.elements.freeKg.max = cap;
  $("#lg-price-hint").innerHTML = freightPriceHint(opt?.dataset.type, form.elements.from.value, form.elements.to.value, cap, Number(form.elements.price.value) || 0);
}

function fleetPage() {
  lgEnsure();
  const f = lgFleet;
  let list = lgVehicles();
  if (f.type) list = list.filter((v) => v.type === f.type);
  if (f.city) list = list.filter((v) => v.baseCity === f.city || !v.zones?.length || v.zones.includes(f.city));
  const counts = Object.fromEntries(Object.keys(LOGI_TYPES).map((k) => [k, lgVehicles().filter((v) => v.type === k).length]));
  return (
    head("navFleet", t("fleetPageSub"), btn(icon("plus") + t("addVehicle"), "vehicle-edit", "outline")) +
    proBanner() +
    `<div class="lg-filters"><div class="tabs segment-tabs">${["", ...Object.keys(LOGI_TYPES)].map((k) => `<button class="tab ${f.type === k ? "active" : ""}" data-action="lg-fleet-type" data-value="${k}">${k ? `${t("vt_" + k)} <small>${counts[k]}</small>` : t("allVehicles")}</button>`).join("")}</div><label class="form-label lg-city">${t("cityServed")}<select id="lg-fleet-city">${cityOptions(f.city, "anyCity")}</select></label></div>` +
    (list.length ? `<div class="lg-grid">${list.map(vehicleCard).join("")}</div>` : empty(btn(t("clearFilters"), "fleet", "outline"))) +
    `<p class="map-note">${icon("shield")} ${t("fleetNote")}</p>`
  );
}

function vehiclePage() {
  lgEnsure();
  const v = lgVehicle(route.param);
  if (!v) return head("vehicle") + empty(btn(t("navFleet"), "fleet"));
  const trips = lgFreight().filter((f) => f.vehicleId === v.id);
  const pass = lgPass();
  return (
    head("vehicle", `${t("vt_" + v.type)}${v.model ? " · " + esc(v.model) : ""}`, v.mine ? lgStatus(v.status) : "") +
    `<div class="space-columns"><div>${panel(`<div class="lg-detail-top">${typeIcon(v.type)}<div><h2>${t("vt_" + v.type)}${v.model ? " · " + esc(v.model) : ""}</h2><p class="muted">${icon("pin")}${esc(v.baseCity)}</p></div></div>${infoList([
      ["capacityShort", kg(v.capacityKg)],
      ["volume", m3(v.volumeM3) || "—"],
      ["zonesServed", zonesText(v)],
      ["helpersShort", t(v.helpers ? "helpersYes" : "no")],
      ["description", esc(v.description)],
    ])}<div class="lg-rates big"><div><small>${t("directRate")}</small><span class="${pass.proActive ? "struck" : ""}">${rateText(v.rates)}</span></div><div class="pro"><small>${icon("star")}${fill("proRateLabel", { pct: ltr(Math.round(pass.discount * 100) + " %") })}</small><b>${rateText(v.proRates)}</b></div></div><div class="lg-carrier">${avatar(v.owner)}<span>${esc(v.owner)}</span>${v.reviews ? stars(v.rating) : ""}${verifiedChip(v)}</div>`)}${trips.length ? panel(`<h2>${icon("route")}${t("vehicleFreight")}</h2>${trips.map(freightCard).join("")}`) : ""}</div><div>${panel(
      v.mine
        ? `<h2>${t("yourVehicle")}</h2><p>${fill("contactViews", { n: v.views || 0 })}</p><div class="detail-actions">${btn(t("edit"), "vehicle-edit/" + v.id, "outline")}${btn(icon("plus") + t("navFreightPublish"), "freight-publish", "")}</div>`
        : `<h2>${icon("phone")}${t("contactCarrier")}</h2><p class="muted">${pass.proActive ? t("contactProSub") : fill("contactPaySub", { fee: ltr(money(pass.contactFee)), pro: ltr(money(pass.proFee)) })}</p>${contactBlock(v)}${v.unlocked ? `<p class="map-note">${t("mentionGotrajet")}</p>` : ""}`,
    )}${v.mine ? "" : proBanner()}</div></div>`
  );
}

function vehicleEdit() {
  lgEnsure();
  const v = route.param ? lgMine().vehicles.find((x) => x.id === route.param) : null;
  const val = v || { type: "honda", model: "", capacityKg: 1500, volumeM3: "", baseCity: "Casablanca", zones: [], helpers: false, contactName: state.profile.name, phone: state.profile.phone, rates: { day: "", km: "" } };
  const pass = lgPass();
  return (
    head(v ? "editVehicle" : "addVehicle", t("vehicleFormSub")) +
    `<form class="panel" id="vehicle-form" data-id="${esc(v?.id || "")}"><div class="form-grid"><label class="form-label">${t("vehicleType")}<select name="type">${typeOptions(val.type)}</select></label>${field(t("vehicleModel"), "model", val.model, "text", `maxlength="80" placeholder="${esc(t("vehicleModelPlaceholder"))}"`)}${field(t("capacityShort") + " (kg)", "capacityKg", val.capacityKg, "number", 'required min="50" max="40000"')}${field(t("volume") + " (m³)", "volumeM3", val.volumeM3 || "", "number", 'min="0" max="120" step="0.5"')}<label class="form-label">${t("baseCity")}<select name="baseCity">${cityOptions(val.baseCity)}</select></label>${field(t("contactName"), "contactName", val.contactName || "", "text", 'maxlength="80"')}${field(t("phone"), "phone", val.phone || "", "tel", 'required maxlength="30" dir="ltr"')}${field(t("dayRate") + " (MAD)", "dayRate", val.rates?.day || "", "number", 'min="0" max="50000"')}${field(t("kmRate") + " (MAD/km)", "kmRate", val.rates?.km || "", "number", 'min="0" max="200" step="0.1"')}<fieldset class="lg-zones full"><legend>${t("zonesServed")} <small class="muted">${t("zonesHint")}</small></legend>${CITIES.map((c) => `<label class="check-label"><input type="checkbox" name="zones" value="${esc(c)}" ${val.zones?.includes(c) ? "checked" : ""}>${esc(c)}</label>`).join("")}</fieldset><label class="check-label full"><input type="checkbox" name="helpers" ${val.helpers ? "checked" : ""}>${t("helpersOffer")}</label><label class="form-label full">${t("description")}<textarea name="description" maxlength="1000" rows="3" placeholder="${esc(t("vehicleDescPlaceholder"))}">${esc(val.description || "")}</textarea></label></div><div class="notice lg-pro-accept">${icon("star")}<label class="check-label"><input type="checkbox" name="acceptProRate" required ${v ? "checked" : ""}>${fill("acceptProRate", { pct: ltr(Math.round(pass.discount * 100) + " %") })}</label></div><p class="map-note">${t("vehicleFormNote")}</p><button class="btn wide">${t(v ? "save" : "addVehicle")}${icon("arrow")}</button></form>`
  );
}

function logisticsMine() {
  lgEnsure();
  const mine = lgMine();
  const pendingIn = mine.incoming.filter((r) => r.status === "pending").length;
  const tabs_ = [
    ["vehicles", mine.vehicles.length],
    ["freightTrips", mine.freight.filter((f) => ["open", "full"].includes(f.status)).length],
    ["receivedRequests", pendingIn],
    ["sentRequests", mine.sent.filter((r) => r.status === "pending").length],
  ];
  let body = "";
  if (lgTab === "vehicles")
    body = mine.vehicles.length
      ? `<div class="lg-grid">${mine.vehicles.map((v) => `<article class="lg-vehicle mine"><header>${typeIcon(v.type)}<div><h3>${t("vt_" + v.type)}${v.model ? " · " + esc(v.model) : ""}</h3><small>${icon("pin")}${esc(v.baseCity)} · ${kg(v.capacityKg)}</small></div>${lgStatus(v.status)}</header><div class="lg-rates"><div><small>${t("directRate")}</small><span>${rateText(v.rates)}</span></div><div class="pro"><small>${t("proRateShort")}</small><b>${rateText(v.proRates)}</b></div></div><p class="muted">${icon("eye")} ${fill("contactViews", { n: v.views || 0 })}</p><footer>${btn(t("edit"), "vehicle-edit/" + v.id, "light")}${v.status === "active" ? `<button class="btn outline" data-action="lg-vehicle" data-op="pause" data-value="${esc(v.id)}">${t("pauseListing")}</button>` : v.status === "paused" ? `<button class="btn outline" data-action="lg-vehicle" data-op="activate" data-value="${esc(v.id)}">${t("activateListing")}</button>` : ""}<button class="btn outline danger" data-action="lg-vehicle" data-op="delete" data-value="${esc(v.id)}">${t("delete")}</button></footer></article>`).join("")}</div>`
      : panel(`<div class="empty">${icon("truck")}<p>${t("noVehicles")}</p>${btn(icon("plus") + t("addVehicle"), "vehicle-edit", "")}</div>`);
  if (lgTab === "freightTrips")
    body = mine.freight.length
      ? `<div class="lg-list">${mine.freight.map((f) => `<article class="lg-card">${typeIcon(f.vehicleType)}<div class="lg-card-body"><div class="lg-card-top"><h3>${esc(f.from)} → ${esc(f.to)}</h3>${kindBadge(f.kind)}${lgStatus(f.status)}</div><p class="muted">${dateText(f.date)} · ${esc(f.time)} · ${kg(f.leftKg)} / ${kg(f.freeKg)}</p><div class="chip-row"><span class="chip">${icon("bell")}${f.pending || 0} · ${t("toHandle")}</span></div></div><div class="lg-card-side"><strong>${money(f.price)}</strong>${btn(t("allDetails") + icon("arrow"), "freight-detail/" + f.id, "light")}</div></article>`).join("")}</div>`
      : panel(`<div class="empty">${icon("route")}<p>${t("noFreightMine")}</p>${btn(icon("plus") + t("navFreightPublish"), "freight-publish", "")}</div>`);
  if (lgTab === "receivedRequests") body = mine.incoming.length ? mine.incoming.map((r) => requestLine(r, true)).join("") : panel(`<p class="muted">${t("noRequests")}</p>`);
  if (lgTab === "sentRequests") body = mine.sent.length ? mine.sent.map((r) => requestLine(r, false)).join("") : panel(`<div class="empty">${icon("box")}<p>${t("noSentRequests")}</p>${btn(t("findFreight"), "freight", "")}</div>`);
  return (
    head("navLogiMine", t("logiMineSub"), btn(icon("plus") + t("addVehicle"), "vehicle-edit", "outline")) +
    `<div class="tabs segment-tabs">${tabs_.map(([k, n]) => `<button class="tab ${lgTab === k ? "active" : ""}" data-action="lg-tab" data-value="${k}">${t(k)}${n ? ` <span class="count">${n}</span>` : ""}</button>`).join("")}</div>` +
    body +
    lgNote()
  );
}

function logisticsPro() {
  lgEnsure();
  const pass = lgPass();
  const pct = ltr(Math.round(pass.discount * 100) + " %");
  const enough = Number(state.balance) >= Number(pass.proFee);
  return (
    head("navLogiPro", t("proPageSub")) +
    `<section class="lg-pro-hero"><div><span class="eyebrow">GOTRAJET Pro · ${t("forBusinesses")}</span><h2>${t("proPitchTitle")}</h2><p>${fill("proPitchSub", { fee: ltr(money(pass.proFee)), pct, contact: ltr(money(pass.contactFee)) })}</p></div><div class="lg-pro-price"><strong>${money(pass.proFee)}</strong><small>${fill("perDays", { n: pass.proDays })}</small></div></section>` +
    `<div class="benefit-grid">${[
      ["phone", "proBenefit1", "proBenefit1Sub"],
      ["wallet", "proBenefit2", "proBenefit2Sub"],
      ["truck", "proBenefit3", "proBenefit3Sub"],
    ].map(([i, k, s]) => panel(`${icon(i)}<h2>${t(k)}</h2><p>${fill(s, { pct })}</p>`)).join("")}</div>` +
    (pass.proActive
      ? panel(`<div class="lg-pro-banner active">${icon("check")}<div><b>${t("proActiveTitle")}${pass.company ? " · " + esc(pass.company) : ""}</b><small>${fill("proUntilText", { date: dateText(String(pass.proUntil).slice(0, 10)) })}</small></div>${btn(t("navFleet") + icon("arrow"), "fleet", "")}</div><form id="pro-form" class="lg-renew"><input type="hidden" name="company" value="${esc(pass.company || state.profile.name)}"><input type="hidden" name="activity" value="${esc(pass.activity || "company")}"><button class="btn outline">${fill("renewPro", { fee: ltr(money(pass.proFee)) })}</button><small class="muted">${t("renewProSub")}</small></form>`)
      : `<form class="panel" id="pro-form"><h2>${t("proFormTitle")}</h2><div class="form-grid">${field(t("companyName"), "company", "", "text", 'required minlength="2" maxlength="120"')}<label class="form-label">${t("activity")}<select name="activity"><option value="company">${t("activityCompany")}</option><option value="merchant">${t("activityMerchant")}</option></select></label>${field(t("iceNumber"), "ice", "", "text", 'inputmode="numeric" pattern="[0-9]{15}" maxlength="15" dir="ltr"')}</div><div class="payment-row"><span>${t("balance")}</span><strong>${money(state.balance)}</strong></div>${enough ? "" : `<div class="notice">${icon("wallet")}<span>${t("proTopUpFirst")} <a href="#wallet">${t("wallet")}</a></span></div>`}<button class="btn wide" ${enough ? "" : "disabled"}>${fill("payPro", { fee: ltr(money(pass.proFee)) })}${icon("arrow")}</button><p class="map-note">${t("proFormNote")}</p></form>`) +
    lgNote()
  );
}

/* ---------- Public website section ---------- */
function landingLogistics() {
  const ex = SAMPLE_FREIGHT[0];
  const usual = usualPrice("truck", ex.from, ex.to, 5000);
  const pass = lgPass();
  const card = (cls, i, title, sub, points, target, cta, n) =>
    `<article class="lg-landing-card ${cls} reveal" style="--i:${n}"><span class="why-icon">${icon(i)}</span><h3>${t(title)}</h3><p>${sub}</p><ul class="lg-checks">${points.map((p) => `<li>${icon("check")}${p}</li>`).join("")}</ul>${btn(t(cta) + icon("arrow", "flip"), target, n === 1 ? "" : "outline")}</article>`;
  return `<section class="site-section alt" id="logistics"><div class="site-container">${sectionTitle(t("logiEyebrow"), t("logiLandingTitle"), t("logiLandingSub"))}<div class="lg-landing-grid">${[
    card("", "route", "emptyReturnsTitle", t("emptyReturnsSub"), [fill("emptyReturnExample", { route: `${esc(ex.from)} → ${esc(ex.to)}`, usual: ltr(money(usual)), price: ltr(money(ex.price)) }), t("landingFreight2"), t("landingFreight3")], "freight", "findFreight", 0),
    card("pro", "truck", "fleetTitle", fill("fleetSub", { pct: ltr(Math.round(pass.discount * 100) + " %") }), [t("fleetPoint1"), fill("fleetPoint2", { fee: ltr(money(pass.proFee)) }), fill("fleetPoint3", { fee: ltr(money(pass.contactFee)) })], "fleet", "navFleet", 1),
    card("carriers", "wallet", "landingCarriersTitle", t("landingCarriersSub"), [t("landingCarriers1"), t("landingCarriers2"), t("landingCarriers3")], "freight-publish", "navFreightPublish", 2),
  ].join("")}</div></div></section>`;
}

/* ---------- Actions and forms ---------- */
const LOGISTICS_ACTIONS = {
  "lg-clear-search": () => {
    lgSearch = { from: "", to: "", date: "", type: "" };
    render();
  },
  "lg-fleet-type": (el) => {
    lgFleet.type = el.dataset.value;
    render();
  },
  "lg-tab": (el) => {
    lgTab = el.dataset.value;
    render();
  },
  "lg-use-price": (el) => {
    const input = $('#freight-publish-form [name="price"]');
    if (input) input.value = el.dataset.value;
    updateFreightHint();
  },
  "lg-unlock": (el) => {
    if (lgNeedsAccount()) return;
    const v = lgVehicle(el.dataset.value);
    if (!v) return;
    const pass = lgPass();
    if (pass.proActive) return LOGISTICS_ACTIONS["lg-unlock-confirm"](el);
    modal(`<h2>${icon("phone")}${t("contactCarrier")}</h2><p>${t("vt_" + v.type)}${v.model ? " · " + esc(v.model) : ""} · ${esc(v.baseCity)}</p><div class="payment-row"><span>${t("contactFeeLabel")}</span><strong>${money(pass.contactFee)}</strong></div><div class="payment-row"><span>${t("balance")}</span><strong>${money(state.balance)}</strong></div><p class="muted">${fill("contactPaySub", { fee: ltr(money(pass.contactFee)), pro: ltr(money(pass.proFee)) })}</p><div class="detail-actions"><button class="btn" data-action="lg-unlock-confirm" data-value="${esc(v.id)}">${fill("payContact", { fee: ltr(money(pass.contactFee)) })}</button>${btn(t("becomePro"), "logistics-pro", "outline")}</div>`);
  },
  "lg-unlock-confirm": async (el) => {
    if (lgNeedsAccount()) return;
    const vid = el.dataset.value;
    if (lgServer()) {
      const res = await lgRun(() => lapi(`/api/logistics/vehicles/${encodeURIComponent(vid)}/unlock`, { method: "POST" }));
      if (!res) return;
      await lgAfter();
      return toast(res.charged ? fill("contactPaid", { fee: ltr(money(res.charged)) }) : t("contactShown"));
    }
    const d = lgDemo(),
      pass = lgPass();
    if (!d.unlocked.includes(vid)) {
      if (!pass.proActive) {
        if (state.balance < pass.contactFee) {
          closeModal();
          return toast(t("err_insufficient_balance"));
        }
        state.balance = round2(state.balance - pass.contactFee);
        transaction("contactUnlockFee", -pass.contactFee, `${t("contactCarrier")} · ${vid}`);
      }
      d.unlocked.push(vid);
      persist();
    }
    closeModal();
    toast(pass.proActive ? t("contactShown") : fill("contactPaid", { fee: ltr(money(pass.contactFee)) }));
    render();
  },
  "lg-req": async (el) => {
    const op = el.dataset.op,
      rid = el.dataset.value;
    if (lgServer()) {
      if (!(await lgRun(() => lapi(`/api/logistics/requests/${encodeURIComponent(rid)}/${op}`, { method: "POST" })))) return;
      await lgAfter();
      return toast(t("lgReqDone_" + op));
    }
    const d = lgDemo();
    const r = [...d.incoming, ...d.sent].find((x) => x.id === rid);
    if (!r) return;
    if (op === "accept") {
      const f = lgFreightById(r.freightId);
      if (f && Number(r.weight) > f.leftKg) return toast(t("err_not_enough_capacity"));
      r.status = "accepted";
      r.clientPhone = r.demoPhone || "";
    } else r.status = op === "decline" ? "declined" : "cancelled";
    persist();
    toast(t("lgReqDone_" + op));
    render();
  },
  "lg-freight": async (el) => {
    const op = el.dataset.op,
      fid = el.dataset.value;
    if (op === "cancel" && !el.dataset.confirmed)
      return modal(`<h2>${t("cancelTrip")}</h2><p>${t("cancelFreightSub")}</p><div class="detail-actions"><button class="btn danger" data-action="lg-freight" data-op="cancel" data-confirmed="1" data-value="${esc(fid)}">${t("cancelTrip")}</button><button class="btn outline" data-action="close">${t("back")}</button></div>`);
    if (lgServer()) {
      if (!(await lgRun(() => lapi(`/api/logistics/freight/${encodeURIComponent(fid)}/${op}`, { method: "POST" })))) return;
      await lgAfter();
      return toast(t("lgFreightDone_" + op));
    }
    const d = lgDemo();
    const f = d.freight.find((x) => x.id === fid);
    if (!f) return;
    f.status = { full: "full", reopen: "open", complete: "completed", cancel: "cancelled" }[op];
    if (op === "cancel" || op === "complete")
      d.incoming.filter((r) => r.freightId === fid && (r.status === "pending" || (op === "cancel" && r.status === "accepted"))).forEach((r) => (r.status = "declined"));
    persist();
    closeModal();
    toast(t("lgFreightDone_" + op));
    render();
  },
  "lg-vehicle": async (el) => {
    const op = el.dataset.op,
      vid = el.dataset.value;
    if (op === "delete" && !el.dataset.confirmed)
      return modal(`<h2>${t("delete")}</h2><p>${t("deleteVehicleSub")}</p><div class="detail-actions"><button class="btn danger" data-action="lg-vehicle" data-op="delete" data-confirmed="1" data-value="${esc(vid)}">${t("delete")}</button><button class="btn outline" data-action="close">${t("back")}</button></div>`);
    if (lgServer()) {
      if (!(await lgRun(() => lapi(`/api/logistics/vehicles/${encodeURIComponent(vid)}/${op}`, { method: "POST" })))) return;
      await lgAfter();
      return toast(t("savedServer"));
    }
    const d = lgDemo();
    const v = d.vehicles.find((x) => x.id === vid);
    if (!v) return;
    v.status = { pause: "paused", activate: "active", delete: "deleted" }[op];
    if (op === "delete") d.freight.filter((f) => f.vehicleId === vid && ["open", "full"].includes(f.status)).forEach((f) => (f.status = "cancelled"));
    persist();
    closeModal();
    toast(t("localSaved"));
    render();
  },
};

const LOGISTICS_SUBMITS = {
  "freight-search-form": (form) => {
    const d = Object.fromEntries(new FormData(form));
    lgSearch = { from: d.from, to: d.to, date: d.date, type: d.type };
    if (lgSearch.from && lgSearch.from === lgSearch.to) return toast(t("sameCity"));
    render();
  },
  "freight-request-form": async (form) => {
    if (lgNeedsAccount()) return;
    const d = Object.fromEntries(new FormData(form));
    if (contentRisk(d.goods).level === "block") {
      form.elements.goods.focus();
      return toast(t("riskBlocked"));
    }
    const fid = form.dataset.id;
    const body = { goods: d.goods.trim(), weight: Number(d.weight), volume: d.volume ? Number(d.volume) : null, pickup: d.pickup, dropoff: d.dropoff, offer: Number(d.offer), message: d.message || "" };
    if (lgServer()) {
      if (!(await lgRun(() => lapi(`/api/logistics/freight/${encodeURIComponent(fid)}/requests`, { method: "POST", body })))) return;
      await lgAfter();
      return toast(t("freightRequestSent"));
    }
    const f = lgFreightById(fid);
    if (!f) return;
    if (body.weight > f.leftKg) return toast(t("err_not_enough_capacity"));
    lgDemo().sent.unshift({ id: id("FQ"), freightId: f.id, from: f.from, to: f.to, date: f.date, time: f.time, vehicleType: f.vehicleType, vehicleModel: f.vehicleModel, ...body, price: f.price, status: "pending", clientName: state.profile.name, carrierName: f.name, carrierPhone: "", role: "client", createdAt: new Date().toISOString(), at: Date.now() });
    persist();
    toast(t("freightRequestSent"));
    render();
  },
  "freight-publish-form": async (form) => {
    const d = Object.fromEntries(new FormData(form));
    if (d.from === d.to) return toast(t("sameCity"));
    if (d.date < today()) return toast(t("dateError"));
    const body = { vehicleId: d.vehicleId, kind: d.kind, from: d.from, to: d.to, date: d.date, time: d.time, flexDays: Number(d.flexDays), freeKg: Number(d.freeKg), freeM3: d.freeM3 ? Number(d.freeM3) : null, price: Number(d.price), notes: d.notes || "" };
    if (lgServer()) {
      const res = await lgRun(() => lapi("/api/logistics/freight", { method: "POST", body }));
      if (!res) return;
      toast(t("freightPublished"));
      return lgAfter("freight-detail/" + res.freight.id);
    }
    const fid = id("FR");
    lgDemo().freight.unshift({ id: fid, ...body, status: "open", at: Date.now() });
    persist();
    toast(t("freightPublished"));
    go("freight-detail", fid);
  },
  "vehicle-form": async (form) => {
    const fd = new FormData(form);
    const d = Object.fromEntries(fd);
    const body = {
      type: d.type, model: d.model.trim(), capacityKg: Number(d.capacityKg), volumeM3: d.volumeM3 ? Number(d.volumeM3) : null,
      baseCity: d.baseCity, zones: fd.getAll("zones"), helpers: !!d.helpers, contactName: d.contactName.trim(), phone: d.phone,
      dayRate: Number(d.dayRate || 0), kmRate: Number(d.kmRate || 0), description: d.description || "", acceptProRate: !!d.acceptProRate,
    };
    if (body.dayRate <= 0 && body.kmRate <= 0) return toast(t("err_rate_required"));
    const vid = form.dataset.id;
    if (lgServer()) {
      const res = await lgRun(() => lapi(vid ? `/api/logistics/vehicles/${encodeURIComponent(vid)}` : "/api/logistics/vehicles", { method: vid ? "PUT" : "POST", body }));
      if (!res) return;
      lgTab = "vehicles";
      toast(t("vehicleSaved"));
      return lgAfter("logistics-mine");
    }
    const d2 = lgDemo();
    const data = { ...body, owner: state.profile.name, ownerId: "me", verified: true, rating: 0, reviews: 0, mine: true, unlocked: true, day: body.dayRate, km: body.kmRate, rates: undefined, proRates: undefined, views: 0 };
    if (vid) Object.assign(d2.vehicles.find((x) => x.id === vid) || {}, data);
    else d2.vehicles.unshift({ id: id("V"), status: "active", createdAt: new Date().toISOString(), ...data });
    persist();
    lgTab = "vehicles";
    toast(t("vehicleSaved"));
    go("logistics-mine");
  },
  "pro-form": async (form) => {
    if (lgNeedsAccount()) return;
    const d = Object.fromEntries(new FormData(form));
    const body = { company: (d.company || "").trim(), activity: d.activity || "company", ice: d.ice || "" };
    if (lgServer()) {
      if (!(await lgRun(() => lapi("/api/logistics/pro", { method: "POST", body })))) return;
      toast(t("proActivated"));
      return lgAfter("fleet");
    }
    const pass = lgPass();
    if (state.balance < pass.proFee) return toast(t("err_insufficient_balance"));
    const dd = lgDemo();
    state.balance = round2(state.balance - pass.proFee);
    transaction("logisticsProFee", -pass.proFee, `GOTRAJET Pro · ${body.company}`);
    dd.proUntil = Math.max(Date.now(), dd.proUntil || 0) + pass.proDays * 86400000;
    dd.company = body.company;
    dd.activity = body.activity;
    notify("logisticsProActive", body.company, "fleet");
    persist();
    toast(t("proActivated"));
    go("fleet");
  },
};

/* Live price hint on the freight form, city filter of the directory */
document.addEventListener("input", (e) => {
  if (e.target.closest?.("#freight-publish-form") && e.target.matches("[data-lg-calc]")) updateFreightHint();
});
document.addEventListener("change", (e) => {
  if (e.target.closest?.("#freight-publish-form") && e.target.matches("[data-lg-calc]")) {
    const form = $("#freight-publish-form");
    if (e.target.name === "vehicleId") {
      const opt = e.target.selectedOptions[0];
      form.elements.freeKg.value = opt.dataset.cap;
      form.elements.freeM3.value = opt.dataset.m3 || "";
    }
    updateFreightHint();
  }
  if (e.target.id === "lg-fleet-city") {
    lgFleet.city = e.target.value;
    render();
  }
});

/* ---------- Texts (FR / EN / AR) ---------- */
[
  ["asLogistics", "Logistique", "Logistics", "اللوجستيك"],
  ["logisticsSpace", "Déménagement & logistique", "Moving & logistics", "النقل والترحيل واللوجستيك"],
  ["logisticsSpaceSub", "Des camions qui rentrent à vide, des Hondas et des utilitaires partout au Maroc : déménagez et transportez vos marchandises pour moins cher.", "Trucks heading home empty, Honda pick-ups and vans all over Morocco: move house and ship goods for less.", "شاحنات تعود فارغة وشاحنات «هوندا» وسيارات نفعية في كل المغرب: رحّل أغراضك وانقل بضائعك بثمن أقل."],
  ["logistics", "Déménagement & logistique", "Moving & logistics", "النقل والترحيل واللوجستيك"],
  ["freight", "Retours à vide", "Empty returns", "رحلات العودة الفارغة"],
  ["freight-detail", "Trajet de fret", "Freight trip", "رحلة شحن"],
  ["freight-publish", "Déclarer un trajet", "Declare a trip", "التصريح برحلة"],
  ["fleet", "Annuaire des transporteurs", "Carrier directory", "دليل الناقلين"],
  ["vehicle-edit", "Mon véhicule", "My vehicle", "مركبتي"],
  ["logistics-mine", "Mes véhicules & demandes", "My vehicles & requests", "مركباتي وطلباتي"],
  ["logistics-pro", "GOTRAJET Pro", "GOTRAJET Pro", "GOTRAJET Pro"],
  ["navFreight", "Retours à vide", "Empty returns", "رحلات العودة الفارغة"],
  ["navFleet", "Annuaire transporteurs", "Carrier directory", "دليل الناقلين"],
  ["navFreightPublish", "Déclarer un trajet", "Declare a trip", "التصريح برحلة"],
  ["navLogiMine", "Mes véhicules & demandes", "My vehicles & requests", "مركباتي وطلباتي"],
  ["navLogiPro", "GOTRAJET Pro", "GOTRAJET Pro", "GOTRAJET Pro"],
  ["navLogistics", "Logistique", "Logistics", "اللوجستيك"],
  ["vt_truck", "Camion", "Truck", "شاحنة"],
  ["vt_honda", "Honda (petit camion)", "Honda (small truck)", "هوندا (شاحنة صغيرة)"],
  ["vt_van", "Utilitaire", "Van", "سيارة نفعية"],
  ["kindEmpty", "Retour à vide", "Empty return", "عودة فارغة"],
  ["kindPartial", "Place disponible", "Space available", "مكان متاح"],
  ["kindEmptyLong", "Le véhicule fait ce trajet vide (retour de livraison, aller vers une mission).", "The vehicle makes this trip empty (back from a delivery, going to a job).", "المركبة تقطع هذه الرحلة فارغة (عودة من توصيل أو ذهاب إلى مهمة)."],
  ["kindPartialLong", "Le véhicule est en partie chargé : il reste de la place.", "The vehicle is partly loaded: there is space left.", "المركبة محمّلة جزئيًا: يتبقى مكان."],
  ["tripKind", "Type de trajet", "Trip type", "نوع الرحلة"],
  ["findFreight", "Trouver un retour à vide", "Find an empty return", "ابحث عن عودة فارغة"],
  ["kpiOpenFreight", "Retours à vide ouverts", "Open empty returns", "عودات فارغة متاحة"],
  ["kpiVehicles", "Véhicules dans l’annuaire", "Vehicles listed", "مركبات في الدليل"],
  ["kpiFreightRequests", "Demandes de chargement reçues", "Load requests received", "طلبات شحن واردة"],
  ["kpiPro", "Accès Pro", "Pro access", "اشتراك Pro"],
  ["emptyReturnsTitle", "Retours à vide : payez le trajet que le camion fait déjà", "Empty returns: pay for a trip the truck makes anyway", "العودة الفارغة: ادفع ثمن رحلة تقوم بها الشاحنة أصلًا"],
  ["emptyReturnsSub", "Un transporteur qui rentre à vide d’une ville, ou qui part vide vers une autre, déclare son trajet. Vous chargez vos meubles ou vos marchandises dessus : son trajet est déjà payé, donc le prix est bien plus bas qu’une location, et pour lui c’est un gain en plus.", "A carrier heading home empty from a city, or driving empty to another, declares the trip. You load your furniture or goods on it: the trip is already paid for, so the price is far lower than hiring, and for the carrier it is extra profit.", "ناقل عائد فارغًا من مدينة، أو ذاهب فارغًا إلى أخرى، يصرّح برحلته. تشحن أثاثك أو بضائعك معه: رحلته مدفوعة أصلًا، فالثمن أقل بكثير من الكراء، وهو ربح إضافي للناقل."],
  ["emptyReturnExample", "{route} en camion : environ {usual} en location dédiée, {price} sur un retour à vide.", "{route} by truck: about {usual} to hire, {price} on an empty return.", "{route} بالشاحنة: حوالي {usual} بالكراء، و{price} في عودة فارغة."],
  ["fleetTitle", "Annuaire des transporteurs pour entreprises et commerçants", "Carrier directory for companies and merchants", "دليل الناقلين للشركات والتجار"],
  ["fleetSub", "Camions, Hondas et utilitaires vérifiés, ville par ville. Les membres GOTRAJET Pro voient tous les contacts et paient {pct} de moins qu’en appelant le transporteur directement.", "Verified trucks, Honda pick-ups and vans, city by city. GOTRAJET Pro members see every contact and pay {pct} less than calling the carrier directly.", "شاحنات وهوندا وسيارات نفعية موثقة، مدينة بمدينة. أعضاء GOTRAJET Pro يرون كل الأرقام ويدفعون أقل بـ{pct} من الاتصال المباشر بالناقل."],
  ["fleetPoint1", "Recherche gratuite par type de véhicule et ville desservie", "Free search by vehicle type and city served", "بحث مجاني حسب نوع المركبة والمدينة"],
  ["fleetPoint2", "GOTRAJET Pro : tous les contacts et le tarif Pro, {fee} par mois", "GOTRAJET Pro: every contact and the Pro rate, {fee} a month", "GOTRAJET Pro: كل الأرقام والسعر الخاص، {fee} شهريًا"],
  ["fleetPoint3", "Ou un seul contact pour {fee}", "Or a single contact for {fee}", "أو رقم واحد مقابل {fee}"],
  ["nextFreight", "Prochains retours à vide", "Next empty returns", "العودات الفارغة القادمة"],
  ["forCarriers", "Vous êtes transporteur ?", "Are you a carrier?", "هل أنت ناقل؟"],
  ["forCarriersSub", "Ajoutez votre camion, Honda ou utilitaire à l’annuaire, et déclarez vos trajets à vide : chaque chargement est un gain en plus.", "Add your truck, Honda or van to the directory and declare your empty trips: every load is extra income.", "أضف شاحنتك أو هوندا أو سيارتك النفعية إلى الدليل وصرّح برحلاتك الفارغة: كل حمولة ربح إضافي."],
  ["myVehicles", "Mes véhicules", "My vehicles", "مركباتي"],
  ["myFreightTrips", "Mes trajets ouverts", "My open trips", "رحلاتي المفتوحة"],
  ["addVehicle", "Ajouter un véhicule", "Add a vehicle", "إضافة مركبة"],
  ["editVehicle", "Modifier le véhicule", "Edit vehicle", "تعديل المركبة"],
  ["freightSub", "Des véhicules font déjà ces trajets, vides ou à moitié pleins. Chargez-y vos affaires pour une fraction du prix.", "Vehicles already make these trips, empty or half full. Load your things for a fraction of the price.", "مركبات تقطع هذه الرحلات أصلًا، فارغة أو نصف ممتلئة. احمل أغراضك معها بجزء من الثمن."],
  ["anyCity", "Toutes les villes", "Any city", "كل المدن"],
  ["anyVehicle", "Tous les véhicules", "Any vehicle", "كل المركبات"],
  ["allVehicles", "Tous", "All", "الكل"],
  ["vehicleType", "Type de véhicule", "Vehicle type", "نوع المركبة"],
  ["noFreight", "Aucun retour à vide pour cette recherche", "No empty return for this search", "لا توجد عودة فارغة لهذا البحث"],
  ["noFreightSub", "De nouveaux trajets sont déclarés chaque jour. En attendant, contactez directement un transporteur de l’annuaire.", "New trips are declared every day. Meanwhile, contact a carrier from the directory.", "تُضاف رحلات جديدة كل يوم. في الأثناء، اتصل بناقل من الدليل."],
  ["viewOffer", "Voir", "View", "عرض"],
  ["usualHire", "Location dédiée ≈", "Dedicated hire ≈", "الكراء المخصص ≈"],
  ["usualHireNote", "estimation : trajet + retour à vide du véhicule", "estimate: trip + the vehicle’s empty way back", "تقدير: الرحلة + عودة المركبة فارغة"],
  ["forFreeSpace", "pour toute la place libre · à négocier", "for all the free space · negotiable", "لكل المكان المتاح · قابل للتفاوض"],
  ["flexDaysText", "± {n} j", "± {n} d", "± {n} ي"],
  ["flexDays", "Souplesse de date", "Date flexibility", "مرونة التاريخ"],
  ["exactDate", "Date exacte", "Exact date", "تاريخ محدد"],
  ["helpersShort", "Manutention", "Loading help", "مساعدة في الشحن"],
  ["helpersYes", "Oui, aide au chargement possible", "Yes, help with loading", "نعم، مساعدة في الشحن متاحة"],
  ["helpersOffer", "Je peux fournir de l’aide au chargement (déménagement)", "I can provide loading help (house moves)", "أستطيع توفير المساعدة في الشحن (الترحيل)"],
  ["yes", "Oui", "Yes", "نعم"],
  ["no", "Non", "No", "لا"],
  ["howFreight1", "Trouvez un trajet", "Find a trip", "اعثر على رحلة"],
  ["howFreight1Sub", "Ville de départ, d’arrivée, date : même les trajets plus longs qui passent par vos villes.", "Departure, arrival, date: even longer trips passing through your cities.", "مدينة الانطلاق والوصول والتاريخ: حتى الرحلات الأطول التي تمر بمدنك."],
  ["howFreight2", "Demandez à charger", "Ask to load", "اطلب الشحن"],
  ["howFreight2Sub", "Décrivez vos affaires, leur poids, et proposez votre prix.", "Describe your goods, their weight, and offer your price.", "صف أغراضك ووزنها واقترح ثمنك."],
  ["howFreight3", "Échangez vos numéros", "Exchange numbers", "تبادلا الأرقام"],
  ["howFreight3Sub", "Dès que le transporteur accepte, vous voyez son téléphone et organisez le chargement.", "As soon as the carrier accepts, you see their phone and arrange the loading.", "بمجرد قبول الناقل، يظهر رقمه وتنظّمان الشحن."],
  ["freeSpace", "Place libre", "Free space", "المكان المتاح"],
  ["goods", "Marchandise", "Goods", "البضاعة"],
  ["goodsPlaceholder", "Ex. meubles d’un 2 pièces, 12 cartons", "e.g. furniture from a 2-room flat, 12 boxes", "مثال: أثاث شقة من غرفتين، 12 كرتونة"],
  ["weight", "Poids", "Weight", "الوزن"],
  ["volume", "Volume", "Volume", "الحجم"],
  ["offeredPrice", "Prix proposé", "Offered price", "الثمن المقترح"],
  ["askedPrice", "Prix demandé", "Asking price", "الثمن المطلوب"],
  ["message", "Message", "Message", "رسالة"],
  ["messagePlaceholder", "Étage, ascenseur, horaires…", "Floor, lift, timing…", "الطابق، المصعد، المواعيد…"],
  ["askToLoad", "Demander à charger", "Ask to load", "طلب الشحن"],
  ["askToLoadSub", "Le transporteur reçoit votre demande et répond. Aucun paiement maintenant.", "The carrier gets your request and answers. Nothing to pay now.", "يتلقى الناقل طلبك ويرد عليه. لا دفع الآن."],
  ["sendRequest", "Envoyer la demande", "Send the request", "إرسال الطلب"],
  ["phoneAfterAccept", "Les numéros de téléphone sont échangés dès que le transporteur accepte.", "Phone numbers are exchanged as soon as the carrier accepts.", "تُتبادل أرقام الهاتف بمجرد قبول الناقل."],
  ["acceptToSeePhone", "Acceptez pour voir le téléphone du client.", "Accept to see the customer’s phone.", "اقبل لترى رقم الزبون."],
  ["callCarrier", "Appelez le transporteur :", "Call the carrier:", "اتصل بالناقل:"],
  ["callCustomer", "Appelez le client :", "Call the customer:", "اتصل بالزبون:"],
  ["yourRequest", "Votre demande", "Your request", "طلبك"],
  ["requestsOnTrip", "Demandes sur ce trajet", "Requests on this trip", "الطلبات على هذه الرحلة"],
  ["freightClosed", "Ce trajet n’accepte plus de demandes.", "This trip no longer takes requests.", "هذه الرحلة لم تعد تقبل طلبات."],
  ["markFull", "Marquer complet", "Mark as full", "تحديد كممتلئة"],
  ["reopen", "Rouvrir aux demandes", "Reopen to requests", "إعادة الفتح للطلبات"],
  ["cancelTrip", "Annuler le trajet", "Cancel the trip", "إلغاء الرحلة"],
  ["cancelFreightSub", "Les demandes en attente ou acceptées seront refusées et les clients prévenus.", "Pending or accepted requests will be declined and the customers told.", "سيتم رفض الطلبات المعلقة أو المقبولة وإخبار الزبناء."],
  ["freightPublishSub", "Vous rentrez à vide ou il vous reste de la place ? Déclarez le trajet et gagnez de l’argent en plus.", "Driving back empty or have space left? Declare the trip and earn extra.", "عائد فارغًا أو لديك مكان؟ صرّح بالرحلة واربح مالًا إضافيًا."],
  ["freightPublishPitch", "Votre trajet est déjà payé : chaque chargement est un gain en plus, et un camion de moins sur la route.", "Your trip is already paid for: every load is extra income, and one truck fewer on the road.", "رحلتك مدفوعة أصلًا: كل حمولة ربح إضافي، وشاحنة أقل على الطريق."],
  ["addVehicleFirst", "Ajoutez d’abord votre véhicule : il servira pour vos trajets et dans l’annuaire.", "Add your vehicle first: it is used for your trips and in the directory.", "أضف مركبتك أولًا: تُستعمل لرحلاتك وفي الدليل."],
  ["freightNotesPlaceholder", "Bâché, sangles, hayon, quartier de départ…", "Covered, straps, tail lift, departure area…", "مغطاة، أحزمة، رافعة خلفية، حي الانطلاق…"],
  ["freightHint", "Location dédiée sur ce trajet ≈ {usual}. Un retour à vide se loue en général entre {low} et {high}.", "Dedicated hire on this route ≈ {usual}. An empty return usually goes for {low} to {high}.", "الكراء المخصص لهذه الرحلة ≈ {usual}. العودة الفارغة تُكرى عادة بين {low} و{high}."],
  ["freightHintSave", "Votre client économise {pct}.", "Your customer saves {pct}.", "يوفر زبونك {pct}."],
  ["publishFreight", "Publier le trajet", "Publish the trip", "نشر الرحلة"],
  ["freightPublished", "Trajet publié. Vous serez prévenu à chaque demande.", "Trip published. You will be told of each request.", "تم نشر الرحلة. ستُخبَر بكل طلب."],
  ["freightRequestSent", "Demande envoyée au transporteur.", "Request sent to the carrier.", "تم إرسال الطلب إلى الناقل."],
  ["fleetPageSub", "Camions, Hondas et utilitaires vérifiés au Maroc, avec leurs tarifs.", "Verified trucks, Honda pick-ups and vans in Morocco, with their rates.", "شاحنات وهوندا وسيارات نفعية موثقة في المغرب، مع أثمنتها."],
  ["cityServed", "Ville desservie", "City served", "المدينة المخدومة"],
  ["capacityShort", "Charge utile", "Payload", "الحمولة"],
  ["directRate", "Tarif direct", "Direct rate", "السعر المباشر"],
  ["proRateLabel", "Tarif GOTRAJET Pro (−{pct})", "GOTRAJET Pro rate (−{pct})", "سعر GOTRAJET Pro (−{pct})"],
  ["proRateShort", "Tarif Pro", "Pro rate", "السعر الخاص"],
  ["perDayShort", "/ jour", "/ day", "/ يوم"],
  ["perKmShort", "/ km", "/ km", "/ كلم"],
  ["allMorocco", "Tout le Maroc", "All of Morocco", "كل المغرب"],
  ["zonesServed", "Villes desservies", "Cities served", "المدن المخدومة"],
  ["zonesHint", "(aucune = tout le Maroc)", "(none = all of Morocco)", "(بدون اختيار = كل المغرب)"],
  ["showContact", "Voir le contact", "Show contact", "عرض الرقم"],
  ["showContactFee", "Voir le contact · {fee}", "Show contact · {fee}", "عرض الرقم · {fee}"],
  ["contactCarrier", "Contacter le transporteur", "Contact the carrier", "الاتصال بالناقل"],
  ["contactFeeLabel", "Accès à ce contact", "Access to this contact", "الوصول إلى هذا الرقم"],
  ["payContact", "Payer {fee} depuis mon solde", "Pay {fee} from my balance", "دفع {fee} من رصيدي"],
  ["contactPaySub", "Un contact coûte {fee}. Avec GOTRAJET Pro ({pro} par mois), tous les contacts sont inclus et vous avez le tarif Pro.", "One contact costs {fee}. With GOTRAJET Pro ({pro} a month), every contact is included and you get the Pro rate.", "الرقم الواحد بـ{fee}. مع GOTRAJET Pro ({pro} شهريًا) كل الأرقام مشمولة وتحصل على السعر الخاص."],
  ["contactProSub", "Inclus dans votre accès Pro. Annoncez-vous membre GOTRAJET Pro pour obtenir le tarif Pro.", "Included in your Pro access. Say you are a GOTRAJET Pro member to get the Pro rate.", "مشمول في اشتراكك Pro. أخبر الناقل أنك عضو GOTRAJET Pro للحصول على السعر الخاص."],
  ["mentionGotrajet", "Dites au transporteur que vous venez de GOTRAJET.", "Tell the carrier you come from GOTRAJET.", "أخبر الناقل أنك قادم من GOTRAJET."],
  ["contactPaid", "Contact débloqué · {fee} débité de votre solde.", "Contact unlocked · {fee} taken from your balance.", "تم فتح الرقم · خُصم {fee} من رصيدك."],
  ["contactShown", "Contact affiché.", "Contact shown.", "تم عرض الرقم."],
  ["contactViews", "Contact consulté {n} fois par des clients.", "Contact opened {n} times by customers.", "تم الاطلاع على الرقم {n} مرة من طرف الزبناء."],
  ["yourVehicle", "Votre véhicule", "Your vehicle", "مركبتك"],
  ["vehicleFreight", "Trajets de ce véhicule", "This vehicle’s trips", "رحلات هذه المركبة"],
  ["fleetNote", "Tarifs donnés par les transporteurs. Le transport est réglé directement avec eux ; GOTRAJET vérifie leur identité.", "Rates given by the carriers. Transport is paid to them directly; GOTRAJET checks their identity.", "الأثمنة يحددها الناقلون. يُدفع النقل لهم مباشرة؛ GOTRAJET تتحقق من هويتهم."],
  ["vehicleFormSub", "Votre véhicule apparaît dans l’annuaire et sert pour vos trajets à vide.", "Your vehicle appears in the directory and is used for your empty trips.", "تظهر مركبتك في الدليل وتُستعمل لرحلاتك الفارغة."],
  ["vehicleModel", "Marque et modèle", "Make and model", "العلامة والطراز"],
  ["vehicleModelPlaceholder", "Ex. Hyundai H100 plateau", "e.g. Hyundai H100 flatbed", "مثال: هيونداي H100 بلاطو"],
  ["baseCity", "Ville de base", "Home city", "مدينة الانطلاق"],
  ["contactName", "Nom affiché", "Displayed name", "الاسم المعروض"],
  ["dayRate", "Tarif journée en ville", "Day rate in town", "سعر اليوم داخل المدينة"],
  ["kmRate", "Tarif par km hors ville", "Rate per km out of town", "السعر لكل كلم خارج المدينة"],
  ["description", "Description", "Description", "الوصف"],
  ["vehicleDescPlaceholder", "Bâché, hayon, sangles, couvertures de déménagement…", "Covered, tail lift, straps, moving blankets…", "مغطاة، رافعة، أحزمة، أغطية ترحيل…"],
  ["acceptProRate", "J’accorde aux membres GOTRAJET Pro un tarif inférieur d’au moins {pct} à mon tarif direct.", "I give GOTRAJET Pro members a rate at least {pct} below my direct rate.", "أمنح أعضاء GOTRAJET Pro سعرًا أقل بـ{pct} على الأقل من سعري المباشر."],
  ["vehicleFormNote", "Votre numéro n’est montré qu’aux clients qui ont payé l’accès ou dont vous acceptez la demande.", "Your number is shown only to customers who paid for access or whose request you accept.", "لا يظهر رقمك إلا للزبناء الذين دفعوا مقابل الوصول أو الذين تقبل طلبهم."],
  ["vehicleSaved", "Véhicule enregistré.", "Vehicle saved.", "تم حفظ المركبة."],
  ["logiMineSub", "Vos véhicules, vos trajets déclarés et vos demandes de chargement.", "Your vehicles, declared trips and load requests.", "مركباتك ورحلاتك المصرح بها وطلبات الشحن."],
  ["vehicles", "Véhicules", "Vehicles", "المركبات"],
  ["freightTrips", "Mes trajets", "My trips", "رحلاتي"],
  ["receivedRequests", "Demandes reçues", "Requests received", "الطلبات الواردة"],
  ["sentRequests", "Mes demandes", "My requests", "طلباتي"],
  ["noVehicles", "Aucun véhicule pour l’instant.", "No vehicle yet.", "لا توجد مركبة بعد."],
  ["noFreightMine", "Aucun trajet déclaré.", "No trip declared.", "لا توجد رحلة مصرح بها."],
  ["noSentRequests", "Vous n’avez encore rien demandé à charger.", "You haven’t asked to load anything yet.", "لم تطلب شحن أي شيء بعد."],
  ["pauseListing", "Masquer", "Hide", "إخفاء"],
  ["activateListing", "Afficher", "Show", "إظهار"],
  ["deleteVehicleSub", "Le véhicule quitte l’annuaire et ses trajets ouverts sont annulés.", "The vehicle leaves the directory and its open trips are cancelled.", "ستُحذف المركبة من الدليل وتُلغى رحلاتها المفتوحة."],
  ["lgStatus_open", "Ouvert", "Open", "مفتوحة"],
  ["lgStatus_full", "Complet", "Full", "ممتلئة"],
  ["lgStatus_completed", "Terminé", "Completed", "منتهية"],
  ["lgStatus_cancelled", "Annulé", "Cancelled", "ملغاة"],
  ["lgStatus_active", "Actif", "Active", "نشط"],
  ["lgStatus_paused", "Masqué", "Hidden", "مخفي"],
  ["lgStatus_blocked", "Bloqué par le support", "Blocked by support", "محظور من الدعم"],
  ["lgReqDone_accept", "Demande acceptée : le client voit maintenant votre numéro.", "Request accepted: the customer now sees your number.", "تم قبول الطلب: الزبون يرى رقمك الآن."],
  ["lgReqDone_decline", "Demande refusée.", "Request declined.", "تم رفض الطلب."],
  ["lgReqDone_cancel", "Demande annulée.", "Request cancelled.", "تم إلغاء الطلب."],
  ["lgFreightDone_full", "Trajet marqué complet.", "Trip marked as full.", "تم تحديد الرحلة كممتلئة."],
  ["lgFreightDone_reopen", "Trajet rouvert aux demandes.", "Trip reopened to requests.", "أعيد فتح الرحلة للطلبات."],
  ["lgFreightDone_complete", "Trajet terminé.", "Trip completed.", "انتهت الرحلة."],
  ["lgFreightDone_cancel", "Trajet annulé.", "Trip cancelled.", "تم إلغاء الرحلة."],
  ["proPageSub", "Pour les entreprises et les commerçants : tous les contacts de l’annuaire et des tarifs plus bas.", "For companies and merchants: every directory contact and lower rates.", "للشركات والتجار: كل أرقام الدليل وأثمنة أقل."],
  ["forBusinesses", "Entreprises & commerçants", "Companies & merchants", "الشركات والتجار"],
  ["proPitchTitle", "GOTRAJET Pro : tous les transporteurs, moins cher", "GOTRAJET Pro: every carrier, for less", "GOTRAJET Pro: كل الناقلين بثمن أقل"],
  ["proPitchSub", "{fee} par mois : tous les numéros des camions, Hondas et utilitaires, et {pct} de moins que leur tarif direct. Sans abonnement : {contact} par contact.", "{fee} a month: every truck, Honda and van number, and {pct} off their direct rate. Without a pass: {contact} per contact.", "{fee} شهريًا: كل أرقام الشاحنات والهوندا والسيارات النفعية، وتخفيض {pct} على سعرهم المباشر. بدون اشتراك: {contact} لكل رقم."],
  ["perDays", "pour {n} jours", "for {n} days", "لمدة {n} يومًا"],
  ["proBenefit1", "Tous les contacts", "Every contact", "كل الأرقام"],
  ["proBenefit1Sub", "Appelez ou écrivez sur WhatsApp à tous les transporteurs de l’annuaire, sans payer contact par contact.", "Call or WhatsApp every carrier in the directory without paying per contact.", "اتصل أو راسل عبر واتساب كل ناقلي الدليل دون الدفع لكل رقم."],
  ["proBenefit2", "Tarif Pro", "Pro rate", "السعر الخاص"],
  ["proBenefit2Sub", "Les transporteurs s’engagent à vous faire au moins {pct} de moins que leur tarif direct.", "Carriers commit to at least {pct} off their direct rate for you.", "يلتزم الناقلون بتخفيض لا يقل عن {pct} على سعرهم المباشر."],
  ["proBenefit3", "Camions, Hondas, utilitaires", "Trucks, Hondas, vans", "شاحنات، هوندا، سيارات نفعية"],
  ["proBenefit3Sub", "Des véhicules vérifiés dans toutes les grandes villes, et les retours à vide pour vos envois réguliers.", "Verified vehicles in every major city, plus empty returns for your regular shipments.", "مركبات موثقة في كل المدن الكبرى، والعودات الفارغة لشحناتك المنتظمة."],
  ["proFormTitle", "Activer GOTRAJET Pro", "Activate GOTRAJET Pro", "تفعيل GOTRAJET Pro"],
  ["companyName", "Nom de l’entreprise ou du commerce", "Company or shop name", "اسم الشركة أو المحل"],
  ["activity", "Activité", "Activity", "النشاط"],
  ["activityCompany", "Entreprise", "Company", "شركة"],
  ["activityMerchant", "Commerçant", "Merchant", "تاجر"],
  ["iceNumber", "ICE (15 chiffres, facultatif)", "ICE (15 digits, optional)", "ICE (15 رقمًا، اختياري)"],
  ["payPro", "Payer {fee} depuis mon solde", "Pay {fee} from my balance", "دفع {fee} من رصيدي"],
  ["proTopUpFirst", "Solde insuffisant : rechargez d’abord votre portefeuille.", "Balance too low: top up your wallet first.", "الرصيد غير كافٍ: اشحن محفظتك أولًا."],
  ["proFormNote", "Accès valable 30 jours, sans renouvellement automatique. Le transport est réglé directement avec le transporteur.", "Access valid 30 days, no automatic renewal. Transport is paid to the carrier directly.", "اشتراك صالح 30 يومًا دون تجديد تلقائي. يُدفع النقل للناقل مباشرة."],
  ["proActiveTitle", "GOTRAJET Pro actif", "GOTRAJET Pro active", "GOTRAJET Pro مفعل"],
  ["proUntilText", "Jusqu’au {date}", "Until {date}", "حتى {date}"],
  ["renewPro", "Prolonger de 30 jours · {fee}", "Extend by 30 days · {fee}", "تمديد 30 يومًا · {fee}"],
  ["renewProSub", "Les jours s’ajoutent à votre accès en cours.", "The days are added to your current access.", "تضاف الأيام إلى اشتراكك الحالي."],
  ["proActivated", "GOTRAJET Pro activé : tous les contacts sont ouverts.", "GOTRAJET Pro activated: every contact is open.", "تم تفعيل GOTRAJET Pro: كل الأرقام متاحة."],
  ["becomePro", "Devenir Pro", "Go Pro", "اشترك في Pro"],
  ["manage", "Gérer", "Manage", "إدارة"],
  ["logiNeedsAccount", "Connectez-vous pour continuer.", "Sign in to continue.", "سجّل الدخول للمتابعة."],
  ["logiPayNote", "Le prix du transport est convenu et réglé directement avec le transporteur. GOTRAJET vérifie l’identité des transporteurs.", "The transport price is agreed and paid directly with the carrier. GOTRAJET checks carriers’ identity.", "يُتفق على ثمن النقل ويُدفع مباشرة للناقل. GOTRAJET تتحقق من هوية الناقلين."],
  ["logiDemoNote", "Démo locale : transporteurs et numéros fictifs, personne n’est réellement contacté.", "Local demo: fictional carriers and numbers, nobody is actually contacted.", "عرض تجريبي محلي: ناقلون وأرقام وهمية، لا يتم الاتصال بأي أحد فعليًا."],
  ["demoGoods", "Électroménager · 3 colis", "Home appliances · 3 items", "أجهزة منزلية · 3 طرود"],
  ["demoMessage", "Bonjour, c’est possible demain matin ? (démo)", "Hello, is tomorrow morning possible? (demo)", "مرحبًا، هل يمكن صباح الغد؟ (تجريبي)"],
  ["logiEyebrow", "Nouveau · Déménagement & logistique", "New · Moving & logistics", "جديد · الترحيل واللوجستيك"],
  ["logiLandingTitle", "Déménagez et transportez vos marchandises pour moins cher", "Move house and ship goods for less", "رحّل وانقل بضائعك بثمن أقل"],
  ["logiLandingSub", "Les camions qui rentrent à vide, les Hondas et les utilitaires du Maroc, réunis au même endroit.", "Morocco’s trucks heading home empty, Honda pick-ups and vans, all in one place.", "الشاحنات العائدة فارغة والهوندا والسيارات النفعية في المغرب، في مكان واحد."],
  ["landingFreight2", "Même les trajets plus longs qui passent par vos villes", "Even longer trips that pass through your cities", "حتى الرحلات الأطول التي تمر بمدنك"],
  ["landingFreight3", "Numéros échangés dès que le transporteur accepte", "Numbers exchanged once the carrier accepts", "تبادل الأرقام بمجرد قبول الناقل"],
  ["landingCarriersTitle", "Transporteurs : rentabilisez vos trajets à vide", "Carriers: earn on your empty trips", "الناقلون: اربحوا من رحلاتكم الفارغة"],
  ["landingCarriersSub", "Déclarez le trajet que vous faites déjà et recevez des demandes de chargement.", "Declare the trip you already make and receive load requests.", "صرّحوا بالرحلة التي تقومون بها أصلًا واستقبلوا طلبات الشحن."],
  ["landingCarriers1", "Gratuit pour les transporteurs", "Free for carriers", "مجاني للناقلين"],
  ["landingCarriers2", "Chaque chargement est un gain en plus", "Every load is extra income", "كل حمولة ربح إضافي"],
  ["landingCarriers3", "Des clients entreprises via l’annuaire Pro", "Business customers through the Pro directory", "زبناء من الشركات عبر دليل Pro"],
  ["freightRequest", "Nouvelle demande de chargement", "New load request", "طلب شحن جديد"],
  ["freightAccepted", "Chargement accepté par le transporteur", "Load accepted by the carrier", "قبل الناقل الشحن"],
  ["freightDeclined", "Demande de chargement non retenue", "Load request declined", "لم يُقبل طلب الشحن"],
  ["freightCancelled", "Demande de chargement annulée par le client", "Load request cancelled by the customer", "ألغى الزبون طلب الشحن"],
  ["contactViewed", "Un client a consulté votre contact", "A customer opened your contact", "اطلع زبون على رقمك"],
  ["logisticsProActive", "GOTRAJET Pro activé", "GOTRAJET Pro activated", "تم تفعيل GOTRAJET Pro"],
  ["logisticsProFee", "Accès GOTRAJET Pro", "GOTRAJET Pro access", "اشتراك GOTRAJET Pro"],
  ["contactUnlockFee", "Contact transporteur", "Carrier contact", "رقم ناقل"],
  ["err_pro_rate_not_accepted", "Acceptez le tarif Pro pour apparaître dans l’annuaire.", "Accept the Pro rate to appear in the directory.", "اقبل السعر الخاص لتظهر في الدليل."],
  ["err_rate_required", "Indiquez au moins un tarif (journée ou km).", "Give at least one rate (day or km).", "حدد سعرًا واحدًا على الأقل (يوم أو كلم)."],
  ["err_over_capacity", "La place libre dépasse la charge utile du véhicule.", "The free space exceeds the vehicle’s payload.", "المكان المتاح يتجاوز حمولة المركبة."],
  ["err_freight_not_open", "Ce trajet n’accepte plus de demandes.", "This trip no longer takes requests.", "هذه الرحلة لم تعد تقبل طلبات."],
  ["err_already_requested", "Vous avez déjà une demande sur ce trajet.", "You already have a request on this trip.", "لديك طلب على هذه الرحلة."],
  ["err_phone_required", "Ajoutez votre numéro de téléphone dans votre profil.", "Add your phone number to your profile.", "أضف رقم هاتفك في ملفك."],
  ["err_vehicle_blocked", "Ce véhicule a été bloqué par le support.", "This vehicle was blocked by support.", "تم حظر هذه المركبة من طرف الدعم."],
  ["err_too_many_vehicles", "Nombre maximum de véhicules atteint.", "Maximum number of vehicles reached.", "تم بلوغ الحد الأقصى للمركبات."],
  ["err_freight_closed", "Ce trajet est terminé ou annulé.", "This trip is completed or cancelled.", "هذه الرحلة منتهية أو ملغاة."],
  ["err_not_pending", "Cette demande a déjà reçu une réponse.", "This request has already been answered.", "تم الرد على هذا الطلب مسبقًا."],
  ["err_invalid_cities", "Choisissez deux villes différentes de la liste.", "Choose two different cities from the list.", "اختر مدينتين مختلفتين من القائمة."],
  ["err_vehicle_not_found", "Véhicule introuvable.", "Vehicle not found.", "المركبة غير موجودة."],
  ["err_freight_not_found", "Trajet introuvable.", "Trip not found.", "الرحلة غير موجودة."],
].forEach((args) => phrase(...args));
