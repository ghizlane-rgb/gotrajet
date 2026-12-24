/* GOTRAJET — wallet summary and splash screen from the GOTRAJET CARGO specification (§ 8 payments, § 11 splash).
   Added on top of the existing pages, nothing is removed:
   - wallet: what is held in escrow, what was received, the fees and commissions paid, the refunds; the history can be
     filtered by type; a link to withdraw for travellers. Works on the same transactions in the demo and with the backend;
   - splash screen: logo, a parcel on the road and the slogan, once per visit, skipped when motion is reduced.
   Loaded after proof.js. */
(() => {
  [
    ["wlSummary", "Résumé du portefeuille", "Wallet summary", "ملخص المحفظة"],
    ["wlHeld", "Bloqué en séquestre", "Held in escrow", "محجوز في الضمان"],
    ["wlHeldSub", "Payé pour vos expéditions en cours, versé au transporteur à la livraison.", "Paid for your shipments in progress, released to the traveller on delivery.", "مدفوع لإرسالياتك الجارية، يُحوَّل إلى الناقل عند التسليم."],
    ["wlReceived", "Reçu", "Received", "المستلم"],
    ["wlReceivedSub", "Gains libérés après livraison.", "Earnings released after delivery.", "أرباح محررة بعد التسليم."],
    ["wlFees", "Frais et commissions", "Fees and commissions", "الرسوم والعمولات"],
    ["wlFeesSub", "Abonnement, frais d'annulation, services.", "Subscription, cancellation fees, services.", "الاشتراك ورسوم الإلغاء والخدمات."],
    ["wlRefunds", "Remboursements", "Refunds", "المبالغ المستردة"],
    ["wlRefundsSub", "Rendu sur votre solde.", "Returned to your balance.", "أُعيد إلى رصيدك."],
    ["wlF_all", "Tout", "All", "الكل"],
    ["wlF_topup", "Recharges", "Top-ups", "الشحن"],
    ["wlF_payment", "Paiements", "Payments", "المدفوعات"],
    ["wlF_earning", "Gains", "Earnings", "الأرباح"],
    ["wlF_payout", "Retraits", "Withdrawals", "السحوبات"],
    ["wlF_refund", "Remboursements", "Refunds", "المبالغ المستردة"],
    ["wlNone", "Aucune opération de ce type.", "No transaction of this type.", "لا توجد عمليات من هذا النوع."],
    ["wlWithdraw", "Retirer mes gains", "Withdraw my earnings", "سحب أرباحي"],
    ["wlFilterBy", "Filtrer l'historique", "Filter the history", "تصفية السجل"],
    ["splashSlogan", "Votre colis, notre priorité !", "Your parcel, our priority!", "طردك، أولويتنا!"],
    ["splashLoading", "Chargement de GOTRAJET", "Loading GOTRAJET", "جارٍ تحميل GOTRAJET"],
  ].forEach(([k, fr, en, ar]) => phrase(k, fr, en, ar));

  /* ---------- Wallet ---------- */
  const TYPES = {
    topup: ["topup", "topupCash"],
    payment: ["reservation", "shopFeeTx", "subscriptionFee", "cancelFee", "logisticsProFee", "contactUnlockFee", "guaranteeLockTx"],
    earning: ["earning", "shopPayoutTx", "codCollectedTx", "guaranteeReleaseTx"],
    payout: ["payout"],
    refund: ["refund", "cancelFeeRefund", "shopRefundTx"],
  };
  const FEES = ["subscriptionFee", "cancelFee", "shopFeeTx", "logisticsProFee", "contactUnlockFee"];
  const typeOf = (key) => Object.keys(TYPES).find((k) => TYPES[k].includes(key)) || "other";
  let walletType = "all";
  const sum = (list) => list.reduce((s, x) => s + (Number(x) || 0), 0);

  function summary() {
    const txs = state.transactions || [];
    // Escrow: the price of the sender's shipments not delivered yet (the wallet pays them when booking)
    const held = sum((allParcels() || []).filter((p) => ["awaiting", "reserved", "transit"].includes(p.status) && p.payment !== "cash").map((p) => p.price));
    const received = sum(txs.filter((x) => TYPES.earning.includes(x.key) && x.amount > 0).map((x) => x.amount));
    const fees = Math.abs(sum(txs.filter((x) => FEES.includes(x.key) && x.amount < 0).map((x) => x.amount)));
    const refunds = sum(txs.filter((x) => TYPES.refund.includes(x.key) && x.amount > 0).map((x) => x.amount));
    const card = (ic, value, label, sub, tone = "") =>
      `<div class="wl-card ${tone}"><span class="wl-icon">${icon(ic)}</span><div><small>${t(label)}</small><strong>${money(value)}</strong><p class="muted">${t(sub)}</p></div></div>`;
    return `<section class="panel wl-summary" aria-label="${esc(t("wlSummary"))}"><h2>${t("wlSummary")}</h2><div class="wl-grid">${card("shield", held, "wlHeld", "wlHeldSub", "blue")}${card("check", received, "wlReceived", "wlReceivedSub", "green")}${card("alert", fees, "wlFees", "wlFeesSub", "orange")}${card("arrow", refunds, "wlRefunds", "wlRefundsSub")}</div></section>`;
  }
  function chips(all) {
    const chip = (k) => {
      const n = k === "all" ? all.length : all.filter((x) => typeOf(x.key) === k).length;
      return `<button type="button" class="cg-chip ${walletType === k ? "active" : ""}" data-action="wl-type" data-value="${k}" aria-pressed="${walletType === k}">${t("wlF_" + k)}${n ? ` <em>${n}</em>` : ""}</button>`;
    };
    return `<div class="cg-chips wl-chips" role="group" aria-label="${esc(t("wlFilterBy"))}">${["all", ...Object.keys(TYPES)].map(chip).join("")}</div>`;
  }
  const baseWallet = pages.wallet;
  pages.wallet = () => {
    const all = state.transactions || [];
    const shown = walletType === "all" ? all : all.filter((x) => typeOf(x.key) === walletType);
    let html;
    state.transactions = shown;
    try {
      html = baseWallet();
    } finally {
      state.transactions = all;
    }
    const title = `<h2>${t("transactions")}</h2>`;
    const at = html.lastIndexOf(title);
    if (at < 0) return html;
    let list = html.slice(at + title.length);
    if (!shown.length && all.length) list = list.replace(`<p>${t("empty")}</p>`, `<p class="muted">${t("wlNone")}</p>`);
    const traveler = (state.published || []).length || all.some((x) => TYPES.earning.includes(x.key) || x.key === "payout");
    const withdraw = traveler ? `<div class="detail-actions wl-actions">${btn(t("wlWithdraw"), "earnings", "outline")}</div>` : "";
    // Summary right before the history panel
    const panelAt = html.lastIndexOf('<section class="panel', at);
    const before = html.slice(0, panelAt);
    const panelOpen = html.slice(panelAt, at);
    return before + summary() + panelOpen + title + chips(all) + list.replace(/<\/section>\s*$/, withdraw + "</section>");
  };
  actions["wl-type"] = (el) => {
    walletType = el.dataset.value;
    render();
  };

  /* ---------- Splash screen ---------- */
  (function splash() {
    let seen = false;
    try {
      seen = sessionStorage.getItem("gj-splash") === "1";
      sessionStorage.setItem("gj-splash", "1");
    } catch {}
    // Automated browsers skip it (tests), unless the address asks for it: ?splash
    const forced = /[?&]splash\b/.test(location.search);
    if (!forced && (seen || matchMedia("(prefers-reduced-motion: reduce)").matches || navigator.webdriver)) return;
    const el = document.createElement("div");
    el.className = "gj-splash";
    el.setAttribute("role", "status");
    el.setAttribute("aria-label", t("splashLoading"));
    el.innerHTML = `<div class="gj-splash-in"><span class="logo gj-splash-logo">G<span>⬡</span></span><b class="gj-splash-name">GOTRA<span>JET</span></b><div class="gj-splash-road" aria-hidden="true"><span class="gj-splash-box">${icon("box")}</span></div><p class="gj-splash-slogan">${t("splashSlogan")}</p></div>`;
    document.body.appendChild(el);
    const close = () => {
      el.classList.add("out");
      setTimeout(() => el.remove(), 400);
    };
    el.addEventListener("click", close);
    setTimeout(close, 1600);
  })();
})();
