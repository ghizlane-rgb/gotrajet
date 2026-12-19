/* GOTRAJET E-COM — collaborative parcel transport with offers under a GOTRAJET price cap.
   Loaded after app.js, server.js and shop.js. With the backend (window.GJ_SERVER) every rule is enforced by
   backend/app/routers/ecom.py; opened as a static demo, the same rules run here and demo travellers answer by themselves.
   - Two markets, visible from the entry: E-COM Local (same city, door to door) and Transport national (two cities).
   - Client: publishes a request (parcel, addresses, date, slot), sees the cap computed by GOTRAJET, receives offers,
     compares them (price, rating, vehicle, time), pays, follows the parcel, gives the pickup code, rates the traveller.
   - Traveller: sees the requests that fit their trips, proposes a price ≤ cap (an offer above it is blocked),
     enters the sender's pickup code, signals arrival, enters the recipient's delivery code, earns the price minus commission.
   Keep ECOM_SCALE and ecomCap() in sync with backend/app/config.py and backend/app/routers/ecom.py. */
(() => {
  const SERVER = !!window.GJ_SERVER;

  Object.assign(paths, {
    bag: "M5 8h14l-1.2 13H6.2ZM9 8V6a3 3 0 0 1 6 0v2",
    gauge: "M3 15a9 9 0 1 1 18 0M12 15l4-5M7 15h.01M17 15h.01M12 8h.01",
    key: "M15 7a4 4 0 1 1-3.6 5.7L4 20v-3h3v-2h2l2.4-2.4A4 4 0 0 1 15 7ZM16 8h.01",
    qr: "M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h2v2h-2ZM18 14h2v2h-2ZM14 18h2v2h-2ZM18 18h2v2h-2ZM7 7h.01M17 7h.01M7 17h.01",
    camera: "M4 8h3l2-3h6l2 3h3v11H4ZM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z",
    truck: "M2 6h12v10H2ZM14 9h4l3 3.5V16h-7M6.5 18.5a1.8 1.8 0 1 0 0-.1M17.5 18.5a1.8 1.8 0 1 0 0-.1",
    pallet: "M3 17h18M3 21h18M5 17v4M12 17v4M19 17v4M6 7h5v10H6ZM13 4h5v13h-5Z",
    doc: "M6 3h8l4 4v14H6ZM14 3v4h4M9 12h6M9 16h6",
    glass: "M7 3h10l-1 7a4 4 0 0 1-8 0ZM12 14v6M8 21h8",
  });

  /* ---------- Phrases (fr, en, ar) ---------- */
  [
    ["ecomNav", "E-COM", "E-COM", "E-COM"],
    ["ecomTitle", "GOTRAJET E-COM", "GOTRAJET E-COM", "GOTRAJET E-COM"],
    ["ecomPromise", "Voyagez utilement, transportez des colis, gagnez en route.", "Travel usefully, carry parcels, earn on the way.", "سافر بفائدة، انقل الطرود، واربح في الطريق."],
    ["ecomSub", "Des voyageurs qui se déplacent déjà transportent vos colis, de porte à porte. Ils proposent leur prix sous un plafond fixé par GOTRAJET ; vous choisissez.", "Travellers already on the move carry your parcels door to door. They offer their price under a cap set by GOTRAJET; you choose.", "مسافرون يتنقلون أصلاً ينقلون طرودك من الباب إلى الباب. يقترحون ثمنهم تحت سقف تحدده GOTRAJET، وأنت تختار."],
    ["ecNew", "Nouveau", "New", "جديد"],
    ["ecLocal", "E-COM Local", "E-COM Local", "E-COM محلي"],
    ["ecLocalSub", "Envoyez vos colis au sein de votre ville avec des voyageurs qui s’y déplacent.", "Send parcels within your city with travellers moving around it.", "أرسل طرودك داخل مدينتك مع مسافرين يتنقلون فيها."],
    ["ecNational", "Transport national", "National transport", "النقل الوطني"],
    ["ecNationalSub", "Envoyez vos colis d’une ville à l’autre avec des voyageurs qui font déjà la route.", "Send parcels between cities with travellers already making the trip.", "أرسل طرودك من مدينة إلى أخرى مع مسافرين يقطعون الطريق أصلاً."],
    ["ecLocalExample", "Ex. Casablanca → Casablanca", "E.g. Casablanca → Casablanca", "مثال: الدار البيضاء ← الدار البيضاء"],
    ["ecNationalExample", "Ex. Casablanca → Marrakech", "E.g. Casablanca → Marrakech", "مثال: الدار البيضاء ← مراكش"],
    ["ecPublishCta", "Publier une demande", "Publish a request", "نشر طلب"],
    ["ecSeeRequests", "Voir les demandes", "See requests", "عرض الطلبات"],
    ["ecHowClient", "Vous envoyez un colis", "You send a parcel", "ترسل طرداً"],
    ["ecHowTraveler", "Vous voyagez", "You travel", "تسافر"],
    ["ecHowC1", "Publiez votre colis : adresses, poids, date.", "Publish your parcel: addresses, weight, date.", "انشر طردك: العناوين، الوزن، التاريخ."],
    ["ecHowC2", "Recevez les offres des voyageurs, toutes sous le plafond GOTRAJET.", "Get offers from travellers, all under the GOTRAJET cap.", "توصل بعروض المسافرين، كلها تحت سقف GOTRAJET."],
    ["ecHowC3", "Choisissez, payez et suivez votre livraison jusqu’à la porte.", "Choose, pay and follow your delivery to the door.", "اختر، ادفع وتابع التوصيل حتى الباب."],
    ["ecHowT1", "Publiez votre trajet ou parcourez les demandes compatibles.", "Publish your trip or browse matching requests.", "انشر رحلتك أو تصفح الطلبات المتوافقة."],
    ["ecHowT2", "Proposez votre prix, jamais au-dessus du plafond.", "Offer your price, never above the cap.", "اقترح ثمنك، دون تجاوز السقف أبداً."],
    ["ecHowT3", "Collectez avec le code, livrez avec le code, soyez payé.", "Collect with the code, deliver with the code, get paid.", "استلم بالرمز، سلّم بالرمز، واحصل على أجرك."],
    ["ecTrust1", "Voyageurs vérifiés (téléphone, pièce, selfie)", "Verified travellers (phone, ID, selfie)", "مسافرون موثَّقون (الهاتف، البطاقة، سيلفي)"],
    ["ecTrust2", "Paiement bloqué jusqu’à la livraison", "Payment held until delivery", "الدفع محجوز حتى التسليم"],
    ["ecTrust3", "Code de prise en charge et code de livraison à usage unique", "Single-use pickup and delivery codes", "رمز استلام ورمز تسليم للاستعمال مرة واحدة"],
    ["ecTrust4", "Évaluations réciproques et litiges arbitrés", "Mutual ratings and arbitrated disputes", "تقييمات متبادلة ونزاعات يُحكَم فيها"],
    ["ecMyRequests", "Mes colis E-COM", "My E-COM parcels", "طرودي E-COM"],
    ["ecMyOffers", "Mes offres", "My offers", "عروضي"],
    ["ecPublishTitle", "Publier une demande", "Publish a request", "نشر طلب"],
    ["ecPublishSub", "Les voyageurs compatibles sont prévenus et vous font leurs offres.", "Matching travellers are notified and send you their offers.", "يُخبَر المسافرون المتوافقون ويرسلون لك عروضهم."],
    ["ecMarket", "Marché", "Market", "السوق"],
    ["ecParcelSection", "Détails du colis", "Parcel details", "تفاصيل الطرد"],
    ["ecFragile", "Fragile", "Fragile", "قابل للكسر"],
    ["ecCategory", "Type de colis", "Parcel type", "نوع الطرد"],
    ["ecUrgentShort", "Urgent", "Urgent", "مستعجل"],
    ["ecContentHint", "Décrivez le contenu : il est vérifié contre la liste des objets interdits.", "Describe the contents: they are checked against the prohibited items list.", "صِف المحتوى: يُقارَن بقائمة الأشياء الممنوعة."],
    ["ecValue", "Valeur déclarée (MAD)", "Declared value (MAD)", "القيمة المصرّح بها (درهم)"],
    ["ecLength", "Longueur (cm)", "Length (cm)", "الطول (سم)"],
    ["ecWidth", "Largeur (cm)", "Width (cm)", "العرض (سم)"],
    ["ecHeight", "Hauteur (cm)", "Height (cm)", "الارتفاع (سم)"],
    ["ecRouteSection", "Collecte et livraison (porte à porte)", "Pickup and delivery (door to door)", "الاستلام والتسليم (من الباب إلى الباب)"],
    ["ecFromCity", "Ville de collecte", "Pickup city", "مدينة الاستلام"],
    ["ecToCity", "Ville de livraison", "Delivery city", "مدينة التسليم"],
    ["ecPickupArea", "Quartier de collecte", "Pickup neighbourhood", "حي الاستلام"],
    ["ecPickupAddress", "Adresse exacte de collecte", "Exact pickup address", "العنوان الدقيق للاستلام"],
    ["ecDropoffArea", "Quartier de livraison", "Delivery neighbourhood", "حي التسليم"],
    ["ecDropoffAddress", "Adresse exacte de livraison", "Exact delivery address", "العنوان الدقيق للتسليم"],
    ["ecAddressPrivacy", "Seul le quartier est visible avant votre choix ; l’adresse exacte est donnée au voyageur choisi.", "Only the neighbourhood is visible before you choose; the exact address goes to the chosen traveller.", "يظهر الحي فقط قبل اختيارك؛ ويُعطى العنوان الدقيق للمسافر المختار."],
    ["ecAccessNotes", "Consignes d’accès (étage, code, repère…)", "Access instructions (floor, door code, landmark…)", "تعليمات الوصول (الطابق، الرمز، علامة…)"],
    ["ecDistance", "Distance estimée dans la ville (km)", "Estimated distance in the city (km)", "المسافة التقديرية داخل المدينة (كم)"],
    ["ecDateSection", "Date et créneau", "Date and time slot", "التاريخ والفترة"],
    ["ecDate", "Date souhaitée", "Wished date", "التاريخ المرغوب"],
    ["ecFlex", "Flexibilité", "Flexibility", "المرونة"],
    ["ecFlex0", "Ce jour-là uniquement", "That day only", "ذلك اليوم فقط"],
    ["ecFlexN", "Jusqu’à {n} j plus tard", "Up to {n} days later", "حتى {n} أيام بعد ذلك"],
    ["ecSlot", "Créneau", "Time slot", "الفترة"],
    ["ecSlot_any", "Toute la journée", "Any time", "طوال اليوم"],
    ["ecSlot_morning", "Matin (8 h – 12 h)", "Morning (8am – 12pm)", "صباحاً (8 – 12)"],
    ["ecSlot_afternoon", "Après-midi (12 h – 17 h)", "Afternoon (12pm – 5pm)", "بعد الظهر (12 – 17)"],
    ["ecSlot_evening", "Soir (17 h – 21 h)", "Evening (5pm – 9pm)", "مساءً (17 – 21)"],
    ["ecUrgent", "Urgent (plafond majoré de {rate})", "Urgent (cap raised by {rate})", "مستعجل (يُرفع السقف بـ {rate})"],
    ["ecRecipientSection", "Destinataire", "Recipient", "المستلم"],
    ["ecRecipientHint", "Il reçoit par SMS le code de livraison à donner au voyageur.", "They get the delivery code by text, to give the traveller.", "يتوصل برسالة قصيرة فيها رمز التسليم ليعطيه للمسافر."],
    ["ecRules", "Je confirme que le colis ne contient aucun objet interdit et que sa description est exacte.", "I confirm the parcel contains no prohibited item and its description is accurate.", "أؤكد أن الطرد لا يحتوي على أي شيء ممنوع وأن وصفه صحيح."],
    ["ecPublishSubmit", "Publier ma demande", "Publish my request", "نشر طلبي"],
    ["ecPublished", "Demande publiée : les voyageurs compatibles sont prévenus.", "Request published: matching travellers are notified.", "نُشر الطلب: أُخبِر المسافرون المتوافقون."],
    ["ecCapTitle", "Tarif plafonné par GOTRAJET", "Price capped by GOTRAJET", "ثمن مُسقَّف من GOTRAJET"],
    ["ecCapSub", "Les voyageurs proposent leur prix, jamais au-dessus de ce montant.", "Travellers offer their price, never above this amount.", "يقترح المسافرون ثمنهم، دون تجاوز هذا المبلغ أبداً."],
    ["ecCapBase", "Prise en charge", "Base", "التكفّل"],
    ["ecCapDistance", "Distance ({km})", "Distance ({km})", "المسافة ({km})"],
    ["ecCapWeight", "Poids au-delà de {kg} kg", "Weight over {kg} kg", "الوزن فوق {kg} كغ"],
    ["ecCapCategory", "Type de colis × {f}", "Parcel type × {f}", "نوع الطرد × {f}"],
    ["ecCapQuantity", "{n} colis", "{n} parcels", "{n} طرود"],
    ["ecCapUrgent", "Urgent + {rate}", "Urgent + {rate}", "مستعجل + {rate}"],
    ["ecCapNote", "Barème indicatif, à valider par GOTRAJET. Commission de {rate} incluse dans le prix choisi.", "Indicative scale, to be validated by GOTRAJET. {rate} commission included in the chosen price.", "سُلّم إرشادي، تصادق عليه GOTRAJET. عمولة {rate} مُدرجة في الثمن المختار."],
    ["ecCapVolumetric", "Poids volumétrique retenu : {kg} kg", "Volumetric weight used: {kg} kg", "الوزن الحجمي المعتمد: {kg} كغ"],
    ["ecSameCityLocal", "E-COM Local : collecte et livraison dans la même ville.", "E-COM Local: pickup and delivery in the same city.", "E-COM محلي: الاستلام والتسليم في المدينة نفسها."],
    ["ecTwoCities", "Choisissez deux villes différentes, ou passez en E-COM Local.", "Choose two different cities, or switch to E-COM Local.", "اختر مدينتين مختلفتين، أو انتقل إلى E-COM محلي."],
    ["ecRequestTitle", "Demande E-COM", "E-COM request", "طلب E-COM"],
    ["ecStage_published", "Demande publiée", "Request published", "نُشر الطلب"],
    ["ecStage_offersReceived", "Offres reçues", "Offers received", "عروض مستلمة"],
    ["ecStage_pickupPlanned", "Collecte planifiée", "Pickup planned", "الاستلام مبرمج"],
    ["ecStage_inTransit", "En cours de transport", "In transit", "قيد النقل"],
    ["ecStage_arriving", "Arrivé · en livraison", "Arrived · out for delivery", "وصل · قيد التسليم"],
    ["ecStage_delivered", "Livré", "Delivered", "سُلِّم"],
    ["ecStage_closed", "Livré · transaction clôturée", "Delivered · transaction closed", "سُلِّم · أُغلقت المعاملة"],
    ["ecStage_cancelled", "Annulée", "Cancelled", "أُلغي"],
    ["ecStage_expired", "Expirée sans choix", "Expired without a choice", "انتهت دون اختيار"],
    ["ecStage_dispute", "Litige en cours", "Dispute open", "نزاع جارٍ"],
    ["ecStepPublished", "Publiée", "Published", "منشور"],
    ["ecStepOffers", "Offres", "Offers", "العروض"],
    ["ecStepChosen", "Voyageur choisi", "Traveller chosen", "مسافر مختار"],
    ["ecStepOnRoad", "En route", "On the way", "في الطريق"],
    ["ecStepDelivered", "Livrée", "Delivered", "سُلّم"],
    ["ecTl_published", "Demande publiée", "Request published", "نُشر الطلب"],
    ["ecTl_publishedSub", "Visible par les voyageurs compatibles.", "Visible to matching travellers.", "مرئي للمسافرين المتوافقين."],
    ["ecTl_offersReceived", "Premières offres reçues", "First offers received", "أولى العروض"],
    ["ecTl_offersReceivedSub", "Vous êtes prévenu à chaque proposition.", "You are notified of each offer.", "تُخبَر بكل عرض."],
    ["ecTl_selected", "Voyageur sélectionné · paiement bloqué", "Traveller selected · payment held", "اختيار المسافر · الدفع محجوز"],
    ["ecTl_selectedSub", "La collecte est planifiée avec le voyageur.", "Pickup is planned with the traveller.", "الاستلام مبرمج مع المسافر."],
    ["ecTl_pickedUp", "Colis récupéré", "Parcel picked up", "تم استلام الطرد"],
    ["ecTl_pickedUpSub", "Code de prise en charge validé.", "Pickup code confirmed.", "تم تأكيد رمز الاستلام."],
    ["ecTl_arriving", "Arrivé · en livraison", "Arrived · out for delivery", "وصل · قيد التسليم"],
    ["ecTl_arrivingSub", "Le destinataire est prévenu.", "The recipient is notified.", "أُخبِر المستلم."],
    ["ecTl_delivered", "Livré", "Delivered", "سُلّم"],
    ["ecTl_deliveredSub", "Code de livraison validé par le destinataire.", "Delivery code confirmed by the recipient.", "أكّد المستلم رمز التسليم."],
    ["ecTl_paid", "Transaction clôturée · voyageur payé", "Transaction closed · traveller paid", "أُغلقت المعاملة · أُدّي للمسافر"],
    ["ecTl_paidSub", "{h} h après la livraison si aucun problème n’est signalé ; commission enregistrée.", "{h} h after delivery if no problem is reported; commission recorded.", "بعد {h} ساعة من التسليم إن لم يُبلَّغ عن أي مشكل؛ وتُسجَّل العمولة."],
    ["ecTabOpen", "En attente d’offres", "Awaiting offers", "في انتظار العروض"],
    ["ecTabActive", "En cours", "In progress", "قيد التنفيذ"],
    ["ecTabDone", "Livrés", "Delivered", "مُسلَّمة"],
    ["ecTabHistory", "Historique", "History", "السجل"],
    ["ecNoRequest", "Aucune demande ici.", "No request here.", "لا توجد طلبات هنا."],
    ["ecOffersN", "{n} offre(s)", "{n} offer(s)", "{n} عرض"],
    ["ecOffersTitle", "Offres des voyageurs", "Travellers’ offers", "عروض المسافرين"],
    ["ecWaitingOffers", "Les voyageurs compatibles ont reçu votre demande. Vous serez prévenu à chaque offre.", "Matching travellers have your request. You’ll be notified of each offer.", "توصل المسافرون المتوافقون بطلبك. ستُخبَر بكل عرض."],
    ["ecSortPrice", "Prix", "Price", "الثمن"],
    ["ecSortRating", "Note", "Rating", "التقييم"],
    ["ecSortTime", "Horaire", "Time", "التوقيت"],
    ["ecBelowCap", "{pct} sous le plafond", "{pct} under the cap", "أقل من السقف بـ {pct}"],
    ["ecAtCap", "Au plafond", "At the cap", "عند السقف"],
    ["ecDepart", "Collecte vers {time}", "Pickup around {time}", "الاستلام حوالي {time}"],
    ["ecEta", "Livraison estimée {time}", "Estimated delivery {time}", "التسليم المتوقع {time}"],
    ["ecDetour", "Détour {km}", "Detour {km}", "انعطاف {km}"],
    ["ecOnHisTrip", "Sur son trajet publié", "On their published trip", "على رحلته المنشورة"],
    ["ecChoose", "Choisir", "Choose", "اختيار"],
    ["ecOfferDetail", "Détails de l’offre", "Offer details", "تفاصيل العرض"],
    ["ecAcceptOffer", "Accepter cette offre", "Accept this offer", "قبول هذا العرض"],
    ["ecPaySummary", "Montant du transport", "Transport price", "ثمن النقل"],
    ["ecCommissionLine", "dont commission GOTRAJET ({rate})", "incl. GOTRAJET commission ({rate})", "منها عمولة GOTRAJET ({rate})"],
    ["ecTravelerNet", "Revenu du voyageur", "Traveller’s income", "دخل المسافر"],
    ["ecHeldNote", "Le montant est bloqué et versé au voyageur seulement après la livraison confirmée par code.", "The amount is held and paid to the traveller only after delivery is confirmed by code.", "يُحجز المبلغ ولا يُؤدّى للمسافر إلا بعد تأكيد التسليم بالرمز."],
    ["ecPayWith", "Payer avec", "Pay with", "الدفع بواسطة"],
    ["ecPayWallet", "Mon solde ({amount})", "My balance ({amount})", "رصيدي ({amount})"],
    ["ecPayCard", "Carte bancaire", "Bank card", "بطاقة بنكية"],
    ["ecBooked", "Offre acceptée : la collecte est planifiée.", "Offer accepted: pickup is planned.", "قُبل العرض: الاستلام مبرمج."],
    ["ecCancelRequest", "Annuler la demande", "Cancel the request", "إلغاء الطلب"],
    ["ecCancelRequestSub", "Les voyageurs qui ont fait une offre seront prévenus. Rien n’a été payé.", "Travellers who made an offer will be told. Nothing has been paid.", "سيُخبَر المسافرون الذين قدموا عروضاً. لم يُدفع أي شيء."],
    ["ecCancelled", "Demande annulée.", "Request cancelled.", "أُلغي الطلب."],
    ["ecYourTraveler", "Votre voyageur", "Your traveller", "مسافرك"],
    ["ecCodesTitle", "Codes de remise", "Handoff codes", "رموز التسليم"],
    ["ecPickupCode", "Code de prise en charge", "Pickup code", "رمز الاستلام"],
    ["ecPickupCodeSub", "Donnez-le au voyageur quand il récupère le colis.", "Give it to the traveller when they collect the parcel.", "أعطه للمسافر عندما يستلم الطرد."],
    ["ecDeliveryCode", "Code de livraison", "Delivery code", "رمز التسليم"],
    ["ecDeliveryCodeSub", "Envoyé par SMS au destinataire, qui le donne au voyageur à la remise.", "Texted to the recipient, who gives it to the traveller at handoff.", "أُرسل للمستلم برسالة قصيرة، ويعطيه للمسافر عند التسليم."],
    ["ecPickupDone", "Colis remis au voyageur", "Parcel handed to the traveller", "سُلّم الطرد للمسافر"],
    ["ecFollow", "Suivi", "Tracking", "التتبّع"],
    ["ecPaymentTitle", "Paiement", "Payment", "الدفع"],
    ["ecPayHeld", "Bloqué jusqu’à la livraison", "Held until delivery", "محجوز حتى التسليم"],
    ["ecPayReleased", "Versé au voyageur", "Paid to the traveller", "أُدّي للمسافر"],
    ["ecPayRefunded", "Remboursé", "Refunded", "مُسترجع"],
    ["ecRateTitle", "Notez le voyageur", "Rate the traveller", "قيّم المسافر"],
    ["ecRated", "Merci pour votre avis !", "Thanks for your review!", "شكراً على تقييمك!"],
    ["ecRateN", "{n} sur 5", "{n} out of 5", "{n} من 5"],
    ["ecReport", "Signaler un problème", "Report a problem", "الإبلاغ عن مشكل"],
    ["ecRequestDetails", "Votre demande", "Your request", "طلبك"],
    ["ecFeedTitle", "Demandes E-COM", "E-COM requests", "طلبات E-COM"],
    ["ecFeedSub", "Colis à transporter sur vos trajets. Proposez votre prix sous le plafond GOTRAJET.", "Parcels to carry on your trips. Offer your price under the GOTRAJET cap.", "طرود للنقل في رحلاتك. اقترح ثمنك تحت سقف GOTRAJET."],
    ["ecFeedCompatible", "Compatibles avec mes trajets", "Matching my trips", "متوافقة مع رحلاتي"],
    ["ecFeedAll", "Toutes", "All", "الكل"],
    ["ecAllMarkets", "Local et national", "Local and national", "محلي ووطني"],
    ["ecNoCompatible", "Aucune demande ne correspond à vos trajets pour l’instant. Publiez un trajet ou regardez toutes les demandes.", "No request matches your trips yet. Publish a trip or look at all requests.", "لا يوجد طلب يتوافق مع رحلاتك حالياً. انشر رحلة أو اطّلع على كل الطلبات."],
    ["ecMatchAlong", "Sur votre trajet {route}", "On your trip {route}", "على رحلتك {route}"],
    ["ecMatchDirect", "Votre trajet {route}", "Your trip {route}", "رحلتك {route}"],
    ["ecMatchLocal", "Vous êtes à {city} ce jour-là", "You’re in {city} that day", "أنت في {city} ذلك اليوم"],
    ["ecCapShort", "Plafond {amount}", "Cap {amount}", "السقف {amount}"],
    ["ecMakeOffer", "Proposer un prix", "Offer a price", "اقتراح ثمن"],
    ["ecMyOfferN", "Votre offre : {amount}", "Your offer: {amount}", "عرضك: {amount}"],
    ["ecOfferStatus_pending", "En attente du client", "Waiting for the client", "في انتظار الزبون"],
    ["ecOfferStatus_accepted", "Acceptée · mission confirmée", "Accepted · job confirmed", "مقبول · المهمة مؤكدة"],
    ["ecOfferStatus_rejected", "Non retenue", "Not selected", "لم يُختر"],
    ["ecOfferStatus_withdrawn", "Retirée", "Withdrawn", "مسحوب"],
    ["ecJobTitle", "Détail de la demande", "Request details", "تفاصيل الطلب"],
    ["ecYourOffer", "Votre offre", "Your offer", "عرضك"],
    ["ecPrice", "Votre prix (MAD)", "Your price (MAD)", "ثمنك (درهم)"],
    ["ecPriceMax", "Maximum autorisé : {amount}", "Maximum allowed: {amount}", "الحد الأقصى المسموح: {amount}"],
    ["ecAboveCap", "Au-dessus du plafond GOTRAJET : cette offre sera bloquée.", "Above the GOTRAJET cap: this offer would be blocked.", "فوق سقف GOTRAJET: سيُرفض هذا العرض."],
    ["ecDepartTime", "Heure de collecte", "Pickup time", "ساعة الاستلام"],
    ["ecEtaTime", "Heure de livraison estimée", "Estimated delivery time", "ساعة التسليم المتوقعة"],
    ["ecDetourKm", "Détour accepté (km, max {max})", "Accepted detour (km, max {max})", "الانعطاف المقبول (كم، حد أقصى {max})"],
    ["ecLinkTrip", "Rattacher à mon trajet", "Attach to my trip", "ربط برحلتي"],
    ["ecNoTrip", "Sans trajet publié (déplacement dédié)", "No published trip (dedicated run)", "بدون رحلة منشورة (تنقّل مخصص)"],
    ["ecMessage", "Message au client (facultatif)", "Message to the client (optional)", "رسالة للزبون (اختياري)"],
    ["ecYouEarn", "Vous recevez {net} après la commission de {rate}.", "You receive {net} after the {rate} commission.", "تتوصل بـ {net} بعد عمولة {rate}."],
    ["ecSendOffer", "Envoyer mon offre", "Send my offer", "إرسال عرضي"],
    ["ecUpdateOffer", "Mettre à jour mon offre", "Update my offer", "تحديث عرضي"],
    ["ecWithdraw", "Retirer mon offre", "Withdraw my offer", "سحب عرضي"],
    ["ecOfferSent", "Offre envoyée au client.", "Offer sent to the client.", "أُرسل العرض للزبون."],
    ["ecOfferWithdrawn", "Offre retirée.", "Offer withdrawn.", "سُحب العرض."],
    ["ecOtherOffers", "{n} autre(s) offre(s) en concurrence", "{n} other competing offer(s)", "{n} عرض منافس آخر"],
    ["ecMission", "Votre mission", "Your job", "مهمتك"],
    ["ecSenderLabel", "Expéditeur", "Sender", "المرسل"],
    ["ecEnterPickup", "Code de prise en charge (donné par l’expéditeur)", "Pickup code (from the sender)", "رمز الاستلام (يعطيه المرسل)"],
    ["ecConfirmPickup", "Valider la collecte", "Confirm pickup", "تأكيد الاستلام"],
    ["ecPickedUpT", "Collecte enregistrée : le destinataire a reçu son code.", "Pickup recorded: the recipient got their code.", "سُجّل الاستلام: توصل المستلم برمزه."],
    ["ecArrived", "Je suis arrivé", "I’ve arrived", "وصلت"],
    ["ecArrivedT", "Le destinataire est prévenu de votre arrivée.", "The recipient is told you’ve arrived.", "أُخبِر المستلم بوصولك."],
    ["ecEnterDelivery", "Code de livraison (donné par le destinataire)", "Delivery code (from the recipient)", "رمز التسليم (يعطيه المستلم)"],
    ["ecConfirmDelivery", "Valider la livraison", "Confirm delivery", "تأكيد التسليم"],
    ["ecDeliveredT", "Livraison confirmée : votre gain sera versé après le délai de réclamation du client.", "Delivery confirmed: you’re paid once the client’s complaint period is over.", "تأكد التسليم: يُؤدّى أجرك بعد انتهاء مهلة شكوى الزبون."],
    ["ecDeliveredJob", "Livraison réussie !", "Delivery successful!", "تم التسليم بنجاح!"],
    ["ecDemoCode", "Démo : le code est {code}", "Demo: the code is {code}", "تجربة: الرمز هو {code}"],
    ["ecNotChosen", "Le client a choisi une autre offre. Merci, d’autres demandes vous attendent.", "The client chose another offer. Thanks, more requests are waiting.", "اختار الزبون عرضاً آخر. شكراً، طلبات أخرى في انتظارك."],
    ["ecClosedRequest", "Cette demande n’est plus ouverte.", "This request is no longer open.", "هذا الطلب لم يعد مفتوحاً."],
    ["ecVerifyFirst", "Vérifiez votre profil voyageur (téléphone, pièce, selfie) pour faire des offres.", "Verify your traveller profile (phone, ID, selfie) to make offers.", "وثّق ملفك كمسافر (الهاتف، البطاقة، سيلفي) لتقديم العروض."],
    ["ecHomeEntry", "Envoyez vos colis en local ou partout au Maroc avec des voyageurs", "Send parcels locally or across Morocco with travellers", "أرسل طرودك محلياً أو في كل المغرب مع المسافرين"],
    ["ecTravelerEntry", "Des colis attendent un voyageur sur vos trajets", "Parcels are waiting for a traveller on your trips", "طرود تنتظر مسافراً في رحلاتك"],
    ["ecOpenN", "{n} demande(s) ouverte(s)", "{n} open request(s)", "{n} طلب مفتوح"],
    ["ecLoading", "Chargement…", "Loading…", "جارٍ التحميل…"],
    ["ecFlexShort", "+{n} j", "+{n} d", "+{n} ي"],
    ["ecDims", "Dimensions", "Dimensions", "الأبعاد"],
    ["ecMarketLabel_local", "Local", "Local", "محلي"],
    ["ecKmComputed", "Distance calculée entre les deux quartiers : {km}", "Distance computed between the two neighbourhoods: {km}", "المسافة المحسوبة بين الحيّين: {km}"],
    ["ecKmTyped", "Choisissez deux quartiers de la liste pour que GOTRAJET calcule la distance ; sinon votre estimation est utilisée.", "Pick two neighbourhoods from the list so GOTRAJET computes the distance; otherwise your estimate is used.", "اختر حيّين من القائمة لتحسب GOTRAJET المسافة؛ وإلا تُعتمد تقديرك."],
    ["ecPhotos", "Photos du colis (facultatif, 3 max)", "Parcel photos (optional, 3 max)", "صور الطرد (اختياري، 3 كحد أقصى)"],
    ["ecPhotosHint", "Les voyageurs voient les photos avant de faire une offre.", "Travellers see the photos before making an offer.", "يرى المسافرون الصور قبل تقديم العرض."],
    ["ecParcelPhotos", "Photos du colis", "Parcel photos", "صور الطرد"],
    ["ecProofTitle", "Preuves photo", "Photo proof", "إثباتات بالصور"],
    ["ecPhotoKind_parcel", "Colis", "Parcel", "الطرد"],
    ["ecPhotoKind_pickup", "Prise en charge", "Pickup", "الاستلام"],
    ["ecPhotoKind_delivery", "Livraison", "Delivery", "التسليم"],
    ["ecPhotoKind_signature", "Signature", "Signature", "التوقيع"],
    ["ecSignTitle", "Signature du destinataire", "Recipient’s signature", "توقيع المستلم"],
    ["ecSignHint", "Le destinataire signe avec le doigt dans le cadre.", "The recipient signs with a finger inside the box.", "يوقّع المستلم بإصبعه داخل الإطار."],
    ["ecSignClear", "Effacer", "Clear", "مسح"],
    ["ecSignSave", "Enregistrer la signature", "Save the signature", "حفظ التوقيع"],
    ["ecSignSaved", "Signature enregistrée.", "Signature saved.", "تم حفظ التوقيع."],
    ["ecSignEmpty", "Le cadre est vide : faites signer le destinataire.", "The box is empty: have the recipient sign.", "الإطار فارغ: اطلب من المستلم التوقيع."],
    ["ecProofOr", "ou", "or", "أو"],
    ["ecAddPickupPhoto", "Photo de la prise en charge (facultatif)", "Pickup photo (optional)", "صورة الاستلام (اختياري)"],
    ["ecAddDeliveryPhoto", "Photo de la remise", "Handoff photo", "صورة التسليم"],
    ["ecPhotoRequired", "Colis fragile ou de valeur : une photo de la remise ou la signature du destinataire est exigée en plus du code.", "Fragile or valuable parcel: a handoff photo or the recipient’s signature is required as well as the code.", "طرد قابل للكسر أو ذو قيمة: تُشترط صورة التسليم أو توقيع المستلم إضافة إلى الرمز."],
    ["ecUploadPhoto", "Envoyer la photo", "Upload photo", "إرسال الصورة"],
    ["ecPhotoSaved", "Photo enregistrée.", "Photo saved.", "تم حفظ الصورة."],
    ["ecPhotoAlt", "Photo {kind} · {n}", "{kind} photo · {n}", "صورة {kind} · {n}"],
    ["ecProofSub", "OTP + photo : la preuve de livraison retenue pour ce colis.", "Code + photo: the proof of delivery kept for this parcel.", "الرمز + الصورة: إثبات التسليم المعتمد لهذا الطرد."],
    ["err_delivery_photo_required", "Ajoutez d’abord la photo de la remise ou la signature du destinataire.", "Add the handoff photo or the recipient’s signature first.", "أضف أولاً صورة التسليم أو توقيع المستلم."],
    ["err_too_many_photos", "3 photos maximum.", "3 photos maximum.", "3 صور كحد أقصى."],
    ["err_unsupported_file", "Format non accepté : JPEG, PNG ou WebP.", "Format not accepted: JPEG, PNG or WebP.", "صيغة غير مقبولة: JPEG أو PNG أو WebP."],
    ["err_file_too_large", "Fichier trop lourd (5 Mo max).", "File too large (5 MB max).", "الملف كبير جداً (5 ميغا كحد أقصى)."],
    ["err_wrong_step", "Pas à cette étape de la livraison.", "Not at this step of the delivery.", "ليس في هذه المرحلة من التوصيل."],
    ["ecMarketLabel_national", "National", "National", "وطني"],
    // complaint period after delivery (spec §9)
    ["ecStage_refunded", "Remboursé après réclamation", "Refunded after a complaint", "مُسترجع بعد الشكوى"],
    ["ecStage_removed", "Retirée par la modération", "Removed by moderation", "سحبتها الإدارة"],
    ["ecPayHeldUntil", "Livré · versé au voyageur le {date}, sauf réclamation", "Delivered · paid to the traveller on {date}, unless you complain", "سُلّم · يُؤدّى للمسافر يوم {date} ما لم تشتكِ"],
    ["ecPayFrozen", "Gelé : réclamation en cours d’examen", "Frozen: complaint under review", "مجمّد: الشكوى قيد الدراسة"],
    ["ecComplainBefore", "Colis abîmé, incomplet ou non conforme ? Signalez-le avant le {date} : le paiement est gelé jusqu’à la décision de l’équipe GOTRAJET.", "Parcel damaged, incomplete or not as described? Report it before {date}: the payment is frozen until the GOTRAJET team decides.", "طرد متضرر أو ناقص أو غير مطابق؟ أبلغ عنه قبل {date}: يُجمَّد الدفع حتى يقرر فريق GOTRAJET."],
    ["ecEarnOn", "Versé sur votre solde le {date}, sauf réclamation du client.", "Paid to your balance on {date}, unless the client complains.", "يُؤدّى إلى رصيدك يوم {date} ما لم يشتكِ الزبون."],
    ["ecEarnPaid", "Versé sur votre solde.", "Paid to your balance.", "أُدّي إلى رصيدك."],
    ["ecEarnFrozen", "Le client a signalé un problème : l’équipe GOTRAJET examine le dossier.", "The client reported a problem: the GOTRAJET team is reviewing it.", "أبلغ الزبون عن مشكل: يدرس فريق GOTRAJET الملف."],
    ["ecRateSender", "Notez l’expéditeur", "Rate the sender", "قيّم المرسل"],
    // comparing offers: reliability (spec §4)
    ["ecReliability", "Fiabilité {pct}", "Reliability {pct}", "الموثوقية {pct}"],
    ["ecReliabilityHint", "Part des missions acceptées livrées jusqu’au bout", "Share of accepted jobs delivered to the end", "نسبة المهام المقبولة التي سُلّمت حتى النهاية"],
    ["ecSortReliable", "Fiabilité", "Reliability", "الموثوقية"],
    // traveller feed filters (spec §6)
    ["ecFilterCategory", "Catégorie", "Category", "الفئة"],
    ["ecFilterWeight", "Poids max", "Max weight", "الوزن الأقصى"],
    ["ecFilterSize", "Plus grand côté max", "Longest side max", "أطول ضلع كحد أقصى"],
    ["ecFilterDay", "Disponible le", "Available on", "متاح يوم"],
    ["ecAny", "Indifférent", "Any", "لا يهم"],
    ["ecFilterReset", "Effacer les filtres", "Clear filters", "مسح الفلاتر"],
    // traveller reports a request (spec §14 moderation)
    ["ecReportRequest", "Signaler cette demande", "Report this request", "الإبلاغ عن هذا الطلب"],
    ["ecReportSub", "Objet interdit, doublon, informations douteuses : l’équipe GOTRAJET vérifie et peut retirer la demande.", "Prohibited item, duplicate, doubtful details: the GOTRAJET team checks and can remove the request.", "شيء ممنوع، طلب مكرر، معلومات مشكوك فيها: يتحقق فريق GOTRAJET ويمكنه سحب الطلب."],
    ["ecReportReason", "Motif", "Reason", "السبب"],
    ["ecReportSend", "Envoyer le signalement", "Send the report", "إرسال البلاغ"],
    ["ecReported", "Signalement envoyé à l’équipe GOTRAJET.", "Report sent to the GOTRAJET team.", "أُرسل البلاغ إلى فريق GOTRAJET."],
    ["ecReportedAlready", "Vous avez signalé cette demande.", "You reported this request.", "لقد أبلغت عن هذا الطلب."],
    ["err_invalid_date", "Date invalide.", "Invalid date.", "تاريخ غير صالح."],
    // tracking QR code: generated when the parcel is validated, scanned at the door to confirm the delivery
    ["ecQrTitle", "QR de suivi", "Tracking QR code", "رمز QR للتتبّع"],
    ["ecQrSub", "Généré à la validation du colis. À la livraison, le destinataire montre ce QR au voyageur, qui le scanne : la livraison est confirmée.", "Generated when the parcel was validated. At delivery the recipient shows this QR to the traveller, who scans it: the delivery is confirmed.", "أُنشئ عند تأكيد الطرد. عند التسليم يعرض المستلم هذا الرمز على المسافر، فيمسحه فيتأكد التسليم."],
    ["ecQrShare", "Envoyez ce lien au destinataire (il le reçoit aussi par SMS à la prise en charge) : il y suit le colis et y trouve le QR.", "Send this link to the recipient (they also get it by text at pickup): they follow the parcel there and find the QR.", "أرسل هذا الرابط إلى المستلم (يتوصّل به أيضاً برسالة عند الاستلام): يتتبّع فيه الطرد ويجد الرمز."],
    ["ecQrNotOnBox", "Ne collez pas ce QR sur le colis : il sert à confirmer la livraison.", "Don’t stick this QR on the parcel: it confirms the delivery.", "لا تلصق هذا الرمز على الطرد: فهو يؤكّد التسليم."],
    ["ecQrOpen", "Ouvrir la page de suivi", "Open the tracking page", "فتح صفحة التتبّع"],
    ["ecQrCopy", "Copier le lien", "Copy the link", "نسخ الرابط"],
    ["ecQrCopied", "Lien de suivi copié.", "Tracking link copied.", "تم نسخ رابط التتبّع."],
    ["ecQrScanned", "Livraison confirmée par scan du QR le {date}.", "Delivery confirmed by QR scan on {date}.", "تأكد التسليم بمسح الرمز يوم {date}."],
    ["ecQrAlt", "QR de suivi du colis {id}", "Tracking QR code of parcel {id}", "رمز QR لتتبّع الطرد {id}"],
    ["ecScanQr", "Scanner le QR du destinataire", "Scan the recipient’s QR", "مسح رمز المستلم"],
    ["ecScanTitle", "Scanner le QR de suivi", "Scan the tracking QR", "مسح رمز التتبّع"],
    ["ecScanHint", "Visez le QR affiché sur le téléphone du destinataire.", "Point at the QR shown on the recipient’s phone.", "وجّه الكاميرا نحو الرمز الظاهر في هاتف المستلم."],
    ["ecScanPhoto", "Prendre une photo du QR", "Take a photo of the QR", "التقاط صورة للرمز"],
    ["ecScanStarting", "Ouverture de la caméra…", "Opening the camera…", "جارٍ فتح الكاميرا…"],
    ["ecScanLooking", "Recherche d’un QR…", "Looking for a QR…", "جارٍ البحث عن رمز…"],
    ["ecScanChecking", "QR lu, vérification…", "QR read, checking…", "قُرئ الرمز، جارٍ التحقق…"],
    ["ecScanNoCamera", "Caméra indisponible : prenez une photo du QR, ou saisissez le code à 4 chiffres.", "Camera unavailable: take a photo of the QR, or type the 4-digit code.", "الكاميرا غير متاحة: التقط صورة للرمز أو أدخل الرمز المكوّن من 4 أرقام."],
    ["ecScanNotFound", "Aucun QR lisible sur cette photo.", "No readable QR in this photo.", "لا يوجد رمز مقروء في هذه الصورة."],
    ["ecScanRetry", "Scanner à nouveau", "Scan again", "إعادة المسح"],
    ["ecScanOrCode", "Sans QR, le destinataire peut donner le code à 4 chiffres reçu par SMS.", "Without the QR, the recipient can give the 4-digit code they got by text.", "بدون الرمز، يمكن للمستلم إعطاء الرمز المكوّن من 4 أرقام الذي توصّل به."],
    ["ecDeliveredQr", "QR scanné : livraison confirmée.", "QR scanned: delivery confirmed.", "تم مسح الرمز: تأكد التسليم."],
    ["ecDemoScan", "Démo : simuler le scan du QR", "Demo: simulate the QR scan", "تجربة: محاكاة مسح الرمز"],
    ["ecTrackTitle", "Suivi de votre colis", "Your parcel tracking", "تتبّع طردك"],
    ["ecTrackShow", "À la livraison, montrez ce QR au voyageur", "At delivery, show this QR to the traveller", "عند التسليم، اعرض هذا الرمز على المسافر"],
    ["ecTrackShowSub", "Il le scanne pour confirmer la remise. Vous pouvez aussi lui donner le code à 4 chiffres reçu par SMS.", "They scan it to confirm the handoff. You can also give them the 4-digit code you got by text.", "يمسحه لتأكيد التسليم. ويمكنك أيضاً إعطاؤه الرمز المكوّن من 4 أرقام الذي توصّلت به."],
    ["ecTrackTraveler", "Votre voyageur : {name}", "Your traveller: {name}", "مسافرك: {name}"],
    ["ecTrackDone", "Colis livré le {date}.", "Parcel delivered on {date}.", "سُلّم الطرد يوم {date}."],
    ["ecTrackPrivacy", "Cette page ne montre ni adresse, ni numéro, ni contenu.", "This page shows no address, number or contents.", "لا تعرض هذه الصفحة أي عنوان أو رقم أو محتوى."],
    ["err_wrong_qr", "Ce QR ne correspond pas à ce colis.", "This QR doesn’t match this parcel.", "هذا الرمز لا يطابق هذا الطرد."],
    ["err_tracking_not_found", "Lien de suivi introuvable.", "Tracking link not found.", "رابط التتبّع غير موجود."],
    ["ecomDelivered", "Votre colis E-COM est livré", "Your E-COM parcel was delivered", "سُلّم طردك E-COM"],
    ["ecomPaid", "Votre gain E-COM est versé", "Your E-COM earnings were paid", "أُدّي أجرك من E-COM"],
    ["ecomClosed", "Transaction E-COM clôturée", "E-COM transaction closed", "أُغلقت معاملة E-COM"],
    ["ecomRemoved", "Demande E-COM retirée par la modération", "E-COM request removed by moderation", "سحبت الإدارة طلب E-COM"],
    // notifications
    ["ecomNewRequest", "Nouvelle demande E-COM sur votre trajet", "New E-COM request on your trip", "طلب E-COM جديد على رحلتك"],
    ["ecomNewOffer", "Nouvelle offre pour votre colis", "New offer for your parcel", "عرض جديد لطردك"],
    ["ecomOfferUpdated", "Une offre a été mise à jour", "An offer was updated", "تم تحديث عرض"],
    ["ecomOfferAccepted", "Votre offre est acceptée", "Your offer was accepted", "قُبل عرضك"],
    ["ecomOfferRejected", "Le client a choisi une autre offre", "The client chose another offer", "اختار الزبون عرضاً آخر"],
    ["ecomRequestCancelled", "Demande E-COM annulée", "E-COM request cancelled", "أُلغي طلب E-COM"],
    ["ecomBooked", "Réservation E-COM confirmée", "E-COM booking confirmed", "تأكد حجز E-COM"],
    ["ecomArriving", "Le voyageur arrive à destination", "The traveller is arriving", "المسافر يصل إلى الوجهة"],
    // errors
    ["err_offer_above_cap", "Offre au-dessus du plafond GOTRAJET : elle est bloquée.", "Offer above the GOTRAJET cap: it is blocked.", "عرض فوق سقف GOTRAJET: تم رفضه."],
    ["err_offer_too_low", "Le prix minimum est de 5 MAD.", "The minimum price is 5 MAD.", "الثمن الأدنى هو 5 دراهم."],
    ["err_detour_too_long", "Détour trop long.", "Detour too long.", "الانعطاف طويل جداً."],
    ["err_trip_does_not_fit", "Ce trajet ne correspond pas à la demande.", "This trip does not fit the request.", "هذه الرحلة لا تتوافق مع الطلب."],
    ["err_request_not_open", "Cette demande n’est plus ouverte.", "This request is no longer open.", "هذا الطلب لم يعد مفتوحاً."],
    ["err_offer_not_pending", "Cette offre n’est plus disponible.", "This offer is no longer available.", "هذا العرض لم يعد متاحاً."],
    ["err_own_request", "C’est votre propre demande.", "This is your own request.", "هذا طلبك أنت."],
    ["err_local_same_city", "E-COM Local : choisissez la même ville.", "E-COM Local: choose the same city.", "E-COM محلي: اختر المدينة نفسها."],
    ["err_national_two_cities", "Transport national : choisissez deux villes.", "National transport: choose two cities.", "النقل الوطني: اختر مدينتين."],
    ["err_pickup_code_required", "Colis E-COM : validez la collecte avec le code de l’expéditeur.", "E-COM parcel: confirm pickup with the sender’s code.", "طرد E-COM: أكّد الاستلام برمز المرسل."],
    ["err_not_selected", "Vous n’êtes pas le voyageur choisi.", "You are not the chosen traveller.", "لست المسافر المختار."],
    ["err_not_picked_up", "Le colis n’a pas encore été récupéré.", "The parcel has not been picked up yet.", "لم يُستلم الطرد بعد."],
    ["err_too_many_open_requests", "Trop de demandes ouvertes.", "Too many open requests.", "طلبات مفتوحة كثيرة."],
    ["err_request_not_found", "Demande introuvable.", "Request not found.", "الطلب غير موجود."],
    ["err_heavy_needs_pro", "Au-delà de 100 kg, choisissez « Marchandises » ou « Palette ».", "Above 100 kg, choose “Goods” or “Pallet”.", "فوق 100 كغ، اختر «بضائع» أو «باليت»."],
    ["ecCat_goods", "Marchandises", "Goods", "بضائع"],
    ["ecCat_pallet", "Palette", "Pallet", "باليت"],
    ["ecHeavyPro", "Au-delà de 100 kg, choisissez « Marchandises » ou « Palette ».", "Above 100 kg, choose “Goods” or “Pallet”.", "فوق 100 كغ، اختر «بضائع» أو «باليت»."],
    ["ecStepDetails", "Détails", "Details", "التفاصيل"],
    ["ecStepRoute", "Trajet", "Route", "المسار"],
    ["ecStepConfirm", "Validation", "Confirm", "التأكيد"],
    ["ecStepsLabel", "Étapes de la demande", "Request steps", "مراحل الطلب"],
    ["ecProPublishTitle", "Publier une demande (Pro)", "Publish a request (Pro)", "نشر طلب (احترافي)"],
    ["ecProTitle", "Mon espace Commercial", "My commercial space", "فضائي التجاري"],
    ["ecProEyebrow", "Espace commercial", "Commercial space", "الفضاء التجاري"],
    ["ecProSub", "Trouvez un transporteur fiable pour vos marchandises et colis, en ville ou entre les villes.", "Find a reliable carrier for your goods and parcels, in town or between cities.", "اعثر على ناقل موثوق لبضائعك وطرودك، داخل المدينة أو بين المدن."],
    ["ecProLocal", "Livraison en ville", "Delivery in town", "توصيل داخل المدينة"],
    ["ecProTabRequests", "Mes demandes", "My requests", "طلباتي"],
    ["ecProTabCarriers", "Transporteurs", "Carriers", "الناقلون"],
    ["ecProHint", "Marchandises et palettes jusqu’à 1 000 kg : le plafond GOTRAJET tient compte du poids et du volume.", "Goods and pallets up to 1,000 kg: the GOTRAJET cap takes weight and volume into account.", "بضائع وباليتات حتى 1000 كغ: سقف GOTRAJET يأخذ الوزن والحجم بعين الاعتبار."],
    ["ecCarriersTitle", "Transporteurs disponibles", "Available carriers", "الناقلون المتاحون"],
    ["ecCarriersN", "{n} transporteur(s) trouvé(s) pour votre trajet", "{n} carrier(s) found for your route", "عدد الناقلين لمسارك: {n}"],
    ["ecCarriersNone", "Aucun transporteur sur ce trajet dans les 14 prochains jours. Publiez votre demande : les voyageurs compatibles sont prévenus dès qu’ils publient leur trajet.", "No carrier on this route in the next 14 days. Publish your request: matching travellers are told as soon as they publish their trip.", "لا يوجد ناقل على هذا المسار خلال 14 يوماً القادمة. انشر طلبك: يُخبَر المسافرون المتوافقون بمجرد نشر رحلتهم."],
    ["ecCarrierFrom", "À partir de", "From", "ابتداءً من"],
    ["ecCarrierDelay", "Délai estimé : {d}", "Estimated time: {d}", "المدة التقديرية: {d}"],
    ["ecCarrierDepart", "Départ {date} · {time}", "Leaves {date} · {time}", "الانطلاق {date} · {time}"],
    ["ecCarrierWeight", "Jusqu’à {kg} kg", "Up to {kg} kg", "حتى {kg} كغ"],
    ["ecCarrierTagQr", "Suivi QR", "QR tracking", "تتبع QR"],
    ["ecCarrierTagEscrow", "Paiement bloqué", "Payment held", "دفع محجوز"],
    ["ecCarrierPriceNote", "« À partir de » : prix par colis annoncé sur son trajet. Son offre pour votre demande reste sous le plafond GOTRAJET.", "“From”: price per parcel listed on their trip. Their offer for your request stays under the GOTRAJET cap.", "«ابتداءً من»: ثمن الطرد المعلن في رحلته. يبقى عرضه لطلبك تحت سقف GOTRAJET."],
    ["ecCarrierChosen", "Trajet repris dans votre demande : {name} sera prévenu dès sa publication.", "Route copied into your request: {name} will be told once it is published.", "تم نقل المسار إلى طلبك: سيُخبَر {name} عند نشره."],
    ["ecContactAfter", "Publiez votre demande : vous pourrez écrire à ce transporteur dès sa première offre.", "Publish your request: you can write to this carrier as soon as they make an offer.", "انشر طلبك: يمكنك مراسلة هذا الناقل بمجرد تقديم عرضه."],
    ["ecSameCity", "Même ville (local)", "Same city (local)", "نفس المدينة (محلي)"],
    ["ecSortBy", "Trier par", "Sort by", "ترتيب حسب"],
    ["ecSortDelay", "Délai", "Time", "المدة"],
    ["ecSortReviews", "Avis", "Reviews", "الآراء"],
    ["ecSpacesTitle", "Une place, deux solutions pour vos livraisons", "One place, two solutions for your deliveries", "مكان واحد، حلان لتوصيلاتك"],
    ["ecDriverSpaceTitle", "Espace Livreur Local & National", "Local & national driver space", "فضاء الموصّل المحلي والوطني"],
    ["ecDriverSpaceSub", "Trouvez des missions de livraison près de chez vous et à travers le Maroc.", "Find delivery missions near you and across Morocco.", "اعثر على مهام توصيل قرب مكانك وعبر المغرب."],
    ["ecProSpaceTitle", "Espace Commercial", "Commercial space", "الفضاء التجاري"],
    ["ecProSpaceSub", "Trouvez des transporteurs pour vos marchandises, en local et au national.", "Find carriers for your goods, locally and nationally.", "اعثر على ناقلين لبضائعك محلياً ووطنياً."],
    ["ecAccess", "Accéder", "Open", "الدخول"],
    ["ecWhyTitle", "Pourquoi choisir GOTRAJET E-COM ?", "Why choose GOTRAJET E-COM?", "لماذا تختار GOTRAJET E-COM؟"],
    ["ecWhy1", "Couverture locale et nationale", "Local and national coverage", "تغطية محلية ووطنية"],
    ["ecWhy2", "Suivi en temps réel, livraison confirmée par QR", "Real-time tracking, delivery confirmed by QR", "تتبع مباشر وتسليم مؤكد برمز QR"],
    ["ecMissionsTitle", "Missions disponibles", "Available missions", "المهام المتاحة"],
    ["ecMissionsNear", "Proche de moi", "Near me", "قريبة مني"],
    ["ecMissionsNational", "Nationales", "National", "وطنية"],
    ["ecMissionsAll", "Toutes", "All", "الكل"],
    ["ecMissionsNone", "Aucune mission pour le moment avec ce filtre.", "No mission right now with this filter.", "لا توجد مهام حالياً بهذا الاختيار."],
    ["ecMissionReward", "Jusqu’à {amount}", "Up to {amount}", "حتى {amount}"],
    ["ecMissionsCity", "Au départ de {city}", "Leaving from {city}", "انطلاقاً من {city}"],
    ["ecWithdraw", "Retirer", "Withdraw", "سحب"],
    ["ecHomeLocalSub", "Envoyez vos colis en ville avec des voyageurs", "Send parcels in town with travellers", "أرسل طرودك داخل المدينة مع المسافرين"],
    ["ecHomeNationalSub", "Entre les villes du Maroc (local et interurbain)", "Between Moroccan cities (local and intercity)", "بين مدن المغرب (محلي وبين المدن)"],
    ["err_prohibited_items_not_confirmed", "Confirmez que le colis ne contient aucun objet interdit.", "Confirm the parcel contains no prohibited item.", "أكّد أن الطرد لا يحتوي على أي شيء ممنوع."],
  ].forEach(([k, fr, en, ar]) => phrase(k, fr, en, ar));

  /* ---------- Price cap (same as backend/app/routers/ecom.py; the server's values replace these) ---------- */
  const ECOM_SCALE = {
    local: { base: 30, perKm: 3, defaultKm: 8, maxKm: 60 },
    national: { base: 40, perKm: 0.3 },
    freeKg: 5, perExtraKg: 2, urgentRate: 0.2,
    categories: { documents: 0.8, small: 1.0, medium: 1.3, large: 1.7, fragile: 1.4, goods: 2.0, pallet: 3.0 },
    commissionRate: 0.1, maxDetourKm: 30,
    commissionRates: { local: 0.1, national: 0.05 }, photoProofMinValue: 1000, releaseHours: 48,
  };
  /* Approximate centre of the main neighbourhoods: the local distance is computed from them, in the browser and on the
     server (backend/app/ecom_districts.json; backend/tests/test_ecom.py checks both tables are identical). */
  const DISTRICTS = /* districts:start */{"Casablanca":{"Maârif":[33.585,-7.633],"Gauthier":[33.593,-7.625],"Centre-ville":[33.595,-7.618],"Anfa":[33.588,-7.65],"Aïn Diab":[33.593,-7.68],"Bourgogne":[33.597,-7.64],"Derb Sultan":[33.575,-7.604],"Hay Mohammadi":[33.592,-7.556],"Aïn Sebaâ":[33.606,-7.532],"Sidi Bernoussi":[33.61,-7.5],"Sidi Maârouf":[33.535,-7.645],"Hay Hassani":[33.562,-7.675],"Oulfa":[33.556,-7.69],"Californie":[33.54,-7.61]},"Rabat":{"Agdal":[33.999,-6.851],"Hay Riad":[33.96,-6.87],"Hassan":[34.02,-6.83],"Océan":[34.02,-6.845],"Souissi":[33.975,-6.83],"Yacoub El Mansour":[34.0,-6.885],"Médina":[34.025,-6.835],"Akkari":[34.01,-6.865]},"Marrakech":{"Médina":[31.63,-7.99],"Guéliz":[31.635,-8.01],"Hivernage":[31.623,-8.015],"Palmeraie":[31.67,-7.97],"Massira":[31.61,-8.06],"Daoudiate":[31.655,-8.005],"Sidi Ghanem":[31.665,-8.03],"M'hamid":[31.59,-8.04]},"Fès":{"Fès el-Bali":[34.064,-4.975],"Ville nouvelle":[34.033,-5.0],"Atlas":[34.025,-4.99],"Narjiss":[34.01,-4.975],"Zouagha":[34.03,-5.03],"Route d'Imouzzer":[34.005,-4.995],"Saïss":[34.0,-5.0]},"Tanger":{"Centre-ville":[35.78,-5.81],"Malabata":[35.775,-5.78],"Médina":[35.788,-5.813],"Marshan":[35.788,-5.825],"Iberia":[35.775,-5.82],"Mesnana":[35.745,-5.855],"Boukhalef":[35.73,-5.89]},"Agadir":{"Centre":[30.42,-9.595],"Talborjt":[30.425,-9.598],"Founty":[30.4,-9.59],"Dakhla":[30.41,-9.56],"Hay Mohammadi":[30.41,-9.54],"Tilila":[30.4,-9.53],"Anza":[30.445,-9.645]},"Meknès":{"Ville nouvelle":[33.895,-5.55],"Médina":[33.895,-5.565],"Marjane":[33.87,-5.53],"Bassatine":[33.885,-5.52],"Wislane":[33.86,-5.58]},"Oujda":{"Centre":[34.685,-1.91],"Médina":[34.683,-1.905],"Lazaret":[34.695,-1.895],"Sidi Maafa":[34.665,-1.92],"Al Qods":[34.67,-1.89]}}/* districts:end */;
  const fold = (x) => String(x || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const districtPoint = (city, area) => (fold(area) ? Object.entries(DISTRICTS[city] || {}).find(([n]) => fold(n) === fold(area))?.[1] : null);
  function districtKm(city, a, b) {
    const pa = districtPoint(city, a),
      pb = districtPoint(city, b);
    if (!pa || !pb) return null;
    const r = (x) => (x * Math.PI) / 180;
    const h = Math.sin(r(pb[0] - pa[0]) / 2) ** 2 + Math.cos(r(pa[0])) * Math.cos(r(pb[0])) * Math.sin(r(pb[1] - pa[1]) / 2) ** 2;
    return Math.max(1, Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * 1.3 * 10) / 10);
  }
  const rateOf = (market, r) => r?.commissionRate ?? ECOM_SCALE.commissionRates?.[market] ?? ECOM_SCALE.commissionRate;
  const CATS = ["documents", "small", "medium", "large", "fragile", "goods", "pallet"];
  const PRO_CATS = ["goods", "pallet"]; // commercial loads, up to MAX_PRO_KG (backend PRO_CATEGORIES)
  const MAX_KG = 100,
    MAX_PRO_KG = 1000;
  const CAT_ICON = { documents: "doc", small: "box", medium: "box", large: "box", fragile: "glass", goods: "truck", pallet: "pallet" };
  const SLOTS = ["any", "morning", "afternoon", "evening"];
  const VEH = ["car", "moto", "van", "bus", "train", "bike"];
  const c100 = (mad) => Math.round(Number(mad) * 100);
  function ecomCap(d) {
    const S = ECOM_SCALE,
      local = d.market === "local";
    const auto = local ? districtKm(d.from, d.pickupArea, d.dropoffArea) : null;
    const km = local ? Math.min(S.local.maxKm, Math.max(1, auto ?? (Number(d.distanceKm) || S.local.defaultKm))) : roadKm(d.from, d.to);
    const base = c100(local ? S.local.base : S.national.base),
      distance = Math.round(c100(local ? S.local.perKm : S.national.perKm) * km);
    const vol = (Number(d.length) || 0) * (Number(d.width) || 0) * (Number(d.height) || 0) / 5000;
    const kg = Math.max(Number(d.weight) || 0, vol);
    const weight = Math.round(Math.max(0, kg - S.freeKg) * c100(S.perExtraKg));
    const factor = S.categories[d.category] ?? 1,
      qty = Math.max(1, Number(d.quantity) || 1);
    let total = (base + distance + weight) * factor * (1 + 0.5 * (qty - 1));
    if (d.urgent) total *= 1 + S.urgentRate;
    return { kmComputed: auto != null, cap: Math.max(5, Math.ceil(total / 500) * 5), km: Math.round(km * 10) / 10, base: base / 100, distance: distance / 100, weight: weight / 100, billableKg: Math.round(kg * 10) / 10, volumetric: vol > (Number(d.weight) || 0), factor, qty, urgent: !!d.urgent };
  }
  const netOfPrice = (p, rate = ECOM_SCALE.commissionRate) => round2(Number(p) * (1 - rate));

  /* ---------- Small helpers ---------- */
  const nf = (n, o = {}) => new Intl.NumberFormat(locale(), o).format(n);
  const km = (n) => nf(n, { style: "unit", unit: "kilometer", maximumFractionDigits: 1 });
  const code4 = () => String(1000 + Math.floor(Math.random() * 9000));
  const rid = (prefix) => prefix + Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "7");
  const catLabel = (c) => t(c === "fragile" ? "ecFragile" : PRO_CATS.includes(c) ? "ecCat_" + c : c);
  const vehLabel = (v) => t({ car: "car", train: "train", bus: "bus", moto: "vehicle_moto", van: "vehicle_van", bike: "vehicle_bike" }[v] || "car");
  const when = (iso) => (iso ? new Date(iso).toLocaleString(locale(), { dateStyle: "medium", timeStyle: "short" }) : "");
  const tel = (p) => (p ? `<a class="text-link" dir="ltr" href="tel:${esc(String(p).replace(/[^+\d]/g, ""))}">${esc(p)}</a>` : "—");
  const fromTo = (a, b) => `<span class="ec-fromto"><span>${esc(a)}</span>${icon("arrow", "flip")}<span>${esc(b)}</span></span>`;
  const isTyping = () => document.activeElement?.matches?.("input, textarea, select");
  const STAGE_CLASS = { published: "pending", offersReceived: "awaiting", pickupPlanned: "accepted", inTransit: "transit", arriving: "transit", delivered: "delivered", closed: "delivered", cancelled: "cancelled", expired: "expired", dispute: "declined", refunded: "cancelled", removed: "cancelled" };
  const stageBadge = (s) => `<span class="badge status-${STAGE_CLASS[s] || "pending"}">${t("ecStage_" + s)}</span>`;
  const OFFER_CLASS = { pending: "awaiting", accepted: "delivered", rejected: "cancelled", withdrawn: "cancelled" };
  const offerBadge = (s) => `<span class="badge status-${OFFER_CLASS[s] || "pending"}">${t("ecOfferStatus_" + s)}</span>`;
  const marketChip = (m) => `<span class="ec-market ec-market-${m === "local" ? "local" : "national"}">${icon(m === "local" ? "pin" : "route")}${t("ecMarketLabel_" + m)}</span>`;
  const STEP_KEYS = ["ecStepPublished", "ecStepOffers", "ecStepChosen", "ecStepOnRoad", "ecStepDelivered"];
  const stepIndex = (s) => ({ published: 0, offersReceived: 1, pickupPlanned: 2, inTransit: 3, arriving: 3, delivered: 4, closed: 4, dispute: 3 })[s] ?? 0;
  const ACTIVE_STAGES = ["pickupPlanned", "inTransit", "arriving", "dispute"];

  /* Which of the traveller's trips can carry a request (same rule as trip_fits in ecom.py). */
  function lastDay(r) {
    const d = new Date(r.date + "T12:00:00");
    d.setDate(d.getDate() + Number(r.flexDays || 0));
    return d.toLocaleDateString("en-CA");
  }
  /* Room left on the trip (same rule as has_room in ecom.py): weight per parcel and a free parcel slot. */
  function hasRoom(r, trip) {
    if (Number(trip.weight) && Number(r.weight) > Number(trip.weight)) return false;
    const used = typeof tripLoad === "function" ? tripLoad(trip).count : 0;
    return !Number(trip.seats) || Number(r.quantity || 1) <= Number(trip.seats) - used;
  }
  function tripFits(r, trip) {
    if (trip.status !== "upcoming" || trip.date < r.date || trip.date > lastDay(r) || trip.date < today()) return null;
    if (!hasRoom(r, trip)) return null;
    if (r.market === "national") return tripServes(trip.from, trip.to, r.from, r.to);
    return [trip.from, trip.to].includes(r.from) ? "local" : null;
  }
  const fittingTrips = (r) => myTripsAll().filter((trip) => tripFits(r, trip));

  /* Photos: thumbnails are shrunk in the browser for the demo (kept in local storage); the server stores the file. */
  function shrink(file, max = 480) {
    return new Promise((resolve, reject) => {
      const img = new Image(),
        url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height)),
          c = document.createElement("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.7));
      };
      img.onerror = () => reject({ detail: "unsupported_file" });
      img.src = url;
    });
  }
  const photoOk = (f) => ["image/jpeg", "image/png", "image/webp"].includes(f.type) && f.size <= 5 * 1024 * 1024;
  function gallery(list, titleKey) {
    if (!list?.length) return "";
    return `<div class="ec-gallery"><b>${t(titleKey)}</b><ul>${list.map((ph, i) => `<li><a href="${esc(ph.url)}" target="_blank" rel="noopener"><img src="${esc(ph.url)}" alt="${esc(fill("ecPhotoAlt", { kind: t("ecPhotoKind_" + ph.kind), n: i + 1 }))}" loading="lazy" width="96" height="96"></a><small>${t("ecPhotoKind_" + ph.kind)}</small></li>`).join("")}</ul></div>`;
  }
  /* Signature: drawn with a finger or a mouse on a canvas, saved as a PNG like the proof photos. */
  const signPad = (r) =>
    `<div class="ec-sign-box" role="group" aria-labelledby="ec-sign-title"><b id="ec-sign-title">${t("ecSignTitle")}</b><small class="muted">${t("ecSignHint")}</small><canvas class="ec-sign" width="600" height="200" aria-label="${t("ecSignTitle")}"></canvas><div class="detail-actions"><button type="button" class="btn outline" data-action="ec-sign-clear">${t("ecSignClear")}</button><button type="button" class="btn outline" data-action="ec-sign-save" data-value="${esc(r.id)}">${icon("check")}${t("ecSignSave")}</button></div></div>`;
  let signing = null;
  function signPoint(e, c) {
    const box = c.getBoundingClientRect();
    return [((e.clientX - box.left) * c.width) / box.width, ((e.clientY - box.top) * c.height) / box.height];
  }
  document.addEventListener("pointerdown", (e) => {
    const c = e.target.closest?.("canvas.ec-sign");
    if (!c) return;
    e.preventDefault();
    c.setPointerCapture?.(e.pointerId);
    const ctx = c.getContext("2d");
    Object.assign(ctx, { lineWidth: 3, lineCap: "round", lineJoin: "round", strokeStyle: "#0b3052" });
    ctx.beginPath();
    ctx.moveTo(...signPoint(e, c));
    signing = { c, ctx };
  });
  document.addEventListener("pointermove", (e) => {
    if (!signing) return;
    signing.ctx.lineTo(...signPoint(e, signing.c));
    signing.ctx.stroke();
    signing.c.dataset.signed = "1";
  });
  ["pointerup", "pointercancel"].forEach((ev) => document.addEventListener(ev, () => (signing = null)));
  function signatureFile(c) {
    const out = document.createElement("canvas");
    Object.assign(out, { width: c.width, height: c.height });
    const ctx = out.getContext("2d");
    ctx.fillStyle = "#ffffff"; // paper: the signature stays readable whatever the theme
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(c, 0, 0);
    return new Promise((resolve) => out.toBlob((b) => resolve(new File([b], "signature.png", { type: "image/png" })), "image/png"));
  }
  const photoForm = (r, kind, labelKey, required = false) =>
    `<form class="ec-photo-form" id="ec-photo-form" data-id="${esc(r.id)}" data-kind="${kind}"><label class="form-label">${t(labelKey)}${required ? " *" : ""}<input type="file" name="file" accept="image/jpeg,image/png,image/webp" capture="environment" required></label><button class="btn outline">${icon("plus")}${t("ecUploadPhoto")}</button></form>`;

  /* ---------- Tracking QR code ----------
     Generated when the client books a traveller (the parcel is validated). It holds the public tracking link
     (#track/<token>): the recipient opens it to follow the parcel and shows the QR at the door; the traveller scans it
     and the delivery is confirmed (backend: POST /api/ecom/requests/{id}/deliver-qr). The QR libraries are vendored in
     js/vendor/ and loaded only when needed. */
  const scripts = {};
  const loadScript = (src) =>
    (scripts[src] ??= new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => {
        delete scripts[src];
        reject({ detail: "network" });
      };
      document.head.appendChild(s);
    }));
  /* The link in the QR: this site's own address on the web; the server's public address inside the mobile app
     (https://localhost there, which a recipient could not open). */
  const trackLink = (tr) => {
    const web = /^https?:$/.test(location.protocol) && location.hostname !== "localhost";
    return (web || !tr.url ? location.origin + location.pathname : tr.url.split("#")[0]) + "#track/" + tr.token;
  };
  const qrTokenOf = (text) => String(text || "").trim().split("track/").pop().split("?")[0].replace(/^\/+|\/+$/g, "");
  const demoToken = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
  const qrBox = (text, id) => `<div class="ec-qr" data-qr="${esc(text)}" role="img" aria-label="${esc(fill("ecQrAlt", { id: "#" + id }))}"></div>`;
  /* Draws every QR placeholder on screen (black on white: scanners need that contrast, in dark mode too). */
  function drawQrs() {
    const todo = [...document.querySelectorAll(".ec-qr[data-qr]:not([data-drawn])")];
    if (!todo.length) return;
    loadScript("js/vendor/qrcode.js")
      .then(() => {
        todo.forEach((el) => {
          const q = window.qrcode(0, "M");
          q.addData(el.dataset.qr);
          q.make();
          el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
          el.dataset.drawn = "1";
        });
      })
      .catch(() => todo.forEach((el) => (el.textContent = el.dataset.qr)));
  }
  new MutationObserver(drawQrs).observe(document.body, { childList: true, subtree: true });

  /* =====================================================================
     Data: demo engine (static site) or the API (backend)
     ===================================================================== */
  const demo = () => (state.ecomDemo ??= { mine: [], feed: null });
  const DEMO_TRAVELERS = [
    { id: "DT1", name: "Youssef Amine", rating: 4.9, reviews: 230, deliveries: 212, reliability: 0.98, vehicle: "car", phone: "+212 600 001 201" },
    { id: "DT2", name: "Sara Benali", rating: 4.8, reviews: 110, deliveries: 96, reliability: 0.96, vehicle: "car", phone: "+212 600 001 202" },
    { id: "DT3", name: "Mohamed Driouech", rating: 4.7, reviews: 85, deliveries: 64, reliability: 0.91, vehicle: "moto", phone: "+212 600 001 203" },
  ];
  const nowIso = () => new Date().toISOString();
  const releaseIso = () => new Date(Date.now() + ECOM_SCALE.releaseHours * 3600000).toISOString();
  function demoFeed() {
    const d = demo();
    if (d.feed) return d.feed;
    const mk = (market, from, to, days, category, weight, content, pickupArea, dropoffArea, slot, sender, offersCount) => {
      const r = { id: rid("EC"), market, from, to, date: futureDate(days), flexDays: 1, slot, category, weight, length: "", width: "", height: "", quantity: 1, value: 0, content, pickupArea, dropoffArea, urgent: false, status: "open", createdAt: nowIso(), sender: { name: sender, rating: 4.8 }, role: "traveler", offersCount, myOffer: null, selected: false };
      r.cap = ecomCap(r).cap;
      r.photoRequired = category === "fragile";
      r.distanceKm = ecomCap(r).km;
      r._full = { pickupAddress: "12 rue des Orangers", dropoffAddress: "45 avenue Hassan II", accessNotes: "2e étage, sonner chez Benjelloun", recipient: "Khadija M.", recipientPhone: "+212 600 000 302", senderPhone: "+212 600 000 301" };
      return r;
    };
    d.feed = [
      mk("national", "Casablanca", "Marrakech", 2, "small", 3, "Livres et cahiers", "Maârif", "Guéliz", "morning", "Amine K.", 1),
      mk("local", "Casablanca", "Casablanca", 2, "medium", 6, "Vêtements (commande boutique)", "Derb Sultan", "Aïn Diab", "afternoon", "Boutique Zina", 0),
      mk("local", "Marrakech", "Marrakech", 2, "fragile", 2, "Vase en céramique", "Médina", "Hivernage", "evening", "Nadia R.", 2),
      mk("national", "Rabat", "Fès", 3, "documents", 0.5, "Dossier administratif", "Agdal", "Ville nouvelle", "any", "Salma E.", 0),
      mk("national", "Tanger", "Rabat", 4, "large", 12, "Petit meuble démonté", "Malabata", "Hay Riad", "any", "Karim T.", 3),
    ];
    persist();
    return d.feed;
  }
  const demoTravelerView = (r) => ({ ...r, commissionRate: rateOf(r.market), match: (() => { for (const trip of myTripsAll()) { const k = tripFits(r, trip); if (k) return { tripId: trip.id, kind: k, from: trip.from, to: trip.to, date: trip.date, time: trip.time }; } return null; })(), net: r.myOffer ? netOfPrice(r.myOffer.price, rateOf(r.market)) : null });
  const fail = (detail) => {
    throw { detail };
  };
  /* Demo travellers answer, collect and deliver by themselves; demo clients choose the user's offer. */
  function demoTick() {
    if (SERVER) return false;
    const d = demo(),
      now = Date.now();
    let changed = false;
    d.mine.forEach((r) => {
      const since = now - (r._t || 0);
      if (r.status === "open" && !r.offers.length && since > 4000) {
        r.offers = DEMO_TRAVELERS.map((tr, i) => {
          const price = Math.max(5, Math.floor((r.cap * [0.72, 0.8, 0.9][i]) / 5) * 5);
          const h = 8 + i * 3;
          return { id: rid("OF"), price, departTime: `${String(h).padStart(2, "0")}:00`, eta: `${String(h + (r.market === "local" ? 1 : 4)).padStart(2, "0")}:${i ? "30" : "00"}`, vehicle: r.market === "local" && i === 2 ? "moto" : tr.vehicle, detourKm: [2, 0, 5][i], message: "", status: "pending", tripId: i === 1 ? "T1" : null, createdAt: nowIso(), traveler: { id: tr.id, name: tr.name, rating: tr.rating, reviews: tr.reviews, verified: true, deliveries: tr.deliveries, reliability: tr.reliability } };
        });
        Object.assign(r, { stage: "offersReceived", offersCount: 3, _t: now });
        r.timeline.offersReceived = nowIso();
        notify("ecomNewOffer", `${r.offers[0].traveler.name} · ${money(r.offers[0].price)} · ${r.from} → ${r.to}`, "ecom-request/" + r.id);
        changed = true;
      } else if (r.status === "booked" && r.parcel.status !== "delivered" && since > 7000) {
        const step = { pickupPlanned: ["inTransit", "pickedUp", "transit"], inTransit: ["arriving", "arriving", "transit"], arriving: ["delivered", "delivered", "delivered"] }[r.stage];
        if (!step) return;
        r.stage = step[0];
        r.timeline[step[1]] = nowIso();
        r.parcel.status = step[2];
        r._t = now;
        if (step[0] === "inTransit") r.pickupCode = null;
        if (step[0] === "delivered") {
          r.parcel.releaseAt = releaseIso(); // paid after the complaint period
          if (r.tracking) r.tracking.scannedAt = nowIso(); // the demo traveller scanned the recipient's QR
        }
        notify(step[0] === "delivered" ? "ecomDelivered" : step[0] === "arriving" ? "ecomArriving" : "onRoad", `${r.from} → ${r.to} · #${r.id}`, "ecom-request/" + r.id);
        changed = true;
      } else if (r.stage === "delivered" && r.parcel?.escrow === "held" && r.parcel.releaseAt && now >= Date.parse(r.parcel.releaseAt)) {
        Object.assign(r, { stage: "closed" });
        Object.assign(r.parcel, { escrow: "released", releaseAt: null });
        r.timeline.paid = nowIso();
        changed = true;
      }
    });
    (d.feed || []).forEach((r) => {
      if (r.stage === "delivered" && r.escrow === "held" && r.releaseAt && now >= Date.parse(r.releaseAt)) {
        demoPay(r);
        changed = true;
      }
      if (r.myOffer?.status === "pending" && now - (r._t || 0) > 4000) {
        r.myOffer.status = "accepted";
        Object.assign(r, { selected: true, ...r._full, parcelId: rid("GJ"), parcelStatus: "accepted", arrived: false, stage: "pickupPlanned", _pickupCode: code4(), _deliveryCode: code4(), _trackToken: demoToken(), timeline: { published: r.createdAt, offersReceived: r.myOffer.createdAt, selected: nowIso() } });
        notify("ecomOfferAccepted", `${r.sender.name} · ${r.from} → ${r.to} · ${money(r.myOffer.price)}`, "ecom-job/" + r.id);
        changed = true;
      }
    });
    if (changed) persist();
    return changed;
  }
  /* Demo delivery: same checks for the 4-digit code and the tracking QR (as check_deliverable in market.py). */
  function demoDeliverable(r) {
    const x = demoFeed().find((y) => y.id === r.id) || fail("request_not_found");
    if (x.parcelStatus !== "picked_up") fail("not_picked_up");
    if (x.photoRequired && !(x.proofPhotos || []).some((ph) => ["delivery", "signature"].includes(ph.kind))) fail("delivery_photo_required");
    return x;
  }
  function demoDelivered(x) {
    Object.assign(x, { parcelStatus: "delivered", stage: "delivered", escrow: "held", releaseAt: releaseIso() });
    x.timeline.delivered = nowIso();
    if (!ECOM_SCALE.releaseHours) demoPay(x);
    persist();
  }
  /* Demo traveller paid once the complaint period is over. */
  function demoPay(x) {
    const net = netOfPrice(x.myOffer.price, rateOf(x.market, x));
    Object.assign(x, { stage: "closed", escrow: "released", releaseAt: null });
    x.timeline.paid = nowIso();
    state.balance = round2(state.balance + net);
    transaction("earning", net, "E-COM #" + x.id);
    notify("ecomPaid", `${money(net)} · #${x.id}`, "ecom-job/" + x.id);
  }
  const demoOps = {
    async publish(b) {
      if (Number(b.weight) > (PRO_CATS.includes(b.category) ? MAX_PRO_KG : MAX_KG)) fail("heavy_needs_pro");
      const q = ecomCap(b);
      const r = { ...b, id: rid("EC"), role: "sender", cap: q.cap, distanceKm: q.km, photos: [], proofPhotos: [], photoRequired: b.category === "fragile" || Number(b.value) >= ECOM_SCALE.photoProofMinValue, status: "open", stage: "published", lastDay: lastDay(b), createdAt: nowIso(), sender: { name: state.profile.name }, pickupCode: code4(), offers: [], offersCount: 0, timeline: { published: nowIso() }, chosen: null, parcel: null, _t: Date.now() };
      demo().mine.unshift(r);
      persist();
      return r;
    },
    async cancel(id) {
      const r = demo().mine.find((x) => x.id === id) || fail("request_not_found");
      if (r.status !== "open") fail("request_not_open");
      Object.assign(r, { status: "cancelled", stage: "cancelled", offers: [] });
      persist();
    },
    async accept(rq, oid, payment) {
      const r = demo().mine.find((x) => x.id === rq) || fail("request_not_found");
      if (r.status !== "open") fail("request_not_open");
      const o = r.offers.find((x) => x.id === oid) || fail("offer_not_pending");
      if (o.price > r.cap) fail("offer_above_cap");
      if (payment === "wallet") {
        if (state.balance < o.price) fail("insufficient_balance");
        state.balance = round2(state.balance - o.price);
      }
      transaction("reservation", -o.price, "E-COM #" + r.id);
      o.status = "accepted";
      const tr = DEMO_TRAVELERS.find((x) => x.id === o.traveler.id);
      Object.assign(r, { status: "booked", stage: "pickupPlanned", chosen: o, offers: [o], offersCount: 0, _t: Date.now(), parcel: { id: rid("GJ"), status: "reserved", escrow: "held", price: o.price, deliveryCode: code4(), travelerPhone: tr?.phone || "" }, tracking: { token: demoToken(), scannedAt: null } });
      r.timeline.selected = nowIso();
      persist();
    },
    async addPhoto(r, kind, file) {
      const list = kind === "parcel" ? demo().mine : demoFeed();
      const x = list.find((y) => y.id === r.id) || fail("request_not_found");
      const key = kind === "parcel" ? "photos" : "proofPhotos";
      x[key] ??= [];
      if (x[key].filter((ph) => ph.kind === kind).length >= 3) fail("too_many_photos");
      x[key].push({ id: rid("PH"), kind, url: await shrink(file), at: nowIso() });
      persist();
    },
    async review(r, rating) {
      const x = demo().mine.find((y) => y.id === r.id) || demoFeed().find((y) => y.id === r.id);
      if (x) x.rated = rating;
      persist();
    },
    async report(r) {
      const x = demoFeed().find((y) => y.id === r.id) || fail("request_not_found");
      x.reported = true;
      persist();
    },
    async offer(id, b) {
      const r = demoFeed().find((x) => x.id === id) || fail("request_not_found");
      if (r.status !== "open") fail("request_not_open");
      if (b.price > r.cap) fail("offer_above_cap");
      if (b.price < 5) fail("offer_too_low");
      if (b.detourKm > ECOM_SCALE.maxDetourKm) fail("detour_too_long");
      if (!r.myOffer || r.myOffer.status !== "pending") r.offersCount += 1;
      r.myOffer = { id: r.myOffer?.status === "pending" ? r.myOffer.id : rid("OF"), ...b, status: "pending", createdAt: nowIso() };
      r._t = Date.now();
      persist();
    },
    async withdraw(r) {
      const x = demoFeed().find((y) => y.id === r.id);
      if (x?.myOffer?.status !== "pending") fail("offer_not_pending");
      x.myOffer.status = "withdrawn";
      x.offersCount = Math.max(0, x.offersCount - 1);
      persist();
    },
    async pickup(r, code) {
      const x = demoFeed().find((y) => y.id === r.id) || fail("request_not_found");
      if (x.parcelStatus !== "accepted") fail("not_accepted");
      if (code !== x._pickupCode) fail("wrong_code");
      Object.assign(x, { parcelStatus: "picked_up", stage: "inTransit" });
      x.timeline.pickedUp = nowIso();
      persist();
    },
    async arrived(r) {
      const x = demoFeed().find((y) => y.id === r.id) || fail("request_not_found");
      if (x.parcelStatus !== "picked_up") fail("not_picked_up");
      Object.assign(x, { arrived: true, stage: "arriving" });
      x.timeline.arriving = nowIso();
      persist();
    },
    async deliver(r, code) {
      const x = demoDeliverable(r);
      if (code !== x._deliveryCode) fail("wrong_code");
      demoDelivered(x);
    },
    async deliverQr(r, text) {
      const x = demoDeliverable(r);
      if (qrTokenOf(text) !== x._trackToken) fail("wrong_qr");
      x.qrScannedAt = nowIso();
      demoDelivered(x);
    },
    track(token) {
      const mine = demo().mine.find((x) => x.tracking?.token === token);
      const job = !mine && demoFeed().find((x) => x._trackToken === token);
      const x = mine || job;
      if (!x) return null;
      const traveler = mine ? mine.chosen?.traveler?.name : state.profile.name;
      return { id: x.id, market: x.market, from: x.from, to: x.to, date: x.date, stage: x.stage, timeline: x.timeline, traveler: traveler ? { name: String(traveler).split(" ")[0], eta: (mine ? mine.chosen : x.myOffer)?.eta || "" } : null, awaitingHandoff: ["pickupPlanned", "inTransit", "arriving"].includes(x.stage) };
    },
  };

  /* ---------- Backend: cached reads, re-rendered when the data changes ---------- */
  const SV = { mine: undefined, feed: {}, offers: undefined, one: {}, track: {}, carriers: {}, at: {}, json: {}, busy: {}, err: {} };
  const api = (...a) => window.GJ.api(...a);
  async function load(kind, path, apply, maxAge = 8000, force = false) {
    if (SV.busy[kind] || (!force && Date.now() - (SV.at[kind] || 0) < maxAge)) return false;
    SV.busy[kind] = true;
    try {
      const r = await api(path);
      const json = JSON.stringify(r);
      const changed = json !== SV.json[kind];
      SV.json[kind] = json;
      SV.at[kind] = Date.now();
      SV.err[kind] = null;
      apply(r);
      return changed;
    } catch (e) {
      SV.err[kind] = e;
      SV.at[kind] = Date.now();
      return true;
    } finally {
      SV.busy[kind] = false;
    }
  }
  const loadConfig = () => load("config", "/api/ecom/config", (r) => Object.assign(ECOM_SCALE, r.scale), 600000);
  const loadMine = (force) => load("mine", "/api/me/ecom/requests", (r) => (SV.mine = r.requests), 8000, force);
  const loadOffers = (force) => load("offers", "/api/me/ecom/offers", (r) => (SV.offers = r.requests), 8000, force);
  /* Traveller feed filters (spec §6): category, max weight (kg), max longest side (cm), a day they are available. */
  const feedF = { category: "", maxWeight: "", maxSide: "", day: "" };
  const feedQuery = () => Object.entries(feedF).filter(([, v]) => v).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join("");
  function passesFilters(r) {
    if (feedF.category && r.category !== feedF.category) return false;
    if (feedF.maxWeight && Number(r.weight) > Number(feedF.maxWeight)) return false;
    if (feedF.maxSide && Math.max(Number(r.length) || 0, Number(r.width) || 0, Number(r.height) || 0) > Number(feedF.maxSide)) return false;
    return !feedF.day || (r.date <= feedF.day && feedF.day <= lastDay(r));
  }
  const loadFeed = (scope, market, force) => {
    const key = scope + ":" + market + feedQuery();
    return load("feed:" + key, `/api/ecom/feed?scope=${scope}${market ? "&market=" + market : ""}${feedQuery()}`, (r) => (SV.feed[key] = r.requests), 10000, force);
  };
  const loadOne = (id, force) => load("one:" + id, `/api/ecom/requests/${encodeURIComponent(id)}`, (r) => (SV.one[id] = r.request), 6000, force);
  function later(promise) {
    promise.then((changed) => changed && rerender()).catch(() => {});
  }
  function rerender() {
    if (!$("#modal").hidden || isTyping()) return;
    // never wipe a signature being drawn or a proof photo chosen but not sent yet
    if (document.querySelector("canvas.ec-sign[data-signed]") || [...document.querySelectorAll(".ec-photo-form input[type=file]")].some((i) => i.files?.length)) return;
    if (ECOM_PAGES.includes(route.page) || route.page === "home" || route.page.startsWith("space-")) render();
  }
  const keep = (r) => (SV.one[r.id] = r);
  const serverOps = {
    async publish(b) {
      const r = (await api("/api/ecom/requests", { method: "POST", body: b })).request;
      keep(r);
      await loadMine(true);
      return r;
    },
    async cancel(id) {
      keep((await api(`/api/ecom/requests/${encodeURIComponent(id)}/cancel`, { method: "POST" })).request);
      await loadMine(true);
    },
    async accept(rq, oid, payment) {
      keep((await api(`/api/ecom/offers/${encodeURIComponent(oid)}/accept`, { method: "POST", body: { payment } })).request);
      await Promise.all([loadMine(true), window.GJ.refresh()]);
    },
    async addPhoto(r, kind, file) {
      const form = new FormData();
      form.append("kind", kind);
      form.append("file", file);
      keep((await api(`/api/ecom/requests/${encodeURIComponent(r.id)}/photos`, { method: "POST", form })).request);
    },
    async review(r, rating) {
      // the client rates the traveller, the traveller rates the client (same parcel route)
      await api(`/api/parcels/${encodeURIComponent(r.parcel?.id || r.parcelId)}/review`, { method: "POST", body: { rating, comment: "" } });
      r.rated = rating;
    },
    async report(r, reason) {
      keep((await api(`/api/ecom/requests/${encodeURIComponent(r.id)}/report`, { method: "POST", body: { reason } })).request);
    },
    async offer(id, b) {
      keep((await api(`/api/ecom/requests/${encodeURIComponent(id)}/offers`, { method: "POST", body: b })).request);
      await Promise.all([loadOffers(true), window.GJ.refresh()]);
    },
    async withdraw(r) {
      keep((await api(`/api/ecom/offers/${encodeURIComponent(r.myOffer.id)}/withdraw`, { method: "POST" })).request);
      await loadOffers(true);
    },
    async pickup(r, code) {
      keep((await api(`/api/ecom/requests/${encodeURIComponent(r.id)}/pickup`, { method: "POST", body: { code } })).request);
    },
    async arrived(r) {
      keep((await api(`/api/ecom/requests/${encodeURIComponent(r.id)}/arrived`, { method: "POST" })).request);
    },
    async deliver(r, code) {
      await api(`/api/parcels/${encodeURIComponent(r.parcelId)}/deliver`, { method: "POST", body: { code } });
      await Promise.all([loadOne(r.id, true), window.GJ.refresh()]);
    },
    async deliverQr(r, text) {
      keep((await api(`/api/ecom/requests/${encodeURIComponent(r.id)}/deliver-qr`, { method: "POST", body: { qr: text } })).request);
      await window.GJ.refresh();
    },
  };
  const loadTrack = (token, force) => load("track:" + token, `/api/ecom/track/${encodeURIComponent(token)}`, (r) => (SV.track[token] = r.tracking), 10000, force);
  function trackData(token) {
    if (!SERVER) {
      const r = demoOps.track(token);
      return { r, error: r ? null : { detail: "tracking_not_found" } };
    }
    later(loadTrack(token));
    const e = SV.err["track:" + token];
    return { r: SV.track[token] || null, loading: !SV.track[token] && !e, error: !SV.track[token] && e };
  }
  const ops = SERVER ? serverOps : demoOps;
  async function run(fn, okKey) {
    try {
      const r = await fn();
      if (okKey) toast(t(okKey));
      return r ?? true;
    } catch (e) {
      const detail = e?.detail;
      if (detail === "insufficient_balance")
        modal(`<h2>${t("err_insufficient_balance")}</h2><div class="payment-row"><span>${t("yourBalance")}</span><b>${money(state.balance)}</b></div><div class="detail-actions"><button class="btn" data-action="topup">${icon("plus")}${t("topup")}</button><button class="btn outline" data-action="close">${t("cancel")}</button></div>`);
      else if (detail === "subscription_unpaid") subscriptionModal();
      else if (detail === "traveler_not_verified")
        modal(`<h2>${t("err_traveler_not_verified")}</h2><p>${t("ecVerifyFirst")}</p><div class="detail-actions">${btn(icon("shield") + t("verification"), "verification", "")}<button class="btn outline" data-action="close">${t("cancel")}</button></div>`);
      else toast(typeof detail === "string" && COPY["err_" + detail] ? t("err_" + detail) : t(detail === "network" ? "err_network" : "err_error"));
      return null;
    }
  }

  /* ---------- What the screens read ---------- */
  function mineData() {
    if (!SERVER) return { list: demo().mine };
    later(loadMine());
    return { list: SV.mine || [], loading: SV.mine === undefined && !SV.err.mine, error: SV.mine === undefined && SV.err.mine };
  }
  function offersData() {
    if (!SERVER) return { list: demoFeed().filter((r) => r.myOffer).map(demoTravelerView) };
    later(loadOffers());
    return { list: SV.offers || [], loading: SV.offers === undefined && !SV.err.offers, error: SV.offers === undefined && SV.err.offers };
  }
  function feedData(scope, market) {
    if (!SERVER) {
      const list = demoFeed().filter((r) => r.status === "open" && (!market || r.market === market) && passesFilters(r)).map(demoTravelerView);
      return { list: scope === "compatible" ? list.filter((r) => r.match) : list };
    }
    later(loadFeed(scope, market));
    const key = scope + ":" + market + feedQuery(),
      kind = "feed:" + key;
    return { list: SV.feed[key] || [], loading: SV.feed[key] === undefined && !SV.err[kind], error: SV.feed[key] === undefined && SV.err[kind] };
  }
  function requestData(id) {
    if (!SERVER) {
      const mine = demo().mine.find((r) => r.id === id);
      if (mine) return { r: mine };
      const f = demoFeed().find((r) => r.id === id);
      return { r: f ? demoTravelerView(f) : null };
    }
    later(loadOne(id));
    const e = SV.err["one:" + id];
    return { r: SV.one[id] || null, loading: !SV.one[id] && !e, error: !SV.one[id] && e };
  }
  function loadingView(error, retry) {
    return panel(error ? `<div class="empty">${icon("alert")}<p>${t(error.detail === "network" ? "err_network" : ["request_not_found", "tracking_not_found"].includes(error.detail) ? "err_" + error.detail : "err_error")}</p><button class="btn outline" data-action="${retry}">${t("retry")}</button></div>` : `<p class="muted" role="status">${t("ecLoading")}</p>`);
  }

  /* =====================================================================
     Screens
     ===================================================================== */
  const ECOM_PAGES = ["ecom", "ecom-new", "ecom-requests", "ecom-request", "ecom-feed", "ecom-job", "track", "ecom-pro"];
  EXTRA_SPACE_PAGES["ecom-pro"] = "shop";
  ["ecom-new", "ecom-requests", "ecom-request"].forEach((p) => (EXTRA_SPACE_PAGES[p] = "sender"));
  ["ecom-feed", "ecom-job"].forEach((p) => (EXTRA_SPACE_PAGES[p] = "traveler"));
  Object.assign(NAV_ALIAS, { "ecom-new": "ecom", "ecom-requests": "ecom", "ecom-request": "ecom", "ecom-job": "ecom-feed" });
  Object.assign(PAGE_TITLES, { "ecom-pro": "ecProSpaceTitle", ecom: "ecomTitle", "ecom-new": "ecPublishTitle", "ecom-requests": "ecMyRequests", "ecom-request": "ecRequestTitle", "ecom-feed": "ecFeedTitle", "ecom-job": "ecJobTitle", track: "ecTrackTitle" });
  const navAfter = (list, after, item) => list.splice(Math.max(0, list.findIndex((x) => x[0] === after) + 1), 0, item);
  navAfter(SPACE_NAV.sender, "parcels", ["ecom", "bag", "ecomNav"]);
  navAfter(SPACE_NAV.traveler, "requests", ["ecom-feed", "bag", "ecomNav"]);
  if (SPACE_NAV.shop) navAfter(SPACE_NAV.shop, "shop-orders", ["ecom-pro", "truck", "ecProTabCarriers"]);

  /* ---------- Hub: the two markets, distinct from the entry ---------- */
  function marketCard(m) {
    const local = m === "local";
    return `<article class="ec-market-card ${m}"><div class="ec-market-top"><span class="ec-market-icon">${icon(local ? "pin" : "route")}</span>${local ? `<span class="ec-new">${t("ecNew")}</span>` : ""}</div><h2>${t(local ? "ecLocal" : "ecNational")}</h2><p>${t(local ? "ecLocalSub" : "ecNationalSub")}</p><small class="muted">${t(local ? "ecLocalExample" : "ecNationalExample")}</small><div class="detail-actions">${btn(icon("plus") + t("ecPublishCta"), "ecom-new/" + m, "")}<a class="btn outline" href="#ecom-feed" data-ec-market="${m}">${icon("car")}${t("ecSeeRequests")}</a></div></article>`;
  }
  function howList(titleKey, keys, i) {
    return `<section class="panel ec-how"><h2>${icon(i)}${t(titleKey)}</h2><ol>${keys.map((k, n) => `<li><span>${n + 1}</span><p>${t(k)}</p></li>`).join("")}</ol></section>`;
  }
  function hub() {
    const mine = mineData().list,
      active = mine.filter((r) => ["published", "offersReceived", ...ACTIVE_STAGES].includes(r.stage)).length;
    return (
      `<section class="space-hero ec-hero"><div><span class="eyebrow">GOTRAJET · E-COM</span><h1>${t("ecomTitle")}</h1><p><b>${t("ecomPromise")}</b> ${t("ecomSub")}</p></div><div class="space-hero-actions"><a class="btn" href="#ecom-requests">${icon("box")}${t("ecMyRequests")}${active ? ` <em class="ec-count">${nf(active)}</em>` : ""}</a><a class="btn ghost" href="#ecom-feed">${icon("car")}${t("ecFeedTitle")}</a></div></section>` +
      `<div class="ec-markets">${marketCard("local")}${marketCard("national")}</div>` +
      spaceCards() +
      `<div class="ec-how-grid">${howList("ecHowClient", ["ecHowC1", "ecHowC2", "ecHowC3"], "box")}${howList("ecHowTraveler", ["ecHowT1", "ecHowT2", "ecHowT3"], "car")}</div>` +
      whyList() +
      (SERVER ? "" : localNote())
    );
  }

  /* ---------- Client: publish a request ---------- */
  let draft = null;
  function freshDraft(market) {
    const local = market === "local";
    return { market, from: "Casablanca", to: local ? "Casablanca" : "Marrakech", category: "small", content: "", weight: 3, length: "", width: "", height: "", quantity: 1, value: "", pickupArea: "", pickupAddress: "", dropoffArea: "", dropoffAddress: "", accessNotes: "", distanceKm: ECOM_SCALE.local.defaultKm, date: futureDate(1), flexDays: 0, slot: "any", urgent: false, recipient: "", recipientPhone: "", acceptRules: false };
  }
  function capPanel(d) {
    if (d.market === "national" && d.from === d.to) return `<div class="notice ec-warn" role="alert">${icon("alert")}${t("ecTwoCities")}</div>`;
    const q = ecomCap(d);
    const line = (label, v) => `<div class="payment-row"><span>${label}</span><b>${v}</b></div>`;
    const fee = fill("ecCapNote", { rate: pct(rateOf(d.market)) });
    return `<div class="ec-cap" aria-live="polite"><span class="ec-cap-label">${icon("gauge")}${t("ecCapTitle")}</span><strong>${money(q.cap)}</strong><small>${t("ecCapSub")}</small></div>${line(t("ecCapBase"), money(q.base))}${line(fill("ecCapDistance", { km: km(q.km) }), money(q.distance))}${q.weight ? line(fill("ecCapWeight", { kg: nf(ECOM_SCALE.freeKg) }), money(q.weight)) : ""}${q.factor !== 1 ? line(fill("ecCapCategory", { f: nf(q.factor) }), catLabel(d.category)) : ""}${q.qty > 1 ? line(fill("ecCapQuantity", { n: nf(q.qty) }), "× " + nf(1 + 0.5 * (q.qty - 1))) : ""}${q.urgent ? line(fill("ecCapUrgent", { rate: pct(ECOM_SCALE.urgentRate) }), "✓") : ""}${q.volumetric ? `<p class="muted">${fill("ecCapVolumetric", { kg: nf(q.billableKg) })}</p>` : ""}<p class="muted ec-small">${fee}</p>`;
  }
  const sel = (label, name, values, value, labelOf, attrs = "") => `<label class="form-label">${label}<select name="${name}" ${attrs}>${values.map((v) => `<option value="${esc(v)}" ${String(v) === String(value) ? "selected" : ""}>${esc(labelOf(v))}</option>`).join("")}</select></label>`;
  const STEPS = [["ecStepDetails", "ec-step-parcel"], ["ecStepRoute", "ec-step-route"], ["ecStepConfirm", "ec-step-confirm"]];
  function stepsDone(d) {
    const parcel = d.content.trim().length >= 2 && Number(d.weight) > 0,
      where = d.pickupAddress.trim().length >= 4 && d.dropoffAddress.trim().length >= 4 && !!d.date,
      who = d.recipient.trim().length >= 2 && d.recipientPhone.trim().length >= 8 && d.acceptRules;
    return [parcel, parcel && where, parcel && where && who];
  }
  function stepsBar(d) {
    const done = stepsDone(d),
      current = done.indexOf(false);
    return `<ol class="ec-wizard" aria-label="${t("ecStepsLabel")}">${STEPS.map(([k, id], i) => `<li class="${done[i] ? "done" : i === current ? "current" : ""}"><button type="button" data-action="ec-step" data-value="${id}" ${i === current ? 'aria-current="step"' : ""}><span>${done[i] ? icon("check") : nf(i + 1)}</span><b>${t(k)}</b></button></li>`).join("")}</ol>`;
  }
  const catTiles = (d, pro) => {
    const order = pro ? ["goods", "pallet", "small", "documents", "large", "fragile", "medium"] : CATS;
    return `<fieldset class="ec-span ec-cat-tiles"><legend class="form-label">${t("ecCategory")}</legend><div>${order.map((c) => `<label class="ec-cat-tile"><input type="radio" name="category" value="${c}" ${d.category === c ? "checked" : ""}><span>${icon(CAT_ICON[c])}<b>${catLabel(c)}</b></span></label>`).join("")}</div></fieldset>`;
  };
  function publishPage() {
    const [mParam, mode] = String(route.param || "").split("/");
    const market = mParam === "national" ? "national" : "local",
      pro = mode === "pro";
    if (!draft || draft.market !== market) draft = freshDraft(market);
    if (pro && !draft.proSet) Object.assign(draft, { category: PRO_CATS.includes(draft.category) ? draft.category : "goods", weight: Math.max(Number(draft.weight) || 0, 50), proSet: true });
    if (SERVER) later(loadConfig());
    const d = draft,
      local = market === "local";
    const switcher = `<div class="ec-switch" role="group" aria-label="${t("ecMarket")}">${["local", "national"].map((m) => `<a href="#ecom-new/${m}${pro ? "/pro" : ""}" class="${m === market ? "active" : ""}" aria-current="${m === market ? "page" : "false"}">${icon(m === "local" ? "pin" : "route")}<span><b>${t(m === "local" ? "ecLocal" : "ecNational")}</b><small>${t(m === "local" ? "ecLocalExample" : "ecNationalExample")}</small></span></a>`).join("")}</div>`;
    const cities = local
      ? sel(t("city"), "from", CITIES, d.from, (c) => c)
      : sel(t("ecFromCity"), "from", CITIES, d.from, (c) => c) + sel(t("ecToCity"), "to", CITIES, d.to, (c) => c);
    const form = `<form id="ecom-form" class="ec-form" novalidate>
      <fieldset id="ec-step-parcel"><legend>${icon("box")}${t("ecParcelSection")}</legend><div class="form-grid">
        ${catTiles(d, pro)}
        ${field(t("weight"), "weight", d.weight, "number", `required min="0.1" max="${MAX_PRO_KG}" step="0.1" inputmode="decimal"`)}
        <label class="form-label ec-span">${t("content")}<input name="content" value="${esc(d.content)}" required minlength="2" maxlength="200" data-risk="ec-risk" aria-describedby="ec-content-hint"><small id="ec-content-hint" class="muted">${t("ecContentHint")}</small></label>
        <div id="ec-risk" class="ec-span">${d.content ? riskBox(d.content) : ""}</div>
        ${field(t("ecLength"), "length", d.length, "number", 'min="0" max="300" step="1" inputmode="numeric"')}
        ${field(t("ecWidth"), "width", d.width, "number", 'min="0" max="300" step="1" inputmode="numeric"')}
        ${field(t("ecHeight"), "height", d.height, "number", 'min="0" max="300" step="1" inputmode="numeric"')}
        ${field(t("quantity"), "quantity", d.quantity, "number", 'required min="1" max="20" step="1" inputmode="numeric"')}
        ${field(t("ecValue"), "value", d.value, "number", 'min="0" max="100000" step="1" inputmode="numeric"')}
        <label class="form-label ec-span">${t("ecPhotos")}<input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple aria-describedby="ec-photos-hint"><small id="ec-photos-hint" class="muted">${t("ecPhotosHint")}</small></label>
      </div></fieldset>
      <fieldset id="ec-step-route"><legend>${icon("pin")}${t("ecRouteSection")}</legend><div class="form-grid">
        ${cities}
        ${local ? field(t("ecDistance"), "distanceKm", d.distanceKm, "number", `min="1" max="${ECOM_SCALE.local.maxKm}" step="1" inputmode="numeric"`) : ""}
        ${field(t("ecPickupArea"), "pickupArea", d.pickupArea, "text", 'maxlength="80" autocomplete="off" list="ec-districts-from"')}
        ${field(t("ecPickupAddress"), "pickupAddress", d.pickupAddress, "text", 'required minlength="4" maxlength="200" autocomplete="street-address"')}
        ${field(t("ecDropoffArea"), "dropoffArea", d.dropoffArea, "text", `maxlength="80" autocomplete="off" list="ec-districts-${local ? "from" : "to"}"`)}
        ${field(t("ecDropoffAddress"), "dropoffAddress", d.dropoffAddress, "text", 'required minlength="4" maxlength="200"')}
        <label class="form-label ec-span">${t("ecAccessNotes")}<textarea name="accessNotes" maxlength="1000" rows="2">${esc(d.accessNotes)}</textarea></label>
      </div>${districtLists(d)}<p class="muted ec-small" id="ec-km-note">${local ? kmNote(d) : ""}</p><p class="muted ec-small">${icon("shield")}${t("ecAddressPrivacy")}</p></fieldset>
      <fieldset><legend>${icon("calendar")}${t("ecDateSection")}</legend><div class="form-grid">
        ${field(t("ecDate"), "date", d.date, "date", `required min="${today()}"`)}
        ${sel(t("ecFlex"), "flexDays", [0, 1, 2, 3], d.flexDays, (n) => (n ? fill("ecFlexN", { n: nf(n) }) : t("ecFlex0")))}
        ${sel(t("ecSlot"), "slot", SLOTS, d.slot, (s) => t("ecSlot_" + s))}
        <label class="check-label ec-span"><input type="checkbox" name="urgent" ${d.urgent ? "checked" : ""}><span>${fill("ecUrgent", { rate: pct(ECOM_SCALE.urgentRate) })}</span></label>
      </div></fieldset>
      <fieldset id="ec-step-confirm"><legend>${icon("user")}${t("ecRecipientSection")}</legend><div class="form-grid">
        ${field(t("recipient"), "recipient", d.recipient, "text", 'required minlength="2" maxlength="80" autocomplete="name"')}
        ${field(t("recipientPhone"), "recipientPhone", d.recipientPhone, "tel", 'required minlength="8" maxlength="30" autocomplete="tel" dir="ltr"')}
      </div><p class="muted ec-small">${t("ecRecipientHint")}</p></fieldset>
      <label class="check-label"><input type="checkbox" name="acceptRules" required ${d.acceptRules ? "checked" : ""}><span>${t("ecRules")}</span></label>
      <p class="ec-error" id="ec-form-error" role="alert" hidden></p>
      <button class="btn wide">${icon("check")}${t("ecPublishSubmit")}</button>
    </form>`;
    return head(pro ? "ecProPublishTitle" : "ecPublishTitle", t(pro ? "ecProSub" : "ecPublishSub")) + switcher + `<div id="ec-wizard-wrap">${stepsBar(d)}</div>` + (pro ? `<p class="muted ec-small ec-pro-hint">${icon("box")}${t("ecProHint")}</p>` : "") + `<div class="ec-publish">${panel(form)}<aside class="panel ec-cap-panel" id="ec-cap">${capPanel(d)}</aside></div>` + (SERVER ? "" : localNote());
  }
  const districtLists = (d) =>
    `<datalist id="ec-districts-from">${Object.keys(DISTRICTS[d.from] || {}).map((n) => `<option value="${esc(n)}">`).join("")}</datalist><datalist id="ec-districts-to">${Object.keys(DISTRICTS[d.to] || {}).map((n) => `<option value="${esc(n)}">`).join("")}</datalist>`;
  function kmNote(d) {
    const km_ = districtKm(d.from, d.pickupArea, d.dropoffArea);
    return km_ != null ? `${icon("route")}${fill("ecKmComputed", { km: km(km_) })}` : `${icon("route")}${t("ecKmTyped")}`;
  }
  function readForm(form) {
    const f = Object.fromEntries([...new FormData(form)].filter(([k]) => k !== "photos"));
    const num = (v) => (v === "" || v == null ? "" : Number(v));
    return {
      ...draft, ...f,
      to: draft.market === "local" ? f.from : f.to,
      weight: num(f.weight), length: num(f.length), width: num(f.width), height: num(f.height), quantity: num(f.quantity) || 1, value: num(f.value),
      distanceKm: f.distanceKm !== undefined ? num(f.distanceKm) : draft.distanceKm, flexDays: Number(f.flexDays) || 0,
      urgent: !!f.urgent, acceptRules: !!f.acceptRules,
    };
  }

  /* ---------- Client: list of requests ---------- */
  let listTab = "ecTabOpen";
  const TAB_STAGES = { ecTabOpen: ["published", "offersReceived"], ecTabActive: ACTIVE_STAGES, ecTabDone: ["delivered", "closed"], ecTabHistory: ["cancelled", "expired", "refunded", "removed"] };
  function requestRow(r) {
    const sub = r.status === "open" ? fill("ecOffersN", { n: nf(r.offersCount || 0) }) : r.parcel ? money(r.parcel.price) : fill("ecCapShort", { amount: money(r.cap) });
    return `<a class="ec-row" href="#ecom-request/${esc(r.id)}"><span class="ec-row-icon">${icon(r.market === "local" ? "pin" : "route")}</span><span class="ec-row-main"><b>${fromTo(r.from, r.to)}</b><small>#${esc(r.id)} · ${t("ecMarketLabel_" + r.market)} · ${dateText(r.date)} · ${esc(r.content)}</small></span><span class="ec-row-end">${stageBadge(r.stage)}<small>${sub}</small></span></a>`;
  }
  function requestsPage() {
    const d = mineData();
    if (d.loading || d.error) return head("ecMyRequests") + loadingView(d.error, "ec-retry");
    const list = d.list.filter((r) => TAB_STAGES[listTab].includes(r.stage));
    return (
      head("ecMyRequests", "", `<div class="detail-actions">${btn(icon("plus") + t("ecLocal"), "ecom-new/local", "")}${btn(icon("plus") + t("ecNational"), "ecom-new/national", "outline")}</div>`) +
      tabs(Object.keys(TAB_STAGES), listTab, "ec-tab") +
      panel(list.length ? `<div class="ec-rows">${list.map(requestRow).join("")}</div>` : `<div class="empty">${icon("box")}<p>${t("ecNoRequest")}</p>${btn(icon("plus") + t("ecPublishCta"), "ecom", "")}</div>`)
    );
  }

  /* ---------- Shared: timeline and request facts ---------- */
  function timeline(r) {
    const keys = ["published", "offersReceived", "selected", "pickedUp", "arriving", "delivered", "paid"];
    const tl = r.timeline || {};
    const next = keys.find((k) => !tl[k]);
    const stopped = ["cancelled", "expired", "removed", "refunded", "dispute"].includes(r.stage);
    return `<ol class="ec-timeline">${keys.map((k) => `<li class="${tl[k] ? "done" : k === next && !stopped ? "current" : ""}"><span class="ec-dot">${tl[k] ? icon("check") : ""}</span><div><b>${t("ecTl_" + k)}</b><small>${tl[k] ? esc(when(tl[k])) : fill("ecTl_" + k + "Sub", { h: nf(r.parcel?.releaseHours ?? r.releaseHours ?? ECOM_SCALE.releaseHours) })}</small></div></li>`).join("")}</ol>`;
  }
  function facts(r, full) {
    const dims = r.length ? `${esc(r.length)} × ${esc(r.width)} × ${esc(r.height)} cm` : "";
    return infoList([
      ["ecMarket", marketChip(r.market)],
      ["routeLabel", fromTo(r.from, r.to) + (r.distanceKm ? ` <small class="muted">· ${km(r.distanceKm)}</small>` : "")],
      [full && r.pickupAddress ? "ecPickupAddress" : "ecPickupArea", esc(full && r.pickupAddress ? `${r.pickupAddress}${r.pickupArea ? " · " + r.pickupArea : ""}` : r.pickupArea || "—")],
      [full && r.dropoffAddress ? "ecDropoffAddress" : "ecDropoffArea", esc(full && r.dropoffAddress ? `${r.dropoffAddress}${r.dropoffArea ? " · " + r.dropoffArea : ""}` : r.dropoffArea || "—")],
      ["ecAccessNotes", full && r.accessNotes ? esc(r.accessNotes) : ""],
      ["ecDate", `${dateText(r.date)}${Number(r.flexDays) ? ` <small class="muted">${fill("ecFlexShort", { n: nf(r.flexDays) })}</small>` : ""} · ${t("ecSlot_" + (r.slot || "any"))}`],
      ["ecCategory", `${catLabel(r.category)}${r.urgent ? ` · <b>${t("ecUrgentShort")}</b>` : ""}`],
      ["content", esc(r.content)],
      ["weight", `${nf(r.weight)} kg${Number(r.quantity) > 1 ? ` · × ${nf(r.quantity)}` : ""}`],
      ["ecDims", dims],
      ["ecValue", Number(r.value) ? money(r.value) : ""],
    ]) + gallery(r.photos, "ecParcelPhotos");
  }
  const capBanner = (r) => `<div class="ec-cap compact">${icon("gauge")}<span>${t("ecCapTitle")}</span><strong>${money(r.cap)}</strong></div>`;
  function travelerRow(tr, extra = "") {
    const rel = tr.reliability != null ? ` · <span class="ec-reliable" title="${esc(t("ecReliabilityHint"))}">${fill("ecReliability", { pct: pct(tr.reliability) })}</span>` : "";
    return `<div class="traveler-row">${avatar(tr.name)}<div><b>${esc(tr.name)}${tr.verified ? ` <span class="ec-verified" title="${esc(t("verified"))}">${icon("shield")}<span class="sr-only">${t("verified")}</span></span>` : ""}</b><div class="muted">${tr.reviews ? `${stars(tr.rating)} (${nf(tr.reviews)})` : ""}${tr.deliveries ? ` · ${fill("deliveriesN", { n: nf(tr.deliveries) })}` : ""}${rel}</div></div>${extra}</div>`;
  }

  /* ---------- Client: one request (offers, choice, follow-up) ---------- */
  let offerSort = "ecSortPrice";
  function offerCard(r, o) {
    const below = r.cap > 0 ? 1 - o.price / r.cap : 0;
    return `<article class="ec-offer"><div class="ec-offer-who">${travelerRow(o.traveler)}</div><ul class="ec-offer-facts"><li>${icon(o.vehicle === "moto" ? "moto" : "car")}${vehLabel(o.vehicle)}</li><li>${icon("clock")}${fill("ecDepart", { time: esc(o.departTime) })}</li>${o.eta ? `<li>${icon("pin")}${fill("ecEta", { time: esc(o.eta) })}</li>` : ""}${Number(o.detourKm) ? `<li>${icon("route")}${fill("ecDetour", { km: km(o.detourKm) })}</li>` : ""}${o.tripId ? `<li>${icon("check")}${t("ecOnHisTrip")}</li>` : ""}</ul>${o.message ? `<p class="ec-offer-msg">“${esc(o.message)}”</p>` : ""}<div class="ec-offer-price"><strong>${money(o.price)}</strong><small class="ec-below">${below >= 0.005 ? fill("ecBelowCap", { pct: pct(below) }) : t("ecAtCap")}</small>${r.status === "open" ? `<button class="btn" data-action="ec-choose" data-value="${esc(r.id)}|${esc(o.id)}">${t("ecChoose")}</button>` : ""}</div></article>`;
  }
  function sortOffers(list) {
    const by = { ecSortPrice: (a, b) => a.price - b.price, ecSortRating: (a, b) => (b.traveler.rating || 0) - (a.traveler.rating || 0), ecSortReliable: (a, b) => (b.traveler.reliability ?? -1) - (a.traveler.reliability ?? -1), ecSortTime: (a, b) => String(a.departTime).localeCompare(String(b.departTime)) }[offerSort];
    return [...list].sort(by);
  }
  function requestPage() {
    const d = requestData(route.param);
    if (!d.r) return head("ecRequestTitle") + loadingView(d.error || (!SERVER && { detail: "request_not_found" }), "ec-retry");
    const r = d.r;
    if (r.role !== "sender") return jobPage();
    const open = r.status === "open";
    const headExtra = stageBadge(r.stage);
    const top = `<div class="ec-request-head">${marketChip(r.market)}<span class="muted">#${esc(r.id)}</span></div>`;
    const stepper_ = ["cancelled", "expired"].includes(r.stage) ? "" : stepper(STEP_KEYS, stepIndex(r.stage)).replace('<ol class="stepper ', '<ol class="stepper ec-steps ');
    let main;
    if (open) {
      const offers = sortOffers((r.offers || []).filter((o) => o.status === "pending"));
      main = panel(`<div class="section-heading"><h2>${t("ecOffersTitle")}</h2>${offers.length > 1 ? `<div class="ec-sort" role="group">${["ecSortPrice", "ecSortRating", "ecSortReliable", "ecSortTime"].map((k) => `<button type="button" class="chip-toggle ${offerSort === k ? "active" : ""}" aria-pressed="${offerSort === k}" data-action="ec-sort" data-value="${k}">${t(k)}</button>`).join("")}</div>` : ""}</div>${capBanner(r)}${offers.length ? `<div class="ec-offers">${offers.map((o) => offerCard(r, o)).join("")}</div>` : `<div class="empty ec-waiting">${icon("clock")}<p>${t("ecWaitingOffers")}</p></div>`}<div class="detail-actions"><button class="btn outline danger" data-action="ec-cancel" data-value="${esc(r.id)}">${t("ecCancelRequest")}</button></div>`);
    } else if (r.chosen && r.parcel) {
      const o = r.chosen,
        p = r.parcel,
        done = ["delivered", "closed", "refunded"].includes(r.stage) || p.status === "delivered";
      const codes = !done && p.status !== "cancelled" ? panel(`<h2>${icon("key")}${t("ecCodesTitle")}</h2><div class="ec-codes">${r.pickupCode ? `<div class="ec-code"><small>${t("ecPickupCode")}</small><b dir="ltr">${esc(r.pickupCode)}</b><p>${t("ecPickupCodeSub")}</p></div>` : `<div class="ec-code done"><small>${t("ecPickupCode")}</small><b>${icon("check")}</b><p>${t("ecPickupDone")}</p></div>`}<div class="ec-code"><small>${t("ecDeliveryCode")}</small><b dir="ltr">${esc(p.deliveryCode)}</b><p>${t("ecDeliveryCodeSub")}</p></div></div>`) : "";
      const rate = done ? panel(r.rated ? `<p class="ec-rated">${icon("star")}${t("ecRated")}</p>` : `<h2>${t("ecRateTitle")}</h2><div class="ec-stars" role="group" aria-label="${t("ecRateTitle")}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-action="ec-rate" data-value="${esc(r.id)}|${n}" aria-label="${fill("ecRateN", { n })}">${icon("star")}</button>`).join("")}</div>`) : "";
      // Tracking QR: generated when the parcel was validated; scanned at the door it confirms the delivery
      const tr = r.tracking && p.status !== "cancelled" ? r.tracking : null;
      const qrPanel = !tr ? "" : done
        ? tr.scannedAt ? panel(`<p class="ec-rated">${icon("qr")}${fill("ecQrScanned", { date: esc(when(tr.scannedAt)) })}</p>`) : ""
        : panel(`<h2>${icon("qr")}${t("ecQrTitle")}</h2><div class="ec-qr-wrap">${qrBox(trackLink(tr), r.id)}<div><p>${t("ecQrSub")}</p><p class="muted ec-small">${t("ecQrShare")}</p><p class="notice ec-warn">${icon("alert")}${t("ecQrNotOnBox")}</p><div class="detail-actions"><a class="btn outline" href="#track/${esc(tr.token)}" target="_blank" rel="noopener">${icon("pin")}${t("ecQrOpen")}</a><button type="button" class="btn outline" data-action="ec-qr-copy" data-value="${esc(trackLink(tr))}">${t("ecQrCopy")}</button></div></div></div>`);
      const pay = p.escrow === "released" ? "ecPayReleased" : p.escrow === "refunded" ? "ecPayRefunded" : p.escrow === "frozen" ? "ecPayFrozen" : "ecPayHeld";
      // after delivery the client can still report a problem until releaseAt (spec §9)
      const holding = p.escrow === "held" && p.releaseAt;
      const payText = holding ? fill("ecPayHeldUntil", { date: esc(when(p.releaseAt)) }) : t(pay);
      const complain = holding ? `<p class="notice ec-warn">${icon("alert")}${fill("ecComplainBefore", { date: esc(when(p.releaseAt)) })}</p>` : "";
      main =
        codes +
        qrPanel +
        panel(`<h2>${t("ecYourTraveler")}</h2>${travelerRow(o.traveler, `<button class="btn outline" data-action="contact-traveler" data-value="${esc(o.traveler.name)}">${icon("chat")}${t("contact")}</button>`)}<ul class="ec-offer-facts"><li>${icon(o.vehicle === "moto" ? "moto" : "car")}${vehLabel(o.vehicle)}</li><li>${icon("clock")}${fill("ecDepart", { time: esc(o.departTime) })}</li>${o.eta ? `<li>${icon("pin")}${fill("ecEta", { time: esc(o.eta) })}</li>` : ""}${p.travelerPhone ? `<li>${icon("phone")}${tel(p.travelerPhone)}</li>` : ""}</ul>`) +
        panel(`<h2>${t("ecFollow")}</h2>${timeline(r)}${gallery(r.proofPhotos, "ecProofTitle")}`) +
        panel(`<h2>${t("ecPaymentTitle")}</h2><div class="payment-row"><span>${t("ecPaySummary")}</span><b>${money(p.price)}</b></div><div class="payment-row"><span>${fill("ecCommissionLine", { rate: pct(rateOf(r.market, r)) })}</span><span>${money(round2(p.price - netOfPrice(p.price, rateOf(r.market, r))))}</span></div><div class="payment-row"><span>${t("statusLabel")}</span><b>${payText}</b></div>${complain}<div class="detail-actions">${SERVER ? btn(t("ecReport"), "parcel/" + p.id, "outline") : btn(t("ecReport"), "report", "outline")}</div>`) +
        rate;
    } else main = panel(`<p class="muted">${t("ecClosedRequest")}</p>`);
    return (
      head("ecRequestTitle", "", headExtra).replace(`<h1>${t("ecRequestTitle")}</h1>`, `<h1>${fromTo(r.from, r.to)}</h1>`) +
      top + stepper_ +
      `<div class="space-columns"><div>${main}</div><div>${panel(`<h2>${t("ecRequestDetails")}</h2>${facts(r, true)}${infoList([["recipient", esc(r.recipient || "")], ["recipientPhone", r.recipientPhone ? `<span dir="ltr">${esc(r.recipientPhone)}</span>` : ""]])}`)}${open ? "" : panel(`${capBanner(r)}`)}</div></div>` +
      (SERVER ? "" : localNote())
    );
  }
  function chooseModal(r, o) {
    const rate = rateOf(r.market, r),
      commission = round2(o.price - netOfPrice(o.price, rate));
    modal(`<h2>${t("ecOfferDetail")}</h2>${travelerRow(o.traveler)}<ul class="ec-offer-facts"><li>${icon("route")}${fromTo(r.from, r.to)}</li><li>${icon("calendar")}${dateText(r.date)}</li><li>${icon("clock")}${fill("ecDepart", { time: esc(o.departTime) })}</li>${o.eta ? `<li>${icon("pin")}${fill("ecEta", { time: esc(o.eta) })}</li>` : ""}<li>${icon(o.vehicle === "moto" ? "moto" : "car")}${vehLabel(o.vehicle)}</li></ul><div class="ec-sum"><div class="payment-row"><span>${t("ecPaySummary")}</span><b>${money(o.price)}</b></div><div class="payment-row"><span>${fill("ecCommissionLine", { rate: pct(rate) })}</span><span>− ${money(commission)}</span></div><div class="payment-row"><span>${t("ecTravelerNet")}</span><b class="ec-green">${money(netOfPrice(o.price, rate))}</b></div></div><p class="muted ec-small">${icon("shield")}${t("ecHeldNote")}</p><form id="ec-choose-form" data-request="${esc(r.id)}" data-offer="${esc(o.id)}"><fieldset class="topup-methods"><legend>${t("ecPayWith")}</legend><label class="payment-option"><input type="radio" name="payment" value="wallet" ${state.balance >= o.price ? "checked" : ""}>${icon("wallet")}<span>${fill("ecPayWallet", { amount: money(state.balance) })}</span></label><label class="payment-option"><input type="radio" name="payment" value="card" ${state.balance >= o.price ? "" : "checked"}>${icon("card")}<span>${t("ecPayCard")}</span></label></fieldset><button class="btn wide">${icon("check")}${t("ecAcceptOffer")} · ${money(o.price)}</button></form>`);
  }

  /* ---------- Traveller: compatible requests ---------- */
  let feedScope = "compatible",
    feedMarket = "";
  function feedCard(r) {
    const m = r.match;
    const chip = m ? `<span class="ec-match">${icon("check")}${m.kind === "local" ? fill("ecMatchLocal", { city: esc(r.from) }) : fill(m.kind === "along" ? "ecMatchAlong" : "ecMatchDirect", { route: `${esc(m.from)} → ${esc(m.to)}` })}</span>` : "";
    return `<article class="ec-feed-card"><header>${marketChip(r.market)}${r.myOffer ? offerBadge(r.myOffer.status) : ""}</header><h3>${fromTo(r.from, r.to)}</h3><p class="muted">${dateText(r.date)}${Number(r.flexDays) ? " " + fill("ecFlexShort", { n: nf(r.flexDays) }) : ""} · ${t("ecSlot_" + r.slot)}</p><ul class="ec-offer-facts"><li>${icon("box")}${catLabel(r.category)} · ${nf(r.weight)} kg</li><li>${icon("pin")}${esc(r.pickupArea || r.from)} → ${esc(r.dropoffArea || r.to)}</li></ul>${chip}<footer><span class="ec-cap-chip">${icon("gauge")}${fill("ecCapShort", { amount: money(r.cap) })}</span><small class="muted">${fill("ecOffersN", { n: nf(r.offersCount || 0) })}</small>${btn(r.myOffer ? fill("ecMyOfferN", { amount: money(r.myOffer.price) }) : t("ecMakeOffer") + icon("arrow", "flip"), "ecom-job/" + r.id, r.myOffer ? "outline" : "")}</footer></article>`;
  }
  function feedPage() {
    const mineTab = feedScope === "mine";
    const d = mineTab ? offersData() : feedData(feedScope, feedMarket);
    const opt = (v, label, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(label)}</option>`;
    const fsel = (name, label, values) => `<label class="form-label">${label}<select data-ec-f="${name}">${opt("", t("ecAny"), feedF[name])}${values.map(([v, l]) => opt(v, l, feedF[name])).join("")}</select></label>`;
    const extra = mineTab ? "" : `<div class="ec-feed-filters">${fsel("category", t("ecFilterCategory"), CATS.map((c) => [c, catLabel(c)]))}${fsel("maxWeight", t("ecFilterWeight"), [2, 5, 10, 20, 50].map((n) => [n, `≤ ${nf(n)} kg`]))}${fsel("maxSide", t("ecFilterSize"), [30, 60, 100, 150].map((n) => [n, `≤ ${nf(n)} cm`]))}<label class="form-label">${t("ecFilterDay")}<input type="date" data-ec-f="day" value="${esc(feedF.day)}" min="${today()}"></label>${Object.values(feedF).some(Boolean) ? `<button type="button" class="btn outline" data-action="ec-filter-reset">${t("ecFilterReset")}</button>` : ""}</div>`;
    const filters = `<div class="ec-filters">${tabs(["ecFeedCompatible", "ecFeedAll", "ecMyOffers"], { compatible: "ecFeedCompatible", all: "ecFeedAll", mine: "ecMyOffers" }[feedScope], "ec-scope")}${mineTab ? "" : `<label class="form-label ec-market-filter">${t("ecMarket")}<select data-ec-filter>${[["", "ecAllMarkets"], ["local", "ecLocal"], ["national", "ecNational"]].map(([v, k]) => `<option value="${v}" ${feedMarket === v ? "selected" : ""}>${t(k)}</option>`).join("")}</select></label>`}</div>${extra}`;
    const body = d.loading || d.error ? loadingView(d.error, "ec-retry") : d.list.length ? `<div class="ec-feed">${d.list.map(feedCard).join("")}</div>` : panel(`<div class="empty">${icon("route")}<p>${t(mineTab ? "ecNoRequest" : "ecNoCompatible")}</p><div class="detail-actions">${btn(icon("plus") + t("publish"), "publish", "")}${feedScope === "compatible" ? `<button class="btn outline" data-action="ec-scope" data-value="ecFeedAll">${t("ecFeedAll")}</button>` : ""}</div></div>`);
    return head("ecFeedTitle", t("ecFeedSub")) + filters + body + (SERVER ? "" : localNote());
  }

  /* ---------- Traveller: one request (offer, then the job) ---------- */
  function offerForm(r) {
    const o = r.myOffer?.status === "pending" ? r.myOffer : null;
    const trips = fittingTrips(r);
    const preset = o?.tripId ?? r.match?.tripId ?? trips[0]?.id ?? "";
    const tripOpts = [["", t("ecNoTrip")], ...trips.map((x) => [x.id, `${x.from} → ${x.to} · ${dateText(x.date)} ${x.time || ""}`])];
    if (r.match && !trips.some((x) => x.id === r.match.tripId)) tripOpts.push([r.match.tripId, `${r.match.from} → ${r.match.to} · ${dateText(r.match.date)} ${r.match.time || ""}`]);
    const price = o?.price ?? Math.max(5, Math.floor((r.cap * 0.85) / 5) * 5);
    return `<form id="ec-offer-form" data-id="${esc(r.id)}" data-cap="${esc(r.cap)}" data-rate="${esc(rateOf(r.market, r))}" novalidate><div class="form-grid">
      <label class="form-label">${t("ecPrice")}<input name="price" type="number" value="${esc(price)}" required min="5" max="${esc(r.cap)}" step="1" inputmode="numeric" aria-describedby="ec-price-help"><small id="ec-price-help" class="muted">${fill("ecPriceMax", { amount: money(r.cap) })}</small></label>
      ${sel(t("vehicle"), "vehicle", VEH, o?.vehicle || (r.market === "local" ? "moto" : "car"), vehLabel)}
      ${field(t("ecDepartTime"), "departTime", o?.departTime || r.match?.time || "09:00", "time", "required")}
      ${field(t("ecEtaTime"), "eta", o?.eta || "", "time")}
      ${field(fill("ecDetourKm", { max: nf(ECOM_SCALE.maxDetourKm) }), "detourKm", o?.detourKm ?? 0, "number", `min="0" max="${ECOM_SCALE.maxDetourKm}" step="1" inputmode="numeric"`)}
      ${sel(t("ecLinkTrip"), "tripId", tripOpts.map((x) => x[0]), preset, (v) => tripOpts.find((x) => x[0] === v)?.[1] || "")}
      <label class="form-label ec-span">${t("ecMessage")}<textarea name="message" maxlength="500" rows="2">${esc(o?.message || "")}</textarea></label>
    </div><div id="ec-offer-live" aria-live="polite">${offerLive(price, r.cap, rateOf(r.market, r))}</div><div class="detail-actions"><button class="btn">${icon("check")}${t(o ? "ecUpdateOffer" : "ecSendOffer")}</button>${o ? `<button type="button" class="btn outline" data-action="ec-withdraw" data-value="${esc(r.id)}">${t("ecWithdraw")}</button>` : ""}</div></form>`;
  }
  function offerLive(price, cap, rate = ECOM_SCALE.commissionRate) {
    const p = Number(price);
    if (p > Number(cap)) return `<p class="ec-error" role="alert">${icon("alert")}${t("ecAboveCap")}</p>`;
    if (!(p >= 5)) return `<p class="ec-error" role="alert">${icon("alert")}${t("err_offer_too_low")}</p>`;
    return `<p class="ec-earn">${icon("wallet")}${fill("ecYouEarn", { net: `<b>${money(netOfPrice(p, Number(rate)))}</b>`, rate: pct(Number(rate)) })}</p>`;
  }
  function missionPanel(r) {
    const s = r.parcelStatus,
      demoHint = (c) => (!SERVER && c ? `<small class="ec-demo-code">${fill("ecDemoCode", { code: esc(c) })}</small>` : "");
    let step = "";
    const proofs = r.proofPhotos || [],
      hasDelivery = proofs.some((ph) => ["delivery", "signature"].includes(ph.kind));
    if (s === "accepted")
      step = `${proofs.some((ph) => ph.kind === "pickup") ? "" : photoForm(r, "pickup", "ecAddPickupPhoto")}<form id="ec-pickup-form" data-id="${esc(r.id)}" class="ec-code-form">${field(t("ecEnterPickup"), "code", "", "text", 'required inputmode="numeric" pattern="\\d{4}" maxlength="4" autocomplete="one-time-code" dir="ltr"')}${demoHint(r._pickupCode)}<button class="btn">${icon("key")}${t("ecConfirmPickup")}</button></form>`;
    else if (s === "picked_up")
      step = `${r.arrived ? "" : `<button class="btn blue" data-action="ec-arrived" data-value="${esc(r.id)}">${icon("pin")}${t("ecArrived")}</button>`}${r.photoRequired && !hasDelivery ? `<p class="notice ec-warn">${icon("alert")}${t("ecPhotoRequired")}</p>` : ""}${hasDelivery ? "" : photoForm(r, "delivery", "ecAddDeliveryPhoto") + `<p class="ec-or"><span>${t("ecProofOr")}</span></p>` + signPad(r)}<div class="ec-scan-block"><button type="button" class="btn" data-action="ec-scan" data-value="${esc(r.id)}">${icon("qr")}${t("ecScanQr")}</button>${SERVER ? "" : `<button type="button" class="btn outline" data-action="ec-scan-demo" data-value="${esc(r.id)}">${t("ecDemoScan")}</button>`}<p class="muted ec-small">${t("ecScanOrCode")}</p></div><form id="ec-deliver-form" data-id="${esc(r.id)}" class="ec-code-form">${field(t("ecEnterDelivery"), "code", "", "text", 'required inputmode="numeric" pattern="\\d{4}" maxlength="4" autocomplete="one-time-code" dir="ltr"')}${demoHint(r._deliveryCode)}<button class="btn">${icon("check")}${t("ecConfirmDelivery")}</button></form>`;
    else if (s === "delivered") {
      // paid once the client's complaint period is over (spec §9); the traveller rates the client too (§12)
      const paidLine = r.escrow === "frozen" ? t("ecEarnFrozen") : r.escrow === "held" && r.releaseAt ? fill("ecEarnOn", { date: esc(when(r.releaseAt)) }) : r.escrow === "refunded" ? t("ecPayRefunded") : t("ecEarnPaid");
      const rateSender = r.rated ? `<p class="ec-rated">${icon("star")}${t("ecRated")}</p>` : `<h3>${t("ecRateSender")}</h3><div class="ec-stars" role="group" aria-label="${t("ecRateSender")}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-action="ec-rate" data-value="${esc(r.id)}|${n}" aria-label="${fill("ecRateN", { n })}">${icon("star")}</button>`).join("")}</div>`;
      step = `<div class="ec-success">${icon("check")}<h3>${t("ecDeliveredJob")}</h3><div class="payment-row"><span>${t("ecPaySummary")}</span><b>${money(r.myOffer.price)}</b></div><div class="payment-row"><span>${fill("ecCommissionLine", { rate: pct(rateOf(r.market, r)) })}</span><span>− ${money(round2(r.myOffer.price - r.net))}</span></div><div class="payment-row"><span>${t("ecTravelerNet")}</span><b class="ec-green">${money(r.net)}</b></div><p class="ec-small">${icon("wallet")}${paidLine}</p>${btn(t("earnings"), "earnings", "outline")}</div>${rateSender}`;
    }
    return panel(`<h2>${icon("bag")}${t("ecMission")}</h2>${gallery(proofs, "ecProofTitle")}${infoList([["ecSenderLabel", `${esc(r.sender.name)}${r.senderPhone ? " · " + tel(r.senderPhone) : ""}`], ["recipient", `${esc(r.recipient || "")}${r.recipientPhone ? " · " + tel(r.recipientPhone) : ""}`]])}<div class="detail-actions"><button class="btn outline" data-action="contact-traveler" data-value="${esc(r.sender.name)}">${icon("chat")}${t("contactSender")}</button></div>${step}`) + panel(`<h2>${t("ecFollow")}</h2>${timeline(r)}`);
  }
  function jobPage() {
    const d = requestData(route.param);
    if (!d.r) return head("ecJobTitle") + loadingView(d.error || (!SERVER && { detail: "request_not_found" }), "ec-retry");
    const r = d.r;
    if (r.role === "sender") return requestPage();
    const mo = r.myOffer;
    let main;
    if (r.selected) main = missionPanel(r);
    else if (mo && ["rejected"].includes(mo.status)) main = panel(`<div class="empty">${icon("box")}<p>${t("ecNotChosen")}</p>${btn(t("ecFeedTitle"), "ecom-feed", "")}</div>`);
    else if (r.status !== "open") main = panel(`<div class="empty">${icon("alert")}<p>${t("ecClosedRequest")}</p>${btn(t("ecFeedTitle"), "ecom-feed", "")}</div>`);
    else main = panel(`<div class="section-heading"><h2>${t("ecYourOffer")}</h2>${mo ? offerBadge(mo.status) : ""}</div>${capBanner(r)}${r.offersCount - (mo?.status === "pending" ? 1 : 0) > 0 ? `<p class="muted">${fill("ecOtherOffers", { n: nf(r.offersCount - (mo?.status === "pending" ? 1 : 0)) })}</p>` : ""}${offerForm(r)}`);
    return (
      head("ecJobTitle", "", r.stage ? stageBadge(r.stage) : r.myOffer ? offerBadge(r.myOffer.status) : "").replace(`<h1>${t("ecJobTitle")}</h1>`, `<h1>${fromTo(r.from, r.to)}</h1>`) +
      `<div class="ec-request-head">${marketChip(r.market)}<span class="muted">#${esc(r.id)} · ${esc(r.sender.name)}</span></div>` +
      `<div class="space-columns"><div>${main}</div><div>${panel(`<h2>${t("ecRequestDetails")}</h2>${facts(r, r.selected)}${r.selected ? "" : `<p class="muted ec-small">${icon("shield")}${t("ecAddressPrivacy")}</p>`}${r.selected || r.status !== "open" ? "" : r.reported ? `<p class="muted ec-small">${icon("alert")}${t("ecReportedAlready")}</p>` : `<div class="detail-actions"><button type="button" class="btn outline" data-action="ec-report" data-value="${esc(r.id)}">${icon("alert")}${t("ecReportRequest")}</button></div>`}`)}</div></div>` +
      (SERVER ? "" : localNote())
    );
  }

  /* ---------- Public tracking page (#track/<token>): the recipient follows the parcel and shows the QR ---------- */
  function trackPage() {
    const token = route.param;
    const d = trackData(token);
    if (!d.r) return head("ecTrackTitle") + loadingView(d.error || (d.loading ? null : { detail: "tracking_not_found" }), "ec-retry");
    const r = d.r;
    const tl = r.timeline || {};
    const handoff = r.awaitingHandoff
      ? panel(`<h2>${icon("qr")}${t("ecTrackShow")}</h2><div class="ec-qr-wrap ec-qr-big">${qrBox(trackLink({ token }), r.id)}<p class="muted">${t("ecTrackShowSub")}</p></div>`)
      : tl.delivered ? panel(`<p class="ec-rated">${icon("check")}${fill("ecTrackDone", { date: esc(when(tl.delivered)) })}</p>`) : "";
    const who = r.traveler ? `<p>${icon("user")} ${fill("ecTrackTraveler", { name: esc(r.traveler.name) })}${r.traveler.eta ? ` · ${fill("ecEta", { time: esc(r.traveler.eta) })}` : ""}</p>` : "";
    return (
      `<section class="track-hero"><span class="eyebrow">GOTRAJET E-COM · #${esc(r.id)}</span><h1>${t("ecStage_" + r.stage)}</h1><p>${fromTo(r.from, r.to)} · ${dateText(r.date)}</p></section>` +
      `<div class="detail-grid">${handoff}${panel(`<h2>${t("ecFollow")}</h2>${who}${timeline(r)}<p class="muted ec-small">${icon("shield")}${t("ecTrackPrivacy")}</p>`)}</div>`
    );
  }

  /* ---------- Traveller: scan the recipient's QR to confirm the delivery ----------
     Camera + BarcodeDetector where the browser has it (Chrome, Android), else jsQR on video frames (Safari, Firefox).
     A photo of the QR works too. The 4-digit code stays as the fallback. */
  let scan = null;
  function stopScan() {
    if (!scan) return;
    scan.stopped = true;
    scan.stream?.getTracks().forEach((tr) => tr.stop());
    scan = null;
  }
  const scanStatus = (key) => {
    const el = $("#ec-scan-status");
    if (el) el.textContent = t(key);
  };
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
      const k = Math.min(1, 800 / Math.max(w, h)); // smaller frames are read faster
      c.width = Math.round(w * k);
      c.height = Math.round(h * k);
      ctx.drawImage(source, 0, 0, c.width, c.height);
      return window.jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data || null;
    };
  }
  async function openScanner(id) {
    stopScan();
    modal(`<h2>${icon("qr")}${t("ecScanTitle")}</h2><p class="muted">${t("ecScanHint")}</p><div class="ec-scan-view"><video playsinline muted aria-label="${esc(t("ecScanTitle"))}"></video><span class="ec-scan-frame" aria-hidden="true"></span></div><p id="ec-scan-status" class="muted" role="status" aria-live="polite">${t("ecScanStarting")}</p><div class="detail-actions"><label class="btn outline">${icon("camera")}${t("ecScanPhoto")}<input type="file" accept="image/*" capture="environment" data-ec-scan-photo="${esc(id)}" class="sr-only"></label><button type="button" class="btn outline" data-action="close">${t("cancel")}</button></div><p class="muted ec-small">${t("ecScanOrCode")}</p>`);
    const me = (scan = { id, stopped: false });
    try {
      const read = await qrReader();
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
      me.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      const video = $(".ec-scan-view video");
      if (me.stopped || !video) return stopScan();
      video.srcObject = me.stream;
      await video.play();
      scanStatus("ecScanLooking");
      const tick = async () => {
        // stop as soon as the dialog is closed or replaced
        if (me.stopped || $("#modal").hidden || !document.contains(video)) return me === scan && stopScan();
        const text = await read(video).catch(() => null);
        if (text) return scanned(id, text);
        setTimeout(tick, 250);
      };
      tick();
    } catch {
      if (me === scan) {
        scanStatus("ecScanNoCamera");
        me.stream?.getTracks().forEach((tr) => tr.stop());
      }
    }
  }
  /* A QR was read: one attempt only (wrong QR codes count against the 5 tries), then the traveller decides. */
  async function scanned(id, text) {
    stopScan();
    scanStatus("ecScanChecking");
    const r = findRequest(id);
    if (r && (await run(() => ops.deliverQr(r, text), "ecDeliveredQr"))) {
      closeModal();
      render();
      return true;
    }
    const st = $("#ec-scan-status");
    if (st) st.insertAdjacentHTML("afterend", `<div class="detail-actions"><button type="button" class="btn" data-action="ec-scan" data-value="${esc(id)}">${icon("qr")}${t("ecScanRetry")}</button></div>`);
    return false;
  }
  async function scanPhoto(id, file) {
    stopScan();
    try {
      const read = await qrReader();
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = URL.createObjectURL(file);
      });
      const text = await read(img);
      URL.revokeObjectURL(img.src);
      if (text) return scanned(id, text);
    } catch {}
    scanStatus("ecScanNotFound");
  }

  /* ---------- Hub: the two spaces (driver, commercial) ---------- */
  function spaceCards() {
    const card = (kind, href, i, titleKey, subKey) =>
      `<a class="ec-space-card ${kind}" href="#${href}"><span class="ec-space-icon">${icon(i)}</span><span class="ec-space-text"><b>${t(titleKey)}</b><small>${t(subKey)}</small></span><span class="btn ${kind === "pro" ? "" : "blue"} ec-space-go">${t("ecAccess")}${icon("arrow", "flip")}</span></a>`;
    return `<section class="ec-spaces" aria-labelledby="ec-spaces-title"><h2 id="ec-spaces-title">${t("ecSpacesTitle")}</h2><div class="ec-space-grid">${card("driver", "space-courier", "moto", "ecDriverSpaceTitle", "ecDriverSpaceSub")}${card("pro", "ecom-pro", "store", "ecProSpaceTitle", "ecProSpaceSub")}</div></section>`;
  }
  const whyList = () =>
    panel(`<h2>${t("ecWhyTitle")}</h2><ul class="ec-trust">${[["route", "ecWhy1"], ["shield", "ecTrust1"], ["qr", "ecWhy2"], ["wallet", "ecTrust2"], ["key", "ecTrust3"], ["star", "ecTrust4"]].map(([i, k]) => `<li>${icon(i)}<span>${t(k)}</span></li>`).join("")}</ul>`);

  /* ---------- Espace Commercial: my requests and the carriers available on a route ---------- */
  let proTab = "ecProTabRequests",
    carrierSort = "ecSortPrice";
  const carrierRoute = { from: "Casablanca", to: "Marrakech" };
  const CARRIER_DAYS = 14;
  // Demo: the trips listed on the site stand for the carriers (verified travellers) on the route.
  function demoCarriers(from, to) {
    const end = futureDate(CARRIER_DAYS),
      km = from === to ? 0 : roadKm(from, to),
      seen = new Set();
    return allTrips()
      .filter((p) => p.name !== state.profile.name && p.date >= today() && p.date <= end && freeSeats(p) > 0)
      .map((p) => ({ p, kind: from === to ? ([p.from, p.to].includes(from) ? "local" : "") : tripServes(p.from, p.to, from, to) }))
      .filter((x) => x.kind)
      .sort((a, b) => `${a.p.date} ${a.p.time}`.localeCompare(`${b.p.date} ${b.p.time}`))
      .filter((x) => !seen.has(x.p.name) && seen.add(x.p.name))
      .map(({ p, kind }) => ({ id: p.id, name: p.name, rating: p.rating, reviews: p.reviews, verified: true, deliveries: p.reviews ? Math.round(p.reviews * 0.8) : 0, reliability: null, tripId: p.id, kind, from: p.from, to: p.to, date: p.date, time: p.time, vehicle: p.vehicle || "car", vehicleModel: p.vehicleModel || "", maxWeight: p.weight, freeSlots: freeSeats(p), price: p.price, etaMinutes: km ? Math.max(30, Math.round(((km / 80) * 60) / 5) * 5) : 60 }));
  }
  const loadCarriers = (from, to, force) => {
    const key = from + "|" + to;
    return load("carriers:" + key, `/api/ecom/carriers?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&days=${CARRIER_DAYS}`, (r) => (SV.carriers[key] = r.carriers), 15000, force);
  };
  function carriersData(from, to) {
    if (!SERVER) return { list: demoCarriers(from, to) };
    later(loadCarriers(from, to));
    const key = from + "|" + to,
      e = SV.err["carriers:" + key];
    return { list: SV.carriers[key] || [], loading: SV.carriers[key] === undefined && !e, error: SV.carriers[key] === undefined && e };
  }
  const arrival = (c) => new Date(new Date(`${c.date}T${c.time || "09:00"}:00`).getTime() + c.etaMinutes * 60000);
  function sortCarriers(list) {
    const by = { ecSortPrice: (a, b) => a.price - b.price, ecSortDelay: (a, b) => arrival(a) - arrival(b), ecSortReviews: (a, b) => (b.rating || 0) - (a.rating || 0) || (b.reviews || 0) - (a.reviews || 0) }[carrierSort];
    return [...list].sort(by);
  }
  const duration = (min) => {
    const h = Math.floor(min / 60),
      m = min % 60;
    return h ? `${nf(h)} h${m ? " " + String(m).padStart(2, "0") : ""}` : `${nf(m)} min`;
  };
  function carrierCard(c) {
    const big = ["van", "bus"].includes(c.vehicle);
    const tags = [[big ? "car" : c.vehicle === "moto" ? "moto" : "car", vehLabel(c.vehicle) + (c.vehicleModel ? " · " + esc(c.vehicleModel) : "")], ["box", fill("ecCarrierWeight", { kg: nf(c.maxWeight) })], ["qr", t("ecCarrierTagQr")], ["wallet", t("ecCarrierTagEscrow")]];
    const via = c.kind === "along" ? `<span class="ec-match">${icon("route")}${fill("ecMatchAlong", { route: `${esc(c.from)} → ${esc(c.to)}` })}</span>` : "";
    return `<article class="ec-carrier">${travelerRow(c)}<ul class="ec-offer-facts"><li>${icon("calendar")}${fill("ecCarrierDepart", { date: dateText(c.date), time: esc(c.time) })}</li><li>${icon("clock")}${fill("ecCarrierDelay", { d: duration(c.etaMinutes) })}</li></ul>${via}<ul class="ec-tags">${tags.map(([i, l]) => `<li>${icon(i)}${l}</li>`).join("")}</ul><div class="ec-carrier-price"><small>${t("ecCarrierFrom")}</small><strong>${money(c.price)}</strong><div class="detail-actions"><button class="btn" data-action="ec-carrier-pick" data-value="${esc(c.name)}">${t("ecChoose")}</button><button class="btn outline" data-action="ec-contact" data-value="${esc(c.name)}" data-user="${esc(c.id)}">${icon("chat")}${t("contact")}</button></div></div></article>`;
  }
  function carriersView() {
    const { from, to } = carrierRoute;
    const d = carriersData(from, to);
    const citySel = (name, label, value, same) => `<label class="form-label">${label}<select data-ec-route="${name}">${same ? `<option value="" ${value === from ? "selected" : ""}>${t("ecSameCity")}</option>` : ""}${CITIES.filter((c) => !same || c !== from).map((c) => `<option value="${esc(c)}" ${!(same && value === from) && c === value ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>`;
    const sortBar = `<div class="ec-sort" role="group" aria-label="${t("ecSortBy")}">${["ecSortPrice", "ecSortDelay", "ecSortReviews"].map((k) => `<button type="button" class="chip-toggle ${carrierSort === k ? "active" : ""}" aria-pressed="${carrierSort === k}" data-action="ec-carrier-sort" data-value="${k}">${t(k)}</button>`).join("")}</div>`;
    const list = d.loading || d.error ? loadingView(d.error, "ec-retry") : d.list.length
      ? `<p class="ec-found" role="status">${icon("check")}${fill("ecCarriersN", { n: nf(d.list.length) })}</p>${sortBar}<div class="ec-carriers">${sortCarriers(d.list).map(carrierCard).join("")}</div><p class="muted ec-small">${t("ecCarrierPriceNote")}</p>`
      : `<div class="empty">${icon("route")}<p>${t("ecCarriersNone")}</p>${btn(icon("plus") + t("ecPublishCta"), proNewHref(), "")}</div>`;
    return panel(`<div class="section-heading"><h2>${t("ecCarriersTitle")}</h2><span class="muted">${fromTo(from, to)}</span></div><div class="ec-route-pick">${citySel("from", t("ecFromCity"), from)}${citySel("to", t("ecToCity"), to, true)}</div>${list}`);
  }
  const proNewHref = () => `ecom-new/${carrierRoute.from === carrierRoute.to ? "local" : "national"}/pro`;
  function proPage() {
    const mine = mineData();
    const requests = mine.loading || mine.error
      ? loadingView(mine.error, "ec-retry")
      : panel(`<div class="section-heading"><h2>${t("ecProTabRequests")}</h2>${mine.list.length ? `<a class="text-link" href="#ecom-requests">${t("seeAll")}${icon("arrow", "flip")}</a>` : ""}</div>${mine.list.length ? `<div class="ec-rows">${mine.list.slice(0, 6).map(requestRow).join("")}</div>` : `<div class="empty">${icon("box")}<p>${t("ecNoRequest")}</p>${btn(icon("plus") + t("ecPublishCta"), "ecom-new/national/pro", "")}</div>`}`);
    return (
      `<section class="space-hero shop ec-pro-hero"><div><span class="eyebrow">GOTRAJET · ${t("ecProEyebrow")}</span><h1>${t("ecProTitle")}</h1><p>${t("ecProSub")}</p></div><div class="space-hero-actions pair">${btn(icon("plus") + t("ecPublishCta"), "ecom-new/national/pro", "")}<a class="btn ghost" href="#ecom-new/local/pro">${icon("pin")}${t("ecProLocal")}</a></div></section>` +
      tabs(["ecProTabRequests", "ecProTabCarriers"], proTab, "ec-pro-tab") +
      (proTab === "ecProTabCarriers" ? carriersView() : requests) +
      `<p class="muted ec-small ec-pro-hint">${icon("box")}${t("ecProHint")}</p>` +
      (SERVER ? "" : localNote())
    );
  }

  /* ---------- Driver space: E-COM missions near me / national / all ---------- */
  let missionTab = "ecMissionsNear";
  function missionCard(r) {
    const local = r.market === "local";
    return `<a class="ec-mission" href="#ecom-job/${esc(r.id)}"><span class="ec-mission-icon ${local ? "local" : "national"}">${icon(local ? "bag" : "route")}</span><span class="ec-mission-main"><b>${fromTo(r.from, r.to)}</b><small>${icon("box")}${nf(r.quantity || 1)} × ${catLabel(r.category)} · ${nf(r.weight)} kg${r.distanceKm ? " · " + km(r.distanceKm) : ""}</small><small>${icon("clock")}${dateText(r.date)} · ${t("ecSlot_" + r.slot)}</small></span><span class="ec-mission-end"><strong>${fill("ecMissionReward", { amount: money(r.cap) })}</strong><span class="btn small-btn">${r.myOffer ? fill("ecMyOfferN", { amount: money(r.myOffer.price) }) : t("ecMakeOffer")}${icon("arrow", "flip")}</span></span></a>`;
  }
  function missionsPanel(city) {
    const d = feedData("all", "");
    const keep = { ecMissionsNear: (r) => r.market === "local" && r.from === city, ecMissionsNational: (r) => r.market === "national" && (!city || r.from === city), ecMissionsAll: () => true }[missionTab];
    const list = d.list.filter(keep);
    const body = d.loading || d.error ? loadingView(d.error, "ec-retry") : list.length ? `<div class="ec-missions">${list.slice(0, 8).map(missionCard).join("")}</div>` : `<p class="muted">${t("ecMissionsNone")}</p>`;
    return panel(`<div class="section-heading"><h2>${t("ecMissionsTitle")}</h2><a class="text-link" href="#ecom-feed" data-ec-market="">${t("seeAll")}${icon("arrow", "flip")}</a></div><div class="ec-sort" role="group" aria-label="${t("ecMissionsTitle")}">${["ecMissionsNear", "ecMissionsNational", "ecMissionsAll"].map((k) => `<button type="button" class="chip-toggle ${missionTab === k ? "active" : ""}" aria-pressed="${missionTab === k}" data-action="ec-mission-tab" data-value="${k}">${t(k)}</button>`).join("")}</div>${city ? `<p class="muted ec-small">${icon("pin")}${fill("ecMissionsCity", { city: esc(city) })}</p>` : ""}${body}`, "ec-missions-panel");
  }
  const walletStrip = () =>
    `<section class="ec-wallet-strip" aria-label="${t("wallet")}"><span class="ec-wallet-icon">${icon("wallet")}</span><span><small>${t("wallet")}</small><strong>${money(state.balance)}</strong></span><a class="btn light" href="#wallet">${t("ecWithdraw")}</a></section>`;
  if (pages["space-courier"]) {
    const courierBase = pages["space-courier"];
    pages["space-courier"] = () => {
      const html = courierBase();
      const c = window.GJShop?.courierData?.()?.courier;
      if (!c) return html; // setup form or loading: nothing to add yet
      const kpis = html.indexOf('<div class="kpi-grid">');
      const cols = html.indexOf('<div class="space-columns">');
      if (kpis < 0 || cols < 0) return html;
      return html.slice(0, kpis) + walletStrip() + html.slice(kpis, cols) + missionsPanel(c.city) + html.slice(cols);
    };
  }

  /* ---------- Entry points on existing screens ---------- */
  function entryCard(kind) {
    if (kind === "traveler") {
      const n = feedData("compatible", "").list.length;
      return `<a class="ec-entry" href="#ecom-feed"><span class="ec-entry-icon">${icon("bag")}</span><span><b>${t("ecomTitle")} <em class="ec-new">${t("ecNew")}</em></b><small>${t("ecTravelerEntry")}${n ? " · " + fill("ecOpenN", { n: nf(n) }) : ""}</small></span>${icon("arrow", "flip")}</a>`;
    }
    const one = (m) => `<a class="ec-entry ec-entry-${m}" href="#ecom-new/${m}"><span class="ec-entry-icon">${icon(m === "local" ? "bag" : "car")}</span><span><b>${t(m === "local" ? "ecLocal" : "ecNational")}${m === "local" ? ` <em class="ec-new">${t("ecNew")}</em>` : ""}</b><small>${t(m === "local" ? "ecHomeLocalSub" : "ecHomeNationalSub")}</small></span>${icon("arrow", "flip")}</a>`;
    return `<nav class="ec-entry-duo" aria-label="${t("ecomTitle")}">${one("local")}${one("national")}</nav>`;
  }
  const withEntry = (fn, marker, kind) => () => {
    const html = fn();
    const i = html.indexOf(marker);
    return i < 0 ? html + entryCard(kind) : html.slice(0, i) + entryCard(kind) + html.slice(i);
  };
  pages.home = withEntry(pages.home, '<section class="quick-actions">', "sender");
  if (pages["space-sender"]) pages["space-sender"] = withEntry(pages["space-sender"], '<div class="kpi-grid">', "sender");
  if (pages["space-traveler"]) pages["space-traveler"] = withEntry(pages["space-traveler"], '<div class="kpi-grid">', "traveler");
  Object.assign(pages, { "ecom-pro": proPage, ecom: hub, "ecom-new": publishPage, "ecom-requests": requestsPage, "ecom-request": requestPage, "ecom-feed": feedPage, "ecom-job": jobPage, track: trackPage });

  /* =====================================================================
     Events
     ===================================================================== */
  const findRequest = (id) => requestData(id).r;
  Object.assign(actions, {
    "ec-step": (el) => {
      const box = document.getElementById(el.dataset.value);
      box?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
      box?.querySelector("input:not([type=radio]), select, textarea")?.focus({ preventScroll: true });
    },
    "ec-pro-tab": (el) => {
      proTab = el.dataset.value;
      render();
    },
    "ec-carrier-sort": (el) => {
      carrierSort = el.dataset.value;
      render();
    },
    "ec-mission-tab": (el) => {
      missionTab = el.dataset.value;
      render();
    },
    "ec-carrier-pick": (el) => {
      const { from, to } = carrierRoute,
        market = from === to ? "local" : "national";
      draft = { ...freshDraft(market), from, to, category: "goods", weight: 50, proSet: true };
      toast(fill("ecCarrierChosen", { name: el.dataset.value }));
      go("ecom-new", market + "/pro");
    },
    "ec-contact": (el) => {
      if (SERVER && !window.GJ?.S?.conversations?.some((c) => c.name === el.dataset.value)) return toast(t("ecContactAfter"));
      actions["contact-traveler"](el);
    },
    "ec-retry": () => {
      Object.keys(SV.err).forEach((k) => (SV.err[k] = null));
      SV.at = {};
      render();
    },
    "ec-tab": (el) => {
      listTab = el.dataset.value;
      render();
    },
    "ec-sort": (el) => {
      offerSort = el.dataset.value;
      render();
    },
    "ec-scope": (el) => {
      feedScope = { ecFeedCompatible: "compatible", ecFeedAll: "all", ecMyOffers: "mine" }[el.dataset.value] || "compatible";
      if (route.page !== "ecom-feed") go("ecom-feed");
      else render();
    },
    "ec-choose": (el) => {
      const [rq, oid] = el.dataset.value.split("|");
      const r = findRequest(rq),
        o = r?.offers?.find((x) => x.id === oid);
      if (o) chooseModal(r, o);
    },
    "ec-cancel": (el) =>
      modal(`<h2>${t("ecCancelRequest")}</h2><p>${t("ecCancelRequestSub")}</p><div class="detail-actions"><button class="btn danger" data-action="ec-cancel-confirm" data-value="${esc(el.dataset.value)}">${t("ecCancelRequest")}</button><button class="btn outline" data-action="close">${t("cancel")}</button></div>`),
    "ec-cancel-confirm": async (el) => {
      if (await run(() => ops.cancel(el.dataset.value), "ecCancelled")) {
        closeModal();
        render();
      }
    },
    "ec-rate": async (el) => {
      const [rq, n] = el.dataset.value.split("|");
      const r = findRequest(rq);
      if (r && (await run(() => ops.review(r, Number(n)), "ecRated"))) render();
    },
    "ec-report": (el) =>
      modal(`<h2>${t("ecReportRequest")}</h2><p>${t("ecReportSub")}</p><form id="ec-report-form" data-id="${esc(el.dataset.value)}"><label class="form-label">${t("ecReportReason")}<textarea name="reason" required minlength="5" maxlength="1000" rows="3"></textarea></label><div class="detail-actions"><button class="btn">${icon("alert")}${t("ecReportSend")}</button><button type="button" class="btn outline" data-action="close">${t("cancel")}</button></div></form>`),
    "ec-scan": (el) => openScanner(el.dataset.value),
    "ec-scan-demo": async (el) => {
      // demo only: the recipient's QR holds this tracking link
      const x = demoFeed().find((y) => y.id === el.dataset.value);
      if (!x) return;
      modal(`<h2>${icon("qr")}${t("ecScanTitle")}</h2><p id="ec-scan-status" class="muted" role="status" aria-live="polite">${t("ecScanChecking")}</p>`);
      await scanned(x.id, trackLink({ token: x._trackToken }));
    },
    "ec-qr-copy": async (el) => {
      try {
        await navigator.clipboard.writeText(el.dataset.value);
        toast(t("ecQrCopied"));
      } catch {
        modal(`<h2>${t("ecQrCopy")}</h2><p dir="ltr" class="ec-link">${esc(el.dataset.value)}</p>`);
      }
    },
    "ec-filter-reset": () => {
      Object.keys(feedF).forEach((k) => (feedF[k] = ""));
      render();
    },
    "ec-withdraw": async (el) => {
      const r = findRequest(el.dataset.value);
      if (r && (await run(() => ops.withdraw(r), "ecOfferWithdrawn"))) render();
    },
    "ec-sign-clear": (el) => {
      const c = el.closest(".ec-sign-box").querySelector("canvas");
      c.getContext("2d").clearRect(0, 0, c.width, c.height);
      delete c.dataset.signed;
    },
    "ec-sign-save": async (el) => {
      const c = el.closest(".ec-sign-box").querySelector("canvas");
      if (!c.dataset.signed) return toast(t("ecSignEmpty"));
      const r = findRequest(el.dataset.value);
      el.disabled = true;
      if (r && (await run(async () => ops.addPhoto(r, "signature", await signatureFile(c)), "ecSignSaved"))) render();
      else el.disabled = false;
    },
    "ec-arrived": async (el) => {
      const r = findRequest(el.dataset.value);
      el.disabled = true;
      if (r && (await run(() => ops.arrived(r), "ecArrivedT"))) render();
      else el.disabled = false;
    },
  });
  const busy = async (form, fn) => {
    const b = form.querySelector("button:not([type=button])");
    if (b) b.disabled = true;
    try {
      return await fn();
    } finally {
      if (b) b.disabled = false;
    }
  };
  Object.assign(submits, {
    "ecom-form": async (form) => {
      draft = readForm(form);
      const err = $("#ec-form-error");
      const firstInvalid = [...form.elements].find((e) => e.willValidate && !e.checkValidity());
      let msg = "";
      if (firstInvalid) msg = firstInvalid.name === "acceptRules" ? t("err_prohibited_items_not_confirmed") : `${firstInvalid.closest("label")?.childNodes[0]?.textContent?.trim() || ""} : ${firstInvalid.validationMessage}`;
      else if (draft.market === "national" && draft.from === draft.to) msg = t("ecTwoCities");
      else if (Number(draft.weight) > MAX_KG && !PRO_CATS.includes(draft.category)) msg = t("ecHeavyPro");
      else if (contentRisk(draft.content).level === "block") msg = t("riskBlocked");
      if (msg) {
        err.textContent = msg;
        err.hidden = false;
        (firstInvalid || form.querySelector("[name=content]"))?.focus();
        return;
      }
      err.hidden = true;
      const body = { ...draft, length: draft.length || null, width: draft.width || null, height: draft.height || null, value: Number(draft.value) || 0, distanceKm: draft.market === "local" ? Number(draft.distanceKm) || null : null };
      const files = [...(form.querySelector("[name=photos]")?.files || [])].filter(photoOk).slice(0, 3);
      const r = await busy(form, () => run(async () => {
        const created = await ops.publish(body);
        for (const f of files) await ops.addPhoto(created, "parcel", f).catch(() => toast(t("err_unsupported_file")));
        return created;
      }, "ecPublished"));
      if (r) {
        draft = null;
        go("ecom-request", r.id);
      }
    },
    "ec-choose-form": async (form) => {
      const payment = new FormData(form).get("payment") || "wallet";
      if (await busy(form, () => run(() => ops.accept(form.dataset.request, form.dataset.offer, payment), "ecBooked"))) {
        closeModal();
        render();
      }
    },
    "ec-offer-form": async (form) => {
      const f = Object.fromEntries(new FormData(form));
      const cap = Number(form.dataset.cap),
        price = Number(f.price);
      if (price > cap) return toast(t("ecAboveCap"));
      if (!form.checkValidity()) return form.reportValidity();
      const body = { price, departTime: f.departTime, eta: f.eta || "", vehicle: f.vehicle, detourKm: Number(f.detourKm) || 0, tripId: f.tripId || null, message: (f.message || "").trim() };
      if (await busy(form, () => run(() => ops.offer(form.dataset.id, body), "ecOfferSent"))) render();
    },
    "ec-photo-form": async (form) => {
      const file = form.querySelector("[name=file]").files[0];
      if (!file) return;
      if (!photoOk(file)) return toast(t(file.size > 5 * 1024 * 1024 ? "err_file_too_large" : "err_unsupported_file"));
      const r = findRequest(form.dataset.id);
      if (r && (await busy(form, () => run(() => ops.addPhoto(r, form.dataset.kind, file), "ecPhotoSaved")))) render();
    },
    "ec-report-form": async (form) => {
      if (!form.checkValidity()) return form.reportValidity();
      const r = findRequest(form.dataset.id);
      const reason = String(new FormData(form).get("reason") || "").trim();
      if (r && (await busy(form, () => run(() => ops.report(r, reason), "ecReported")))) {
        closeModal();
        render();
      }
    },
    "ec-pickup-form": async (form) => {
      const r = findRequest(form.dataset.id);
      if (r && (await busy(form, () => run(() => ops.pickup(r, String(new FormData(form).get("code")).trim()), "ecPickedUpT")))) render();
    },
    "ec-deliver-form": async (form) => {
      const r = findRequest(form.dataset.id);
      if (r && (await busy(form, () => run(() => ops.deliver(r, String(new FormData(form).get("code")).trim()), "ecDeliveredT")))) render();
    },
  });
  /* Live cap while the client types; live earnings while the traveller sets a price. */
  document.addEventListener("input", (e) => {
    const form = e.target.closest?.("#ecom-form");
    if (form && draft) {
      const cityChanged = ["from", "to"].includes(e.target.name);
      draft = readForm(form);
      $("#ec-cap").innerHTML = capPanel(draft);
      const wiz = $("#ec-wizard-wrap");
      if (wiz) wiz.innerHTML = stepsBar(draft);
      const note = $("#ec-km-note");
      if (note && draft.market === "local") note.innerHTML = kmNote(draft);
      if (cityChanged) {
        const lists = districtLists(draft);
        $("#ec-districts-from")?.remove();
        $("#ec-districts-to")?.remove();
        note?.insertAdjacentHTML("beforebegin", lists);
      }
      return;
    }
    const offer = e.target.closest?.("#ec-offer-form");
    if (offer && e.target.name === "price") $("#ec-offer-live").innerHTML = offerLive(e.target.value, offer.dataset.cap, offer.dataset.rate);
  });
  document.addEventListener("change", (e) => {
    if (e.target.matches?.("#ecom-form select, #ecom-form input[type=checkbox], #ecom-form input[type=radio]")) e.target.dispatchEvent(new Event("input", { bubbles: true }));
    if (e.target.matches?.("[data-ec-route]")) {
      const k = e.target.dataset.ecRoute;
      if (k === "from") {
        const same = carrierRoute.to === carrierRoute.from;
        carrierRoute.from = e.target.value;
        if (same || carrierRoute.to === carrierRoute.from) carrierRoute.to = carrierRoute.from;
      } else carrierRoute.to = e.target.value || carrierRoute.from;
      render();
    }
    if (e.target.matches?.("[data-ec-filter]")) {
      feedMarket = e.target.value;
      render();
    }
    if (e.target.matches?.("[data-ec-f]")) {
      feedF[e.target.dataset.ecF] = e.target.value;
      render();
    }
    if (e.target.matches?.("[data-ec-scan-photo]") && e.target.files?.[0]) scanPhoto(e.target.dataset.ecScanPhoto, e.target.files[0]);
  });
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.("[data-ec-market]");
    if (a) {
      feedMarket = a.dataset.ecMarket;
      feedScope = "all";
    }
  });
  /* Demo travellers move on; with the backend, open screens refresh their data. */
  setInterval(() => {
    if (document.visibilityState !== "visible") return;
    const here = ECOM_PAGES.includes(route.page);
    if (!SERVER) {
      if (demoTick() && here) rerender();
      return;
    }
    if (here && route.page === "track" && route.param) return later(loadTrack(route.param)); // public: no account
    if (!window.GJ?.S?.me || !here) return;
    if (["ecom-request", "ecom-job"].includes(route.page) && route.param) later(loadOne(route.param));
    if (route.page === "ecom-requests" || route.page === "ecom") later(loadMine());
    if (route.page === "ecom-feed") later(feedScope === "mine" ? loadOffers() : loadFeed(feedScope, feedMarket));
  }, 3000);
  window.GJEcom = { ecomCap, ECOM_SCALE, demo, ops, SV, scanned, trackLink }; // scanned(): what the camera calls with the QR text // handy in the console and in tests
})();
