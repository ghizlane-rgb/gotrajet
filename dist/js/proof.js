/* GOTRAJET — photos and proof from the GOTRAJET CARGO specification (§ 4.3 proof of delivery, § 7 messaging).
   Added on top of the existing pages, nothing is removed:
   - parcel photos: the photos taken in the send form go to the server with the booking; the sender can add more on
     the parcel page while it waits or is accepted;
   - proof of delivery: the traveller adds a photo at pickup, a photo at delivery and the recipient's signature
     (drawn on the screen); the sender sees them on the parcel page. The QR code and the recipient's code stay;
   - messages: send a photo in a conversation, and call the other person once their number is shared.
   With the backend the files are stored on the server and shown only to the people involved and the team
   (routers/cargo.py). In the static demo they are kept on this device. Loaded after carrier.js. */
(() => {
  const SERVER = !!window.GJ_SERVER;

  [
    ["pfPhotos", "Photos et preuves", "Photos and proof", "الصور والإثباتات"],
    ["pfKind_parcel", "Photos du colis", "Parcel photos", "صور الطرد"],
    ["pfKind_pickup", "Preuve de prise en charge", "Proof of pickup", "إثبات الاستلام"],
    ["pfKind_delivery", "Preuve de livraison", "Proof of delivery", "إثبات التسليم"],
    ["pfKind_signature", "Signature du destinataire", "Recipient's signature", "توقيع المرسل إليه"],
    ["pfAddParcel", "Ajouter une photo du colis", "Add a parcel photo", "إضافة صورة للطرد"],
    ["pfAddPickup", "Photo de prise en charge", "Pickup photo", "صورة الاستلام"],
    ["pfAddDelivery", "Photo de livraison", "Delivery photo", "صورة التسليم"],
    ["pfSign", "Signature du destinataire", "Recipient's signature", "توقيع المرسل إليه"],
    ["pfSignTitle", "Signature du destinataire", "Recipient's signature", "توقيع المرسل إليه"],
    ["pfSignSub", "Le destinataire signe avec le doigt dans le cadre. La signature est jointe à la preuve de livraison.", "The recipient signs with a finger in the box. The signature is added to the proof of delivery.", "يوقّع المرسل إليه بإصبعه داخل الإطار. يُرفق التوقيع بإثبات التسليم."],
    ["pfSignClear", "Effacer", "Clear", "مسح"],
    ["pfSignSave", "Enregistrer la signature", "Save the signature", "حفظ التوقيع"],
    ["pfSignEmpty", "Le cadre est vide : faites signer le destinataire.", "The box is empty: ask the recipient to sign.", "الإطار فارغ: اطلب من المرسل إليه التوقيع."],
    ["pfSaved", "Ajouté à l'expédition", "Added to the shipment", "تمت الإضافة إلى الإرسالية"],
    ["pfNone", "Aucune photo pour l'instant.", "No photo yet.", "لا توجد صور بعد."],
    ["pfPrivacy", "Visibles uniquement par l'expéditeur, le transporteur et l'équipe GOTRAJET en cas de réclamation.", "Seen only by the sender, the traveller and the GOTRAJET team in case of a claim.", "لا يراها إلا المرسل والناقل وفريق GOTRAJET في حالة شكاية."],
    ["pfLocal", "Gardées sur cet appareil (démonstration).", "Kept on this device (demo).", "محفوظة على هذا الجهاز (عرض توضيحي)."],
    ["pfChatPhoto", "Envoyer une photo", "Send a photo", "إرسال صورة"],
    ["pfChatPhotoShort", "Photo", "Photo", "صورة"],
    ["pfCall", "Appeler", "Call", "اتصال"],
    ["pfSent", "Photo envoyée", "Photo sent", "تم إرسال الصورة"],
    ["pfUploading", "Envoi de la photo…", "Sending the photo…", "جارٍ إرسال الصورة…"],
    ["err_wrong_step", "Ce n'est pas possible à cette étape de l'expédition.", "Not possible at this step of the shipment.", "غير ممكن في هذه المرحلة من الإرسالية."],
    ["err_too_many_photos", "3 photos au plus de ce type.", "3 photos of this kind at most.", "3 صور كحد أقصى من هذا النوع."],
    ["err_unsupported_file", "Format non accepté : JPEG, PNG ou WebP.", "Format not accepted: JPEG, PNG or WebP.", "صيغة غير مقبولة: JPEG أو PNG أو WebP."],
    ["err_not_your_parcel", "Cette expédition n'est pas la vôtre.", "This shipment is not yours.", "هذه الإرسالية ليست لك."],
    ["err_not_your_trip", "Cette mission n'est pas la vôtre.", "This mission is not yours.", "هذه المهمة ليست لك."],
    ["err_photo_not_found", "Photo introuvable.", "Photo not found.", "الصورة غير موجودة."],
    ["err_caption_too_long", "Légende trop longue.", "Caption too long.", "التعليق طويل جداً."],
    ["err_file_too_large", "Fichier trop lourd (5 Mo au plus).", "File too large (5 MB at most).", "الملف كبير جداً (5 ميغابايت كحد أقصى)."],
  ].forEach(([k, fr, en, ar]) => phrase(k, fr, en, ar));

  const KINDS = ["parcel", "pickup", "delivery", "signature"];
  const proofStore = { get: () => read("gj-proof", {}), set: (v) => write("gj-proof", v) };
  const fail = (e) => {
    const key = "err_" + (e?.detail || "error");
    toast(COPY[key] ? t(key) : t("err_error"));
  };
  // Images are downscaled before leaving the phone (1280 px, JPEG): faster to send, well under the 5 MB limit.
  const shrink = (file, max = 1280) =>
    new Promise((resolve, reject) => {
      if (!/^image\//.test(file.type)) return reject({ detail: "unsupported_file" });
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.8));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject({ detail: "unsupported_file" });
      };
      img.src = url;
    });
  const blobOf = async (dataUrl) => (await fetch(dataUrl)).blob();
  async function uploadParcelPhoto(pid, kind, dataUrl) {
    const fd = new FormData();
    fd.append("kind", kind);
    fd.append("file", await blobOf(dataUrl), kind + (dataUrl.startsWith("data:image/png") ? ".png" : ".jpg"));
    return window.GJ.api(`/api/parcels/${encodeURIComponent(pid)}/photos`, { method: "POST", form: fd });
  }
  // Photos taken in the send form (js/cargo.js), sent once the booking exists on the server
  async function uploadParcelPhotos(pid, photos) {
    for (const src of (photos || []).slice(0, 3)) {
      try {
        await uploadParcelPhoto(pid, "parcel", src);
      } catch {}
    }
  }

  /* ---------- Gallery ---------- */
  const srcOf = (ph) => ph.src || `/api/parcels/photos/${encodeURIComponent(ph.id)}`;
  function photosOf(item) {
    if (SERVER) return Array.isArray(item.photos) ? item.photos : [];
    return proofStore.get()[item.id] || [];
  }
  function gallery(list) {
    const groups = KINDS.map((k) => [k, list.filter((ph) => ph.kind === k)]).filter(([, l]) => l.length);
    if (!groups.length) return `<p class="muted">${t("pfNone")}</p>`;
    return groups
      .map(
        ([k, l]) =>
          `<div class="pf-group"><b>${t("pfKind_" + k)}</b><div class="cg-photo-row">${l
            .map((ph, i) => `<a class="cg-photo pf-photo ${k === "signature" ? "is-signature" : ""}" href="${esc(srcOf(ph))}" target="_blank" rel="noopener"><img src="${esc(srcOf(ph))}" alt="${esc(t("pfKind_" + k))} ${i + 1}" loading="lazy"></a>`)
            .join("")}</div></div>`,
      )
      .join("");
  }
  const fileButton = (label, ic, kind, id) =>
    `<label class="btn outline pf-add">${icon(ic)}${t(label)}<input type="file" accept="image/*" capture="environment" class="sr-only" data-pf-kind="${kind}" data-pf-id="${esc(id)}"></label>`;

  /* ---------- Sender: parcel page ---------- */
  const NOTE_AT = '<div class="notice demo-notice">';
  const baseParcel = pages.parcel;
  pages.parcel = () => {
    const html = baseParcel();
    const p = getParcel(route.param);
    if (!p) return html;
    const list = photosOf(p);
    const canAdd = SERVER && ["awaiting", "reserved"].includes(p.status) && list.filter((x) => x.kind === "parcel").length < 3;
    if (!list.length && !canAdd) return html;
    const block = `<section class="panel info-card pf-panel"><h2>${icon("camera")}${t("pfPhotos")}</h2>${gallery(list)}${canAdd ? `<div class="detail-actions">${fileButton("pfAddParcel", "camera", "parcel", p.id)}</div>` : ""}<p class="muted cg-hint">${icon("shield")} ${t("pfPrivacy")}</p></section>`;
    const at = html.lastIndexOf(NOTE_AT);
    return at > 0 ? html.slice(0, at) + block + html.slice(at) : html + block;
  };

  /* ---------- Traveller: mission card ---------- */
  const baseCard = requestCard;
  requestCard = function (r) {
    const html = baseCard.apply(this, arguments);
    const list = photosOf(r);
    const buttons = [];
    if (["accepted", "pickedUp"].includes(r.status)) buttons.push(fileButton("pfAddPickup", "camera", "pickup", r.id));
    if (["pickedUp", "delivered"].includes(r.status)) {
      buttons.push(fileButton("pfAddDelivery", "camera", "delivery", r.id));
      buttons.push(`<button type="button" class="btn outline" data-action="pf-sign" data-value="${esc(r.id)}">${icon("draft")}${t("pfSign")}</button>`);
    }
    if (!list.length && !buttons.length) return html;
    const block = `<div class="pf-mission"><h4>${icon("camera")}${t("pfPhotos")}</h4>${gallery(list)}${buttons.length ? `<div class="detail-actions">${buttons.join("")}</div>` : ""}<p class="muted cg-hint">${t(SERVER ? "pfPrivacy" : "pfLocal")}</p></div>`;
    const at = html.lastIndexOf("<footer>");
    return at > 0 ? html.slice(0, at) + block + html.slice(at) : html;
  };

  async function addProof(id, kind, dataUrl) {
    if (SERVER) {
      try {
        await uploadParcelPhoto(id, kind, dataUrl);
      } catch (e) {
        return fail(e);
      }
      await window.GJ.refresh();
    } else {
      const all = proofStore.get();
      const list = (all[id] ||= []);
      if (list.filter((x) => x.kind === kind).length >= 3) return toast(t("err_too_many_photos"));
      list.push({ kind, src: dataUrl, at: new Date().toISOString() });
      try {
        proofStore.set(all);
      } catch {
        return toast(t("err_file_too_large"));
      }
    }
    toast(t("pfSaved"));
    render();
  }
  document.addEventListener("change", async (e) => {
    const input = e.target;
    if (!input.dataset?.pfKind || !input.files?.[0]) return;
    toast(t("pfUploading"));
    try {
      const src = await shrink(input.files[0], SERVER ? 1280 : 640);
      await addProof(input.dataset.pfId, input.dataset.pfKind, src);
    } catch (err) {
      fail(err);
    }
  });

  /* ---------- Signature pad ---------- */
  let pad = null;
  function openSignature(id) {
    modal(
      `<h2>${icon("draft")} ${t("pfSignTitle")}</h2><p class="muted">${t("pfSignSub")}</p><canvas class="pf-pad" width="600" height="240" aria-label="${esc(t("pfSignTitle"))}"></canvas><div class="detail-actions"><button type="button" class="btn" data-action="pf-sign-save" data-value="${esc(id)}">${icon("check")}${t("pfSignSave")}</button><button type="button" class="btn outline" data-action="pf-sign-clear">${t("pfSignClear")}</button><button type="button" class="btn outline" data-action="close">${t("cancel")}</button></div>`,
    );
    const c = document.querySelector(".pf-pad");
    const ctx = c.getContext("2d");
    const clear = () => {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
    };
    clear();
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0b3052";
    pad = { c, ctx, clear, drawn: false, down: false };
    const pos = (ev) => {
      const r = c.getBoundingClientRect();
      return [((ev.clientX - r.left) * c.width) / r.width, ((ev.clientY - r.top) * c.height) / r.height];
    };
    c.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      c.setPointerCapture(ev.pointerId);
      pad.down = true;
      const [x, y] = pos(ev);
      ctx.beginPath();
      ctx.moveTo(x, y);
    });
    c.addEventListener("pointermove", (ev) => {
      if (!pad?.down) return;
      const [x, y] = pos(ev);
      ctx.lineTo(x, y);
      ctx.stroke();
      pad.drawn = true;
    });
    const up = () => pad && (pad.down = false);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
  }

  /* ---------- Messages: photos and call ---------- */
  const TOKEN = "\u2063";
  const phoneFor = (name) => {
    const b = allParcels().find((p) => p.name === name && p.travelerPhone && ["reserved", "transit"].includes(p.status));
    if (b) return b.travelerPhone;
    const r = incomingAll().find((x) => x.sender === name && x.senderPhone && ["accepted", "pickedUp"].includes(x.status));
    return r ? r.senderPhone : "";
  };
  const baseMessages = pages.messages;
  pages.messages = () => {
    const srcs = {};
    let n = 0;
    const mark = (src, caption) => {
      const k = "p" + n++;
      srcs[k] = src;
      return TOKEN + k + TOKEN + (caption || "");
    };
    let html;
    if (SERVER && window.GJ?.S) {
      const S = window.GJ.S;
      const original = S.conversations;
      S.conversations = (original || []).map((c) => ({
        ...c,
        messages: c.messages.map((m) => (m.photo ? { ...m, text: mark(`/api/messages/photos/${m.photo}`, m.text === "📷" ? "" : m.text) } : m)),
      }));
      try {
        html = baseMessages();
      } finally {
        S.conversations = original;
      }
    } else {
      const original = state.messages;
      state.messages = Object.fromEntries(
        Object.entries(original || {}).map(([k, list]) => [k, list.map((m) => (m && m.photo ? { ...m, text: mark(m.photo, m.text === "📷" ? "" : m.text) } : m))]),
      );
      try {
        html = baseMessages();
      } finally {
        state.messages = original;
      }
    }
    // In a bubble: the image; anywhere else (conversation preview): a short label
    const tokenRe = new RegExp(TOKEN + "(p\\d+)" + TOKEN, "g");
    html = html.replace(/(<div class="bubble[^"]*">)([\s\S]*?)(<small>|<\/div>)/g, (all, open, body, end) =>
      open + body.replace(tokenRe, (_, k) => `<a class="pf-chat-photo" href="${esc(srcs[k])}" target="_blank" rel="noopener"><img src="${esc(srcs[k])}" alt="${esc(t("pfChatPhotoShort"))}" loading="lazy"></a>`) + end,
    );
    html = html.replace(tokenRe, "📷 " + t("pfChatPhotoShort") + " ");
    // Photo button in the message form, call button in the header when the number is shared
    // The button goes after the message field; the file field itself sits just outside the form, so the form keeps
    // a single field (the message) and Enter still sends it
    html = html.replace(
      /(<form id="chat-form" class="chat-form"><input [^>]*>)([\s\S]*?<\/form>)/,
      `$1<label for="pf-chat-file" class="pf-chat-attach" role="button" tabindex="0" title="${esc(t("pfChatPhoto"))}">${icon("camera")}<span class="sr-only">${t("pfChatPhoto")}</span></label>$2<input type="file" accept="image/*" class="sr-only" id="pf-chat-file" tabindex="-1" aria-hidden="true">`,
    );
    const m = html.match(/<div class="chat-header">[\s\S]*?<span>([^<]*)<\/span>/);
    const phone = m ? phoneFor(m[1].replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"')) : "";
    if (phone)
      html = html.replace(/(<div class="chat-header">[\s\S]*?<span>[^<]*<\/span>)/, `$1<a class="btn outline pf-call" href="tel:${esc(phone.replace(/[^\d+]/g, ""))}">${icon("phone")}${t("pfCall")}</a>`);
    return html;
  };
  // The photo button is a label (not a .btn, so the form keeps one button): Enter and Space open the file picker
  document.addEventListener("keydown", (e) => {
    if (!e.target.classList?.contains("pf-chat-attach") || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    document.getElementById("pf-chat-file")?.click();
  });
  document.addEventListener("change", async (e) => {
    if (e.target.id !== "pf-chat-file" || !e.target.files?.[0]) return;
    const caption = document.querySelector('#chat-form [name="message"]')?.value.trim() || "";
    let src;
    try {
      src = await shrink(e.target.files[0], SERVER ? 1280 : 640);
    } catch (err) {
      return fail(err);
    }
    if (SERVER) {
      const to = document.querySelector(".conversation.active")?.dataset.value;
      if (!to) return;
      const fd = new FormData();
      fd.append("to", to);
      fd.append("caption", caption);
      fd.append("file", await blobOf(src), "photo.jpg");
      toast(t("pfUploading"));
      try {
        await window.GJ.api("/api/messages/photo", { method: "POST", form: fd });
      } catch (err) {
        return fail(err);
      }
      await window.GJ.refresh();
    } else {
      (state.messages[activeChat] ||= []).push({ text: caption || "📷", photo: src, at: new Date().toISOString() });
      try {
        persist();
      } catch {
        state.messages[activeChat].pop();
        return toast(t("err_file_too_large"));
      }
    }
    toast(t("pfSent"));
    render();
    document.querySelector(".chat-body")?.scrollTo({ top: 1e6 });
  });

  Object.assign(actions, {
    "pf-sign": (el) => openSignature(el.dataset.value),
    "pf-sign-clear": () => {
      if (!pad) return;
      pad.clear();
      pad.drawn = false;
    },
    "pf-sign-save": async (el) => {
      if (!pad?.drawn) return toast(t("pfSignEmpty"));
      const src = pad.c.toDataURL("image/png");
      pad = null;
      closeModal();
      await addProof(el.dataset.value, "signature", src);
    },
  });

  window.GJProof = { uploadParcelPhotos, photosOf };
})();
