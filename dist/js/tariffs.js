/* GOTRAJET — team rates and editing a request (GOTRAJET CARGO spec: admin "zones et tarifs", screen 07).
   Added on top of the existing pages, nothing is removed:
   - rates: with the backend, the price hints (publish form, "how much?" tool) follow the rates set by the team in the
     admin panel (a rule per route or a default rule); without a rule, or in the static demo, the usual calculation stays;
   - editing a request: while the traveller has not accepted it, the sender can change the parcel's details
     (contents, weight, size, declared value, recipient, addresses, instructions). The amount paid does not change,
     so the number of parcels, the insurance and the payment stay as booked. The traveller is told.
   Loaded after wallet.js. */
(() => {
  const SERVER = !!window.GJ_SERVER;

  [
    ["edEdit", "Modifier la demande", "Edit the request", "تعديل الطلب"],
    ["edTitle", "Modifier la demande", "Edit the request", "تعديل الطلب"],
    ["edSub", "Possible tant que le voyageur n'a pas accepté. Le montant payé ne change pas : le nombre de colis, l'assurance et le paiement restent ceux de la réservation.", "Possible until the traveller accepts. The amount paid does not change: the number of parcels, the insurance and the payment stay as booked.", "ممكن ما دام المسافر لم يقبل. المبلغ المدفوع لا يتغير: عدد الطرود والتأمين والدفع تبقى كما في الحجز."],
    ["edSave", "Enregistrer les modifications", "Save the changes", "حفظ التعديلات"],
    ["edSaved", "Demande modifiée. Le voyageur est prévenu.", "Request updated. The traveller has been told.", "تم تعديل الطلب. تم إشعار المسافر."],
    ["edSavedLocal", "Demande modifiée.", "Request updated.", "تم تعديل الطلب."],
    ["edNothing", "Aucune modification.", "No change.", "لا يوجد تعديل."],
    ["edTooHeavy", "Ce trajet accepte {max} kg au plus par colis.", "This trip takes {max} kg at most per parcel.", "هذه الرحلة تقبل {max} كغ كحد أقصى لكل طرد."],
    ["edValue", "Valeur déclarée (MAD)", "Declared value (MAD)", "القيمة المصرح بها (درهم)"],
    ["requestUpdated", "Demande modifiée par l'expéditeur", "Request edited by the sender", "عدّل المرسل الطلب"],
    ["err_parcel_not_editable", "Le voyageur a déjà répondu : la demande ne peut plus être modifiée.", "The traveller has already answered: the request can no longer be edited.", "رد المسافر بالفعل: لم يعد ممكناً تعديل الطلب."],
    ["err_too_heavy", "Trop lourd pour ce trajet.", "Too heavy for this trip.", "ثقيل جداً على هذه الرحلة."],
    ["err_invalid_phone", "Numéro de téléphone non valide.", "Invalid phone number.", "رقم الهاتف غير صالح."],
  ].forEach(([k, fr, en, ar]) => {
    if (!COPY[k]) phrase(k, fr, en, ar);
  });

  /* ---------- Rates set by the team ---------- */
  let rules = [];
  const round = (n) => Math.max(5, Math.round(n / 5) * 5);
  const ruleFor = (from, to) =>
    rules.find((r) => (r.from === from && r.to === to) || (r.from === to && r.to === from)) || rules.find((r) => !r.from);
  const baseAdvice = priceAdvice;
  priceAdvice = function (from, to, trips) {
    const a = baseAdvice.apply(this, arguments);
    const r = a && ruleFor(from, to);
    if (!r) return a;
    const centre = Math.min(r.max, Math.max(r.min, r.base + r.perKm * a.km));
    return { ...a, low: round(Math.max(r.min, centre * 0.8)), high: round(Math.min(r.max, centre * 1.2)), suggested: round(centre), rule: r.from ? "route" : "default" };
  };
  if (SERVER)
    fetch("/api/pricing/rules", { credentials: "same-origin" })
      .then((res) => (res.ok ? res.json() : { rules: [] }))
      .then((d) => {
        rules = Array.isArray(d.rules) ? d.rules : [];
        if (!rules.length) return;
        // Update the hints already on the screen, without drawing the page again (a form may be half filled)
        const f = document.getElementById("publish-form");
        const hint = document.getElementById("price-hint");
        if (f && hint) hint.innerHTML = priceHint(f.elements.from.value, f.elements.to.value);
        const tool = document.getElementById("tools-price");
        if (tool) tool.innerHTML = toolsPrice();
      })
      .catch(() => {});

  /* ---------- Editing a request not accepted yet ---------- */
  const tripMax = (p) => Number((typeof getTrip === "function" && getTrip(p.tripId)?.weight) || p.maxWeight || 20);
  const basePage = pages.parcel;
  pages.parcel = () => {
    const html = basePage();
    const p = getParcel(route.param);
    if (!p || p.status !== "awaiting") return html;
    const button = `<button type="button" class="btn outline" data-action="ed-open" data-value="${esc(p.id)}">${icon("draft")}${t("edEdit")}</button>`;
    const at = html.indexOf('<button class="btn outline danger" data-action="cancel-booking"');
    return at > 0 ? html.slice(0, at) + button + html.slice(at) : html;
  };
  // Open requests (saved without a trip yet) can be edited too: they are kept on the device in both modes
  const openRequest = (id) => (state.requests || []).find((r) => r.id === id);
  const editable = (id) => openRequest(id) || (getParcel(id)?.status === "awaiting" ? getParcel(id) : null);
  const editButton = (id, cls = "btn outline") => `<button type="button" class="${cls}" data-action="ed-open" data-value="${esc(id)}">${icon("draft")}${t("edEdit")}</button>`;
  for (const name of ["parcels", "space-sender"]) {
    const base = pages[name];
    if (!base) continue;
    pages[name] = (...args) =>
      base(...args).replace(/(<button class="btn (?:blue|light)" data-action="request-search" data-value="([^"]*)">[\s\S]*?<\/button>)/g, (all, b, id) => b + editButton(id.replace(/&amp;/g, "&"), "btn outline"));
  }
  const num = (name, label, value, attrs) => field(label, name, value ?? "", "number", attrs);
  function openEdit(id) {
    const p = editable(id);
    if (!p) return;
    const max = openRequest(id) ? 20 : tripMax(p);
    modal(
      `<h2>${icon("draft")} ${t("edTitle")}</h2><p class="muted">${t("edSub")}</p><form id="ed-form" data-id="${esc(p.id)}"><label class="form-label">${t("type")}<select name="type">${["documents", "small", "medium", "large"].map((k) => `<option value="${k}" ${p.type === k ? "selected" : ""}>${t(k)}</option>`).join("")}</select></label><div class="form-grid dimensions-grid">${num("length", t("length"), p.length, 'min="0" max="200" step="0.1"')}${num("width", t("width"), p.width, 'min="0" max="200" step="0.1"')}${num("height", t("height"), p.height, 'min="0" max="200" step="0.1"')}${num("weight", t("weight"), p.weight, `required min="0.1" max="${max}" step="0.1"`)}</div><label class="form-label">${t("content")}<textarea name="content" maxlength="200" required>${esc(p.content || "")}</textarea></label>${num("value", t("edValue"), Number(p.value) || "", 'min="0" max="100000" step="1"')}<div class="form-grid">${field(t("pickup"), "pickup", p.pickup || "", "text", 'maxlength="200"')}${field(t("dropoff"), "dropoff", p.dropoff || "", "text", 'maxlength="200"')}${field(t("recipient"), "recipient", p.recipient || "", "text", 'required minlength="2" maxlength="80"')}${field(t("phone"), "recipientPhone", p.recipientPhone || p.phone || "", "tel", 'required minlength="8" maxlength="30"')}</div><label class="form-label">${t("notes")}<textarea name="notes" maxlength="1000">${esc(p.notes || "")}</textarea></label><div class="detail-actions"><button class="btn">${icon("check")}${t("edSave")}</button><button type="button" class="btn outline" data-action="close">${t("cancel")}</button></div></form>`,
    );
  }
  actions["ed-open"] = (el) => openEdit(el.dataset.value);

  submits["ed-form"] = async (form) => {
    const local = openRequest(form.dataset.id);
    const p = local || getParcel(form.dataset.id);
    if (!p) return closeModal();
    const d = Object.fromEntries(new FormData(form));
    const max = local ? 20 : tripMax(p);
    if (Number(d.weight) > max) return toast(fill("edTooHeavy", { max }));
    // Only what changed is sent
    const changes = {};
    for (const k of ["type", "content", "pickup", "dropoff", "recipient", "recipientPhone", "notes"]) {
      const v = String(d[k] ?? "").trim();
      const was = k === "recipientPhone" ? p.recipientPhone ?? p.phone : p[k];
      if (v !== String(was ?? "").trim()) changes[k] = v;
    }
    for (const k of ["length", "width", "height", "weight", "value"]) {
      if (d[k] === "" || d[k] == null) continue;
      const v = Number(d[k]);
      if (Number.isFinite(v) && v !== Number(p[k] || 0)) changes[k] = v;
    }
    if (!Object.keys(changes).length) {
      closeModal();
      return toast(t("edNothing"));
    }
    if (changes.recipientPhone && !/^\+?[\d\s.\-()]{8,30}$/.test(changes.recipientPhone)) return toast(t("err_invalid_phone"));
    if (local) {
      // The send form keeps the recipient's number as "phone"
      if ("recipientPhone" in changes) local.phone = changes.recipientPhone;
      Object.assign(local, changes);
      persist();
    } else if (SERVER) {
      try {
        await window.GJ.api(`/api/parcels/${encodeURIComponent(p.id)}`, { method: "PATCH", body: changes });
      } catch (e) {
        const key = "err_" + (e?.detail || "error");
        return toast(COPY[key] ? t(key) : t("err_error"));
      }
      await window.GJ.refresh();
    } else {
      changeParcel(p.id, changes);
    }
    closeModal();
    toast(t(local ? "edSavedLocal" : "edSaved"));
    render();
  };
})();
