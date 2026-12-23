/* GOTRAJET — traveller additions from the GOTRAJET CARGO specification (screens 08 and 09).
   Added on top of the existing pages, nothing is removed:
   - traveller dashboard: mission figures (received, accepted, delivered, revenue, average rating) and the buttons of
     screen 08 (publish a trip, see requests, my trips, my missions, my earnings, professional profile);
   - every mission: distance and duration, "Ask for clarification" (sent to the sender in the messages), "Start the
     mission", and a QR code scan of the sender's shipment QR at pickup and at delivery (the code is still asked);
   - publish a trip: estimated arrival, free volume, maximum detour, stops on the way, preview before publishing;
   - my trip: pause / resume the listing (hidden from search, no new request) and edit it while nobody is waiting
     or booked on it. With the backend these are real (PUT /api/trips/{id}/options, POST …/pause, …/resume,
     PATCH /api/trips/{id}); in the static demo they are kept with the account data on this device.
   Loaded after cargo.js. */
(() => {
  const SERVER = !!window.GJ_SERVER;

  /* ---------- Phrases (fr, en, ar) ---------- */
  [
    // Dashboard (screen 08)
    ["crKpiTitle", "Mes missions en chiffres", "My missions in figures", "مهامي بالأرقام"],
    ["crReceived", "Missions reçues", "Missions received", "المهام الواردة"],
    ["crAccepted", "Missions acceptées", "Missions accepted", "المهام المقبولة"],
    ["crDeliveries", "Livraisons effectuées", "Deliveries made", "عمليات التسليم المنجزة"],
    ["crRevenue", "Revenus (net)", "Earnings (net)", "المداخيل (الصافية)"],
    ["crAvgRating", "Note moyenne", "Average rating", "متوسط التقييم"],
    ["crNoRating", "pas encore d'avis", "no review yet", "لا تقييم بعد"],
    ["crPublish", "Publier un trajet", "Publish a trip", "نشر رحلة"],
    ["crSeeRequests", "Voir les demandes", "See the requests", "عرض الطلبات"],
    ["crMyMissions", "Mes missions", "My missions", "مهامي"],
    ["crMyEarnings", "Mes revenus", "My earnings", "مداخيلي"],
    ["crProProfile", "Mon profil professionnel", "My professional profile", "ملفي المهني"],
    // Missions
    ["crDistance", "Distance", "Distance", "المسافة"],
    ["crAsk", "Demander une précision", "Ask for clarification", "طلب توضيح"],
    ["crAskTitle", "Une question pour {name}", "A question for {name}", "سؤال إلى {name}"],
    ["crAskSub", "Votre question est envoyée dans la messagerie. Répondez à la demande une fois la réponse reçue.", "Your question goes to the messages. Answer the request once you have the reply.", "يُرسل سؤالك عبر الرسائل. أجب عن الطلب بعد التوصل بالرد."],
    ["crAskQ1", "Pouvez-vous préciser le contenu exact du colis ?", "Could you tell me exactly what is in the parcel?", "هل يمكنك تحديد محتوى الطرد بدقة؟"],
    ["crAskQ2", "Quelles sont les dimensions exactes ?", "What are the exact dimensions?", "ما هي الأبعاد الدقيقة؟"],
    ["crAskQ3", "À quelle heure puis-je récupérer le colis ?", "What time can I collect the parcel?", "في أي ساعة يمكنني استلام الطرد؟"],
    ["crAskQ4", "Le colis est-il fragile ?", "Is the parcel fragile?", "هل الطرد قابل للكسر؟"],
    ["crAskLabel", "Votre question", "Your question", "سؤالك"],
    ["crAskSend", "Envoyer la question", "Send the question", "إرسال السؤال"],
    ["crAskSent", "Question envoyée à {name}", "Question sent to {name}", "تم إرسال السؤال إلى {name}"],
    ["crStart", "Démarrer la mission", "Start the mission", "بدء المهمة"],
    ["crScan", "Scanner le QR Code", "Scan the QR code", "مسح رمز QR"],
    ["crScanTitle", "Scanner le QR Code de l'expédition", "Scan the shipment QR code", "مسح رمز QR للإرسالية"],
    ["crScanHint", "Visez le QR Code affiché sur la page du colis de l'expéditeur. Il confirme que c'est le bon colis.", "Point at the QR code shown on the sender's parcel page. It confirms this is the right parcel.", "وجّه الكاميرا إلى رمز QR الظاهر في صفحة طرد المرسل. يؤكد أنه الطرد الصحيح."],
    ["crScanStarting", "Ouverture de la caméra…", "Opening the camera…", "جارٍ فتح الكاميرا…"],
    ["crScanLooking", "Recherche d'un QR Code…", "Looking for a QR code…", "جارٍ البحث عن رمز QR…"],
    ["crScanNoCamera", "Caméra indisponible : prenez une photo du QR Code.", "Camera unavailable: take a photo of the QR code.", "الكاميرا غير متاحة: التقط صورة لرمز QR."],
    ["crScanPhoto", "Photo du QR Code", "Photo of the QR code", "صورة رمز QR"],
    ["crScanNotFound", "Aucun QR Code lisible sur la photo.", "No readable QR code in the photo.", "لا يوجد رمز QR مقروء في الصورة."],
    ["crScanUnknown", "Ce QR Code n'est pas un QR Code d'expédition GOTRAJET.", "This is not a GOTRAJET shipment QR code.", "هذا ليس رمز QR لإرسالية GOTRAJET."],
    ["crScanWrong", "Ce QR Code est celui d'une autre expédition (#{id}).", "This QR code belongs to another shipment (#{id}).", "هذا الرمز يخص إرسالية أخرى (#{id})."],
    ["crScanOkDeliver", "Bon colis. Saisissez maintenant le code du destinataire.", "Right parcel. Now enter the recipient's code.", "الطرد الصحيح. أدخل الآن رمز المرسل إليه."],
    ["crScanAgain", "Scanner à nouveau", "Scan again", "المسح مجدداً"],
    // Publish (screen 09)
    ["crDetails", "Détails de l'annonce", "Listing details", "تفاصيل الإعلان"],
    ["crArrival", "Arrivée estimée", "Estimated arrival", "الوصول المتوقع"],
    ["crArrivalHint", "Laissez vide pour l'estimation d'après la route : {eta}.", "Leave empty for the estimate from the road: {eta}.", "اتركه فارغاً لاعتماد التقدير حسب الطريق: {eta}."],
    ["crArrivalAuto", "{time} (estimée d'après la route)", "{time} (estimated from the road)", "{time} (تقدير حسب الطريق)"],
    ["crVolume", "Volume disponible (litres)", "Free volume (litres)", "الحجم المتاح (لتر)"],
    ["crVolumeHint", "Coffre d'une citadine ≈ 300 L, d'un break ≈ 500 L.", "Small car boot ≈ 300 L, estate ≈ 500 L.", "صندوق سيارة صغيرة ≈ 300 لتر، سيارة عائلية ≈ 500 لتر."],
    ["crDetour", "Détour maximal accepté", "Longest detour accepted", "أقصى انعطاف مقبول"],
    ["crDetour0", "Aucun détour", "No detour", "بدون انعطاف"],
    ["crDetourKm", "{n} km", "{n} km", "{n} كلم"],
    ["crStops", "Étapes", "Stops", "المحطات"],
    ["crStopsHint", "Villes de passage où vous pouvez prendre ou déposer des colis (5 au plus).", "Cities on the way where you can pick up or drop off parcels (5 at most).", "مدن العبور حيث يمكنك استلام أو تسليم طرود (5 كحد أقصى)."],
    ["crAddStop", "Ajouter une étape", "Add a stop", "إضافة محطة"],
    ["crRemoveStop", "Retirer l'étape", "Remove the stop", "حذف المحطة"],
    ["crStop", "Étape {n}", "Stop {n}", "المحطة {n}"],
    ["crPreview", "Prévisualiser", "Preview", "معاينة"],
    ["crPreviewTitle", "Aperçu de votre annonce", "Preview of your listing", "معاينة إعلانك"],
    ["crPreviewSub", "Voici ce que verront les expéditeurs. Fermez pour modifier, ou publiez.", "This is what senders will see. Close to change it, or publish.", "هذا ما سيراه المرسلون. أغلق للتعديل أو انشر."],
    // My trip
    ["crListing", "Annonce", "Listing", "الإعلان"],
    ["crActive", "Visible dans les recherches", "Visible in search", "ظاهر في البحث"],
    ["crPaused", "Suspendue", "Paused", "موقوف"],
    ["crPausedSub", "Masquée des recherches : aucune nouvelle demande. Les demandes reçues et les colis acceptés continuent.", "Hidden from search: no new request. Requests received and accepted parcels go on.", "مخفي من البحث: لا طلبات جديدة. تستمر الطلبات الواردة والطرود المقبولة."],
    ["crPause", "Suspendre l'annonce", "Pause the listing", "إيقاف الإعلان مؤقتاً"],
    ["crResume", "Réactiver l'annonce", "Resume the listing", "إعادة تفعيل الإعلان"],
    ["crEdit", "Modifier l'annonce", "Edit the listing", "تعديل الإعلان"],
    ["crEditLocked", "Modifiable quand aucune demande n'est en attente ni acceptée : les expéditeurs ont réservé à ces conditions.", "Editable when no request is waiting or accepted: senders booked on these terms.", "قابل للتعديل عندما لا يوجد طلب منتظر أو مقبول: حجز المرسلون بهذه الشروط."],
    ["crPausedT", "Annonce suspendue", "Listing paused", "تم إيقاف الإعلان"],
    ["crResumedT", "Annonce réactivée", "Listing resumed", "تمت إعادة تفعيل الإعلان"],
    ["crSavedT", "Annonce modifiée", "Listing updated", "تم تعديل الإعلان"],
    // Server errors
    ["err_trip_paused", "Ce trajet est suspendu par le voyageur : il n'accepte pas de nouvelle demande.", "This trip is paused by the traveller: no new request.", "أوقف المسافر هذه الرحلة: لا يقبل طلبات جديدة."],
    ["err_trip_has_requests", "Répondez d'abord aux demandes en attente : les expéditeurs ont réservé à ces conditions.", "Answer the waiting requests first: senders booked on these terms.", "أجب أولاً عن الطلبات المنتظرة: حجز المرسلون بهذه الشروط."],
    ["err_invalid_stops", "Étapes invalides : choisissez des villes différentes du départ et de l'arrivée.", "Invalid stops: choose cities other than the start and the end.", "محطات غير صالحة: اختر مدناً غير مدينتي الانطلاق والوصول."],
    ["err_arrival_before_departure", "L'arrivée estimée doit être après le départ.", "The estimated arrival must be after the departure.", "يجب أن يكون الوصول المتوقع بعد الانطلاق."],
    ["err_trip_closed", "Ce trajet est terminé ou annulé.", "This trip is finished or cancelled.", "هذه الرحلة منتهية أو ملغاة."],
  ].forEach(([k, fr, en, ar]) => phrase(k, fr, en, ar));

  const nf = (n, d = 0) => new Intl.NumberFormat(locale(), { maximumFractionDigits: d }).format(n);
  const timeText = (ms) => new Date(ms).toLocaleString(locale(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const kmOf = (a, b) => {
    try {
      return roadKm(a, b) || 0;
    } catch {
      return 0;
    }
  };
  const estimate = (from, to, date, time) => {
    const start = Date.parse(`${date}T${time || "09:00"}`);
    return Number.isFinite(start) ? start + (kmOf(from, to) / 80) * 3600e3 : 0;
  };
  const arrivalText = (trip) => {
    if (trip.arrival) return timeText(Date.parse(trip.arrival));
    const at = estimate(trip.from, trip.to, trip.date, trip.time);
    return at ? fill("crArrivalAuto", { time: timeText(at) }) : "—";
  };
  const stopsOf = (trip) => (Array.isArray(trip.stops) ? trip.stops : []).filter(Boolean);
  const OPEN = ["awaiting", "accepted", "pickedUp"];
  const lockedTrip = (trip) => incomingAll().some((r) => r.tripId === trip.id && OPEN.includes(r.status));
  async function callApi(path, method, body) {
    try {
      return await window.GJ.api(path, { method, body });
    } catch (e) {
      const key = "err_" + (e?.detail || "error");
      toast(COPY[key] ? t(key) : t("err_error"));
      return null;
    }
  }
  async function reload() {
    if (window.GJ?.S) window.GJ.S.tripsAt = 0;
    await window.GJ?.refresh?.();
    render();
  }

  /* ---------- Dashboard (screen 08) ---------- */
  function ratingAvg() {
    const list = SERVER ? window.GJ?.S?.received || [] : typeof sampleReviews !== "undefined" ? sampleReviews : [];
    const notes = list.map((r) => Number(r.rating)).filter((n) => n > 0);
    return notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : 0;
  }
  function missionKpis() {
    const all = incomingAll();
    const accepted = all.filter((r) => ["accepted", "pickedUp", "delivered"].includes(r.status)).length;
    const delivered = all.filter((r) => r.status === "delivered").length;
    const e = earningsSummary();
    const avg = ratingAvg();
    return panel(
      `<h2>${t("crKpiTitle")}</h2><div class="cr-kpis">${kpi("bell", nf(all.length), t("crReceived"))}${kpi("check", nf(accepted), t("crAccepted"), "blue")}${kpi("box", nf(delivered), t("crDeliveries"), "green")}${kpi("wallet", money(e.total), t("crRevenue"), "orange")}${kpi("star", avg ? nf(avg, 1) + " / 5" : "—", avg ? t("crAvgRating") : t("crAvgRating") + " · " + t("crNoRating"))}</div>`,
      "cr-kpi-panel",
    );
  }
  const EXTRA_TILES = [
    ["publish", "plus", "crPublish"],
    ["cr-missions", "truck", "crMyMissions"],
    ["earnings", "wallet", "crMyEarnings"],
    ["verification", "shield", "crProProfile"],
  ];
  const baseTraveler = pages["space-traveler"];
  pages["space-traveler"] = () => {
    let html = baseTraveler();
    const at = html.indexOf('<section class="quick-actions traveler-tiles"');
    if (at >= 0) {
      const end = html.indexOf("</section>", at);
      const tiles = EXTRA_TILES.map(([p, i, k]) =>
        p.startsWith("cr-")
          ? `<button class="quick" data-action="${p}"><span class="tile-icon">${icon(i)}</span><div><b>${t(k)}</b></div><span>›</span></button>`
          : `<button class="quick" data-go="${p}"><span class="tile-icon">${icon(i)}</span><div><b>${t(k)}</b></div><span>›</span></button>`,
      ).join("");
      if (end > at) html = html.slice(0, end) + tiles + html.slice(end);
    }
    return html.includes('<div class="kpi-grid">') ? html.replace('<div class="kpi-grid">', missionKpis() + '<div class="kpi-grid">') : html;
  };

  /* ---------- Missions: distance, ask, start, scan ---------- */
  const ROUTE_H4 = () => `<h4>${icon("route")}${t("routeLabel")}</h4>`;
  const baseCard = requestCard;
  requestCard = function (r) {
    let html = baseCard.apply(this, arguments);
    const trip = reqTrip(r);
    if (trip.from && html.includes(ROUTE_H4()))
      html = html.replace(ROUTE_H4(), ROUTE_H4() + `<p class="cr-distance">${t("crDistance")} : <b>${routeFacts(trip.from, trip.to)}</b></p>`);
    const extra = [];
    if (r.status === "awaiting") extra.push(`<button type="button" class="btn outline" data-action="cr-ask" data-value="${esc(r.id)}">${icon("chat")}${t("crAsk")}</button>`);
    if (r.status === "accepted" && trip.id && trip.status === "upcoming")
      extra.push(`<button type="button" class="btn outline" data-action="trip-advance" data-value="${esc(trip.id)}">${icon("route")}${t("crStart")}</button>`);
    if (["accepted", "pickedUp"].includes(r.status)) extra.push(`<button type="button" class="btn outline" data-action="cr-scan" data-value="${esc(r.id)}">${icon("qr")}${t("crScan")}</button>`);
    const end = html.lastIndexOf("</footer></article>");
    return extra.length && end > 0 ? html.slice(0, end) + extra.join("") + html.slice(end) : html;
  };
  const ASK = ["crAskQ1", "crAskQ2", "crAskQ3", "crAskQ4"];
  function askModal(r) {
    modal(
      `<h2>${icon("chat")} ${fill("crAskTitle", { name: esc(r.sender) })}</h2><p class="muted">${t("crAskSub")}</p><form id="cr-ask-form" data-id="${esc(r.id)}"><div class="cg-chips">${ASK.map((k) => `<button type="button" class="cg-chip" data-action="cr-ask-pick" data-value="${k}">${t(k)}</button>`).join("")}</div><label class="form-label">${t("crAskLabel")}<textarea name="question" required minlength="3" maxlength="900" rows="3"></textarea></label><button class="btn wide">${icon("chat")}${t("crAskSend")}</button></form>`,
    );
  }
  submits["cr-ask-form"] = async (form) => {
    const r = getIncoming(form.dataset.id);
    const q = String(new FormData(form).get("question") || "").trim();
    if (!r || !q) return;
    const text = `#${r.id} · ${q}`;
    if (SERVER) {
      if (!r.senderId || !(await callApi("/api/messages", "POST", { to: r.senderId, body: text }))) return;
      await window.GJ.refresh();
    } else {
      (state.messages[r.sender] ||= []).push({ text, at: new Date().toISOString() });
      persist();
    }
    toast(fill("crAskSent", { name: r.sender }));
    actions["contact-traveler"]({ dataset: { value: r.sender } });
  };

  // QR scan: the sender's shipment QR holds "GOTRAJET:<shipment number>" (js/cargo.js); scanning it proves the
  // traveller has the right parcel. Pickup is then confirmed; delivery still needs the recipient's code.
  const scripts = {};
  const loadScript = (src) =>
    (scripts[src] ??= new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => {
        delete scripts[src];
        reject(new Error("network"));
      };
      document.head.appendChild(s);
    }));
  async function qrReader() {
    if ("BarcodeDetector" in window) {
      try {
        if ((await window.BarcodeDetector.getSupportedFormats()).includes("qr_code")) {
          const det = new window.BarcodeDetector({ formats: ["qr_code"] });
          return async (source) => (await det.detect(source))[0]?.rawValue || null;
        }
      } catch {}
    }
    await loadScript("js/vendor/jsQR.js");
    const c = document.createElement("canvas"),
      ctx = c.getContext("2d", { willReadFrequently: true });
    return async (source) => {
      const w = source.videoWidth || source.naturalWidth || source.width,
        h = source.videoHeight || source.naturalHeight || source.height;
      if (!w || !h) return null;
      const k = Math.min(1, 800 / Math.max(w, h));
      c.width = Math.round(w * k);
      c.height = Math.round(h * k);
      ctx.drawImage(source, 0, 0, c.width, c.height);
      return window.jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data || null;
    };
  }
  let scan = null;
  function stopScan() {
    if (!scan) return;
    scan.stopped = true;
    scan.stream?.getTracks().forEach((tr) => tr.stop());
    scan = null;
  }
  const scanStatus = (text) => {
    const el = document.getElementById("cr-scan-status");
    if (el) el.textContent = text;
  };
  async function openScanner(rid) {
    stopScan();
    modal(
      `<h2>${icon("qr")} ${t("crScanTitle")}</h2><p class="muted">${t("crScanHint")}</p><div class="ec-scan-view"><video playsinline muted aria-label="${esc(t("crScanTitle"))}"></video><span class="ec-scan-frame" aria-hidden="true"></span></div><p id="cr-scan-status" class="muted" role="status" aria-live="polite">${t("crScanStarting")}</p><div class="detail-actions"><label class="btn outline">${icon("camera")}${t("crScanPhoto")}<input type="file" accept="image/*" capture="environment" data-cr-scan-photo="${esc(rid)}" class="sr-only"></label><button type="button" class="btn outline" data-action="close">${t("cancel")}</button></div>`,
    );
    const me = (scan = { stopped: false });
    try {
      const read = await qrReader();
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
      me.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      const video = document.querySelector(".ec-scan-view video");
      if (me.stopped || !video) return stopScan();
      video.srcObject = me.stream;
      await video.play();
      scanStatus(t("crScanLooking"));
      const tick = async () => {
        if (me.stopped || document.getElementById("modal")?.hidden || !document.contains(video)) return me === scan && stopScan();
        const text = await read(video).catch(() => null);
        if (text) return scanned(rid, text);
        setTimeout(tick, 250);
      };
      tick();
    } catch {
      if (me === scan) {
        scanStatus(t("crScanNoCamera"));
        me.stream?.getTracks().forEach((tr) => tr.stop());
      }
    }
  }
  function scanned(rid, text) {
    stopScan();
    const m = String(text || "").trim().match(/^GOTRAJET:(\S+)$/);
    const retry = () => {
      const st = document.getElementById("cr-scan-status");
      if (st && !st.nextElementSibling?.matches(".cr-retry"))
        st.insertAdjacentHTML("afterend", `<div class="detail-actions cr-retry"><button type="button" class="btn" data-action="cr-scan" data-value="${esc(rid)}">${icon("qr")}${t("crScanAgain")}</button></div>`);
    };
    if (!m) {
      scanStatus(t("crScanUnknown"));
      return retry();
    }
    if (m[1] !== rid) {
      scanStatus(fill("crScanWrong", { id: m[1] }));
      return retry();
    }
    const r = getIncoming(rid);
    closeModal();
    if (!r) return;
    const el = { dataset: { value: rid } };
    if (r.status === "accepted") return actions["pickup-request"](el);
    if (r.status === "pickedUp") {
      toast(t("crScanOkDeliver"));
      return actions["deliver-request"](el);
    }
  }
  async function scanPhoto(rid, file) {
    stopScan();
    try {
      const read = await qrReader();
      const url = URL.createObjectURL(file);
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = url;
      });
      const text = await read(img);
      URL.revokeObjectURL(url);
      if (text) return scanned(rid, text);
    } catch {}
    scanStatus(t("crScanNotFound"));
  }
  document.addEventListener("change", (e) => {
    const rid = e.target.dataset?.crScanPhoto;
    if (rid && e.target.files?.[0]) scanPhoto(rid, e.target.files[0]);
  });

  /* ---------- Publish a trip (screen 09) ---------- */
  const DETOURS = [0, 5, 10, 20, 50];
  const cityOptions = (value = "") => `<option value="">—</option>${CITIES.map((c) => `<option value="${esc(c)}" ${c === value ? "selected" : ""}>${esc(c)}</option>`).join("")}`;
  const stopRow = (value = "", n = 1) =>
    `<div class="cr-stop"><label class="form-label">${fill("crStop", { n: nf(n) })}<select name="stop">${cityOptions(value)}</select></label><button type="button" class="btn ghost" data-action="cr-stop-remove" aria-label="${esc(t("crRemoveStop"))}">×</button></div>`;
  function detailsBlock(v = {}) {
    const stops = stopsOf(v);
    return `<fieldset class="cg-extras cr-details"><legend>${t("crDetails")}</legend><div class="form-grid"><div>${field(t("crArrival"), "arrival", v.arrival || "", "datetime-local", 'aria-describedby="cr-arrival-hint"')}<p class="muted cg-hint" id="cr-arrival-hint"></p></div><div>${field(t("crVolume"), "volume", v.volume || "", "number", 'min="0" max="200000" step="1" inputmode="numeric" aria-describedby="cr-volume-hint"')}<p class="muted cg-hint" id="cr-volume-hint">${t("crVolumeHint")}</p></div><label class="form-label">${t("crDetour")}<select name="detour">${DETOURS.map((n) => `<option value="${n}" ${Number(v.detour || 0) === n ? "selected" : ""}>${n ? fill("crDetourKm", { n: nf(n) }) : t("crDetour0")}</option>`).join("")}</select></label></div><div class="cr-stops"><b>${t("crStops")}</b><small class="block muted">${t("crStopsHint")}</small><div class="cr-stop-list">${stops.map((c, i) => stopRow(c, i + 1)).join("")}</div><button type="button" class="btn outline" data-action="cr-stop-add">${icon("plus")}${t("crAddStop")}</button></div></fieldset>`;
  }
  // The arrival hint follows the cities, date and time as they are typed
  function updateArrivalHint(form) {
    const hint = form?.querySelector("#cr-arrival-hint");
    if (!hint) return;
    const v = (n) => form.elements.namedItem(n)?.value || "";
    const at = estimate(v("from"), v("to"), v("date"), v("time"));
    hint.textContent = at ? fill("crArrivalHint", { eta: timeText(at) }) : "";
  }
  ["input", "change"].forEach((type) =>
    document.addEventListener(type, (e) => {
      const f = e.target.form;
      if (f && (f.id === "publish-form" || f.id === "cr-edit-form") && ["from", "to", "date", "time"].includes(e.target.name)) updateArrivalHint(f);
    }),
  );
  const basePublish = pages.publish;
  pages.publish = () => {
    let html = basePublish();
    if (!html.includes('id="publish-form"')) return html;
    if (html.includes('<div class="price-hint"')) html = html.replace('<div class="price-hint"', detailsBlock() + '<div class="price-hint"');
    const at = html.lastIndexOf('<button class="btn wide">');
    if (at > 0) html = html.slice(0, at) + `<button type="button" class="btn outline cr-preview-btn" data-action="cr-preview">${icon("eye")}${t("crPreview")}</button>` + html.slice(at);
    setTimeout(() => updateArrivalHint(document.getElementById("publish-form")));
    return html;
  };
  // Demo: the trip is built from the form fields; fix the types and keep every stop (FormData keeps them all)
  if (!SERVER) {
    const baseSubmit = submits["publish-form"];
    submits["publish-form"] = (form) => {
      const stops = new FormData(form).getAll("stop").filter(Boolean);
      const before = state.published[0];
      const r = baseSubmit(form);
      const p = state.published[0];
      if (p && p !== before) {
        delete p.stop;
        Object.assign(p, { stops: [...new Set(stops)].filter((c) => c !== p.from && c !== p.to).slice(0, 5), volume: Number(p.volume) || 0, detour: Number(p.detour) || 0, arrival: p.arrival && p.arrival >= `${p.date}T${p.time}` ? p.arrival : "" });
        persist();
      }
      return r;
    };
  }
  function previewTrip(form) {
    const d = Object.fromEntries(new FormData(form));
    const trip = {
      id: "preview",
      name: state.profile?.name || "GOTRAJET",
      rating: ratingAvg() || 0,
      reviews: (SERVER ? window.GJ?.S?.received || [] : typeof sampleReviews !== "undefined" ? sampleReviews : []).length,
      from: d.from,
      to: d.to,
      date: d.date,
      time: d.time,
      price: Number(d.price) || 0,
      seats: Number(d.seats) || 1,
      freeSeats: Number(d.seats) || 1,
      weight: Number(d.weight) || 0,
      vehicle: d.vehicle || "car",
      vehicleModel: d.vehicleModel || "",
      arrival: d.arrival || "",
      volume: Number(d.volume) || 0,
      detour: Number(d.detour) || 0,
      stops: new FormData(form).getAll("stop").filter(Boolean),
      pickup: d.pickup,
      dropoff: d.dropoff,
      notes: d.notes,
      verified: true,
    };
    let card = "";
    const all = filters.all;
    filters.all = true; // no "along the way" chip from the sender search in the preview
    try {
      card = resultRow(trip).replace(/<button class="favorite-inline[\s\S]*?<\/button>/, "").replace(/<button class="btn[^"]*" data-go="detail\/preview"[^>]*>[\s\S]*?<\/button>/, "");
    } catch {
    } finally {
      filters.all = all;
    }
    return `<h2>${icon("eye")} ${t("crPreviewTitle")}</h2><p class="muted">${t("crPreviewSub")}</p><div class="cr-preview">${card}${optionsList(trip)}</div><div class="detail-actions"><button type="button" class="btn" data-action="cr-preview-publish">${t("publishTrip")}${icon("arrow")}</button><button type="button" class="btn outline" data-action="close">${t("close")}</button></div>`;
  }
  function optionsList(trip, withEmpty = true) {
    const rows = [
      ["crArrival", esc(arrivalText(trip))],
      ["crVolume", trip.volume ? nf(trip.volume) + " L" : withEmpty ? "—" : ""],
      ["crDetour", trip.detour ? fill("crDetourKm", { n: nf(trip.detour) }) : withEmpty ? t("crDetour0") : ""],
      ["crStops", stopsOf(trip).length ? stopsOf(trip).map(esc).join(" → ") : withEmpty ? "—" : ""],
      ["pickup", esc(trip.pickup || "")],
      ["dropoff", esc(trip.dropoff || "")],
    ];
    return infoList(rows);
  }

  /* ---------- My trip: listing panel (pause, edit) ---------- */
  function listingPanel(trip) {
    const paused = !!trip.paused;
    const upcoming = trip.status === "upcoming";
    const locked = lockedTrip(trip);
    return `<section class="panel info-card cr-listing ${paused ? "is-paused" : ""}"><div class="section-heading"><h2>${icon("route")}${t("crListing")}</h2><span class="badge ${paused ? "status-cancelled" : "status-delivered"}">${t(paused ? "crPaused" : "crActive")}</span></div>${paused ? `<p class="notice">${t("crPausedSub")}</p>` : ""}${optionsList(trip, false)}${
      upcoming
        ? `<div class="detail-actions"><button type="button" class="btn outline" data-action="${paused ? "cr-resume" : "cr-pause"}" data-value="${esc(trip.id)}">${icon(paused ? "play" : "pause")}${t(paused ? "crResume" : "crPause")}</button><button type="button" class="btn outline" data-action="cr-edit" data-value="${esc(trip.id)}" ${locked ? "disabled" : ""}>${icon("settings")}${t("crEdit")}</button></div>${locked ? `<p class="muted cg-hint">${t("crEditLocked")}</p>` : ""}`
        : ""
    }</section>`;
  }
  const baseTrip = pages.trip;
  pages.trip = () => {
    const html = baseTrip();
    const trip = getMyTrip(route.param);
    if (!trip) return html;
    const at = html.indexOf('<section class="trip-section">');
    const block = listingPanel(trip);
    return at > 0 ? html.slice(0, at) + block + html.slice(at) : html + block;
  };
  // Trip cards: show a paused listing at a glance
  const baseTripCard = tripCardMine;
  tripCardMine = function (trip) {
    const html = baseTripCard.apply(this, arguments);
    return trip.paused ? html.replace("</header>", `<span class="badge status-cancelled cr-paused-badge">${icon("pause")}${t("crPaused")}</span></header>`) : html;
  };
  // Demo: paused listings are not offered to senders (the backend filters them in its search)
  if (!SERVER) {
    const baseAll = allTrips;
    allTrips = function () {
      return baseAll.apply(this, arguments).filter((p) => !p.paused);
    };
  }
  // Public trip page: the new listing details, when given
  const baseDetail = pages.detail;
  pages.detail = () => {
    const html = baseDetail();
    const p = getTrip(route.param);
    if (!p || !(p.arrival || p.volume || p.detour || stopsOf(p).length)) return html;
    const rows = [
      ["crArrival", arrivalText(p)],
      p.volume ? ["crVolume", nf(p.volume) + " L"] : null,
      p.detour ? ["crDetour", fill("crDetourKm", { n: nf(p.detour) })] : null,
      stopsOf(p).length ? ["crStops", stopsOf(p).join(" → ")] : null,
    ]
      .filter(Boolean)
      .map(([k, v]) => `<div class="payment-row"><span>${t(k)}</span><b>${esc(v)}</b></div>`)
      .join("");
    return html.replace('<div class="detail-actions">', rows + '<div class="detail-actions">');
  };

  function editModal(trip) {
    modal(
      `<h2>${icon("settings")} ${t("crEdit")}</h2><p class="muted">${esc(trip.from)} → ${esc(trip.to)}</p><form id="cr-edit-form" data-id="${esc(trip.id)}"><input type="hidden" name="from" value="${esc(trip.from)}"><input type="hidden" name="to" value="${esc(trip.to)}"><div class="form-grid">${field(t("departureDate"), "date", trip.date, "date", `required min="${today()}"`)}${field(t("time"), "time", trip.time, "time", "required")}${field(t("price") + " (MAD)", "price", trip.price, "number", 'min="10" max="2000" required')}${field(t("parcelCount"), "seats", trip.seats, "number", 'min="1" max="20" required')}${field(t("maxWeight"), "weight", trip.weight, "number", 'min="1" max="20" required')}${field(t("pickup"), "pickup", trip.pickup || "", "text", 'maxlength="200"')}${field(t("dropoff"), "dropoff", trip.dropoff || "", "text", 'maxlength="200"')}<label class="form-label full">${t("notes")}<textarea name="notes" maxlength="500">${esc(trip.notes || "")}</textarea></label></div>${detailsBlock(trip)}<button class="btn wide">${t("save")}</button></form>`,
    );
    setTimeout(() => updateArrivalHint(document.getElementById("cr-edit-form")));
  }
  submits["cr-edit-form"] = async (form) => {
    const trip = getMyTrip(form.dataset.id);
    if (!trip) return;
    const d = Object.fromEntries(new FormData(form));
    const stops = [...new Set(new FormData(form).getAll("stop").filter(Boolean))];
    if (new Date(d.date + "T" + d.time).getTime() <= Date.now()) return toast(t("dateError"));
    if (stops.some((c) => c === trip.from || c === trip.to)) return toast(t("err_invalid_stops"));
    if (d.arrival && d.arrival < `${d.date}T${d.time}`) return toast(t("err_arrival_before_departure"));
    const edit = { date: d.date, time: d.time, price: Number(d.price), seats: Number(d.seats), weight: Number(d.weight), pickup: d.pickup || "", dropoff: d.dropoff || "", notes: d.notes || "" };
    const opts = { arrival: d.arrival || "", volume: Number(d.volume) || 0, detour: Number(d.detour) || 0, stops };
    if (SERVER) {
      if (!(await callApi(`/api/trips/${trip.id}`, "PATCH", edit))) return;
      if (!(await callApi(`/api/trips/${trip.id}/options`, "PUT", opts))) return;
      closeModal();
      await reload();
    } else {
      if (lockedTrip(trip)) return toast(t("err_trip_has_requests"));
      changeTravel(state.published, trip.id, { ...edit, ...opts });
      closeModal();
      render();
    }
    toast(t("crSavedT"));
  };
  async function setPaused(tid, paused) {
    const trip = getMyTrip(tid);
    if (!trip) return;
    if (SERVER) {
      if (!(await callApi(`/api/trips/${tid}/${paused ? "pause" : "resume"}`, "POST"))) return;
      await reload();
    } else {
      changeTravel(state.published, tid, { paused });
      render();
    }
    toast(t(paused ? "crPausedT" : "crResumedT"));
  }

  /* ---------- Actions ---------- */
  Object.assign(actions, {
    "cr-missions": () => {
      requestTab = "accepted";
      go("requests");
    },
    "cr-ask": (el) => {
      const r = getIncoming(el.dataset.value);
      if (r) askModal(r);
    },
    "cr-ask-pick": (el) => {
      const box = document.querySelector('#cr-ask-form [name="question"]');
      if (!box) return;
      box.value = (box.value.trim() ? box.value.trim() + " " : "") + t(el.dataset.value);
      box.focus();
    },
    "cr-scan": (el) => openScanner(el.dataset.value),
    "cr-stop-add": (el) => {
      const list = el.closest(".cr-stops")?.querySelector(".cr-stop-list");
      if (!list) return;
      const n = list.querySelectorAll(".cr-stop").length;
      if (n >= 5) return toast(t("crStopsHint"));
      list.insertAdjacentHTML("beforeend", stopRow("", n + 1));
      list.lastElementChild.querySelector("select")?.focus();
    },
    "cr-stop-remove": (el) => {
      const list = el.closest(".cr-stop-list");
      el.closest(".cr-stop")?.remove();
      list?.querySelectorAll(".cr-stop").forEach((row, i) => {
        const label = row.querySelector("label");
        if (label?.firstChild) label.firstChild.textContent = fill("crStop", { n: nf(i + 1) });
      });
    },
    "cr-preview": () => {
      const form = document.getElementById("publish-form");
      if (!form) return;
      if (!form.reportValidity()) return;
      modal(previewTrip(form));
    },
    "cr-preview-publish": () => {
      closeModal();
      document.getElementById("publish-form")?.requestSubmit();
    },
    "cr-pause": (el) => setPaused(el.dataset.value, true),
    "cr-resume": (el) => setPaused(el.dataset.value, false),
    "cr-edit": (el) => {
      const trip = getMyTrip(el.dataset.value);
      if (!trip) return;
      if (lockedTrip(trip)) return toast(t("err_trip_has_requests"));
      editModal(trip);
    },
  });

  window.GJCarrier = { arrivalText, estimate, lockedTrip };
})();
