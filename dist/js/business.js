/* GOTRAJET — business tools of the merchant space (cahier des charges GOTRAJET CARGO, écran 10 « Espace Entreprise /
   E-commerce »). Added on top of shop.js, nothing of the merchant space is removed:
   - Import of orders from a CSV or Excel (.xlsx) file, checked line by line, then created in one go;
   - automatic assignment of the nearest available driver to every order still to assign;
   - recipients (address book): saved clients and the clients of past orders, one tap to deliver again;
   - group tracking: every order on one map of Morocco;
   - invoices: one per month, downloadable; reports with CSV export; returns management.
   Orders are created and assigned with the same functions as the "New delivery" form (window.GJShop.ops), so they
   follow the same rules, in the static demo and with the backend. The address book and the returns are kept with the
   account's data on this device. Loaded after shop.js. */
(() => {
  const S = () => window.GJShop;
  const SERVER = !!window.GJ_SERVER;

  Object.assign(paths, {
    upload: "M12 16V4M7 9l5-5 5 5M4 16v4h16v-4",
    download: "M12 4v12M7 11l5 5 5-5M4 16v4h16v-4",
    contacts: "M16 19a4 4 0 0 0-8 0M12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6M4 4h16v16H4Z",
    map: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2ZM9 4v14M15 6v14",
    chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
    returns: "M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3",
    magic: "M4 20 15 9M14 4v3M19 9h-3M17.5 5.5l-2 2M18 14v3M21 15.5h-3M6 4v3M7.5 5.5h-3",
  });

  /* ---------- Phrases (fr, en, ar) ---------- */
  [
    ["bizTools", "Outils entreprise", "Business tools", "أدوات المقاولة"],
    ["bizToolsSub", "Importez vos commandes, suivez tous vos colis et téléchargez factures et rapports.", "Import your orders, follow all your parcels and download invoices and reports.", "استورد طلباتك، تابع كل طرودك وحمّل الفواتير والتقارير."],
    ["bizImport", "Importer des commandes", "Import orders", "استيراد الطلبات"],
    ["bizRecipients", "Destinataires", "Recipients", "المستلمون"],
    ["bizMap", "Suivi groupé", "Group tracking", "التتبع الجماعي"],
    ["bizInvoices", "Facturation", "Invoices", "الفواتير"],
    ["bizReports", "Rapports", "Reports", "التقارير"],
    ["bizReturns", "Retours", "Returns", "المرتجعات"],
    ["bizTotal", "Total des expéditions", "Total shipments", "مجموع الإرساليات"],
    ["bizPending", "Colis en attente", "Parcels waiting", "طرود في الانتظار"],
    ["bizTransit", "Colis en transport", "Parcels in transit", "طرود في الطريق"],
    ["bizDelivered", "Colis livrés", "Parcels delivered", "طرود مُسلّمة"],
    ["bizAnomaly", "Colis en anomalie", "Parcels with an issue", "طرود بها مشكل"],
    ["bizAnomalySub", "Annulés ou retournés", "Cancelled or returned", "ملغاة أو مُرتجعة"],
    // Import
    ["bizImportSub", "Un fichier CSV ou Excel (.xlsx), une ligne par commande. Chaque ligne est vérifiée avant la création.", "A CSV or Excel (.xlsx) file, one line per order. Every line is checked before anything is created.", "ملف CSV أو Excel ‏(.xlsx)، سطر لكل طلب. يُراجع كل سطر قبل الإنشاء."],
    ["bizChooseFile", "Choisir un fichier", "Choose a file", "اختيار ملف"],
    ["bizDropHint", "ou déposez-le ici · CSV, Excel (.xlsx) · 500 lignes au plus", "or drop it here · CSV, Excel (.xlsx) · 500 lines at most", "أو ضعه هنا · CSV، Excel ‏(.xlsx) · 500 سطر كحد أقصى"],
    ["bizTemplate", "Télécharger le modèle", "Download the template", "تحميل النموذج"],
    ["bizColumns", "Colonnes reconnues", "Recognised columns", "الأعمدة المعروفة"],
    ["bizColumnsList", "Client · Téléphone · Adresse · Ville · Contenu · Valeur · À encaisser · Mode (instantané / entrepôt) · Urgent (oui / non) · Référence. Les colonnes Client, Téléphone, Adresse, Ville et Contenu sont obligatoires.", "Client · Phone · Address · City · Content · Value · To collect · Mode (instant / warehouse) · Urgent (yes / no) · Reference. Client, Phone, Address, City and Content are required.", "الزبون · الهاتف · العنوان · المدينة · المحتوى · القيمة · المبلغ عند الاستلام · الطريقة (فوري / مستودع) · مستعجل (نعم / لا) · المرجع. الزبون والهاتف والعنوان والمدينة والمحتوى إلزامية."],
    ["bizFileName", "Fichier : {name}", "File: {name}", "الملف: {name}"],
    ["bizLinesSummary", "{ok} ligne(s) prête(s) · {bad} à corriger", "{ok} line(s) ready · {bad} to fix", "{ok} سطر جاهز · {bad} للتصحيح"],
    ["bizLine", "Ligne", "Line", "السطر"],
    ["bizCheck", "Vérification", "Check", "المراجعة"],
    ["bizReady", "Prête", "Ready", "جاهز"],
    ["bizCreateN", "Créer {n} expédition(s) · {fee}", "Create {n} shipment(s) · {fee}", "إنشاء {n} إرسالية · {fee}"],
    ["bizBalanceLow", "Votre solde ({balance}) ne couvre pas les frais ({fee}). Rechargez avant de créer les expéditions.", "Your balance ({balance}) does not cover the fees ({fee}). Top up before creating the shipments.", "رصيدك ({balance}) لا يغطي الرسوم ({fee}). اشحن حسابك قبل إنشاء الإرساليات."],
    ["bizOtherFile", "Autre fichier", "Another file", "ملف آخر"],
    ["bizCreating", "Création… {done} / {n}", "Creating… {done} / {n}", "جارٍ الإنشاء… {done} / {n}"],
    ["bizCreated", "{n} expédition(s) créée(s)", "{n} shipment(s) created", "تم إنشاء {n} إرسالية"],
    ["bizFailed", "{n} non créée(s)", "{n} not created", "{n} لم تُنشأ"],
    ["bizStoppedBalance", "Arrêté : solde insuffisant. Rechargez puis importez les lignes restantes.", "Stopped: balance too low. Top up, then import the remaining lines.", "توقف: الرصيد غير كافٍ. اشحن ثم استورد الأسطر المتبقية."],
    ["bizSeeOrders", "Voir mes livraisons", "See my deliveries", "عرض توصيلاتي"],
    ["bizFileEmpty", "Ce fichier ne contient aucune commande.", "This file contains no order.", "هذا الملف لا يحتوي على أي طلب."],
    ["bizFileUnreadable", "Fichier illisible. Enregistrez-le en CSV ou en Excel (.xlsx) et réessayez.", "Unreadable file. Save it as CSV or Excel (.xlsx) and try again.", "ملف غير مقروء. احفظه بصيغة CSV أو Excel ‏(.xlsx) وأعد المحاولة."],
    ["bizFileTooBig", "Fichier trop grand : 500 lignes au plus par import.", "File too large: 500 lines at most per import.", "الملف كبير جدًا: 500 سطر كحد أقصى في كل استيراد."],
    ["bizMissingColumns", "Colonnes introuvables : {cols}. Utilisez le modèle.", "Columns not found: {cols}. Use the template.", "أعمدة غير موجودة: {cols}. استعمل النموذج."],
    ["bizErrName", "Nom du client manquant", "Client name missing", "اسم الزبون ناقص"],
    ["bizErrPhone", "Téléphone invalide", "Invalid phone", "هاتف غير صالح"],
    ["bizErrAddress", "Adresse manquante", "Address missing", "العنوان ناقص"],
    ["bizErrCity", "Ville inconnue : {city}", "Unknown city: {city}", "مدينة غير معروفة: {city}"],
    ["bizErrContent", "Contenu manquant", "Content missing", "المحتوى ناقص"],
    ["bizErrBlocked", "Marchandise interdite", "Forbidden goods", "بضاعة ممنوعة"],
    ["bizErrNumber", "Montant invalide", "Invalid amount", "مبلغ غير صالح"],
    ["bizErrRoad", "Pas de route vers cette ville", "No road to this city", "لا توجد طريق إلى هذه المدينة"],
    ["bizAutoAssign", "Affecter les livreurs", "Assign drivers", "تعيين الموصّلين"],
    ["bizAutoAssignN", "Affecter automatiquement ({n})", "Assign automatically ({n})", "تعيين تلقائي ({n})"],
    ["bizAutoAssignSub", "Le livreur disponible le plus proche, dont la garantie couvre le colis, reçoit chaque commande à affecter.", "The nearest available driver whose guarantee covers the parcel gets each order to assign.", "يتوصل أقرب موصّل متاح يغطي ضمانه الطرد بكل طلب في انتظار التعيين."],
    ["bizAssigned", "{n} commande(s) envoyée(s) à un livreur", "{n} order(s) sent to a driver", "تم إرسال {n} طلب إلى موصّل"],
    ["bizNoDriverFor", "{n} sans livreur disponible pour le moment", "{n} with no driver available for now", "{n} بدون موصّل متاح حاليًا"],
    ["bizNothingToAssign", "Aucune commande à affecter.", "No order to assign.", "لا يوجد طلب للتعيين."],
    // Recipients
    ["bizRecipientsSub", "Vos clients enregistrés et ceux de vos commandes passées.", "Your saved clients and the clients of your past orders.", "زبناؤك المحفوظون وزبناء طلباتك السابقة."],
    ["bizAddRecipient", "Ajouter un destinataire", "Add a recipient", "إضافة مستلم"],
    ["bizEditRecipient", "Modifier le destinataire", "Edit the recipient", "تعديل المستلم"],
    ["bizSearchRecipient", "Rechercher un nom, un téléphone, une ville", "Search a name, a phone, a city", "ابحث عن اسم أو هاتف أو مدينة"],
    ["bizDeliverTo", "Livrer", "Deliver", "توصيل"],
    ["bizSaveRecipient", "Enregistrer", "Save", "حفظ"],
    ["bizSaved", "Enregistré", "Saved", "محفوظ"],
    ["bizFromOrders", "{n} commande(s)", "{n} order(s)", "{n} طلب"],
    ["bizRecipientNote", "Note (étage, code, horaires…)", "Note (floor, code, hours…)", "ملاحظة (الطابق، الرمز، الأوقات…)"],
    ["bizRecipientSavedT", "Destinataire enregistré", "Recipient saved", "تم حفظ المستلم"],
    ["bizRecipientDeletedT", "Destinataire supprimé", "Recipient deleted", "تم حذف المستلم"],
    ["bizDeleteRecipientQ", "Supprimer ce destinataire ?", "Delete this recipient?", "حذف هذا المستلم؟"],
    ["bizNoRecipient", "Aucun destinataire pour l’instant : ils apparaissent ici après vos premières livraisons.", "No recipient yet: they appear here after your first deliveries.", "لا يوجد مستلم بعد: سيظهرون هنا بعد أولى توصيلاتك."],
    ["bizPickRecipient", "Choisir un destinataire", "Choose a recipient", "اختيار مستلم"],
    // Group map
    ["bizMapSub", "Toutes vos expéditions sur une seule carte.", "All your shipments on one map.", "كل إرسالياتك على خريطة واحدة."],
    ["bizMapActive", "En cours", "In progress", "جارية"],
    ["bizMapAll", "7 derniers jours", "Last 7 days", "آخر 7 أيام"],
    ["bizOnRoad", "Sur la route {a} → {b}", "On the road {a} → {b}", "على الطريق {a} ← {b}"],
    ["bizNoShipment", "Aucune expédition à afficher.", "No shipment to show.", "لا توجد إرسالية للعرض."],
    ["bizMapAria", "Carte du Maroc : {n} expédition(s)", "Map of Morocco: {n} shipment(s)", "خريطة المغرب: {n} إرسالية"],
    // Invoices
    ["bizInvoicesSub", "Une facture par mois : vos frais de livraison et les montants encaissés pour vous.", "One invoice per month: your delivery fees and the amounts collected for you.", "فاتورة لكل شهر: رسوم التوصيل والمبالغ المحصلة لفائدتك."],
    ["bizMonth", "Mois", "Month", "الشهر"],
    ["bizDeliveries", "Livraisons", "Deliveries", "التوصيلات"],
    ["bizFees", "Frais", "Fees", "الرسوم"],
    ["bizCollected", "Encaissé", "Collected", "المُحصّل"],
    ["bizPaidOut", "Reversé", "Paid to you", "المُحوّل لك"],
    ["bizInvoice", "Facture", "Invoice", "فاتورة"],
    ["bizInvoiceNo", "Facture n° {n}", "Invoice no. {n}", "فاتورة رقم {n}"],
    ["bizPeriod", "Période", "Period", "الفترة"],
    ["bizIssued", "Émise le", "Issued on", "صدرت في"],
    ["bizBilledTo", "Facturé à", "Billed to", "فاتورة باسم"],
    ["bizFeesTotal", "Total des frais de livraison", "Total delivery fees", "مجموع رسوم التوصيل"],
    ["bizCollectedLine", "Encaissé pour votre compte : {a} · reversé : {b}", "Collected for you: {a} · paid to you: {b}", "المُحصّل لحسابك: {a} · المُحوّل: {b}"],
    ["bizPrint", "Imprimer / PDF", "Print / PDF", "طباعة / PDF"],
    ["bizNoInvoice", "Pas encore de facture : elles apparaissent après votre première livraison.", "No invoice yet: they appear after your first delivery.", "لا توجد فاتورة بعد: ستظهر بعد أول توصيل."],
    ["bizInvoiceDemo", "Démo locale : document récapitulatif, sans valeur fiscale.", "Local demo: summary document, not a tax document.", "عرض محلي: وثيقة ملخصة بدون قيمة جبائية."],
    // Reports
    ["bizReportsSub", "Vos expéditions en chiffres, par ville et par mode, à exporter.", "Your shipments in figures, by city and by mode, ready to export.", "إرسالياتك بالأرقام، حسب المدينة والطريقة، قابلة للتصدير."],
    ["bizThisMonth", "Ce mois", "This month", "هذا الشهر"],
    ["biz30", "30 jours", "30 days", "30 يومًا"],
    ["bizAllTime", "Tout", "All", "الكل"],
    ["bizRate", "Taux de livraison", "Delivery rate", "نسبة التسليم"],
    ["bizByCity", "Par ville", "By city", "حسب المدينة"],
    ["bizByMode", "Par mode", "By mode", "حسب الطريقة"],
    ["bizOrdersN", "Commandes", "Orders", "الطلبات"],
    ["bizExportOrders", "Exporter les commandes (CSV)", "Export the orders (CSV)", "تصدير الطلبات (CSV)"],
    ["bizExportReport", "Exporter le rapport (CSV)", "Export the report (CSV)", "تصدير التقرير (CSV)"],
    ["bizExportedT", "Fichier téléchargé", "File downloaded", "تم تحميل الملف"],
    // Returns
    ["bizReturnsSub", "Colis refusés ou renvoyés par vos clients : déclarez-les et suivez leur retour en boutique.", "Parcels refused or sent back by your clients: declare them and follow them back to the shop.", "طرود رفضها أو أرجعها زبناؤك: صرّح بها وتابع عودتها إلى المتجر."],
    ["bizDeclareReturn", "Déclarer un retour", "Declare a return", "التصريح بإرجاع"],
    ["bizReturnOrder", "Commande", "Order", "الطلب"],
    ["bizReturnReason", "Motif", "Reason", "السبب"],
    ["ret_refused", "Refusé par le client", "Refused by the client", "رفضه الزبون"],
    ["ret_damaged", "Article endommagé", "Damaged item", "منتج متضرر"],
    ["ret_wrong", "Erreur de commande", "Wrong order", "خطأ في الطلب"],
    ["ret_absent", "Client injoignable", "Client unreachable", "تعذّر الوصول إلى الزبون"],
    ["ret_other", "Autre", "Other", "آخر"],
    ["retSt_requested", "Retour déclaré", "Return declared", "إرجاع مُصرّح به"],
    ["retSt_received", "Reçu en boutique", "Back in the shop", "وصل إلى المتجر"],
    ["retSt_closed", "Clôturé", "Closed", "مُغلق"],
    ["bizMarkReceived", "Marquer reçu", "Mark as received", "تأكيد الاستلام"],
    ["bizCloseReturn", "Clôturer", "Close", "إغلاق"],
    ["bizReturnOpen", "En cours", "Open", "جارية"],
    ["bizReturnDone", "Traités", "Done", "مُعالجة"],
    ["bizNoReturn", "Aucun retour.", "No return.", "لا توجد مرتجعات."],
    ["bizReturnSavedT", "Retour enregistré", "Return saved", "تم تسجيل الإرجاع"],
    ["bizNoDeliveredOrder", "Seules les commandes livrées peuvent faire l’objet d’un retour.", "Only delivered orders can be returned.", "يمكن إرجاع الطلبات المُسلّمة فقط."],
    ["bizReturnOnOrder", "Ce colis vous revient ?", "Is this parcel coming back?", "هل سيعود هذا الطرد إليك؟"],
    ["bizReturnOnOrderSub", "Déclarez le retour pour le suivre et le compter dans vos rapports.", "Declare the return to follow it and count it in your reports.", "صرّح بالإرجاع لتتبعه واحتسابه في تقاريرك."],
    ["bizLocalBook", "Carnet d’adresses et retours enregistrés sur cet appareil.", "Address book and returns are kept on this device.", "دفتر العناوين والمرتجعات محفوظة على هذا الجهاز."],
  ].forEach(([k, fr, en, ar]) => phrase(k, fr, en, ar));

  /* ---------- Small helpers ---------- */
  const nf = (n, o = {}) => new Intl.NumberFormat(locale(), o).format(n);
  const round2 = (n) => Math.round(Number(n) * 100) / 100;
  const sum = (list, f) => round2(list.reduce((s, x) => s + (Number(f(x)) || 0), 0));
  const norm = (s) =>
    String(s ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
      .trim();
  const digits = (s) => String(s ?? "").replace(/\D/g, "");
  const monthOf = (iso) => String(iso || "").slice(0, 7);
  const monthLabel = (ym) => new Date(ym + "-15T12:00:00").toLocaleDateString(locale(), { month: "long", year: "numeric" });
  const dayLabel = (iso) => (iso ? new Date(iso).toLocaleDateString(locale(), { dateStyle: "medium" }) : "—");
  const mode = (m) => t("mode_" + m);
  function shopData() {
    const d = S().merchantData();
    return { shop: d.shop, orders: d.orders || [], wait: d.loading || d.error };
  }
  /* Same guard as the merchant pages: loading, or the shop still has to be opened. */
  function guard(fn) {
    return () => {
      const d = shopData();
      if (d.wait || !d.shop) return pages["space-shop"]();
      return fn(d);
    };
  }
  function downloadFile(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const csvCell = (v) => {
    const s = String(v ?? "");
    return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  // ";" and a BOM: Excel opens it in columns, accents included
  const toCsv = (rows) => "\uFEFF" + rows.map((r) => r.map(csvCell).join(";")).join("\r\n");
  const stage = (o) => S().stageOf(o);
  const returns = () => (state.bizReturns ??= []);
  const recipientsSaved = () => (state.bizRecipients ??= []);
  const returnOf = (oid) => returns().find((r) => r.orderId === oid);
  const isAnomaly = (o) => o.status === "cancelled" || !!returnOf(o.id);
  function counts(list) {
    const st = list.map(stage);
    return {
      total: list.length,
      pending: st.filter((s) => s === "toAssign" || s === "waiting").length,
      transit: st.filter((s) => s === "coming" || s === "onTheWay").length,
      delivered: list.filter((o) => o.status === "delivered").length,
      anomaly: list.filter(isAnomaly).length,
    };
  }
  function bizKpis(list) {
    const c = counts(list);
    return `<div class="kpi-grid biz-kpis">${kpi("box", nf(c.total), t("bizTotal"))}${kpi("clock", nf(c.pending), t("bizPending"), c.pending ? "alert" : "")}${kpi("moto", nf(c.transit), t("bizTransit"), "blue")}${kpi("check", nf(c.delivered), t("bizDelivered"), "green")}${kpi("alert", nf(c.anomaly), `${t("bizAnomaly")}<em>${t("bizAnomalySub")}</em>`, c.anomaly ? "alert" : "")}</div>`;
  }
  const TOOLS = [
    ["shop-import", "upload", "bizImport"],
    ["shop-recipients", "contacts", "bizRecipients"],
    ["shop-map", "map", "bizMap"],
    ["shop-invoices", "doc", "bizInvoices"],
    ["shop-reports", "chart", "bizReports"],
    ["shop-returns", "returns", "bizReturns"],
  ];
  const toolLinks = () => `<div class="quick-grid biz-tools-grid">${TOOLS.map(([p, i, k]) => `<a class="quick-link" href="#${p}">${icon(i)}<span>${t(k)}</span></a>`).join("")}</div>`;

  /* =====================================================================
     Import: CSV / Excel reader, column recognition, line checks
     ===================================================================== */
  function parseCsv(text) {
    text = text.replace(/^\uFEFF/, "");
    const first = text.split(/\r?\n/)[0] || "";
    const delim = [";", ",", "\t"].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = [];
    let row = [],
      cell = "",
      quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            cell += '"';
            i++;
          } else quoted = false;
        } else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === delim) {
        row.push(cell);
        cell = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else cell += ch;
    }
    if (cell || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows.filter((r) => r.some((c) => String(c).trim()));
  }
  /* .xlsx is a zip of XML files: read the first sheet with the browser's own inflate (DecompressionStream). */
  async function parseXlsx(buffer) {
    const u8 = new Uint8Array(buffer),
      dv = new DataView(buffer);
    let end = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--)
      if (dv.getUint32(i, true) === 0x06054b50) {
        end = i;
        break;
      }
    if (end < 0) throw new Error("not a zip");
    const files = {};
    let p = dv.getUint32(end + 16, true);
    for (let k = 0, n = dv.getUint16(end + 10, true); k < n && dv.getUint32(p, true) === 0x02014b50; k++) {
      const nameLen = dv.getUint16(p + 28, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nameLen));
      files[name] = { method: dv.getUint16(p + 10, true), size: dv.getUint32(p + 20, true), at: dv.getUint32(p + 42, true) };
      p += 46 + nameLen + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    }
    const read = async (name) => {
      const f = files[name];
      if (!f) return null;
      const start = f.at + 30 + dv.getUint16(f.at + 26, true) + dv.getUint16(f.at + 28, true);
      const data = u8.slice(start, start + f.size);
      if (f.method === 0) return new TextDecoder().decode(data);
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    };
    const xml = (s) => new DOMParser().parseFromString(s, "application/xml");
    const textOf = (el) => [...el.getElementsByTagName("t")].map((x) => x.textContent).join("");
    const shared = await read("xl/sharedStrings.xml");
    const strings = shared ? [...xml(shared).getElementsByTagName("si")].map(textOf) : [];
    const sheet = Object.keys(files)
      .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
      .sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]))[0];
    if (!sheet) throw new Error("no sheet");
    const col = (ref) => [...String(ref).replace(/\d+/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
    const rows = [];
    for (const r of xml(await read(sheet)).getElementsByTagName("row")) {
      const out = [];
      [...r.getElementsByTagName("c")].forEach((c, i) => {
        const v = c.getElementsByTagName("v")[0]?.textContent ?? "";
        const type = c.getAttribute("t");
        const value = type === "s" ? strings[Number(v)] ?? "" : type === "inlineStr" ? textOf(c) : type === "b" ? (v === "1" ? "oui" : "non") : v;
        out[c.getAttribute("r") ? col(c.getAttribute("r")) : i] = value;
      });
      rows.push(Array.from(out, (x) => x ?? ""));
    }
    return rows.filter((r) => r.some((c) => String(c).trim()));
  }
  const COLUMNS = {
    ref: ["reference", "ref", "commande", "n commande", "numero de commande", "order", "order id", "المرجع", "رقم الطلب"],
    clientName: ["client", "nom", "nom client", "nom du client", "destinataire", "name", "client name", "recipient", "customer", "الزبون", "الاسم", "اسم الزبون", "المستلم"],
    clientPhone: ["telephone", "tel", "phone", "gsm", "mobile", "telephone client", "client phone", "الهاتف", "رقم الهاتف"],
    clientAddress: ["adresse", "address", "adresse de livraison", "delivery address", "العنوان", "عنوان التسليم"],
    toCity: ["ville", "city", "ville de livraison", "destination", "المدينة"],
    content: ["contenu", "produit", "produits", "article", "articles", "content", "goods", "product", "description", "المحتوى", "المنتج"],
    value: ["valeur", "value", "prix", "price", "valeur declaree", "القيمة", "الثمن"],
    cod: ["a encaisser", "montant a encaisser", "encaissement", "cod", "contre remboursement", "cash", "montant", "to collect", "المبلغ", "المبلغ عند الاستلام", "الدفع عند الاستلام"],
    mode: ["mode", "mode de livraison", "livraison", "delivery mode", "type", "الطريقة"],
    urgent: ["urgent", "express", "urgence", "مستعجل"],
  };
  const REQUIRED = ["clientName", "clientPhone", "clientAddress", "toCity", "content"];
  function mapColumns(header) {
    const keys = header.map(norm),
      map = {};
    for (const [k, words] of Object.entries(COLUMNS)) {
      const w = words.map(norm);
      let i = keys.findIndex((h, j) => w.includes(h) && !Object.values(map).includes(j));
      if (i < 0) i = keys.findIndex((h, j) => h && w.some((x) => x.length > 3 && h.includes(x)) && !Object.values(map).includes(j));
      if (i >= 0) map[k] = i;
    }
    return map;
  }
  const CITY_WORDS = {
    casa: "Casablanca",
    "dar el beida": "Casablanca",
    "الدار البيضاء": "Casablanca",
    "كازا": "Casablanca",
    "الرباط": "Rabat",
    marrakesh: "Marrakech",
    "مراكش": "Marrakech",
    "أكادير": "Agadir",
    "اكادير": "Agadir",
    fez: "Fès",
    fes: "Fès",
    "فاس": "Fès",
    tangier: "Tanger",
    tangiers: "Tanger",
    tanja: "Tanger",
    "طنجة": "Tanger",
    "وجدة": "Oujda",
    meknes: "Meknès",
    "مكناس": "Meknès",
  };
  function cityOf(v) {
    const n = norm(v);
    return CITIES.find((c) => norm(c) === n) || CITY_WORDS[n] || CITY_WORDS[String(v).trim()] || null;
  }
  const amount = (v) => {
    const s = String(v ?? "").replace(/\s|MAD|DH|dhs?/gi, "").replace(",", ".");
    if (!s) return 0;
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? n : NaN;
  };
  const yes = (v) => ["oui", "yes", "1", "true", "vrai", "x", "نعم", "urgent", "express"].includes(norm(v));
  const modeValue = (v) => (/entrep|warehouse|stock|مستودع/.test(norm(v)) ? "warehouse" : "instant");
  function phoneOf(v) {
    let d = digits(v);
    if (/^[5-7]\d{8}$/.test(d)) d = "0" + d; // Excel drops the leading 0 of Moroccan numbers
    if (String(v).trim().startsWith("+") || d.startsWith("212")) return "+" + d.replace(/^00/, "");
    return d;
  }
  function checkLine(cells, map, shop, n) {
    const get = (k) => (map[k] == null ? "" : String(cells[map[k]] ?? "").trim());
    const errors = [];
    const rawCity = get("toCity");
    const city = cityOf(rawCity);
    const d = {
      clientName: get("clientName").slice(0, 80),
      clientPhone: phoneOf(get("clientPhone")),
      clientAddress: get("clientAddress").slice(0, 200),
      toCity: city || rawCity,
      content: get("content").slice(0, 200),
      value: amount(get("value")),
      cod: amount(get("cod")),
      mode: modeValue(get("mode")),
      urgent: yes(get("urgent")),
    };
    if (d.clientName.length < 2) errors.push(t("bizErrName"));
    if (digits(d.clientPhone).length < 9 || digits(d.clientPhone).length > 15) errors.push(t("bizErrPhone"));
    if (d.clientAddress.length < 3) errors.push(t("bizErrAddress"));
    if (!city) errors.push(fill("bizErrCity", { city: esc(rawCity || "—") }));
    if (d.content.length < 2) errors.push(t("bizErrContent"));
    else if (contentRisk(d.content).level === "block") errors.push(t("bizErrBlocked"));
    if (Number.isNaN(d.value) || Number.isNaN(d.cod)) errors.push(t("bizErrNumber"));
    let fee = 0;
    if (city) {
      const m = city !== shop.city ? "relay" : d.mode;
      if (m === "relay" && !roadKm(shop.city, city)) errors.push(t("bizErrRoad"));
      else fee = sum(S().legFees(m, shop.city, city), (x) => x);
      d.mode = m === "relay" ? "instant" : d.mode; // the server picks "relay" itself from the city
    }
    return { n, ref: get("ref"), d, fee, errors };
  }

  let imp = null; // { name, lines, missing, busy, done, results, stopped }
  async function readFile(file) {
    if (!file) return;
    const shop = shopData().shop;
    let rows;
    try {
      rows = /\.xlsx$/i.test(file.name) ? await parseXlsx(await file.arrayBuffer()) : parseCsv(await file.text());
    } catch {
      return toast(t("bizFileUnreadable"));
    }
    if (rows.length < 2) return toast(t("bizFileEmpty"));
    if (rows.length > 501) return toast(t("bizFileTooBig"));
    const map = mapColumns(rows[0]);
    const missing = REQUIRED.filter((k) => map[k] == null);
    imp = { name: file.name, missing, lines: missing.length ? [] : rows.slice(1).map((r, i) => checkLine(r, map, shop, i + 2)), results: null };
    render();
  }
  function importTemplate() {
    const rows = [
      ["Référence", "Client", "Téléphone", "Adresse", "Ville", "Contenu", "Valeur", "À encaisser", "Mode", "Urgent"],
      ["CMD-1001", "Leila Amrani", "0600111222", "8 rue Al Massira, Maârif", "Casablanca", "Robe et foulard", "300", "450", "instantané", "non"],
      ["CMD-1002", "Omar Benali", "0600333444", "Guéliz, rue de la Liberté", "Marrakech", "Babouches", "200", "0", "", "non"],
      ["CMD-1003", "Sara Idrissi", "0611223344", "Agdal, avenue Fal Ould Oumeir", "Rabat", "Coffret cosmétiques", "350", "350", "entrepôt", "oui"],
    ];
    downloadFile("gotrajet-modele-commandes.csv", toCsv(rows), "text/csv;charset=utf-8");
  }
  async function createAll() {
    if (!imp || imp.busy) return;
    const ok = imp.lines.filter((l) => !l.errors.length && !l.created);
    imp.busy = { done: 0, n: ok.length };
    imp.results = { created: [], failed: [] };
    render();
    for (const l of ok) {
      try {
        const o = await S().ops.createOrder({ ...l.d, value: l.d.value || 0, cod: l.d.cod || 0 });
        l.created = o.id;
        imp.results.created.push(o);
      } catch (e) {
        if (e?.detail === "insufficient_balance") {
          imp.stopped = true;
          break;
        }
        l.failed = COPY["err_" + e?.detail] ? t("err_" + e.detail) : t("err_error");
        imp.results.failed.push(l);
      }
      imp.busy.done++;
      const live = $("#biz-progress");
      if (live) live.textContent = fill("bizCreating", { done: nf(imp.busy.done), n: nf(imp.busy.n) });
    }
    imp.busy = null;
    if (imp.results.created.length) toast(fill("bizCreated", { n: nf(imp.results.created.length) }));
    render();
  }

  /* Nearest available driver whose guarantee covers the parcel, for every order still to assign. */
  async function candidates(o) {
    const leg = o.legs[0];
    if (!SERVER) return S().demoCandidates(o, leg);
    const r = await window.GJ.api(`/api/shop/orders/${encodeURIComponent(o.id)}/legs/${leg.seq}/couriers`);
    return r.couriers || [];
  }
  let assigning = false;
  async function autoAssign(list) {
    const todo = list.filter((o) => stage(o) === "toAssign" && o.legs?.[0]);
    if (!todo.length) return toast(t("bizNothingToAssign"));
    if (assigning) return;
    assigning = true;
    let sent = 0,
      none = 0;
    const used = new Set();
    for (const o of todo) {
      try {
        const list = (await candidates(o)).filter((c) => c.guaranteeOk && c.status !== "offline");
        const pick = list.find((c) => c.status === "available" && !used.has(c.id)) || list.find((c) => !used.has(c.id)) || list[0];
        if (!pick) {
          none++;
          continue;
        }
        await S().ops.request(o.id, o.legs[0].seq, pick.id);
        used.add(pick.id);
        sent++;
      } catch {
        none++;
      }
    }
    assigning = false;
    toast([sent ? fill("bizAssigned", { n: nf(sent) }) : "", none ? fill("bizNoDriverFor", { n: nf(none) }) : ""].filter(Boolean).join(" · "));
    render();
  }

  function importPage(d) {
    const top = head("bizImport", t("bizImportSub"), `<button type="button" class="btn outline" data-action="biz-template">${icon("download")}${t("bizTemplate")}</button>`);
    if (!imp || (!imp.lines.length && !imp.missing.length)) {
      return (
        top +
        panel(
          `<label class="biz-drop" data-biz-drop><input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-biz-file class="sr-only"><span class="biz-drop-icon">${icon("upload")}</span><b>${t("bizChooseFile")}</b><small>${t("bizDropHint")}</small></label><h3>${t("bizColumns")}</h3><p class="muted">${t("bizColumnsList")}</p>`,
        ) +
        localNote()
      );
    }
    if (imp.missing.length) {
      return top + panel(`<div class="notice">${icon("alert")}<span>${fill("bizMissingColumns", { cols: imp.missing.map((k) => t({ clientName: "clientName", clientPhone: "clientPhone", clientAddress: "clientAddress", toCity: "city", content: "goodsContent" }[k])).join(", ") })}</span></div><div class="detail-actions"><button type="button" class="btn outline" data-action="biz-reset">${t("bizOtherFile")}</button></div>`);
    }
    const ready = imp.lines.filter((l) => !l.errors.length && !l.created),
      bad = imp.lines.filter((l) => l.errors.length),
      fee = sum(ready, (l) => l.fee),
      low = state.balance < fee && !SERVER;
    const rows = imp.lines.map(
      (l) =>
        `<div class="dt-row ${l.errors.length || l.failed ? "biz-bad" : ""}"><span data-label="${t("bizLine")}"><b>${nf(l.n)}</b>${l.ref ? `<small class="block muted">${esc(l.ref)}</small>` : ""}</span><span data-label="${t("clientName")}">${esc(l.d.clientName || "—")}<small class="block muted" dir="ltr">${esc(l.d.clientPhone)}</small></span><span data-label="${t("city")}">${esc(l.d.toCity || "—")}<small class="block muted">${esc(l.d.clientAddress)}</small></span><span data-label="${t("goodsContent")}">${esc(l.d.content || "—")}${l.d.cod ? `<small class="block muted">${t("codLabel")} ${money(l.d.cod)}</small>` : ""}</span><span data-label="${t("bizFees")}">${l.fee ? money(l.fee) : "—"}</span><span data-label="${t("bizCheck")}">${
          l.created
            ? `<a class="badge status-delivered" href="#shop-order/${esc(l.created)}">#${esc(l.created)}</a>`
            : l.failed
              ? `<span class="badge status-cancelled">${esc(l.failed)}</span>`
              : l.errors.length
                ? `<span class="biz-errors">${l.errors.map((e) => `<span class="badge status-cancelled">${e}</span>`).join("")}</span>`
                : `<span class="badge status-accepted">${t("bizReady")}</span>`
        }</span></div>`,
    );
    const res = imp.results;
    const result = res && !imp.busy
      ? `<div class="notice biz-result">${icon(res.failed.length || imp.stopped ? "alert" : "check")}<span>${[res.created.length ? fill("bizCreated", { n: nf(res.created.length) }) : "", res.failed.length ? fill("bizFailed", { n: nf(res.failed.length) }) : "", imp.stopped ? t("bizStoppedBalance") : ""].filter(Boolean).join(" · ")}</span></div><div class="detail-actions">${btn(t("bizSeeOrders"), "shop-orders", "")}${res.created.some((o) => stage(o) === "toAssign") ? `<button type="button" class="btn outline" data-action="biz-assign" data-scope="import">${icon("magic")}${t("bizAutoAssign")}</button>` : ""}${imp.stopped ? `<button type="button" class="btn outline" data-action="topup">${icon("plus")}${t("topup")}</button>` : ""}</div>`
      : "";
    return (
      top +
      panel(
        `<div class="section-heading"><div><h2>${fill("bizFileName", { name: esc(imp.name) })}</h2><p class="muted">${ready.length || bad.length || !res ? fill("bizLinesSummary", { ok: nf(ready.length), bad: nf(bad.length) }) : fill("bizCreated", { n: nf(imp.lines.filter((l) => l.created).length) })}</p></div><button type="button" class="btn outline" data-action="biz-reset">${t("bizOtherFile")}</button></div>${result}${low && ready.length ? `<div class="notice">${icon("wallet")}<span>${fill("bizBalanceLow", { balance: money(state.balance), fee: money(fee) })}</span><button type="button" class="btn outline" data-action="topup">${t("topup")}</button></div>` : ""}${dataTable([t("bizLine"), t("clientName"), t("city"), t("goodsContent"), t("bizFees"), t("bizCheck")], rows)}${
          ready.length
            ? `<div class="detail-actions biz-create"><button type="button" class="btn" data-action="biz-create" ${imp.busy ? "disabled" : ""}>${icon("check")}${fill("bizCreateN", { n: nf(ready.length), fee: money(fee) })}</button><span class="muted" id="biz-progress" role="status">${imp.busy ? fill("bizCreating", { done: nf(imp.busy.done), n: nf(imp.busy.n) }) : ""}</span></div>`
            : ""
        }`,
      ) +
      localNote()
    );
  }

  /* =====================================================================
     Recipients
     ===================================================================== */
  let recipientQuery = "";
  function recipientList(orders) {
    const saved = recipientsSaved().map((r) => ({ ...r, saved: true, orders: orders.filter((o) => digits(o.clientPhone).slice(-9) === digits(r.phone).slice(-9)).length }));
    const known = new Set(saved.map((r) => digits(r.phone).slice(-9)));
    const fromOrders = new Map();
    for (const o of orders) {
      const k = digits(o.clientPhone).slice(-9);
      if (!k || known.has(k)) continue;
      const r = fromOrders.get(k) || { id: "o" + k, name: o.clientName, phone: o.clientPhone, city: o.toCity, address: o.clientAddress, orders: 0 };
      r.orders++;
      fromOrders.set(k, r); // orders are newest first: the first address seen is the latest
    }
    return [...saved, ...[...fromOrders.values()].sort((a, b) => b.orders - a.orders)];
  }
  const recipientMatches = (r) => !recipientQuery || norm([r.name, r.phone, r.city, r.address].join(" ")).includes(norm(recipientQuery)) || digits(r.phone).includes(digits(recipientQuery) || "∅");
  function recipientCard(r) {
    return `<article class="biz-recipient">${avatar(r.name)}<div><b>${esc(r.name)}</b>${r.saved ? ` <span class="chip chip-trust">${icon("check")}${t("bizSaved")}</span>` : ""}<small class="block" dir="ltr">${esc(r.phone)}</small><small class="block muted">${esc(r.city)} · ${esc(r.address)}</small>${r.note ? `<small class="block muted">${esc(r.note)}</small>` : ""}${r.orders ? `<small class="block muted">${fill("bizFromOrders", { n: nf(r.orders) })}</small>` : ""}</div><div class="biz-recipient-actions"><button type="button" class="btn" data-action="biz-deliver" data-value="${esc(r.id)}">${icon("moto")}${t("bizDeliverTo")}</button>${r.saved ? `<button type="button" class="btn outline" data-action="biz-edit-recipient" data-value="${esc(r.id)}">${t("edit")}</button><button type="button" class="icon-button" data-action="biz-delete-recipient" data-value="${esc(r.id)}" aria-label="${t("delete")} · ${esc(r.name)}">${icon("alert")}</button>` : `<button type="button" class="btn outline" data-action="biz-save-recipient" data-value="${esc(r.id)}">${t("bizSaveRecipient")}</button>`}</div></article>`;
  }
  function recipientsHtml(orders) {
    const list = recipientList(orders).filter(recipientMatches);
    return list.length ? `<div class="biz-recipients">${list.map(recipientCard).join("")}</div>` : `<div class="empty">${icon("contacts")}<p>${t("bizNoRecipient")}</p></div>`;
  }
  function recipientsPage(d) {
    return (
      head("bizRecipients", t("bizRecipientsSub"), `<button type="button" class="btn" data-action="biz-add-recipient">${icon("plus")}${t("bizAddRecipient")}</button>`) +
      panel(`<label class="form-label biz-search">${icon("search")}<span class="sr-only">${t("bizSearchRecipient")}</span><input type="search" data-biz-search value="${esc(recipientQuery)}" placeholder="${t("bizSearchRecipient")}" autocomplete="off"></label><div id="biz-recipients">${recipientsHtml(d.orders)}</div>`) +
      `<p class="muted biz-local">${icon("shield")}${t("bizLocalBook")}</p>` +
      localNote()
    );
  }
  function recipientForm(r = {}) {
    modal(
      `<h2>${t(r.id ? "bizEditRecipient" : "bizAddRecipient")}</h2><form id="biz-recipient-form" data-id="${esc(r.id || "")}"><div class="form-grid">${field(t("clientName"), "name", r.name || "", "text", 'required minlength="2" maxlength="80" autocomplete="off"')}${field(t("clientPhone"), "phone", r.phone || "", "tel", 'required minlength="6" maxlength="30" autocomplete="off"')}${cityField(t("city"), "city", r.city || shopData().shop?.city || CITIES[0])}${field(t("clientAddress"), "address", r.address || "", "text", 'required minlength="3" maxlength="200" autocomplete="off"')}</div>${field(t("bizRecipientNote"), "note", r.note || "", "text", 'maxlength="160"')}<div class="detail-actions"><button class="btn">${t("bizSaveRecipient")}</button><button type="button" class="btn outline" data-action="close">${t("cancel")}</button></div></form>`,
    );
  }
  const findRecipient = (rid) => recipientList(shopData().orders).find((r) => r.id === rid);
  function deliverTo(r) {
    if (!r) return;
    S().prefillOrder({ clientName: r.name, clientPhone: r.phone, clientAddress: r.address, toCity: CITIES.includes(r.city) ? r.city : shopData().shop.city });
    closeModal();
    go("shop-new");
  }

  /* =====================================================================
     Group tracking map
     ===================================================================== */
  let mapScope = "bizMapActive";
  const ROADS = [
    ["Tanger", "Rabat"],
    ["Rabat", "Casablanca"],
    ["Casablanca", "Marrakech"],
    ["Marrakech", "Agadir"],
    ["Rabat", "Meknès"],
    ["Meknès", "Fès"],
    ["Fès", "Oujda"],
    ["Tanger", "Fès"],
  ];
  const BOX = { w: 600, h: 520, west: -10.4, east: -1.2, north: 36.3, south: 29.8 };
  const LABEL = { Tanger: [1, 4], Rabat: [-1, -6], Casablanca: [-1, 16], Marrakech: [1, 5], Agadir: [1, 5], "Fès": [1, -8], "Meknès": [-1, 18], Oujda: [-1, -10] }; // [side, dy]
  function project(lat, lng) {
    return [((lng - BOX.west) / (BOX.east - BOX.west)) * BOX.w, ((BOX.north - lat) / (BOX.north - BOX.south)) * BOX.h];
  }
  const centerOf = (city) => S().CITY_POINTS[city]?.center || S().CITY_POINTS.Casablanca.center;
  /* Where the parcel is now: at the shop until picked up, on the road during the intercity leg, then in the client's city. */
  function placeOf(o) {
    if (o.status === "delivered") return { key: o.toCity, at: centerOf(o.toCity), label: o.toCity };
    const moving = o.legs?.find((l) => l.status === "picked_up");
    if (o.mode === "relay" && moving && moving.seq === 2) {
      const a = centerOf(o.fromCity),
        b = centerOf(o.toCity);
      return { key: o.fromCity + ">" + o.toCity, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], label: fill("bizOnRoad", { a: o.fromCity, b: o.toCity }) };
    }
    if (o.mode === "relay" && moving && moving.seq === 3) return { key: o.toCity, at: centerOf(o.toCity), label: o.toCity };
    if (o.mode === "relay" && o.legs?.[1] && ["done"].includes(o.legs[1].status)) return { key: o.toCity, at: centerOf(o.toCity), label: o.toCity };
    return { key: o.fromCity, at: centerOf(o.fromCity), label: o.fromCity };
  }
  const TONE = { toAssign: "pending", waiting: "awaiting", coming: "accepted", onTheWay: "transit", delivered: "delivered", cancelled: "cancelled" };
  function mapPage(d) {
    const week = Date.now() - 7 * 864e5;
    const list = d.orders.filter((o) => (mapScope === "bizMapActive" ? ["open", "in_progress"].includes(o.status) : o.status !== "cancelled" && new Date(o.createdAt).getTime() >= week));
    const groups = new Map();
    for (const o of list) {
      const p = placeOf(o);
      const g = groups.get(p.key) || { ...p, orders: [] };
      g.orders.push(o);
      groups.set(p.key, g);
    }
    const roads = ROADS.map(([a, b]) => {
      const [x1, y1] = project(...centerOf(a)),
        [x2, y2] = project(...centerOf(b));
      return `<line class="biz-road" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
    }).join("");
    const radius = (n) => Math.min(26, 12 + Math.sqrt(n) * 4);
    const cities = Object.keys(S().CITY_POINTS)
      .map((c) => {
        const [x, y] = project(...centerOf(c));
        // each name on the side away from its neighbours, pushed past the bubble when the city has one
        const [side, dy] = LABEL[c] || [1, 4];
        const g = groups.get(c);
        const dx = side * ((g ? radius(g.orders.length) : 4) + 6);
        return `<g class="biz-city"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/><text x="${(x + dx).toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="${side > 0 ? "start" : "end"}">${esc(c)}</text></g>`;
      })
      .join("");
    const marks = [...groups.values()]
      .map((g, i) => {
        const [x, y] = project(...g.at);
        const tones = g.orders.map((o) => TONE[stage(o)]);
        const tone = ["transit", "accepted", "awaiting", "pending", "delivered"].find((k) => tones.includes(k)) || "pending";
        const r = radius(g.orders.length);
        return `<a href="#biz-place-${i}" class="biz-mark tone-${tone}" aria-label="${esc(g.label)} · ${nf(g.orders.length)}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/><text x="${x.toFixed(1)}" y="${(y + 4.5).toFixed(1)}" text-anchor="middle">${nf(g.orders.length)}</text></a>`;
      })
      .join("");
    const legend = ["toAssign", "waiting", "coming", "onTheWay", "delivered"].map((s) => `<span class="biz-legend-item tone-${TONE[s]}"><i></i>${t("so_" + s)}</span>`).join("");
    const side = groups.size
      ? [...groups.values()]
          .map(
            (g, i) =>
              `<section class="biz-place" id="biz-place-${i}"><h3>${icon("pin")} ${esc(g.label)} <small class="muted">· ${nf(g.orders.length)}</small></h3><div class="so-rows">${g.orders
                .map((o) => `<a class="so-row" href="#shop-order/${esc(o.id)}"><span class="so-row-main"><b>${esc(o.clientName)} · ${esc(o.toCity)}</b><small>#${esc(o.id)} · ${mode(o.mode)}</small></span><span class="so-row-end"><span class="badge status-${TONE[stage(o)]}">${t("so_" + stage(o))}</span></span></a>`)
                .join("")}</div></section>`,
          )
          .join("")
      : `<div class="empty">${icon("map")}<p>${t("bizNoShipment")}</p></div>`;
    return (
      head("bizMap", t("bizMapSub")) +
      bizKpis(list) +
      tabs(["bizMapActive", "bizMapAll"], mapScope, "biz-map-scope") +
      `<div class="biz-map-layout">${panel(`<figure class="biz-map"><svg viewBox="0 0 ${BOX.w} ${BOX.h}" role="img" aria-label="${esc(fill("bizMapAria", { n: nf(list.length) }))}">${roads}${cities}${marks}</svg><figcaption class="biz-legend">${legend}</figcaption></figure>`)}${panel(side, "biz-places")}</div>` +
      localNote()
    );
  }

  /* =====================================================================
     Invoices
     ===================================================================== */
  const billable = (orders) => orders.filter((o) => o.status !== "cancelled");
  function months(orders) {
    const by = new Map();
    for (const o of billable(orders)) {
      const m = monthOf(o.createdAt);
      if (!by.has(m)) by.set(m, []);
      by.get(m).push(o);
    }
    return [...by.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }
  const shopCode = (shop) => (digits(shop.phone).slice(-4) || norm(shop.name).replace(/\s/g, "").slice(0, 4).toUpperCase() || "GJ").padStart(4, "0");
  const invoiceNo = (shop, ym) => `GJ-${ym.replace("-", "")}-${shopCode(shop)}`;
  function monthFigures(list) {
    const delivered = list.filter((o) => o.status === "delivered");
    return { n: list.length, fees: sum(list, (o) => o.fee), collected: sum(delivered, (o) => o.cod), paid: sum(delivered.filter((o) => o.payoutStatus === "paid"), (o) => o.cod) };
  }
  function invoiceHtml(shop, ym, list) {
    const f = monthFigures(list),
      ar = state.language === "ar";
    const rows = list
      .slice()
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
      .map((o) => `<tr><td>${dayLabel(o.createdAt)}</td><td>#${esc(o.id)}</td><td>${esc(o.clientName)}</td><td>${esc(o.fromCity)} → ${esc(o.toCity)}</td><td>${mode(o.mode)}</td><td>${t("so_" + stage(o))}</td><td class="n">${money(o.fee)}</td></tr>`)
      .join("");
    return `<!DOCTYPE html><html lang="${state.language}" dir="${ar ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${esc(fill("bizInvoiceNo", { n: invoiceNo(shop, ym) }))}</title><style>
body{font-family:Arial,"Noto Sans Arabic",sans-serif;color:#0b3052;margin:40px auto;max-width:900px;padding:0 24px;font-size:14px}
header{display:flex;justify-content:space-between;gap:24px;border-bottom:3px solid #ff8616;padding-bottom:16px}
h1{margin:0;font-size:28px}h1 span{color:#ff8616}.meta{text-align:end;line-height:1.6}
.to{margin:24px 0;line-height:1.6}table{width:100%;border-collapse:collapse;margin-top:12px}
th,td{padding:8px 10px;border-bottom:1px solid #dfe7ef;text-align:start}th{background:#0b3052;color:#fff}.n{text-align:end;white-space:nowrap}
.total{display:flex;justify-content:space-between;font-size:18px;font-weight:700;margin-top:18px;padding:14px;background:#fff6ec;border-radius:8px}
.note{color:#5c7287;margin-top:24px;font-size:12px}button{margin-top:24px;padding:10px 18px;border:0;border-radius:8px;background:#ff8616;color:#0b3052;font-weight:700;cursor:pointer}
@media print{button{display:none}body{margin:0}}
</style></head><body><header><div><h1>GOTRA<span>JET</span></h1><div>${esc(t("bizInvoice"))}</div></div><div class="meta"><b>${esc(fill("bizInvoiceNo", { n: invoiceNo(shop, ym) }))}</b><br>${esc(t("bizPeriod"))} : ${esc(monthLabel(ym))}<br>${esc(t("bizIssued"))} : ${esc(dayLabel(new Date().toISOString()))}</div></header>
<div class="to"><b>${esc(t("bizBilledTo"))}</b><br>${esc(shop.name)}<br>${esc(shop.address || "")}${shop.address ? "<br>" : ""}${esc(shop.city)}${shop.phone ? "<br>" + esc(shop.phone) : ""}</div>
<table><thead><tr><th>${esc(t("date"))}</th><th>${esc(t("bizReturnOrder"))}</th><th>${esc(t("clientName"))}</th><th>${esc(t("routeLabel"))}</th><th>${esc(t("deliveryMode"))}</th><th>${esc(t("statusLabel"))}</th><th class="n">${esc(t("bizFees"))}</th></tr></thead><tbody>${rows}</tbody></table>
<div class="total"><span>${esc(t("bizFeesTotal"))} (${nf(f.n)})</span><span>${money(f.fees)}</span></div>
<p>${fill("bizCollectedLine", { a: money(f.collected), b: money(f.paid) })}</p>
<button onclick="print()">${esc(t("bizPrint"))}</button><p class="note">${esc(SERVER ? "" : t("bizInvoiceDemo"))}</p></body></html>`;
  }
  function invoicesPage(d) {
    const list = months(d.orders);
    const rows = list.map(([ym, l]) => {
      const f = monthFigures(l);
      return `<div class="dt-row"><span data-label="${t("bizMonth")}"><b>${esc(monthLabel(ym))}</b><small class="block muted">${esc(invoiceNo(d.shop, ym))}</small></span><span data-label="${t("bizDeliveries")}">${nf(f.n)}</span><span data-label="${t("bizFees")}">${money(f.fees)}</span><span data-label="${t("bizCollected")}">${money(f.collected)}</span><span data-label="${t("bizPaidOut")}">${money(f.paid)}</span><span data-label="${t("bizInvoice")}"><button type="button" class="btn outline biz-dl" data-action="biz-invoice" data-value="${ym}">${icon("download")}${t("bizInvoice")}</button></span></div>`;
    });
    return (
      head("bizInvoices", t("bizInvoicesSub")) +
      panel(list.length ? dataTable([t("bizMonth"), t("bizDeliveries"), t("bizFees"), t("bizCollected"), t("bizPaidOut"), t("bizInvoice")], rows) : `<div class="empty">${icon("doc")}<p>${t("bizNoInvoice")}</p></div>`) +
      localNote()
    );
  }

  /* =====================================================================
     Reports
     ===================================================================== */
  let reportPeriod = "bizThisMonth";
  function periodOrders(orders) {
    if (reportPeriod === "bizAllTime") return orders;
    if (reportPeriod === "bizThisMonth") return orders.filter((o) => monthOf(o.createdAt) === today().slice(0, 7));
    const from = Date.now() - 30 * 864e5;
    return orders.filter((o) => new Date(o.createdAt).getTime() >= from);
  }
  function breakdown(list, keyOf) {
    const by = new Map();
    for (const o of list) {
      const k = keyOf(o);
      const r = by.get(k) || { k, n: 0, delivered: 0, fees: 0, cod: 0 };
      r.n++;
      if (o.status === "delivered") {
        r.delivered++;
        r.cod = round2(r.cod + Number(o.cod || 0));
      }
      if (o.status !== "cancelled") r.fees = round2(r.fees + Number(o.fee || 0));
      by.set(k, r);
    }
    return [...by.values()].sort((a, b) => b.n - a.n);
  }
  const rate = (r) => (r.n ? nf(r.delivered / r.n, { style: "percent", maximumFractionDigits: 0 }) : "—");
  function reportsPage(d) {
    const list = periodOrders(d.orders),
      c = counts(list);
    const fees = sum(billable(list), (o) => o.fee),
      cod = sum(list.filter((o) => o.status === "delivered"), (o) => o.cod);
    const table = (title, rows, label) =>
      panel(
        `<h2>${title}</h2>${
          rows.length
            ? dataTable(
                [label, t("bizOrdersN"), t("bizDelivered"), t("bizRate"), t("bizFees"), t("bizCollected")],
                rows.map((r) => `<div class="dt-row"><span data-label="${label}"><b>${esc(r.label)}</b></span><span data-label="${t("bizOrdersN")}">${nf(r.n)}</span><span data-label="${t("bizDelivered")}">${nf(r.delivered)}</span><span data-label="${t("bizRate")}">${rate(r)}</span><span data-label="${t("bizFees")}">${money(r.fees)}</span><span data-label="${t("bizCollected")}">${money(r.cod)}</span></div>`),
              )
            : `<p class="muted">${t("bizNoShipment")}</p>`
        }`,
      );
    return (
      head("bizReports", t("bizReportsSub"), `<div class="biz-head-actions"><button type="button" class="btn outline" data-action="biz-export-orders">${icon("download")}${t("bizExportOrders")}</button><button type="button" class="btn" data-action="biz-export-report">${icon("download")}${t("bizExportReport")}</button></div>`) +
      tabs(["bizThisMonth", "biz30", "bizAllTime"], reportPeriod, "biz-period") +
      bizKpis(list) +
      `<div class="kpi-grid biz-money">${kpi("chart", c.total ? rate({ n: c.total, delivered: c.delivered }) : "—", t("bizRate"), "green")}${kpi("card", money(fees), t("bizFees"))}${kpi("wallet", money(cod), t("bizCollected"), "blue")}</div>` +
      table(t("bizByCity"), breakdown(list, (o) => o.toCity).map((r) => ({ ...r, label: r.k })), t("city")) +
      table(t("bizByMode"), breakdown(list, (o) => o.mode).map((r) => ({ ...r, label: mode(r.k) })), t("deliveryMode")) +
      localNote()
    );
  }
  function exportOrders() {
    const d = shopData();
    const rows = [["Référence", "Date", "Client", "Téléphone", "Adresse", "Départ", "Ville", "Mode", "Contenu", "Valeur", "À encaisser", "Frais", "Statut", "Livré le", "Reversement", "Retour"]].concat(
      periodOrders(d.orders).map((o) => [o.id, o.createdAt, o.clientName, o.clientPhone, o.clientAddress, o.fromCity, o.toCity, mode(o.mode), o.content, o.value, o.cod, o.fee, t("so_" + stage(o)), o.deliveredAt || "", o.payoutStatus, returnOf(o.id) ? t("retSt_" + returnOf(o.id).status) : ""]),
    );
    downloadFile(`gotrajet-commandes-${today()}.csv`, toCsv(rows), "text/csv;charset=utf-8");
    toast(t("bizExportedT"));
  }
  function exportReport() {
    const d = shopData(),
      list = periodOrders(d.orders),
      c = counts(list);
    const line = (label, r) => [label, r.n, r.delivered, rate(r), r.fees, r.cod];
    const rows = [
      [t("bizReports"), d.shop.name, t(reportPeriod), today()],
      [],
      [t("bizTotal"), c.total],
      [t("bizPending"), c.pending],
      [t("bizTransit"), c.transit],
      [t("bizDelivered"), c.delivered],
      [t("bizAnomaly"), c.anomaly],
      [t("bizFees"), sum(billable(list), (o) => o.fee)],
      [t("bizCollected"), sum(list.filter((o) => o.status === "delivered"), (o) => o.cod)],
      [],
      [t("bizByCity"), t("bizOrdersN"), t("bizDelivered"), t("bizRate"), t("bizFees"), t("bizCollected")],
      ...breakdown(list, (o) => o.toCity).map((r) => line(r.k, r)),
      [],
      [t("bizByMode"), t("bizOrdersN"), t("bizDelivered"), t("bizRate"), t("bizFees"), t("bizCollected")],
      ...breakdown(list, (o) => o.mode).map((r) => line(mode(r.k), r)),
    ];
    downloadFile(`gotrajet-rapport-${today()}.csv`, toCsv(rows), "text/csv;charset=utf-8");
    toast(t("bizExportedT"));
  }

  /* =====================================================================
     Returns
     ===================================================================== */
  let returnTab = "bizReturnOpen";
  const REASONS = ["refused", "damaged", "wrong", "absent", "other"];
  function returnForm(orderId) {
    const delivered = shopData().orders.filter((o) => o.status === "delivered" && !returnOf(o.id));
    if (!delivered.length) return toast(t("bizNoDeliveredOrder"));
    modal(
      `<h2>${t("bizDeclareReturn")}</h2><form id="biz-return-form"><label class="form-label">${t("bizReturnOrder")}<select name="orderId" required>${delivered.map((o) => `<option value="${esc(o.id)}" ${o.id === orderId ? "selected" : ""}>#${esc(o.id)} · ${esc(o.clientName)} · ${esc(o.toCity)}</option>`).join("")}</select></label><label class="form-label">${t("bizReturnReason")}<select name="reason">${REASONS.map((r) => `<option value="${r}">${t("ret_" + r)}</option>`).join("")}</select></label>${field(t("notes"), "note", "", "text", 'maxlength="200"')}<div class="detail-actions"><button class="btn">${icon("returns")}${t("bizDeclareReturn")}</button><button type="button" class="btn outline" data-action="close">${t("cancel")}</button></div></form>`,
    );
  }
  function returnsPage(d) {
    const open = returns().filter((r) => r.status !== "closed"),
      list = returnTab === "bizReturnOpen" ? open : returns().filter((r) => r.status === "closed");
    const rows = list.map((r) => {
      const next = r.status === "requested" ? ["biz-return-received", "bizMarkReceived"] : r.status === "received" ? ["biz-return-close", "bizCloseReturn"] : null;
      return `<div class="dt-row"><span data-label="${t("bizReturnOrder")}"><a class="text-link" href="#shop-order/${esc(r.orderId)}">#${esc(r.orderId)}</a><small class="block muted">${dayLabel(r.createdAt)}</small></span><span data-label="${t("clientName")}">${esc(r.clientName)}<small class="block muted">${esc(r.toCity)}</small></span><span data-label="${t("bizReturnReason")}">${t("ret_" + r.reason)}${r.note ? `<small class="block muted">${esc(r.note)}</small>` : ""}</span><span data-label="${t("statusLabel")}"><span class="badge status-${r.status === "closed" ? "delivered" : r.status === "received" ? "accepted" : "awaiting"}">${t("retSt_" + r.status)}</span></span><span data-label="">${next ? `<button type="button" class="btn outline" data-action="${next[0]}" data-value="${esc(r.id)}">${t(next[1])}</button>` : ""}</span></div>`;
    });
    return (
      head("bizReturns", t("bizReturnsSub"), `<button type="button" class="btn" data-action="biz-declare-return">${icon("plus")}${t("bizDeclareReturn")}</button>`) +
      tabs(["bizReturnOpen", "bizReturnDone"], returnTab, "biz-return-tab") +
      panel(list.length ? dataTable([t("bizReturnOrder"), t("clientName"), t("bizReturnReason"), t("statusLabel"), ""], rows) : `<div class="empty">${icon("returns")}<p>${t("bizNoReturn")}</p></div>`) +
      `<p class="muted biz-local">${icon("shield")}${t("bizLocalBook")}</p>` +
      localNote()
    );
  }
  function setReturn(rid, status) {
    const r = returns().find((x) => x.id === rid);
    if (!r) return;
    r.status = status;
    r.updatedAt = new Date().toISOString();
    persist();
    render();
  }

  /* =====================================================================
     Pages, and additions to the existing merchant pages
     ===================================================================== */
  const BIZ_PAGES = { "shop-import": importPage, "shop-recipients": recipientsPage, "shop-map": mapPage, "shop-invoices": invoicesPage, "shop-reports": reportsPage, "shop-returns": returnsPage };
  for (const [p, fn] of Object.entries(BIZ_PAGES)) {
    pages[p] = guard(fn);
    EXTRA_SPACE_PAGES[p] = "shop";
    NAV_ALIAS[p] = "space-shop";
  }
  Object.assign(PAGE_TITLES, { "shop-import": "bizImport", "shop-recipients": "bizRecipients", "shop-map": "bizMap", "shop-invoices": "bizInvoices", "shop-reports": "bizReports", "shop-returns": "bizReturns" });

  // Dashboard: the five figures of the brief and the tools, above the recent deliveries
  const baseSpace = pages["space-shop"];
  pages["space-shop"] = () => {
    const html = baseSpace();
    const d = shopData();
    if (d.wait || !d.shop || !html.includes('<div class="space-columns">')) return html;
    const block = panel(`<div class="section-heading"><div><h2>${t("bizTools")}</h2><p class="muted">${t("bizToolsSub")}</p></div></div>${bizKpis(d.orders)}${toolLinks()}`, "biz-tools");
    return html.replace('<div class="space-columns">', block + '<div class="space-columns">');
  };
  // Orders: import, automatic assignment, group map and export next to the tabs
  const baseOrders = pages["shop-orders"];
  pages["shop-orders"] = () => {
    const html = baseOrders();
    const d = shopData();
    if (d.wait || !d.shop) return html;
    const toAssign = d.orders.filter((o) => stage(o) === "toAssign").length;
    const bar = `<div class="biz-bar">${btn(icon("upload") + t("bizImport"), "shop-import", "outline")}${toAssign ? `<button type="button" class="btn outline" data-action="biz-assign" title="${esc(t("bizAutoAssignSub"))}">${icon("magic")}${fill("bizAutoAssignN", { n: nf(toAssign) })}</button>` : ""}${btn(icon("map") + t("bizMap"), "shop-map", "outline")}<button type="button" class="btn outline" data-action="biz-export-orders">${icon("download")}${t("bizExportOrders")}</button></div>`;
    return html.replace('<div class="tabs segment-tabs">', bar + '<div class="tabs segment-tabs">');
  };
  // New delivery: pick a saved recipient or a past client
  const baseNew = pages["shop-new"];
  pages["shop-new"] = () => {
    const html = baseNew();
    const d = shopData();
    if (d.wait || !d.shop || !recipientList(d.orders).length || !html.includes('<form id="shop-order-form"')) return html;
    return html.replace('<form id="shop-order-form"', `<div class="biz-bar"><button type="button" class="btn outline" data-action="biz-pick-recipient">${icon("contacts")}${t("bizPickRecipient")}</button></div><form id="shop-order-form"`);
  };
  // Order: declare a return once delivered
  const baseOrder = pages["shop-order"];
  pages["shop-order"] = () => {
    const html = baseOrder();
    const o = shopData().orders.find((x) => x.id === route.param);
    if (!o || o.status !== "delivered") return html;
    const r = returnOf(o.id);
    const block = panel(
      r
        ? `<div class="section-heading"><h2>${icon("returns")} ${t("bizReturns")}</h2><span class="badge status-${r.status === "closed" ? "delivered" : "awaiting"}">${t("retSt_" + r.status)}</span></div><p class="muted">${t("ret_" + r.reason)}${r.note ? " · " + esc(r.note) : ""}</p>${btn(t("bizReturns"), "shop-returns", "outline")}`
        : `<div class="section-heading"><div><h2>${icon("returns")} ${t("bizReturnOnOrder")}</h2><p class="muted">${t("bizReturnOnOrderSub")}</p></div><button type="button" class="btn outline" data-action="biz-declare-return" data-value="${esc(o.id)}">${t("bizDeclareReturn")}</button></div>`,
      "biz-return-panel",
    );
    const end = html.lastIndexOf('<div class="local-note');
    return end > 0 ? html.slice(0, end) + block + html.slice(end) : html + block;
  };

  /* ---------- Actions and forms ---------- */
  Object.assign(actions, {
    "biz-template": importTemplate,
    "biz-reset": () => {
      imp = null;
      render();
    },
    "biz-create": createAll,
    "biz-assign": (el) => autoAssign(el.dataset.scope === "import" && imp?.results ? shopData().orders.filter((o) => imp.results.created.some((c) => c.id === o.id)) : shopData().orders),
    "biz-add-recipient": () => recipientForm(),
    "biz-edit-recipient": (el) => recipientForm(recipientsSaved().find((r) => r.id === el.dataset.value)),
    "biz-save-recipient": (el) => {
      const r = findRecipient(el.dataset.value);
      if (!r) return;
      recipientsSaved().unshift({ id: id("RC"), name: r.name, phone: r.phone, city: r.city, address: r.address, note: "" });
      persist();
      toast(t("bizRecipientSavedT"));
      render();
    },
    "biz-delete-recipient": (el) =>
      modal(`<h2>${t("bizDeleteRecipientQ")}</h2><div class="detail-actions"><button class="btn danger" data-action="biz-confirm-delete-recipient" data-value="${esc(el.dataset.value)}">${t("delete")}</button><button class="btn outline" data-action="close">${t("cancel")}</button></div>`),
    "biz-confirm-delete-recipient": (el) => {
      state.bizRecipients = recipientsSaved().filter((r) => r.id !== el.dataset.value);
      persist();
      closeModal();
      toast(t("bizRecipientDeletedT"));
      render();
    },
    "biz-deliver": (el) => deliverTo(findRecipient(el.dataset.value)),
    "biz-pick-recipient": () =>
      modal(
        `<h2>${t("bizPickRecipient")}</h2><div class="biz-pick-list">${recipientList(shopData().orders)
          .map((r) => `<button type="button" class="biz-pick" data-action="biz-deliver" data-value="${esc(r.id)}">${avatar(r.name)}<span><b>${esc(r.name)}</b><small class="block muted">${esc(r.city)} · ${esc(r.address)}</small></span></button>`)
          .join("")}</div><div class="detail-actions"><button class="btn outline" data-action="close">${t("cancel")}</button></div>`,
      ),
    "biz-map-scope": (el) => {
      mapScope = el.dataset.value;
      render();
    },
    "biz-invoice": (el) => {
      const d = shopData();
      const list = months(d.orders).find(([ym]) => ym === el.dataset.value)?.[1] || [];
      downloadFile(`gotrajet-facture-${el.dataset.value}.html`, invoiceHtml(d.shop, el.dataset.value, list), "text/html;charset=utf-8");
      toast(t("bizExportedT"));
    },
    "biz-period": (el) => {
      reportPeriod = el.dataset.value;
      render();
    },
    "biz-export-orders": exportOrders,
    "biz-export-report": exportReport,
    "biz-declare-return": (el) => returnForm(el.dataset.value),
    "biz-return-tab": (el) => {
      returnTab = el.dataset.value;
      render();
    },
    "biz-return-received": (el) => setReturn(el.dataset.value, "received"),
    "biz-return-close": (el) => setReturn(el.dataset.value, "closed"),
  });
  Object.assign(submits, {
    "biz-recipient-form": (form) => {
      const d = Object.fromEntries(new FormData(form));
      const list = recipientsSaved();
      const r = list.find((x) => x.id === form.dataset.id);
      const data = { name: d.name.trim(), phone: d.phone.trim(), city: d.city, address: d.address.trim(), note: d.note.trim() };
      if (r) Object.assign(r, data);
      else list.unshift({ id: id("RC"), ...data });
      persist();
      closeModal();
      toast(t("bizRecipientSavedT"));
      render();
    },
    "biz-return-form": (form) => {
      const d = Object.fromEntries(new FormData(form));
      const o = shopData().orders.find((x) => x.id === d.orderId);
      if (!o || returnOf(o.id)) return closeModal();
      const at = new Date().toISOString();
      returns().unshift({ id: id("RT"), orderId: o.id, clientName: o.clientName, toCity: o.toCity, reason: REASONS.includes(d.reason) ? d.reason : "other", note: String(d.note || "").trim().slice(0, 200), status: "requested", createdAt: at, updatedAt: at });
      persist();
      closeModal();
      toast(t("bizReturnSavedT"));
      render();
    },
  });
  // File picker and drag-and-drop on the import page; live search in the address book
  document.addEventListener("change", (e) => {
    if (e.target.matches?.("[data-biz-file]")) readFile(e.target.files[0]);
  });
  document.addEventListener("input", (e) => {
    if (!e.target.matches?.("[data-biz-search]")) return;
    recipientQuery = e.target.value;
    const box = $("#biz-recipients");
    if (box) box.innerHTML = recipientsHtml(shopData().orders);
  });
  ["dragover", "drop"].forEach((type) =>
    document.addEventListener(type, (e) => {
      const zone = e.target.closest?.("[data-biz-drop]");
      if (!zone) return;
      e.preventDefault();
      zone.classList.toggle("is-over", type === "dragover");
      if (type === "drop") readFile(e.dataTransfer.files[0]);
    }),
  );
  document.addEventListener("dragleave", (e) => e.target.closest?.("[data-biz-drop]")?.classList.remove("is-over"));

  window.GJBusiness = { parseCsv, parseXlsx, mapColumns, checkLine, autoAssign }; // for tests
})();
