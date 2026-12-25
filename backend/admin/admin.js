/* GOTRAJET admin panel. Talks to /api/admin/* with the same session cookie as the website. */
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const mad = (n) => `${Number(n || 0).toLocaleString("fr-MA", { maximumFractionDigits: 2 })} MAD`;
const when = (iso) => (iso ? new Date(iso).toLocaleString("fr-MA", { dateStyle: "short", timeStyle: "short" }) : "—");
const badge = (s) => `<span class="badge ${esc(s)}">${esc(LABELS[s] || s)}</span>`;
const LABELS = {
  pending: "En attente", approved: "Approuvé", rejected: "Refusé", requested: "Demandé", paid: "Payé", refunded: "Remboursé",
  open: "Ouvert", resolved: "Résolu", closed: "Fermé", active: "Actif", suspended: "Suspendu",
  awaiting: "En attente", accepted: "Accepté", picked_up: "En route", delivered: "Livré", declined: "Refusé",
  cancelled: "Annulé", expired: "Expiré", held: "Bloqué (séquestre)", frozen: "Gelé (litige)",
  released: "Versé au voyageur", refunded: "Remboursé", id: "Pièce d’identité", photo: "Selfie",
  license: "Permis", vehicle: "Carte grise", refund_sender: "Remboursement expéditeur",
  release_traveler: "Paiement voyageur", bank: "Virement", cash: "Espèces",
  truck: "Camion", honda: "Honda", van: "Utilitaire", paused: "Masqué", blocked: "Bloqué", full: "Complet",
  completed: "Terminé", empty: "Retour à vide", partial: "Place disponible", company: "Entreprise", merchant: "Commerçant",
};
let tab = "overview";
let stats = {};

async function api(path, options = {}) {
  const res = await fetch(path, {
    credentials: "same-origin",
    headers: options.body ? { "Content-Type": "application/json" } : {},
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 403 && data.detail === "admin_2fa_required") {
    show2faSetup();
    throw new Error("auth");
  }
  if (res.status === 401 || res.status === 403) {
    showLogin(res.status === 403 ? (data.detail === "admin_ip_not_allowed" ? "Accès refusé depuis cette adresse IP." : "Ce compte n’a pas accès à l’administration.") : "");
    throw new Error("auth");
  }
  if (!res.ok) throw new Error(data.detail || res.statusText);
  return data;
}
function toast(msg) {
  $("#toast").textContent = msg;
  $("#toast").classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $("#toast").classList.remove("show"), 3000);
}
/* Cloudflare Turnstile on the login form, when the server has a site key */
let tsKey = "", tsWidget = null;
async function mountCaptcha() {
  try { tsKey = (await (await fetch("/api/health")).json()).turnstile || ""; } catch { tsKey = ""; }
  if (!tsKey || tsWidget !== null) return;
  const s = document.createElement("script");
  s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  s.onload = () => (tsWidget = window.turnstile.render("#captcha", { sitekey: tsKey }));
  document.head.appendChild(s);
}
const captchaToken = () => document.querySelector('#captcha [name="cf-turnstile-response"]')?.value || undefined;
const resetCaptcha = () => tsWidget !== null && window.turnstile?.reset(tsWidget);

/* First admin login in production: link an authenticator app (Google Authenticator, Microsoft Authenticator…) */
async function show2faSetup() {
  $("#login-view").hidden = true;
  $("#app-view").hidden = false;
  $("#tabs").hidden = true;
  $("#logout").hidden = false;
  let data;
  try {
    const res = await fetch("/api/admin/2fa/setup", { method: "POST", credentials: "same-origin" });
    data = await res.json();
    if (!res.ok) throw new Error(data.detail);
  } catch (e) {
    $("#panel").innerHTML = `<p class="error">Erreur : ${esc(e.message)}</p>`;
    return;
  }
  $("#panel").innerHTML = `<h2>Activer la double authentification</h2>
    <p>Pour protéger l’argent des utilisateurs, chaque compte admin doit utiliser une application d’authentification.</p>
    <ol><li>Installez <b>Google Authenticator</b> ou <b>Microsoft Authenticator</b> sur votre téléphone.</li>
    <li>Ajoutez un compte avec cette clé : <code style="user-select:all;font-size:16px">${esc(data.secret)}</code><br><small class="muted">ou ouvrez ce lien sur le téléphone : <a href="${esc(data.uri)}">${esc(data.uri)}</a></small></li>
    <li>Entrez le code à 6 chiffres affiché :</li></ol>
    <form id="enable-2fa" class="toolbar"><input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required placeholder="123456" autocomplete="one-time-code"><button>Activer</button></form>
    <p class="muted">Gardez cette clé en lieu sûr : sans le téléphone, seule une autre personne admin pourra vous aider.</p>`;
}

function showLogin(error = "") {
  mountCaptcha();
  $("#tabs").hidden = false;
  $("#login-view").hidden = false;
  $("#app-view").hidden = true;
  $("#logout").hidden = true;
  $("#who").textContent = "";
  $("#login-error").textContent = error;
}
async function start() {
  try {
    const { user } = await api("/api/me");
    if (!user.isAdmin) return showLogin("Ce compte n’a pas accès à l’administration.");
    $("#who").textContent = user.name;
    $("#logout").hidden = false;
    $("#login-view").hidden = true;
    $("#app-view").hidden = false;
    await refreshStats();
    show(tab);
  } catch (e) {
    if (e.message !== "auth") showLogin();
  }
}
async function refreshStats() {
  stats = await api("/api/admin/stats");
  document.querySelectorAll("[data-count]").forEach((b) => (b.textContent = stats[b.dataset.count] || ""));
  $("#mode").textContent = stats.sandbox ? "SANDBOX : paiements simulés" : "LIVE";
  $("#mode").classList.toggle("live", !stats.sandbox);
}
function table(head, rows, empty = "Rien à afficher.") {
  if (!rows.length) return `<p class="empty">${empty}</p>`;
  return `<div class="table-wrap"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}
const act = (label, action, id, cls = "", extra = "") =>
  `<button class="${cls}" data-act="${action}" data-id="${esc(id)}" ${extra}>${label}</button>`;

const VIEWS = {
  async overview() {
    const s = stats, p = s.parcels || {};
    const k = (v, l) => `<div class="kpi"><strong>${v}</strong><small>${l}</small></div>`;
    return `<h2>Vue d’ensemble</h2><div class="kpis">${[
      k(s.users, "Utilisateurs"), k(s.verifiedTravelers, "Voyageurs vérifiés"), k(s.upcomingTrips, "Trajets à venir"),
      k((p.awaiting || 0) + (p.accepted || 0) + (p.picked_up || 0), "Colis en cours"), k(p.delivered || 0, "Colis livrés"),
      k(mad(s.escrowHeld), "Argent en séquestre"), k(mad(s.platformRevenue), "Revenu plateforme"),
      k(s.pendingDocs, "Documents à vérifier"), k(s.openDisputes, "Litiges ouverts"),
      k(`${s.requestedPayouts} · ${mad(s.requestedPayoutsAmount)}`, "Retraits à payer"),
      k(s.pendingCash, "Recharges espèces en attente"), k(s.openTickets, "Tickets support ouverts"),
      k(s.vehicles, "Véhicules dans l’annuaire"), k(s.openFreight, "Retours à vide ouverts"),
      k(s.activePro, "Comptes Pro actifs"), k(mad(s.logisticsRevenue), "Revenu logistique"),
    ].join("")}</div>`;
  },
  async ecom() {
    // E-COM back office (cahier §14) and steering indicators (§16), split Local / National.
    const [d, { settings }] = await Promise.all([api("/api/admin/ecom"), api("/api/admin/ecom/settings")]);
    const pc = (r) => `${Math.round((r || 0) * 1000) / 10} %`;
    const ROWS = [
      ["Demandes publiées", (s) => s.requests], ["Demandes ouvertes", (s) => s.open],
      ["Avec au moins une offre", (s) => pc(s.withOfferRate)], ["Offres → réservations", (s) => pc(s.conversionRate)],
      ["Délai moyen avant 1re offre", (s) => (s.avgHoursToFirstOffer == null ? "—" : `${s.avgHoursToFirstOffer} h`)],
      ["Offres par demande", (s) => s.avgOffersPerRequest], ["Livraisons réussies", (s) => s.delivered],
      ["Taux de livraison", (s) => pc(s.deliveryRate)], ["Livraisons en retard", (s) => s.late],
      ["Annulées / expirées / retirées", (s) => pc(s.cancelRate)], ["Remboursements après réservation", (s) => pc(s.refundRate)],
      ["Volume livré", (s) => mad(s.volume)], ["Bloqué pendant le délai de réclamation", (s) => mad(s.heldAfterDelivery)],
      ["Commission GOTRAJET (transactions clôturées)", (s) => mad(s.commission)],
      ["Note moyenne des voyageurs", (s) => (s.avgRating == null ? "—" : `${s.avgRating} ★ (${s.ratings})`)],
      ["Clients revenus (2 demandes ou plus)", (s) => pc(s.reuseRate)],
    ];
    const k = d.kpis;
    const STAGES = { published: "Publiée", offersReceived: "Offres reçues", pickupPlanned: "Collecte planifiée", inTransit: "En transport",
      arriving: "En livraison", delivered: "Livrée · délai de réclamation", closed: "Clôturée", cancelled: "Annulée", expired: "Expirée",
      dispute: "Litige", refunded: "Remboursée", removed: "Retirée (modération)" };
    const flags = (r) => [r.openReports ? `<span class="badge rejected">${r.openReports} signalement(s)</span>` : r.reports ? `<small>${r.reports} signalement(s) traité(s)</small>` : "",
      r.duplicate ? `<span class="badge pending">Doublon</span>` : "", r.late ? `<span class="badge frozen">En retard</span>` : ""].join(" ");
    const row = (r) => `<tr><td>${when(r.createdAt)}</td><td><b>${esc(r.id)}</b><small>${esc(r.content)}</small></td><td>${r.market === "local" ? "Local" : "National"}</td><td>${esc(r.from)} → ${esc(r.to)}<small>${esc(r.date)}</small></td><td>${esc(r.sender.name)}</td><td>${mad(r.cap)}</td><td>${r.offers}</td><td>${esc(STAGES[r.stage] || r.stage)}${r.parcelId ? `<small>Colis #${esc(r.parcelId)}</small>` : ""}</td><td>${flags(r) || "—"}</td><td class="actions">${r.status === "open" ? act("Retirer", "ecom-remove", r.id, "danger") : ""}</td></tr>`;
    const HEAD = ["Date", "Demande", "Marché", "Trajet", "Expéditeur", "Plafond", "Offres", "Étape", "Alertes", "Actions"];
    const todo = d.requests.filter((r) => r.openReports || r.duplicate || r.late);
    const field = (s) => `<tr><td>${esc(s.label)}<small><code>${esc(s.key)}</code></small></td><td><input name="${esc(s.key)}" type="number" step="any" min="${s.min}" max="${s.max}" value="${esc(s.value ?? "")}" aria-label="${esc(s.label)}"></td><td>${esc(s.default ?? "—")}</td><td>${s.saved ? `Modifié ${when(s.updatedAt)} ${act("Rétablir", "setting-reset", s.key, "ghost")}` : "<small>Valeur par défaut</small>"}</td></tr>`;
    return `<h2>E-COM · indicateurs</h2>` +
      table(["Indicateur", "Total", "Local", "National"], ROWS.map(([l, f]) =>
        `<tr><td>${l}</td><td><b>${esc(f(k.all))}</b></td><td>${esc(f(k.local))}</td><td>${esc(f(k.national))}</td></tr>`)) +
      `<p class="muted">Voyageurs : ${d.travelers.registered} inscrits (trajet ou offre), dont ${d.travelers.verified} vérifiés. Trajets publiés : ${d.trips.published.local} en ville · ${d.trips.published.national} entre villes (actifs : ${d.trips.active.local} · ${d.trips.active.national}).</p>` +
      `<h2>Activité par ville de départ</h2>` +
      table(["Ville", "Demandes", "Local", "National", "Livrées", "Volume livré"], d.cities.map((c) =>
        `<tr><td>${esc(c.city)}</td><td>${c.requests}</td><td>${c.local}</td><td>${c.national}</td><td>${c.delivered}</td><td>${mad(c.volume)}</td></tr>`), "Aucune demande.") +
      `<h2>À traiter</h2><p class="muted">Demandes signalées par des voyageurs, doublons d’un même client et livraisons en retard. « Retirer » ferme une demande encore ouverte (rien n’a été payé) et prévient le client et les voyageurs ; une demande réservée passe par les litiges.</p>` +
      table(HEAD, todo.map(row), "Rien à traiter.") +
      `<h2>Paramètres E-COM</h2><p class="muted">Barème du plafond, commissions, preuve de livraison et délai de réclamation. Une valeur modifiée ici remplace la variable d’environnement ; les montants restent illustratifs tant que GOTRAJET ne les a pas validés. Chaque changement est inscrit au journal.</p>` +
      `<form id="ecom-settings">${table(["Paramètre", "Valeur", "Défaut", "État"], settings.map(field))}<button>Enregistrer les modifications</button></form>` +
      `<h2>Dernières demandes</h2>` + table(HEAD, d.requests.map(row), "Aucune demande E-COM.");
  },
  async docs() {
    const { docs } = await api("/api/admin/docs?status=" + (VIEWS.docFilter || "pending"));
    return `<h2>Vérification d’identité</h2><div class="toolbar"><select id="doc-filter">${["pending", "approved", "rejected", "all"].map((s) => `<option value="${s}" ${s === (VIEWS.docFilter || "pending") ? "selected" : ""}>${LABELS[s] || "Tous"}</option>`).join("")}</select><span class="muted">Comparez la pièce d’identité et le selfie avant d’approuver. Un voyageur peut publier quand son téléphone, sa pièce d’identité et son selfie sont validés.</span></div>` +
      table(["Utilisateur", "Document", "Téléphone", "Statut", "Envoyé", "Actions"], docs.map((d) =>
        `<tr><td><b>${esc(d.userName)}</b><small>${esc(d.userEmail)}</small></td><td>${badge(d.kind)}</td><td>${esc(d.phone)}<small>${d.phoneVerified ? "SMS vérifié" : "SMS non vérifié"}</small></td><td>${badge(d.status)}${d.note ? `<small>${esc(d.note)}</small>` : ""}</td><td>${when(d.createdAt)}</td><td class="actions">${act("Voir", "doc-view", d.id, "ghost", `data-type="${esc(d.contentType)}"`)}${d.status === "pending" ? act("Approuver", "doc-approve", d.id, "ok") + act("Refuser", "doc-reject", d.id, "danger") : ""}</td></tr>`), "Aucun document en attente.");
  },
  async disputes() {
    const { disputes } = await api("/api/admin/disputes");
    return `<h2>Litiges</h2><p class="muted">L’argent d’un colis en litige est gelé. Choisissez de rembourser l’expéditeur ou de payer le voyageur.</p>` +
      table(["Colis", "Ouvert par", "Motif", "Montant", "Statut", "Actions"], disputes.map((d) =>
        `<tr><td><b>#${esc(d.parcelId)}</b><small>${esc(d.route)}</small><small>${esc(d.sender)} → ${esc(d.traveler)}</small></td><td>${esc(d.openedBy)}<small>${when(d.createdAt)}</small></td><td>${esc(d.reason)}</td><td>${mad(d.amount)}<small>${badge(d.parcelStatus)} ${badge(d.escrow)}</small></td><td>${badge(d.status)}${d.resolution ? `<small>${esc(LABELS[d.resolution])}</small>` : ""}${d.adminNote ? `<small>${esc(d.adminNote)}</small>` : ""}</td><td class="actions">${d.status === "open" ? act("Rembourser l’expéditeur", "dispute-refund", d.id, "danger") + act("Payer le voyageur", "dispute-release", d.id, "ok") : ""}</td></tr>`), "Aucun litige.");
  },
  async payouts() {
    const { payouts } = await api("/api/admin/payouts");
    return `<h2>Retraits des voyageurs</h2><p class="muted">Faites le virement ou le paiement en agence, puis marquez « Payé ». « Refuser » recrédite le solde du voyageur.</p>` +
      table(["Voyageur", "Montant", "Mode", "Coordonnées", "Statut", "Actions"], payouts.map((p) =>
        `<tr><td><b>${esc(p.userName)}</b><small>${esc(p.phone)}</small><small>${when(p.createdAt)}</small></td><td><b>${mad(p.amount)}</b></td><td>${badge(p.method)}</td><td>${esc(p.details) || "—"}</td><td>${badge(p.status)}</td><td class="actions">${p.status === "requested" ? act("Marquer payé", "payout-paid", p.id, "ok") + act("Refuser", "payout-reject", p.id, "danger") : ""}</td></tr>`), "Aucune demande de retrait.");
  },
  async claims() {
    const { claims } = await api("/api/admin/cancel-claims");
    return `<h2>Réclamations sur frais d’annulation</h2><p class="muted">Un voyageur qui annule un colis accepté paie des frais (2 % par défaut, 30 annulations max. par mois). S’il conteste, lisez le motif : « Rembourser » lui rend les frais, « Refuser » les maintient. Le voyageur voit votre réponse.</p>` +
      table(["Voyageur", "Colis", "Frais", "Motif", "Statut", "Actions"], claims.map((c) =>
        `<tr><td><b>${esc(c.traveler)}</b><small>${esc(c.phone)}</small><small>${esc(c.cancelsThisMonth)} annulation(s) ce mois</small></td><td><b>#${esc(c.parcelId)}</b><small>${esc(c.route)}</small><small>${when(c.createdAt)}</small></td><td><b>${mad(c.fee)}</b></td><td>${esc(c.claimReason)}</td><td>${badge(c.claimStatus)}${c.claimAnswer ? `<small>${esc(c.claimAnswer)}</small>` : ""}</td><td class="actions">${c.claimStatus === "pending" ? act("Rembourser", "claim-refund", c.id, "ok") + act("Refuser", "claim-reject", c.id, "danger") : ""}</td></tr>`), "Aucune réclamation.");
  },
  async parcels() {
    const f = VIEWS.parcelFilter || "all";
    const { parcels } = await api("/api/admin/parcels?status=" + f);
    return `<h2>Colis</h2><div class="toolbar"><select id="parcel-filter">${["all", "awaiting", "accepted", "picked_up", "delivered", "declined", "cancelled"].map((s) => `<option value="${s}" ${s === f ? "selected" : ""}>${LABELS[s] || "Tous"}</option>`).join("")}</select></div>` +
      table(["Colis", "Trajet", "Expéditeur → Voyageur", "Prix", "Statut", "Argent"], parcels.map((p) =>
        `<tr><td><b>#${esc(p.id)}</b><small>${esc(p.content)} · ${esc(p.weight)} kg</small><small>${when(p.createdAt)}</small></td><td>${esc(p.from)} → ${esc(p.to)}<small>${esc(p.date)} ${esc(p.time)}</small></td><td>${esc(p.senderName)} → ${esc(p.travelerName)}<small>Destinataire : ${esc(p.recipient)} ${esc(p.recipientPhone)}</small></td><td>${mad(p.price)}<small>${esc(p.payment)}${p.insurance ? " · assuré" : ""}</small></td><td>${badge(p.rawStatus)}${p.dispute ? `<small>Litige : ${esc(LABELS[p.dispute.status])}</small>` : ""}</td><td>${badge(p.escrow)}</td></tr>`), "Aucun colis.");
  },
  async logistics() {
    const { vehicles, freight, passes } = await api("/api/admin/logistics");
    return `<h2>Déménagement & logistique</h2><p class="muted">Annuaire des transporteurs (contacts payants pour les entreprises et commerçants) et retours à vide. Bloquer un véhicule le retire de l’annuaire et rend ses trajets indisponibles.</p>` +
      `<h3>Véhicules</h3>` + table(["Véhicule", "Transporteur", "Base", "Tarifs directs", "Contacts vus", "Statut", "Actions"], vehicles.map((v) =>
        `<tr><td><b>${esc(LABELS[v.type] || v.type)}</b><small>${esc(v.model)} · ${esc(v.capacityKg)} kg</small></td><td>${esc(v.owner)}<small>${esc(v.ownerEmail)}</small><small>${esc(v.phone)}</small></td><td>${esc(v.baseCity)}</td><td>${mad(v.dayRate)} / jour<small>${mad(v.kmRate)} / km</small></td><td>${esc(v.views)}</td><td>${badge(v.status)}</td><td class="actions">${v.status === "blocked" ? act("Débloquer", "vehicle-activate", v.id, "ok") : act("Bloquer", "vehicle-block", v.id, "danger")}</td></tr>`), "Aucun véhicule.") +
      `<h3>Retours à vide</h3>` + table(["Trajet", "Transporteur", "Véhicule", "Place", "Prix", "Demandes", "Statut"], freight.map((f) =>
        `<tr><td><b>${esc(f.route)}</b><small>${esc(f.date)}</small></td><td>${esc(f.carrier)}</td><td>${esc(f.vehicle)}<small>${esc(LABELS[f.kind] || f.kind)}</small></td><td>${esc(f.freeKg)} kg</td><td>${mad(f.price)}</td><td>${esc(f.requests)}</td><td>${badge(f.status)}</td></tr>`), "Aucun trajet.") +
      `<h3>Accès GOTRAJET Pro</h3>` + table(["Client", "Entreprise", "ICE", "Montant", "Période", "Statut"], passes.map((p) =>
        `<tr><td>${esc(p.user)}<small>${esc(p.email)}</small></td><td><b>${esc(p.company)}</b><small>${esc(LABELS[p.activity] || p.activity)}</small></td><td>${esc(p.ice) || "—"}</td><td>${mad(p.amount)}</td><td>${when(p.startsAt)}<small>→ ${when(p.endsAt)}</small></td><td>${badge(p.active ? "active" : "expired")}</td></tr>`), "Aucun accès Pro.");
  },
  async users() {
    const q = VIEWS.userQuery || "";
    const { users } = await api("/api/admin/users?q=" + encodeURIComponent(q));
    const v = (s) => ({ verified: "✓", inReview: "…", rejected: "✗", missing: "—" })[s] || "—";
    return `<h2>Utilisateurs</h2><form class="toolbar" id="user-search"><input name="q" value="${esc(q)}" placeholder="Nom, e-mail ou téléphone"><button>Rechercher</button></form>` +
      table(["Nom", "Contact", "Vérification (tél · CIN · selfie)", "Note", "Statut", "Actions"], users.map((u) =>
        `<tr><td><b>${esc(u.name)}</b>${u.isAdmin ? " <span class='badge'>admin</span>" : ""}<small>Inscrit ${when(u.createdAt)}</small></td><td>${esc(u.email)}<small>${esc(u.phone)}</small></td><td>${v(u.verification.phone)} · ${v(u.verification.id)} · ${v(u.verification.photo)}${u.verifiedTraveler ? "<small>Voyageur vérifié</small>" : ""}</td><td>${u.reviews ? `${u.rating} ★ (${u.reviews})` : "—"}</td><td>${badge(u.status)}</td><td class="actions">${u.isAdmin ? "" : u.status === "active" ? act("Suspendre", "user-suspend", u.id, "danger") : act("Réactiver", "user-activate", u.id, "ok")}</td></tr>`), "Aucun utilisateur.");
  },
  async cash() {
    const { topups } = await api("/api/admin/cash-topups");
    return `<h2>Recharges en espèces</h2><p class="muted">${stats.sandbox ? "Mode sandbox : les paiements sont simulés depuis l’application." : "Les paiements sont confirmés par le webhook signé de l’agence."}</p>` +
      table(["Utilisateur", "Réseau", "Référence", "Montant", "Statut", "Dates"], topups.map((c) =>
        `<tr><td>${esc(c.userName)}</td><td>${esc(c.network)}</td><td><code>${esc(c.ref)}</code>${c.agencyTxn ? `<small>Agence : ${esc(c.agencyTxn)}</small>` : ""}</td><td>${mad(c.amount)}</td><td>${badge(c.status)}</td><td>${when(new Date(c.created).toISOString())}<small>Expire ${when(new Date(c.expires).toISOString())}</small></td></tr>`), "Aucune recharge.");
  },
  async tickets() {
    const { tickets } = await api("/api/admin/tickets");
    return `<h2>Support</h2>` + table(["Utilisateur", "Sujet", "Message", "Statut", "Date", "Actions"], tickets.map((t) =>
      `<tr><td><b>${esc(t.userName)}</b><small>${esc(t.userEmail)}</small></td><td>${esc(t.topic)}<small>${esc(t.subject)}</small></td><td>${esc(t.message)}</td><td>${badge(t.status)}</td><td>${when(t.createdAt)}</td><td class="actions">${t.status === "open" ? act("Fermer", "ticket-close", t.id, "ghost") : ""}</td></tr>`), "Aucun ticket.");
  },
  async audit() {
    const { entries } = await api("/api/admin/audit");
    return `<h2>Journal des actions</h2>` + table(["Date", "Admin", "Action", "Cible", "Note"], entries.map((e) =>
      `<tr><td>${when(e.at)}</td><td>${esc(e.admin)}</td><td>${esc(e.action)}</td><td>${esc(e.target)}</td><td>${esc(e.detail)}</td></tr>`), "Aucune action enregistrée.");
  },
};

/* Zones and rates, reports and CSV exports (GOTRAJET CARGO spec, admin) */
const CITY_LIST = ["Casablanca", "Rabat", "Marrakech", "Agadir", "Fès", "Tanger", "Oujda", "Meknès"];
const isoDay = (d) => d.toISOString().slice(0, 10);
VIEWS.tariffs = async () => {
  const { rules } = await api("/api/admin/price-rules");
  const route = (r) => (r.from ? `${esc(r.from)} ↔ ${esc(r.to)}` : "<b>Par défaut</b> <small>tous les trajets sans règle</small>");
  const cities = CITY_LIST.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
  return `<h2>Zones et tarifs</h2>
    <p class="muted">Prix conseillé = base + prix au km × distance routière, gardé entre le minimum et le maximum. Il sert aux conseils de prix affichés aux voyageurs et aux expéditeurs ; chaque voyageur reste libre de son prix. Une règle de trajet (dans les deux sens) passe avant la règle par défaut. Sans règle : 25 MAD + 0,22 MAD/km.</p>
    ${table(["Trajet", "Base", "Par km", "Min", "Max", "Modifié", ""], rules.map((r) =>
      `<tr><td>${route(r)}</td><td>${mad(r.base)}</td><td>${mad(r.perKm)}</td><td>${mad(r.min)}</td><td>${mad(r.max)}</td><td>${when(r.updatedAt)}</td><td class="actions">${act("Modifier", "rule-edit", r.id, "ghost", `data-rule='${esc(JSON.stringify(r))}'`)}${act("Supprimer", "rule-delete", r.id, "danger")}</td></tr>`), "Aucune règle : le calcul par défaut s’applique.")}
    <h3>Ajouter ou modifier une règle</h3>
    <form id="rule-form" class="rule-form">
      <label>Départ<select name="from"><option value="">— Par défaut —</option>${cities}</select></label>
      <label>Arrivée<select name="to"><option value="">— Par défaut —</option>${cities}</select></label>
      <label>Base (MAD)<input name="base" type="number" min="0" max="5000" step="0.5" value="25" required></label>
      <label>Par km (MAD)<input name="perKm" type="number" min="0" max="50" step="0.01" value="0.22" required></label>
      <label>Minimum (MAD)<input name="min" type="number" min="0" max="5000" step="1" value="10" required></label>
      <label>Maximum (MAD)<input name="max" type="number" min="1" max="20000" step="1" value="2000" required></label>
      <button>Enregistrer</button>
    </form>`;
};
/* Demo members and their history (backend/app/demo.py): see, load, remove */
VIEWS.demo = async () => {
  const d = await api("/api/admin/demo-data");
  const KIND = { sender: "Expéditeur", traveler: "Voyageur", merchant: "Commerçant", courier: "Livreur", carrier: "Transporteur", company: "Entreprise" };
  const k = (v, l) => `<div class="kpi"><strong>${v}</strong><small>${l}</small></div>`;
  const state = d.loaded ? "<span class=\"badge approved\">Chargées</span>" : d.removed ? "<span class=\"badge rejected\">Retirées</span>" : "<span class=\"badge pending\">Non chargées</span>";
  return `<h2>Données de démo ${state}</h2>
    <p class="muted">Une cinquantaine de membres fictifs de chaque type (expéditeurs, voyageurs, commerçants, livreurs, transporteurs, entreprises) avec des mois d’historique : trajets, colis à toutes les étapes, conversations, avis, demandes E-COM et offres, commandes de boutique, retours à vide, portefeuilles. Leurs e-mails finissent par <code>@${esc(d.domain)}</code> et leurs identifiants commencent par <code>U0</code> : « Retirer » supprime exactement ces comptes et tout ce qui s’y rattache, rien d’autre. Jamais en production.</p>
    ${d.loaded ? `<div class="kpis">${[k(d.users, "Comptes"), k(d.trips, "Trajets"), k(d.parcels, "Colis"), k(d.messages, "Messages"), k(d.reviews, "Avis")].join("")}</div>
    <h3>Se connecter comme un membre</h3><p class="muted">Mot de passe de tous les comptes de démo : <code>${esc(d.password)}</code></p>
    ${table(["Type", "Nom", "E-mail"], d.accounts.map((a) => `<tr><td>${esc(KIND[a.kind] || a.kind)}</td><td>${esc(a.name)}</td><td><code>${esc(a.email)}</code></td></tr>`))}` : ""}
    <div class="toolbar" style="margin-top:16px">${d.loaded ? act("Retirer les données de démo", "demo-remove", "demo", "danger") : d.allowed ? act("Charger les données de démo", "demo-load", "demo") : "<span class=\"muted\">Désactivé en production.</span>"}</div>`;
};
VIEWS.reports = async () => {
  const to = VIEWS.reportTo || isoDay(new Date());
  const from = VIEWS.reportFrom || isoDay(new Date(Date.now() - 29 * 86400000));
  const r = await api(`/api/admin/reports?from=${from}&to=${to}`);
  const k = (v, l) => `<div class="kpi"><strong>${v}</strong><small>${l}</small></div>`;
  const q = `from=${r.from}&to=${r.to}`;
  const top = Math.max(1, ...r.days.map((d) => d.shipments));
  return `<h2>Rapports</h2>
    <form id="report-period" class="toolbar"><label>Du<input type="date" name="from" value="${esc(r.from)}" required></label><label>Au<input type="date" name="to" value="${esc(r.to)}" required></label><button>Afficher</button></form>
    <div class="kpis">${[k(r.shipments, "Expéditions"), k(r.delivered, "Livrées"), k(r.cancelled, "Annulées ou refusées"), k(mad(r.amount), "Montant des expéditions"), k(mad(r.platformRevenue), "Revenu plateforme")].join("")}</div>
    <div class="toolbar report-exports"><b>Exporter (CSV) :</b><a class="btn-link" href="/api/admin/export/parcels.csv?${q}">Expéditions</a><a class="btn-link" href="/api/admin/export/ledger.csv?${q}">Mouvements d’argent</a><a class="btn-link" href="/api/admin/export/routes.csv?${q}">Trajets</a></div>
    ${r.days.length ? `<h3>Expéditions par jour</h3><div class="bars" role="img" aria-label="Expéditions par jour">${r.days.map((d) => `<span title="${esc(d.day)} : ${d.shipments}" style="height:${Math.round((d.shipments / top) * 100)}%"></span>`).join("")}</div>` : ""}
    <h3>Par trajet</h3>
    ${table(["Trajet", "Expéditions", "Livrées", "Annulées", "Montant"], r.routes.map((x) =>
      `<tr><td>${esc(x.route)}</td><td>${x.shipments}</td><td>${x.delivered}</td><td>${x.cancelled}</td><td>${mad(x.amount)}</td></tr>`), "Aucune expédition sur la période.")}`;
};

async function show(name) {
  tab = name;
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  $("#panel").innerHTML = `<p class="muted">Chargement…</p>`;
  try {
    $("#panel").innerHTML = await VIEWS[name]();
  } catch (e) {
    if (e.message !== "auth") $("#panel").innerHTML = `<p class="error">Erreur : ${esc(e.message)}</p>`;
  }
}

const ACTIONS = {
  "doc-view": (b) => {
    const url = `/api/admin/docs/${encodeURIComponent(b.dataset.id)}/file`;
    $("#viewer-body").innerHTML = b.dataset.type === "application/pdf" ? `<iframe src="${url}" title="Document"></iframe>` : `<img src="${url}" alt="Document d’identité">`;
    $("#viewer").showModal();
  },
  "doc-approve": (b) => post(`/api/admin/docs/${b.dataset.id}/approve`, {}, "Document approuvé"),
  "doc-reject": (b) => withNote("Motif du refus (envoyé à l’utilisateur) :", (note) => post(`/api/admin/docs/${b.dataset.id}/reject`, { note }, "Document refusé")),
  "dispute-refund": (b) => withNote("Note interne :", (note) => post(`/api/admin/disputes/${b.dataset.id}/resolve`, { resolution: "refund_sender", note }, "Expéditeur remboursé")),
  "dispute-release": (b) => withNote("Note interne :", (note) => post(`/api/admin/disputes/${b.dataset.id}/resolve`, { resolution: "release_traveler", note }, "Voyageur payé")),
  "payout-paid": (b) => withNote("Référence du virement / reçu agence :", (note) => post(`/api/admin/payouts/${b.dataset.id}/paid`, { note }, "Retrait marqué payé")),
  "claim-refund": (b) => withNote("Réponse au voyageur :", (note) => post(`/api/admin/cancel-claims/${b.dataset.id}/refund`, { note }, "Frais remboursés au voyageur")),
  "claim-reject": (b) => withNote("Motif du refus (visible par le voyageur) :", (note) => post(`/api/admin/cancel-claims/${b.dataset.id}/reject`, { note }, "Réclamation refusée")),
  "payout-reject": (b) => withNote("Motif du refus :", (note) => post(`/api/admin/payouts/${b.dataset.id}/reject`, { note }, "Retrait refusé, solde recrédité")),
  "user-suspend": (b) => withNote("Motif de la suspension :", (note) => post(`/api/admin/users/${b.dataset.id}/suspend`, { note }, "Compte suspendu")),
  "user-activate": (b) => post(`/api/admin/users/${b.dataset.id}/activate`, {}, "Compte réactivé"),
  "vehicle-block": (b) => withNote("Motif du blocage :", (note) => post(`/api/admin/vehicles/${b.dataset.id}/block`, { note }, "Véhicule bloqué")),
  "vehicle-activate": (b) => post(`/api/admin/vehicles/${b.dataset.id}/activate`, {}, "Véhicule débloqué"),
  "ticket-close": (b) => post(`/api/admin/tickets/${b.dataset.id}/close`, {}, "Ticket fermé"),
  "ecom-remove": (b) => withNote("Motif du retrait (envoyé au client) :", (note) => post(`/api/admin/ecom/requests/${b.dataset.id}/remove`, { note }, "Demande retirée")),
  "rule-edit": (b) => {
    const r = JSON.parse(b.dataset.rule);
    const f = $("#rule-form");
    f.from.value = r.from; f.to.value = r.to; f.base.value = r.base; f.perKm.value = r.perKm; f.min.value = r.min; f.max.value = r.max;
    f.scrollIntoView({ behavior: "smooth", block: "center" });
  },
  "rule-delete": async (b) => {
    if (!window.confirm("Supprimer cette règle ?")) return;
    try {
      await api(`/api/admin/price-rules/${b.dataset.id}`, { method: "DELETE" });
      toast("Règle supprimée");
      await show(tab);
    } catch (e) {
      if (e.message !== "auth") toast("Erreur : " + e.message);
    }
  },
  "demo-load": async () => {
    try {
      await api("/api/admin/demo-data", { method: "POST" });
      toast("Données de démo chargées");
      await refreshStats();
      await show(tab);
    } catch (e) {
      if (e.message !== "auth") toast("Erreur : " + e.message);
    }
  },
  "demo-remove": async () => {
    if (!window.confirm("Supprimer tous les comptes de démo et leur historique ? Elles ne reviendront pas d’elles-mêmes.")) return;
    try {
      await api("/api/admin/demo-data", { method: "DELETE" });
      toast("Données de démo retirées");
      await refreshStats();
      await show(tab);
    } catch (e) {
      if (e.message !== "auth") toast("Erreur : " + e.message);
    }
  },
  "setting-reset": (b) => post("/api/admin/ecom/settings", { values: { [b.dataset.id]: null } }, "Valeur par défaut rétablie"),
};
function withNote(question, fn) {
  const note = window.prompt(question, "");
  if (note !== null) fn(note.trim());
}
async function post(path, body, done) {
  try {
    await api(path, { method: "POST", body });
    toast(done);
    await refreshStats();
    await show(tab);
  } catch (e) {
    if (e.message !== "auth") toast("Erreur : " + e.message);
  }
}

document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-tab]");
  if (t) return show(t.dataset.tab);
  const a = e.target.closest("[data-act]");
  if (a) ACTIONS[a.dataset.act]?.(a);
});
document.addEventListener("change", (e) => {
  if (e.target.id === "doc-filter") { VIEWS.docFilter = e.target.value; show("docs"); }
  if (e.target.id === "parcel-filter") { VIEWS.parcelFilter = e.target.value; show("parcels"); }
});
document.addEventListener("submit", async (e) => {
  if (e.target.id === "ecom-settings") {
    // only the values the admin changed are sent
    e.preventDefault();
    const values = {};
    e.target.querySelectorAll("input[name]").forEach((i) => {
      if (i.value !== "" && i.value !== i.defaultValue) values[i.name] = Number(i.value);
    });
    if (!Object.keys(values).length) return toast("Aucune modification.");
    return post("/api/admin/ecom/settings", { values }, "Paramètres enregistrés");
  }
  if (e.target.id === "rule-form") {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    if (Boolean(d.from) !== Boolean(d.to) || (d.from && d.from === d.to)) return toast("Choisissez deux villes différentes, ou aucune pour la règle par défaut.");
    if (Number(d.min) > Number(d.max)) return toast("Le minimum dépasse le maximum.");
    return post("/api/admin/price-rules", { from: d.from, to: d.to, base: Number(d.base), perKm: Number(d.perKm), min: Number(d.min), max: Number(d.max) }, "Règle enregistrée");
  }
  if (e.target.id === "report-period") {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    if (d.from > d.to) return toast("La date de début est après la date de fin.");
    VIEWS.reportFrom = d.from;
    VIEWS.reportTo = d.to;
    return show("reports");
  }
  if (e.target.id === "user-search") {
    e.preventDefault();
    VIEWS.userQuery = new FormData(e.target).get("q");
    show("users");
  }
  if (e.target.id === "login") {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    const body = { email: d.email, password: d.password, otp: d.otp || undefined, captcha: captchaToken() };
    const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))).detail;
      resetCaptcha();
      if (err === "otp_required") {
        $("#otp-row").hidden = false;
        $("#login [name=otp]").required = true;
        $("#login [name=otp]").focus();
        $("#login-error").textContent = "Entrez le code de votre application d’authentification.";
        return;
      }
      $("#login-error").textContent = {
        too_many_attempts: "Trop d’essais, réessayez dans 15 minutes.",
        wrong_otp: "Code de sécurité incorrect.",
        captcha_required: "Merci de valider la vérification anti-robot.",
        captcha_failed: "Vérification anti-robot échouée, réessayez.",
        account_suspended: "Compte suspendu.",
      }[err] || "E-mail ou mot de passe incorrect.";
      return;
    }
    $("#login").reset();
    $("#otp-row").hidden = true;
    start();
  }
  if (e.target.id === "enable-2fa") {
    e.preventDefault();
    const code = new FormData(e.target).get("code");
    const res = await fetch("/api/admin/2fa/enable", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    if (!res.ok) return toast("Code incorrect, réessayez avec le code actuel.");
    toast("Double authentification activée. Reconnectez-vous avec votre code.");
    showLogin("Double authentification activée : reconnectez-vous avec le code de l’application.");
  }
});
$("#logout").addEventListener("click", async () => {
  await fetch("/api/auth/logout", { method: "POST" });
  showLogin();
});
setInterval(() => { if (!$("#app-view").hidden && document.visibilityState === "visible") refreshStats().catch(() => {}); }, 30000);
start();
