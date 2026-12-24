/* GOTRAJET — sender additions from the GOTRAJET CARGO specification (screens 02 to 07 and 11).
   Added on top of the existing pages, nothing is removed:
   - Home and sender dashboard: the quick actions of screen 02 (request a transport, find a carrier, my listings, history);
   - send form: declared value, fragile, volume, up to 3 photos, delivery option (door / relay point / hand to hand),
     insurance asked up front, and "Save as draft" with a list of drafts;
   - my shipments: filters by status (waiting, confirmed, in progress, delivered, cancelled, in dispute, drafts);
   - parcel page: QR code of the shipment (its number only, no personal data), share, operations history with the
     status codes of the specification (CREATED, PAYMENT_HELD, CONFIRMED, PICKED_UP, …) and their date and time;
   - tracking: call the traveller, share the tracking, report a problem, time of the last update;
   - notifications: categories (shipments, payments, transport, system) and a link to the notification settings;
   - offers: quick filters and sorts, link to the professional carriers, and a comparison of up to 3 offers.
   Photos, drafts and the delivery option are kept on this device; the declared value goes to the server with the
   booking, and fragile / delivery option are added to the note the traveller reads. Loaded last (after ecom.js). */
(() => {
  const SERVER = !!window.GJ_SERVER;

  Object.assign(paths, {
    share: "M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6M8.6 13.5l6.8 4M15.4 6.5l-6.8 4",
    history: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 3",
    draft: "M4 20h4L19 9l-4-4L4 16v4M13.5 6.5l4 4",
    compare: "M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M12 2v20",
    fragile: "M7 3h10l-1 7a4 4 0 0 1-8 0L7 3M12 14v7M8 21h8M11 3l1 3-2 2",
  });

  /* ---------- Phrases (fr, en, ar) ---------- */
  [
    // Home / dashboard (screen 02)
    ["cgQuick", "Actions rapides", "Quick actions", "إجراءات سريعة"],
    ["cgAskTransport", "Demander un transport", "Request a transport", "طلب نقل"],
    ["cgFindCarrier", "Trouver un transporteur", "Find a carrier", "إيجاد ناقل"],
    ["cgMyListings", "Mes annonces", "My listings", "إعلاناتي"],
    ["cgHistoryShort", "Historique", "History", "السجل"],
    ["cgCarryParcel", "Transporter un colis", "Carry a parcel", "نقل طرد"],
    ["cgTrackShipments", "Suivre mes expéditions", "Track my shipments", "تتبع إرسالياتي"],
    // Send form (screen 03)
    ["cgValue", "Valeur déclarée (MAD)", "Declared value (MAD)", "القيمة المصرح بها (درهم)"],
    ["cgValueHint", "Sert en cas de litige ou de perte. 0 si le colis n'a pas de valeur marchande.", "Used in case of a dispute or loss. 0 if the parcel has no market value.", "تُعتمد في حالة نزاع أو ضياع. 0 إذا لم تكن للطرد قيمة تجارية."],
    ["cgFragile", "Colis fragile", "Fragile parcel", "طرد قابل للكسر"],
    ["cgFragileHint", "Le transporteur en est informé avant d'accepter.", "The traveller is told before accepting.", "يُخبَر الناقل بذلك قبل القبول."],
    ["cgVolume", "Volume", "Volume", "الحجم"],
    ["cgPhotos", "Photos du colis", "Parcel photos", "صور الطرد"],
    ["cgPhotosHint", "Jusqu'à 3 photos, gardées sur cet appareil. Utiles en cas de litige.", "Up to 3 photos, kept on this device. Useful in case of a dispute.", "حتى 3 صور تُحفظ على هذا الجهاز. مفيدة في حالة نزاع."],
    ["cgAddPhoto", "Ajouter une photo", "Add a photo", "إضافة صورة"],
    ["cgRemovePhoto", "Retirer la photo", "Remove the photo", "حذف الصورة"],
    ["cgPhotoError", "Cette image n'a pas pu être lue.", "This image could not be read.", "تعذرت قراءة هذه الصورة."],
    ["cgPhotosHintSrv", "Jusqu'à 3 photos, envoyées avec l'expédition. Visibles par le transporteur et l'équipe GOTRAJET en cas de litige.", "Up to 3 photos, sent with the shipment. Seen by the traveller and the GOTRAJET team in case of a dispute.", "حتى 3 صور تُرسل مع الإرسالية. يراها الناقل وفريق GOTRAJET في حالة نزاع."],
    ["cgPhotoMax", "3 photos au plus.", "3 photos at most.", "3 صور كحد أقصى."],
    ["cgDelivery", "Option de livraison", "Delivery option", "خيار التسليم"],
    ["cgDel_home", "À domicile", "To the door", "إلى العنوان"],
    ["cgDel_homeSub", "Le transporteur remet le colis à l'adresse de livraison.", "The traveller hands the parcel over at the delivery address.", "يسلّم الناقل الطرد في عنوان التسليم."],
    ["cgDel_relay", "En point relais", "At a relay point", "في نقطة استلام"],
    ["cgDel_relaySub", "Le destinataire le récupère dans un point relais convenu.", "The recipient collects it at an agreed relay point.", "يستلمه المرسل إليه من نقطة استلام متفق عليها."],
    ["cgDel_hand", "En main propre", "Hand to hand", "يداً بيد"],
    ["cgDel_handSub", "Rendez-vous entre le transporteur et le destinataire.", "The traveller and the recipient meet.", "موعد بين الناقل والمرسل إليه."],
    ["cgInsure", "Je souhaite assurer le colis (10 MAD par colis)", "I want to insure the parcel (10 MAD per parcel)", "أرغب في تأمين الطرد (10 دراهم لكل طرد)"],
    ["cgInsureSub", "L'assurance est cochée d'avance au paiement.", "Insurance is ticked in advance at payment.", "يُفعَّل التأمين مسبقاً عند الدفع."],
    ["cgSaveDraft", "Enregistrer en brouillon", "Save as draft", "حفظ كمسودة"],
    ["cgDraftSaved", "Brouillon enregistré", "Draft saved", "تم حفظ المسودة"],
    ["cgDrafts", "Brouillons", "Drafts", "المسودات"],
    ["cgDraftResume", "Reprendre", "Resume", "متابعة"],
    ["cgDraftDeleted", "Brouillon supprimé", "Draft deleted", "تم حذف المسودة"],
    ["cgDraftMeta", "Étape {step} / 4 · enregistré le {date}", "Step {step} / 4 · saved on {date}", "المرحلة {step} / 4 · حُفظت في {date}"],
    ["cgNoDrafts", "Aucun brouillon. « Enregistrer en brouillon » garde un envoi pour plus tard.", "No draft. “Save as draft” keeps a shipment for later.", "لا توجد مسودات. «حفظ كمسودة» يحتفظ بالإرسالية لوقت لاحق."],
    ["cgNoContent", "Contenu à préciser", "Content to be specified", "المحتوى غير محدد"],
    // My shipments (screen 07)
    ["cgAll", "Toutes", "All", "الكل"],
    ["cgF_awaiting", "En attente", "Waiting", "في الانتظار"],
    ["cgF_confirmed", "Confirmées", "Confirmed", "مؤكدة"],
    ["cgF_transit", "En cours", "In progress", "جارية"],
    ["cgF_delivered", "Livrées", "Delivered", "مُسلّمة"],
    ["cgF_cancelled", "Annulées", "Cancelled", "ملغاة"],
    ["cgF_dispute", "En litige", "In dispute", "في نزاع"],
    ["cgFilterBy", "Filtrer par statut", "Filter by status", "التصفية حسب الحالة"],
    // Parcel page (screen 06)
    ["cgQr", "QR Code de l'expédition", "Shipment QR code", "رمز QR للإرسالية"],
    ["cgQrSub", "Il identifie l'expédition par son numéro, sans aucune donnée personnelle. Le transporteur peut le scanner à la collecte et à la livraison ; le code de remise reste nécessaire.", "It identifies the shipment by its number, with no personal data. The traveller can scan it at pickup and delivery; the handover code is still required.", "يعرّف الإرسالية برقمها دون أي معطيات شخصية. يمكن للناقل مسحه عند الاستلام والتسليم؛ ويظل رمز التسليم ضرورياً."],
    ["cgQrAlt", "QR Code de l'expédition {id}", "QR code of shipment {id}", "رمز QR للإرسالية {id}"],
    ["cgShare", "Partager", "Share", "مشاركة"],
    ["cgShareTracking", "Partager le suivi", "Share the tracking", "مشاركة التتبع"],
    ["cgShareText", "Colis GOTRAJET #{id} · {from} → {to} · {status}", "GOTRAJET parcel #{id} · {from} → {to} · {status}", "طرد GOTRAJET رقم {id} · {from} ← {to} · {status}"],
    ["cgCopied", "Copié : vous pouvez le coller dans un message.", "Copied: you can paste it in a message.", "تم النسخ: يمكنك لصقه في رسالة."],
    ["cgHistory", "Historique des opérations", "Operations history", "سجل العمليات"],
    ["cgHistorySub", "Chaque étape avec son code, sa date, son heure et son auteur.", "Every step with its code, date, time and who did it.", "كل مرحلة برمزها وتاريخها وساعتها والقائم بها."],
    ["cgNoTime", "date non enregistrée", "date not recorded", "التاريخ غير مسجل"],
    ["cgByYou", "Vous", "You", "أنت"],
    ["cgBySystem", "GOTRAJET", "GOTRAJET", "GOTRAJET"],
    ["cgExtras", "Options d'envoi", "Shipping options", "خيارات الإرسال"],
    ["cgShipmentNo", "N° d'expédition", "Shipment no.", "رقم الإرسالية"],
    // Status codes (specification, § 4)
    ["cgS_CREATED", "Créé", "Created", "تم الإنشاء"],
    ["cgS_CREATEDd", "Expédition enregistrée", "Shipment recorded", "سُجّلت الإرسالية"],
    ["cgS_AWAITING_PAYMENT", "Paiement en attente", "Payment pending", "الأداء معلّق"],
    ["cgS_AWAITING_PAYMENTd", "Paiement à la remise (espèces ou mobile)", "Paid at handover (cash or mobile)", "الأداء عند التسليم (نقداً أو عبر الهاتف)"],
    ["cgS_PAYMENT_HELD", "Paiement bloqué", "Payment held", "المبلغ محجوز"],
    ["cgS_PAYMENT_HELDd", "Fonds sécurisés jusqu'à la livraison", "Funds secured until delivery", "الأموال مؤمنة حتى التسليم"],
    ["cgS_CONFIRMED", "Confirmé", "Confirmed", "مؤكد"],
    ["cgS_CONFIRMEDd", "Transport accepté par le transporteur", "Transport accepted by the traveller", "قبل الناقل النقل"],
    ["cgS_PICKED_UP", "Récupéré", "Picked up", "تم الاستلام"],
    ["cgS_PICKED_UPd", "Colis remis au transporteur", "Parcel handed to the traveller", "سُلّم الطرد للناقل"],
    ["cgS_IN_TRANSIT", "En transport", "In transit", "في الطريق"],
    ["cgS_IN_TRANSITd", "Déplacement en cours", "On the way", "التنقل جارٍ"],
    ["cgS_DELIVERED", "Livré", "Delivered", "تم التسليم"],
    ["cgS_DELIVEREDd", "Réception confirmée avec le code", "Receipt confirmed with the code", "تأكيد الاستلام بالرمز"],
    ["cgS_COMPLETED", "Terminé", "Completed", "منتهٍ"],
    ["cgS_COMPLETEDd", "Opération clôturée, paiement versé au transporteur", "Closed, payment released to the traveller", "أُغلقت العملية وحُوّل المبلغ للناقل"],
    ["cgS_CANCELLED", "Annulé", "Cancelled", "ملغى"],
    ["cgS_CANCELLEDd", "Expédition annulée, paiement remboursé", "Shipment cancelled, payment refunded", "أُلغيت الإرسالية واستُرجع المبلغ"],
    ["cgS_DECLINEDd", "Refusée par le transporteur, paiement remboursé", "Declined by the traveller, payment refunded", "رفضها الناقل واستُرجع المبلغ"],
    ["cgS_DISPUTED", "En litige", "In dispute", "في نزاع"],
    ["cgS_DISPUTEDd", "Réclamation ouverte", "Claim opened", "فُتحت شكاية"],
    // Tracking (screen 05)
    ["cgCall", "Appeler", "Call", "اتصال"],
    ["cgCallLater", "Le numéro du transporteur est affiché une fois la demande acceptée.", "The traveller's number is shown once the request is accepted.", "يظهر رقم الناقل بعد قبول الطلب."],
    ["cgLastUpdate", "Dernière mise à jour : {time}", "Last update: {time}", "آخر تحديث: {time}"],
    // Notifications (screen 11)
    ["cgN_shipments", "Expéditions", "Shipments", "الإرساليات"],
    ["cgN_payments", "Paiements", "Payments", "الأداءات"],
    ["cgN_transport", "Transport", "Transport", "النقل"],
    ["cgN_system", "Système", "System", "النظام"],
    // Offers (screen 04)
    ["cgTravelers", "Voyageurs", "Travellers", "مسافرون"],
    ["cgPros", "Transporteurs pros", "Professional carriers", "ناقلون محترفون"],
    ["cgSoonest", "Départ le plus proche", "Soonest departure", "أقرب انطلاق"],
    ["cgFastest", "Livraison la plus rapide", "Fastest delivery", "أسرع تسليم"],
    ["cgCheapest", "Prix le plus bas", "Lowest price", "أقل سعر"],
    ["cgBestRated", "Mieux notés", "Best rated", "الأعلى تقييماً"],
    ["cgWithin48", "Départ sous 48 h", "Leaving within 48 h", "انطلاق خلال 48 ساعة"],
    ["cgCompare", "Comparer", "Compare", "مقارنة"],
    ["cgCompared", "Comparé", "In comparison", "في المقارنة"],
    ["cgCompareN", "{n} offre(s) à comparer · 3 au plus", "{n} offer(s) to compare · 3 at most", "{n} عرض للمقارنة · 3 كحد أقصى"],
    ["cgCompareTitle", "Comparer les offres", "Compare the offers", "مقارنة العروض"],
    ["cgCompareMax", "Vous pouvez comparer 3 offres au plus.", "You can compare 3 offers at most.", "يمكنك مقارنة 3 عروض كحد أقصى."],
    ["cgClear", "Effacer", "Clear", "مسح"],
    ["cgArrival", "Arrivée estimée", "Estimated arrival", "الوصول المتوقع"],
    ["cgDeparture", "Départ", "Departure", "الانطلاق"],
    ["cgFreeSpace", "Places libres", "Free spaces", "أماكن شاغرة"],
  ].forEach(([k, fr, en, ar]) => phrase(k, fr, en, ar));

  /* ---------- Storage kept on this device ---------- */
  const store = (key, fallback) => ({ get: () => read(key, fallback), set: (v) => write(key, v) });
  const draftsStore = store("gj-send-drafts", []);
  const extrasStore = store("gj-parcel-extras", {});
  const eventsStore = store("gj-parcel-events", {});
  const extrasOf = (pid) => extrasStore.get()[pid] || null;
  function saveExtras(pid, extras) {
    if (!pid || !extras) return;
    const all = extrasStore.get();
    all[pid] = extras;
    try {
      extrasStore.set(all);
    } catch {
      // Storage full (photos): keep the options without the photos
      all[pid] = { ...extras, photos: [] };
      try {
        extrasStore.set(all);
      } catch {}
    }
  }
  const nf = (n, d = 0) => new Intl.NumberFormat(locale(), { maximumFractionDigits: d }).format(n);
  const timeText = (at) =>
    new Date(at).toLocaleString(locale(), { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const stamp = (v) => {
    if (!v) return 0;
    const n = typeof v === "number" ? v : Date.parse(v);
    return Number.isFinite(n) ? n : 0;
  };

  /* ---------- Send form (screen 03) ---------- */
  const DELIVERY = ["home", "relay", "hand"];
  const litres = (d) => {
    const l = Number(d.length), w = Number(d.width), h = Number(d.height);
    return l > 0 && w > 0 && h > 0 ? (l * w * h) / 1000 : 0;
  };
  const volumeText = (d) => {
    const l = litres(d);
    return l ? `${nf(l, 1)} L · ${nf(l / 1000, 3)} m³` : "—";
  };
  const extrasFromDraft = () => ({
    value: Number(draft.value) > 0 ? Number(draft.value) : 0,
    fragile: !!draft.fragile,
    delivery: DELIVERY.includes(draft.delivery) ? draft.delivery : "home",
    insure: !!draft.insure,
    photos: Array.isArray(draft.photos) ? draft.photos.slice(0, 3) : [],
    volume: litres(draft),
  });
  const extrasNote = (x) => [x.fragile ? "⚠ " + t("cgFragile") : "", t("cgDelivery") + " : " + t("cgDel_" + x.delivery)].filter(Boolean).join(" · ");

  function step1Extras() {
    const photos = Array.isArray(draft.photos) ? draft.photos : [];
    return `<div class="cg-extras"><p class="cg-volume" id="cg-volume">${icon("box")}<span>${t("cgVolume")} : <b>${volumeText(draft)}</b></span></p><div class="form-grid"><div>${field(t("cgValue"), "value", draft.value ?? "", "number", 'min="0" max="100000" step="1" inputmode="numeric" aria-describedby="cg-value-hint"')}<p class="muted cg-hint" id="cg-value-hint">${t("cgValueHint")}</p></div><label class="check-label cg-check"><input type="checkbox" name="fragile" ${draft.fragile ? "checked" : ""}><span>${icon("fragile")} ${t("cgFragile")}<small class="block muted">${t("cgFragileHint")}</small></span></label></div><div class="cg-photos"><b>${t("cgPhotos")}</b><small class="block muted">${t(SERVER ? "cgPhotosHintSrv" : "cgPhotosHint")}</small><div class="cg-photo-row">${photos
      .map(
        (src, i) =>
          `<figure class="cg-photo"><img src="${esc(src)}" alt="${esc(t("cgPhotos"))} ${i + 1}"><button type="button" data-action="cg-photo-remove" data-value="${i}" aria-label="${esc(t("cgRemovePhoto"))} ${i + 1}">×</button></figure>`,
      )
      .join("")}${photos.length < 3 ? `<label class="cg-photo-add">${icon("camera")}<span>${t("cgAddPhoto")}</span><input type="file" id="cg-photo-input" accept="image/*" multiple class="sr-only"></label>` : ""}</div></div></div>`;
  }
  function step2Extras() {
    const cur = DELIVERY.includes(draft.delivery) ? draft.delivery : "home";
    return `<fieldset class="cg-extras cg-delivery"><legend>${t("cgDelivery")}</legend><div class="cg-choice-grid">${DELIVERY.map(
      (k) => `<label class="cg-choice"><input type="radio" name="delivery" value="${k}" ${cur === k ? "checked" : ""}><span><b>${t("cgDel_" + k)}</b><small class="block muted">${t("cgDel_" + k + "Sub")}</small></span></label>`,
    ).join("")}</div><label class="check-label cg-check"><input type="checkbox" name="insure" ${draft.insure ? "checked" : ""}><span>${icon("shield")} ${t("cgInsure")}<small class="block muted">${t("cgInsureSub")}</small></span></label></fieldset>`;
  }
  function summaryRows() {
    const x = extrasFromDraft();
    return [
      ["cgVolume", volumeText(draft)],
      ["cgValue", x.value ? money(x.value) : "—"],
      ["cgFragile", t(x.fragile ? "yes" : "no")],
      ["cgDelivery", t("cgDel_" + x.delivery)],
      ["insurance", t(x.insure ? "yes" : "no")],
      ["cgPhotos", x.photos.length ? nf(x.photos.length) : "—"],
    ]
      .map(([k, v]) => `<div class="payment-row"><span>${t(k)}</span><b>${esc(v)}</b></div>`)
      .join("");
  }
  const ACTIONS_AT = '<div class="detail-actions"><button type="button" class="btn outline" data-action="parcel-back">';
  const baseSend = pages.send;
  pages.send = () => {
    let html = baseSend();
    if (!html.includes('id="parcel-form"') || !html.includes(ACTIONS_AT)) return html;
    if (draft.step === 1) html = html.replace(ACTIONS_AT, step1Extras() + ACTIONS_AT);
    else if (draft.step === 2) html = html.replace(ACTIONS_AT, step2Extras() + ACTIONS_AT);
    else if (draft.step === 4 && html.includes('<div class="notice">')) html = html.replace('<div class="notice">', summaryRows() + '<div class="notice">');
    // "Save as draft" sits on its own row under the form buttons: the main button stays the row's last action
    const at = html.indexOf("</form>", html.indexOf('id="parcel-form"'));
    return at < 0
      ? html
      : html.slice(0, at) + `<div class="cg-draft-row"><button type="button" class="btn ghost cg-save-draft" data-action="cg-save-draft">${icon("draft")}${t("cgSaveDraft")}</button></div>` + html.slice(at);
  };
  // Checkboxes are absent from FormData when unticked: read them from the form.
  const baseCapture = captureDraft;
  captureDraft = function (form) {
    baseCapture(form);
    if (form && form.id === "parcel-form") {
      const el = form.elements;
      if (el.fragile) draft.fragile = el.fragile.checked;
      if (el.insure) draft.insure = el.insure.checked;
      write("gj-draft", draft);
    }
  };
  // Live volume while the dimensions are typed
  document.addEventListener("input", (e) => {
    const f = e.target.form;
    if (!f || f.id !== "parcel-form" || !["length", "width", "height"].includes(e.target.name)) return;
    const out = document.querySelector("#cg-volume b");
    const v = (n) => f.elements.namedItem(n)?.value; // not f.elements.length: that is the number of fields
    if (out) out.textContent = volumeText({ length: v("length"), width: v("width"), height: v("height") });
  });
  // Photos: downscaled to 640 px (JPEG) so that 3 of them fit in the device storage
  const shrink = (file) =>
    new Promise((resolve, reject) => {
      if (!/^image\//.test(file.type)) return reject();
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject();
      };
      img.src = url;
    });
  document.addEventListener("change", async (e) => {
    if (e.target.id !== "cg-photo-input") return;
    const form = document.getElementById("parcel-form");
    captureDraft(form);
    const files = [...e.target.files];
    draft.photos = Array.isArray(draft.photos) ? draft.photos : [];
    if (draft.photos.length + files.length > 3) toast(t("cgPhotoMax"));
    for (const f of files.slice(0, 3 - draft.photos.length)) {
      try {
        draft.photos.push(await shrink(f));
      } catch {
        toast(t("cgPhotoError"));
      }
    }
    try {
      write("gj-draft", draft);
    } catch {}
    render();
  });

  /* Drafts */
  function saveDraft() {
    captureDraft(document.getElementById("parcel-form"));
    const list = draftsStore.get();
    const data = JSON.parse(JSON.stringify(draft));
    let d = draft.draftId && list.find((x) => x.id === draft.draftId);
    if (d) {
      d.data = data;
      d.savedAt = Date.now();
    } else {
      draft.draftId = data.draftId = id("BR");
      list.unshift({ id: draft.draftId, savedAt: Date.now(), data });
    }
    try {
      draftsStore.set(list.slice(0, 20));
    } catch {
      return toast(t("cgPhotoError"));
    }
    write("gj-draft", draft);
    toast(t("cgDraftSaved"));
  }
  // Once the shipment is sent, its draft is done: remove it and start the next one without the photos.
  function closeDraft() {
    if (draft.draftId) draftsStore.set(draftsStore.get().filter((x) => x.id !== draft.draftId));
    delete draft.draftId;
    draft.photos = [];
    write("gj-draft", draft);
  }
  function draftCard(d) {
    const x = d.data || {};
    return `<article class="panel cg-draft"><div class="section-heading"><div><h3>${icon("draft")} ${esc(x.from || "—")} → ${esc(x.to || "—")}</h3><small class="muted">${fill("cgDraftMeta", { step: nf(x.step || 1), date: timeText(d.savedAt) })}</small></div><span class="badge">${t("cgDrafts")}</span></div><p>${esc(x.content || t("cgNoContent"))}${x.weight ? " · " + esc(x.weight) + " kg" : ""}${x.recipient ? " · " + esc(x.recipient) : ""}</p><div class="detail-actions"><button type="button" class="btn" data-action="cg-draft-resume" data-value="${esc(d.id)}">${t("cgDraftResume")}${icon("arrow")}</button><button type="button" class="btn outline danger" data-action="cg-draft-delete" data-value="${esc(d.id)}">${t("delete")}</button></div></article>`;
  }

  /* ---------- Booking: keep the options with the parcel ---------- */
  let lastTrip = "";
  const baseConfirm = confirmBooking;
  confirmBooking = function (form) {
    lastTrip = form?.dataset?.trip || "";
    const fromDraft = !!lastTrip && draft.tripId === lastTrip;
    const extras = fromDraft ? extrasFromDraft() : null;
    const before = state.bookings[0];
    const r = baseConfirm.apply(this, arguments);
    if (!SERVER && extras && state.bookings[0] && state.bookings[0] !== before) {
      const b = state.bookings[0];
      saveExtras(b.id, extras);
      logEvent(b.id, "awaiting", b.createdAt);
      closeDraft();
    }
    return r;
  };
  // app.js keeps a direct reference to the first version: route the checkout form through the wrapper.
  submits["checkout-form"] = (form) => confirmBooking(form);
  // go() changes the address at once and draws the page on the next tick: read the new page from the address.
  const successId = () => {
    const m = location.hash.match(/^#success\/(.+)$/);
    return m ? decodeURIComponent(m[1]) : "";
  };
  if (SERVER && submits["booking-details-form"]) {
    const baseDetails = submits["booking-details-form"];
    // The body sent to the server is built before the first await: the note carries the options just for that call.
    submits["booking-details-form"] = async (form) => {
      const extras = lastTrip && draft.tripId === lastTrip ? extrasFromDraft() : null;
      const notes = draft.notes;
      if (extras) draft.notes = (extrasNote(extras) + (notes ? "\n" + notes : "")).slice(0, 1000);
      let pending;
      try {
        pending = baseDetails(form);
      } finally {
        if (extras) draft.notes = notes;
      }
      await pending;
      if (extras && successId()) {
        const id = successId();
        saveExtras(id, extras);
        closeDraft();
        // The photos go to the server with the shipment (js/proof.js), so the traveller and the team see them too
        if (extras.photos?.length && window.GJProof) window.GJProof.uploadParcelPhotos(id, extras.photos).then(() => window.GJ.refresh());
      }
    };
  }
  const baseParcelForm = submits["parcel-form"];
  submits["parcel-form"] = (form) => {
    const final = draft.step === 4;
    const r = baseParcelForm(form);
    if (!final) return r;
    if (successId()) {
      // Saved as an open request (no trip chosen yet)
      const req = state.requests.find((x) => x.id === successId());
      if (req) {
        saveExtras(req.id, { ...extrasFromDraft(), photos: Array.isArray(req.photos) ? req.photos : [] });
        delete req.photos; // the photos stay in the device extras, not twice in the account data
        persist();
      }
      closeDraft();
    } else if (location.hash.startsWith("#checkout/") && draft.insure) {
      reservation.insurance = true; // the checkout page is drawn on the next tick, with insurance ticked
    }
    return r;
  };

  /* ---------- Operations history (status codes of the specification) ---------- */
  function logEvent(pid, status, at = Date.now()) {
    const all = eventsStore.get();
    all[pid] = { ...all[pid] };
    if (!all[pid][status]) all[pid][status] = stamp(at) || Date.now();
    eventsStore.set(all);
  }
  const baseChange = changeParcel;
  changeParcel = function (pid, updates) {
    const before = getParcel(pid)?.status;
    const r = baseChange.apply(this, arguments);
    if (updates && updates.status && updates.status !== before) logEvent(pid, updates.status);
    return r;
  };
  const prepaid = (p) => !["cash", "mobileWallet"].includes(p.payment);
  function historyOf(p) {
    const ev = eventsStore.get()[p.id] || {};
    const created = stamp(p.createdAt) || ev.awaiting || 0;
    const accepted = stamp(p.acceptedAt) || ev.reserved || 0;
    const picked = stamp(p.pickedAt) || ev.transit || 0;
    const delivered = stamp(p.deliveredAt) || ev.delivered || 0;
    const traveller = p.name || "";
    const rows = [
      ["CREATED", created, t("cgByYou")],
      prepaid(p) ? ["PAYMENT_HELD", created, t("cgBySystem")] : ["AWAITING_PAYMENT", created, t("cgByYou")],
    ];
    const s = p.status;
    if (["reserved", "transit", "delivered"].includes(s)) rows.push(["CONFIRMED", accepted, traveller]);
    if (["transit", "delivered"].includes(s)) rows.push(["PICKED_UP", picked, traveller], ["IN_TRANSIT", picked, traveller]);
    if (s === "delivered") rows.push(["DELIVERED", delivered, traveller], ["COMPLETED", delivered, t("cgBySystem")]);
    if (s === "cancelled") rows.push(["CANCELLED", ev.cancelled || 0, ""]);
    if (s === "declined") rows.push(["CANCELLED", ev.declined || 0, traveller, "cgS_DECLINEDd"]);
    if (p.dispute) rows.push(["DISPUTED", ev.dispute || 0, t("cgByYou")]);
    return rows;
  }
  function historyPanel(p) {
    const rows = historyOf(p);
    return `<section class="panel info-card cg-history"><h2>${icon("history")}${t("cgHistory")}</h2><p class="muted">${t("cgHistorySub")}</p><ol class="cg-events">${rows
      .map(
        ([code, at, by, desc], i) =>
          `<li class="${i === rows.length - 1 ? "current" : ""} ${code === "CANCELLED" || code === "DISPUTED" ? "is-alert" : ""}"><span class="cg-dot"></span><div><b>${t("cgS_" + code)}</b> <code>${code}</code><small class="block muted">${t(desc || "cgS_" + code + "d")}</small><small class="block">${at ? timeText(at) : t("cgNoTime")}${by ? " · " + esc(by) : ""}</small></div></li>`,
      )
      .join("")}</ol></section>`;
  }
  const lastUpdate = (p) => Math.max(0, ...historyOf(p).map((r) => r[1] || 0));

  /* ---------- Parcel page (screen 06) ---------- */
  const qrBox = (p) => `<div class="ec-qr cg-qr" data-qr="${esc("GOTRAJET:" + p.id)}" role="img" aria-label="${esc(fill("cgQrAlt", { id: "#" + p.id }))}"></div>`;
  function extrasPanel(p) {
    const x = extrasOf(p.id) || {};
    const value = Number(p.value) > 0 ? Number(p.value) : Number(x.value) || 0;
    const rows = [
      ["cgVolume", volumeText(p)],
      ["cgValue", value ? money(value) : "—"],
      x.delivery ? ["cgDelivery", esc(t("cgDel_" + x.delivery))] : null,
      "fragile" in x ? ["cgFragile", t(x.fragile ? "yes" : "no")] : null,
    ].filter(Boolean);
    // With the backend, the photos sent to the server are shown in the "Photos and proof" panel (js/proof.js)
    const onServer = SERVER && Array.isArray(p.photos) && p.photos.some((ph) => ph.kind === "parcel");
    const photos = !onServer && Array.isArray(x.photos) ? x.photos : [];
    return `<section class="panel info-card cg-options"><h2>${icon("box")}${t("cgExtras")}</h2>${infoList(rows)}${photos.length ? `<div class="cg-photo-row">${photos.map((src, i) => `<figure class="cg-photo"><img src="${esc(src)}" alt="${esc(t("cgPhotos"))} ${i + 1}"></figure>`).join("")}</div>` : ""}</section>`;
  }
  const shareButton = (p, key = "cgShare") => `<button type="button" class="btn outline" data-action="cg-share" data-value="${esc(p.id)}">${icon("share")}${t(key)}</button>`;
  const NOTE_AT = '<div class="notice demo-notice">';
  const beforeNote = (html, block) => {
    const at = html.lastIndexOf(NOTE_AT);
    return at > 0 ? html.slice(0, at) + block + html.slice(at) : html + block;
  };
  const baseDetail = pages.parcel;
  pages.parcel = () => {
    let html = baseDetail();
    const p = getParcel(route.param);
    if (!p) return html;
    html = html.replace('<button class="btn outline" data-action="receipt"', shareButton(p) + '<button class="btn outline" data-action="receipt"');
    const qr = `<section class="panel info-card cg-qr-card"><h2>${icon("qr")}${t("cgQr")}</h2><div class="cg-qr-body">${qrBox(p)}<div><small class="muted">${t("cgShipmentNo")}</small><b class="cg-ship-no">#${esc(p.id)}</b><p class="muted">${t("cgQrSub")}</p></div></div></section>`;
    return beforeNote(html, `<div class="detail-grid cg-grid">${qr}${historyPanel(p)}${extrasPanel(p)}</div>`);
  };

  /* ---------- Tracking (screen 05) ---------- */
  const phoneOf = (p) => p.travelerPhone || "";
  const baseTracking = pages.tracking;
  pages.tracking = () => {
    const html = baseTracking();
    const p = getParcel(route.param || "GJ2048");
    if (!p || !html.includes('<div class="detail-layout">')) return html;
    const phone = phoneOf(p);
    const live = ["reserved", "transit"].includes(p.status);
    const call =
      phone && live
        ? `<a class="btn outline" href="tel:${esc(phone.replace(/[^\d+]/g, ""))}">${icon("phone")}${t("cgCall")}</a>`
        : `<button type="button" class="btn outline" disabled title="${esc(t("cgCallLater"))}">${icon("phone")}${t("cgCall")}</button>`;
    const at = lastUpdate(p);
    const bar = `<section class="panel cg-track-bar"><div><small class="muted">${t("cgShipmentNo")}</small><b>#${esc(p.id)}</b>${at ? `<small class="muted">${fill("cgLastUpdate", { time: timeText(at) })}</small>` : ""}</div><div class="detail-actions">${call}${shareButton(p, "cgShareTracking")}${btn(icon("alert") + t("reportProblem"), "report", "outline")}</div>${!(phone && live) && !["delivered", "cancelled", "declined"].includes(p.status) ? `<p class="muted cg-hint">${t("cgCallLater")}</p>` : ""}</section>`;
    return html.replace('<div class="detail-layout">', bar + '<div class="detail-layout">');
  };

  /* ---------- My shipments (screen 07): filters by status and drafts ---------- */
  let shipFilter = "all";
  const SHIP_FILTERS = {
    awaiting: (p) => p.status === "awaiting",
    confirmed: (p) => p.status === "reserved",
    transit: (p) => p.status === "transit",
    delivered: (p) => p.status === "delivered",
    cancelled: (p) => ["cancelled", "declined"].includes(p.status),
    dispute: (p) => !!p.dispute,
  };
  function shipChips() {
    const all = allParcels();
    const chip = (k, label, n) =>
      `<button type="button" class="cg-chip ${shipFilter === k ? "active" : ""}" data-action="cg-ship-filter" data-value="${k}" aria-pressed="${shipFilter === k}">${label}${n !== null ? ` <em>${nf(n)}</em>` : ""}</button>`;
    return `<div class="cg-chips" role="group" aria-label="${esc(t("cgFilterBy"))}">${chip("all", t("cgAll"), all.length)}${Object.entries(SHIP_FILTERS)
      .map(([k, fn]) => chip(k, t("cgF_" + k), all.filter(fn).length))
      .join("")}${chip("drafts", icon("draft") + t("cgDrafts"), draftsStore.get().length)}</div>`;
  }
  const baseParcels = pages.parcels;
  pages.parcels = () => {
    const html = baseParcels();
    const at = html.indexOf('<div class="tabs segment-tabs">');
    if (at < 0) return html;
    if (shipFilter === "all") return html.slice(0, at) + shipChips() + html.slice(at);
    let body;
    if (shipFilter === "drafts") {
      const list = draftsStore.get();
      body = list.length ? list.map(draftCard).join("") : panel(`<div class="empty">${icon("draft")}<p>${t("cgNoDrafts")}</p>${btn(t("send"), "send")}</div>`);
    } else {
      const list = allParcels().filter(SHIP_FILTERS[shipFilter] || (() => true));
      body = list.length ? list.map(envoiCard).join("") : empty(btn(t("send"), "send"));
    }
    return html.slice(0, at) + shipChips() + `<div class="envoi-list">${body}</div>`;
  };

  /* ---------- Notifications (screen 11): categories ---------- */
  let notifCat = "all";
  const NOTIF_CATS = ["shipments", "payments", "transport", "system"];
  function catOf(key = "") {
    if (/^(payment|subscription|cancelFee|payout|earnings|disputeRefund|disputeReleased|shopPayout|ecomPaid|cancelClaim)/.test(key)) return "payments";
    if (/^(freight|newRequest|tripAvailable|routeAlert|logisticsPro|contactViewed|shopJob|ecomNewRequest|ecomOfferAccepted|ecomOfferRejected|ecomRemoved|ecomRequestCancelled)/.test(key)) return "transport";
    if (/^(request|delivered|cancelled|onRoad|shop|ecom)/.test(key)) return "shipments";
    return "system";
  }
  const baseNotifs = pages.notifications;
  pages.notifications = () => {
    const all = state.notifications || [];
    let html;
    if (notifCat !== "all") state.notifications = all.filter((n) => catOf(n.key) === notifCat);
    try {
      html = baseNotifs();
    } finally {
      state.notifications = all;
    }
    const chip = (k, label, n) =>
      `<button type="button" class="cg-chip ${notifCat === k ? "active" : ""}" data-action="cg-notif-cat" data-value="${k}" aria-pressed="${notifCat === k}">${label}${n ? ` <em>${nf(n)}</em>` : ""}</button>`;
    const unread = (k) => all.filter((n) => !n.read && (k === "all" || catOf(n.key) === k)).length;
    const chips = `<div class="cg-chips" role="group">${chip("all", t("cgAll"), unread("all"))}${NOTIF_CATS.map((k) => chip(k, t("cgN_" + k), unread(k))).join("")}<span class="cg-sep" aria-hidden="true"></span><a class="cg-chip" href="#notification-settings">${icon("settings")}${t("notificationPrefs")}</a></div>`;
    return html.replace('<div class="tabs segment-tabs">', chips + '<div class="tabs segment-tabs">');
  };

  /* ---------- Offers (screen 04): quick filters, pros, comparison ---------- */
  let soonOnly = false;
  let compare = [];
  const arrivalOf = (p) => {
    const start = Date.parse(p.date + "T" + (p.time || "09:00"));
    let km = 0;
    try {
      km = roadKm(p.from, search.to && tripServes(p.from, p.to, search.from, search.to) ? search.to : p.to) || 0;
    } catch {}
    return start + (km / 80) * 3600e3;
  };
  const baseFiltered = filteredTrips;
  filteredTrips = function () {
    let list = baseFiltered.apply(this, arguments);
    if (soonOnly) {
      const limit = futureDate(2);
      list = list.filter((p) => p.date <= limit);
    }
    if (filters.sort === "arrival") list = [...list].sort((a, b) => arrivalOf(a) - arrivalOf(b));
    return list;
  };
  function prosOnRoute() {
    try {
      return (typeof lgFreight === "function" ? lgFreight() : []).filter((f) => filters.all || (f.from === search.from && f.to === search.to)).length;
    } catch {
      return 0;
    }
  }
  function offerChips(n) {
    const sort = (k, label) =>
      `<button type="button" class="cg-chip ${filters.sort === k ? "active" : ""}" data-action="cg-sort" data-value="${k}" aria-pressed="${filters.sort === k}">${label}</button>`;
    return `<div class="cg-chips cg-offer-chips" role="group"><span class="cg-chip active is-static">${icon("user")}${t("cgTravelers")} <em>${nf(n)}</em></span><a class="cg-chip" href="#freight">${icon("truck")}${t("cgPros")} <em>${nf(prosOnRoute())}</em></a><span class="cg-sep" aria-hidden="true"></span>${sort("time", t("cgSoonest"))}${sort("arrival", t("cgFastest"))}${sort("price", t("cgCheapest"))}${sort("rating", t("cgBestRated"))}<button type="button" class="cg-chip ${soonOnly ? "active" : ""}" data-action="cg-soon" aria-pressed="${soonOnly}">${icon("clock")}${t("cgWithin48")}</button></div>`;
  }
  const compareButton = (tid) => {
    const on = compare.includes(tid);
    return `<button type="button" class="cg-compare-toggle ${on ? "active" : ""}" data-action="cg-compare" data-value="${esc(tid)}" aria-pressed="${on}">${icon(on ? "check" : "compare")}${t(on ? "cgCompared" : "cgCompare")}</button>`;
  };
  const baseResults = pages.results;
  pages.results = () => {
    let html = baseResults();
    if (!html.includes('<div class="results-bar">')) return html;
    compare = compare.filter((x) => getTrip(x));
    const n = filteredTrips().length;
    html = html
      .replace('<div class="results-bar">', offerChips(n) + '<div class="results-bar">')
      .replace('<option value="seats" ', `<option value="arrival" ${filters.sort === "arrival" ? "selected" : ""}>${t("cgFastest")}</option><option value="seats" `)
      .replace(/<article class="result-row[\s\S]*?<\/article>/g, (row) => {
        const m = row.match(/data-action="favorite" data-value="([^"]+)"/);
        return m && row.endsWith("</div></article>") ? row.slice(0, -"</div></article>".length) + compareButton(m[1]) + "</div></article>" : row;
      });
    if (compare.length)
      html += `<div class="cg-compare-bar" role="region" aria-label="${esc(t("cgCompareTitle"))}"><span>${icon("compare")}${fill("cgCompareN", { n: nf(compare.length) })}</span><button type="button" class="btn" data-action="cg-compare-open" ${compare.length < 2 ? "disabled" : ""}>${t("cgCompare")}</button><button type="button" class="btn ghost" data-action="cg-compare-clear">${t("cgClear")}</button></div>`;
    return html;
  };
  function compareModal() {
    const trips = compare.map(getTrip).filter(Boolean);
    const rowsDef = [
      ["traveler", (p) => `${esc(p.name)}<br>${stars(p.rating)} <small>(${esc(p.reviews)})</small>`],
      ["routeLabel", (p) => `${esc(p.from)} → ${esc(p.to)}`],
      ["cgDeparture", (p) => `${dateText(p.date)} · ${esc(p.time)}`],
      ["cgArrival", (p) => timeText(arrivalOf(p))],
      ["price", (p) => `<b>${money(p.price)}</b>`],
      ["cgFreeSpace", (p) => nf(freeSeats(p))],
      ["maxWeight", (p) => esc(p.weight)],
      ["vehicle", (p) => esc(p.vehicleModel || t(p.vehicle) || p.vehicle || "—")],
    ];
    const best = (fn) => trips.reduce((a, b) => (fn(b) < fn(a) ? b : a), trips[0])?.id;
    const cheapest = best((p) => Number(p.price)),
      fastest = best(arrivalOf);
    return `<h2>${icon("compare")} ${t("cgCompareTitle")}</h2><div class="cg-compare-table" style="--cols:${trips.length}">${rowsDef
      .map(
        ([k, fn]) =>
          `<div class="cg-ct-row"><span class="cg-ct-head">${t(k)}</span>${trips
            .map((p) => `<span class="${(k === "price" && p.id === cheapest) || (k === "cgArrival" && p.id === fastest) ? "cg-best" : ""}">${fn(p)}</span>`)
            .join("")}</div>`,
      )
      .join("")}<div class="cg-ct-row"><span class="cg-ct-head"></span>${trips.map((p) => `<span>${btn(t("viewTrip"), "detail/" + p.id, "")}</span>`).join("")}</div></div><div class="detail-actions"><button class="btn outline" data-action="close">${t("close")}</button></div>`;
  }

  /* ---------- Home and sender dashboard (screen 02): quick actions ---------- */
  const EXTRA_QUICK = [
    ["ecom-new", "truck", "cgAskTransport"],
    ["freight", "search", "cgFindCarrier"],
    ["trips", "route", "cgMyListings"],
    ["cg-history", "clock", "cgHistoryShort"],
  ];
  const quickTile = ([p, i, k]) =>
    p.startsWith("cg-")
      ? `<button class="quick" data-action="${p}"><span class="tile-icon">${icon(i)}</span><div><b>${t(k)}</b></div><span>›</span></button>`
      : `<button class="quick" data-go="${p}"><span class="tile-icon">${icon(i)}</span><div><b>${t(k)}</b></div><span>›</span></button>`;
  const baseHome = pages.home;
  pages.home = () => {
    const html = baseHome();
    const at = html.indexOf('<section class="quick-actions">');
    if (at < 0) return html;
    const end = html.indexOf("</section>", at);
    return end < 0 ? html : html.slice(0, end) + EXTRA_QUICK.map(quickTile).join("") + html.slice(end);
  };
  const baseSender = pages["space-sender"];
  if (baseSender)
    pages["space-sender"] = () => {
      const html = baseSender();
      if (!html.includes('<div class="kpi-grid">')) return html;
      const tiles = [
        ["send", "box", "send"],
        ["publish", "car", "cgCarryParcel"],
        ...EXTRA_QUICK.slice(0, 2),
        ["parcels", "pin", "cgTrackShipments"],
        ...EXTRA_QUICK.slice(2),
        ["cg-drafts", "draft", "cgDrafts"],
      ];
      const n = draftsStore.get().length;
      const block = `<section class="panel cg-quick"><h2>${t("cgQuick")}</h2><div class="cg-quick-grid">${tiles
        .map(([p, i, k]) =>
          p.startsWith("cg-")
            ? `<button type="button" class="cg-quick-tile" data-action="${p}">${icon(i)}<span>${t(k)}</span>${p === "cg-drafts" && n ? `<em>${nf(n)}</em>` : ""}</button>`
            : `<a class="cg-quick-tile" href="#${p}">${icon(i)}<span>${t(k)}</span></a>`,
        )
        .join("")}</div></section>`;
      return html.replace('<div class="kpi-grid">', block + '<div class="kpi-grid">');
    };

  /* ---------- Actions ---------- */
  async function share(p) {
    const link = location.origin + location.pathname + "#tracking/" + p.id;
    const text = fill("cgShareText", { id: p.id, from: p.from, to: p.to, status: t(p.status) });
    if (navigator.share) {
      try {
        await navigator.share({ title: "GOTRAJET", text, url: link });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text + "\n" + link);
      toast(t("cgCopied"));
    } catch {
      modal(`<h2>${t("cgShare")}</h2><textarea class="cg-share-text" readonly rows="3">${esc(text + "\n" + link)}</textarea><div class="detail-actions"><button class="btn outline" data-action="close">${t("close")}</button></div>`);
    }
  }
  Object.assign(actions, {
    "cg-save-draft": saveDraft,
    "cg-photo-remove": (el) => {
      captureDraft(document.getElementById("parcel-form"));
      (draft.photos || []).splice(Number(el.dataset.value), 1);
      write("gj-draft", draft);
      render();
    },
    "cg-draft-resume": (el) => {
      const d = draftsStore.get().find((x) => x.id === el.dataset.value);
      if (!d) return;
      Object.assign(draft, d.data, { draftId: d.id });
      if (!draft.date || draft.date < today()) draft.date = futureDate(1);
      if (draft.tripId && !getTrip(draft.tripId)) draft.tripId = "";
      write("gj-draft", draft);
      go("send");
    },
    "cg-draft-delete": (el) => {
      draftsStore.set(draftsStore.get().filter((x) => x.id !== el.dataset.value));
      if (draft.draftId === el.dataset.value) {
        delete draft.draftId;
        write("gj-draft", draft);
      }
      toast(t("cgDraftDeleted"));
      render();
    },
    "cg-ship-filter": (el) => {
      shipFilter = el.dataset.value;
      render();
    },
    "cg-history": () => {
      shipFilter = "all";
      parcelTab = "history";
      go("parcels");
    },
    "cg-drafts": () => {
      shipFilter = "drafts";
      go("parcels");
    },
    "cg-share": (el) => {
      const p = getParcel(el.dataset.value);
      if (p) share(p);
    },
    "cg-notif-cat": (el) => {
      notifCat = el.dataset.value;
      render();
    },
    "cg-sort": (el) => {
      filters.sort = el.dataset.value;
      render();
    },
    "cg-soon": () => {
      soonOnly = !soonOnly;
      render();
    },
    "cg-compare": (el) => {
      const v = el.dataset.value;
      if (compare.includes(v)) compare = compare.filter((x) => x !== v);
      else if (compare.length >= 3) return toast(t("cgCompareMax"));
      else compare.push(v);
      render();
    },
    "cg-compare-clear": () => {
      compare = [];
      render();
    },
    "cg-compare-open": () => compare.length > 1 && modal(compareModal()),
  });

  window.GJCargo = { historyOf, catOf, extrasOf, volumeText };
})();
