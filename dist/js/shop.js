/* GOTRAJET — local e-commerce delivery: merchant space, driver space and the client's tracking page.
   Loaded after app.js and server.js. With the backend (window.GJ_SERVER) every rule is enforced by
   backend/app/routers/shop.py; opened as a static demo, the same rules run here and demo drivers answer by themselves.
   - Merchant: opens a shop, creates a delivery, picks a driver from the list ranked by distance (or on the radar map),
     with travel time, availability ("busy, free in 20 min") and whether the driver's guarantee covers the parcel.
   - Driver: verified identity (ID + selfie), a guarantee locked from the balance, status, position, jobs with codes.
   - Modes: instant (from the shop), warehouse (from the GOTRAJET warehouse), relay between cities (3 drivers:
     shop → city exit → destination entrance → client; every handoff is confirmed by a 4-digit code).
   - Money: fee paid when ordering; drivers earn their leg's fee minus the commission; cash collected from the client
     is paid to the merchant 24 h after delivery.
   Keep CITY_POINTS, SPEED and the fee formula in sync with backend/app/routers/shop.py. */
(() => {
  const SERVER = !!window.GJ_SERVER;

  Object.assign(paths, {
    store: "M3 9 4.5 4h15L21 9M3 9h18v1.5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM5 13.5V21h14v-7.5M10 21v-5h4v5",
    moto: "M5.5 19a2.5 2.5 0 1 0 0-.1M18.5 19a2.5 2.5 0 1 0 0-.1M8 19h6l2.5-6H19M13 13l-2-5H7.5M15 8h2.5l1.5 5",
    warehouse: "M3 21V9l9-6 9 6v12M7 21v-8h10v8M7 17h10",
    radar: "M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M7.5 12a4.5 4.5 0 1 0 9 0 4.5 4.5 0 1 0-9 0M12 12h.01",
    list: "M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01",
    copy: "M8 8h12v12H8ZM16 8V4H4v12h4",
    phone: "M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2Z",
  });

  /* ---------- Phrases (fr, en, ar) ---------- */
  [
    ["asMerchant", "Commerçant", "Merchant", "تاجر"],
    ["asCourier", "Livreur", "Driver", "موصّل"],
    ["merchantSpace", "Espace commerçant", "Merchant space", "فضاء التاجر"],
    ["merchantSpaceSub", "Livrez vos clients avec les livreurs vérifiés les plus proches.", "Deliver to your clients with the nearest verified drivers.", "وصّل طلبات زبائنك مع أقرب الموصّلين الموثَّقين."],
    ["courierSpace", "Espace livreur", "Driver space", "فضاء الموصّل"],
    ["courierSpaceSub", "Recevez des courses près de vous et gagnez à chaque livraison.", "Get delivery jobs near you and earn on every delivery.", "استقبل مهام توصيل قريبة منك واربح مع كل توصيل."],
    ["navNewDelivery", "Nouvelle livraison", "New delivery", "توصيل جديد"],
    ["navOrders", "Mes livraisons", "My deliveries", "توصيلاتي"],
    ["shopOrderTitle", "Livraison", "Delivery", "التوصيل"],
    ["courierJobTitle", "Course", "Job", "مهمة"],
    ["shopSetupTitle", "Ouvrez votre espace commerçant", "Open your merchant space", "افتح فضاء التاجر"],
    ["shopSetupSub", "Renseignez votre boutique : c’est le point de départ de vos livraisons.", "Tell us about your shop: it is where your deliveries start.", "أدخل معلومات متجرك: منه تنطلق توصيلاتك."],
    ["shopName", "Nom de la boutique", "Shop name", "اسم المتجر"],
    ["shopAddress", "Adresse de la boutique", "Shop address", "عنوان المتجر"],
    ["shopPhone", "Téléphone de la boutique", "Shop phone", "هاتف المتجر"],
    ["useMyPosition", "Utiliser ma position", "Use my location", "استعمل موقعي"],
    ["positionCity", "Position : centre de {city} (approximative)", "Location: {city} centre (approximate)", "الموقع: وسط {city} (تقريبي)"],
    ["positionGps", "Position GPS enregistrée", "GPS location saved", "تم حفظ موقع GPS"],
    ["positionDenied", "Position indisponible : le centre-ville sera utilisé.", "Location unavailable: the city centre will be used.", "الموقع غير متاح: سيُستعمل وسط المدينة."],
    ["saveShop", "Enregistrer la boutique", "Save shop", "حفظ المتجر"],
    ["editShop", "Modifier la boutique", "Edit shop", "تعديل المتجر"],
    ["shopSaved", "Boutique enregistrée.", "Shop saved.", "تم حفظ المتجر."],
    ["kpiToAssign", "Livreur à choisir", "Driver to choose", "في انتظار اختيار موصّل"],
    ["kpiOnTheWay", "En cours", "In progress", "قيد التوصيل"],
    ["kpiDeliveredMonth", "Livrées ce mois", "Delivered this month", "سُلّمت هذا الشهر"],
    ["kpiPayoutPending", "À recevoir sous 24 h", "To receive within 24 h", "مستحقات خلال 24 ساعة"],
    ["modesTitle", "Trois façons de livrer", "Three ways to deliver", "ثلاث طرق للتوصيل"],
    ["mode_instant", "Instantanée", "Instant", "فوري"],
    ["mode_instantSub", "Le livreur le plus proche récupère le colis à votre boutique et le livre tout de suite.", "The nearest driver picks the parcel up at your shop and delivers it straight away.", "يأخذ أقرب موصّل الطرد من متجرك ويوصله فوراً."],
    ["mode_warehouse", "Depuis l’entrepôt", "From the warehouse", "من المستودع"],
    ["mode_warehouseSub", "Votre stock est à l’entrepôt GOTRAJET de la ville : le livreur part de là.", "Your stock is at the GOTRAJET warehouse in the city: the driver leaves from there.", "مخزونك في مستودع GOTRAJET بالمدينة: ينطلق الموصّل من هناك."],
    ["mode_relay", "Relais entre villes", "City-to-city relay", "تتابع بين المدن"],
    ["mode_relaySub", "Un livreur porte le colis à la sortie de votre ville, un autre fait la route, un troisième le remet au client depuis l’entrée de sa ville. Chaque remise est confirmée par code.", "One driver takes the parcel to your city exit, another drives it, a third hands it to the client from the entrance of their city. Each handoff is confirmed by code.", "موصّل يأخذ الطرد إلى مخرج مدينتك، وآخر يقطع الطريق، وثالث يسلّمه للزبون انطلاقاً من مدخل مدينته. كل تسليم يُؤكَّد برمز."],
    ["moneyTitle", "Votre argent", "Your money", "أموالك"],
    ["moneyFee", "Les frais de livraison sont payés à la commande et remboursés si vous annulez avant le retrait du colis.", "The delivery fee is paid when you order and refunded if you cancel before the parcel is picked up.", "تُدفع رسوم التوصيل عند الطلب وتُسترجع إذا ألغيت قبل استلام الطرد."],
    ["moneyCod", "L’argent encaissé chez le client vous est versé {hours} h après la livraison.", "Cash collected from the client is paid to you {hours} h after delivery.", "المبلغ المحصَّل من الزبون يُحوَّل إليك بعد {hours} ساعة من التسليم."],
    ["moneyCommission", "Commission GOTRAJET : {rate} des frais de livraison, déjà incluse.", "GOTRAJET commission: {rate} of the delivery fee, already included.", "عمولة GOTRAJET: {rate} من رسوم التوصيل، مُدرجة مسبقاً."],
    ["recentDeliveries", "Dernières livraisons", "Latest deliveries", "آخر التوصيلات"],
    ["noDeliveryYet", "Aucune livraison pour l’instant.", "No delivery yet.", "لا توجد توصيلات بعد."],
    ["newDeliveryTitle", "Nouvelle livraison", "New delivery", "توصيل جديد"],
    ["newDeliverySub", "Le client reçoit un SMS avec le lien de suivi et son code de remise.", "The client gets a text with the tracking link and their handoff code.", "يتوصّل الزبون برسالة فيها رابط التتبّع ورمز التسليم."],
    ["clientSection", "Client", "Client", "الزبون"],
    ["clientName", "Nom du client", "Client name", "اسم الزبون"],
    ["clientPhone", "Téléphone du client", "Client phone", "هاتف الزبون"],
    ["clientAddress", "Adresse de livraison", "Delivery address", "عنوان التوصيل"],
    ["clientCity", "Ville du client", "Client city", "مدينة الزبون"],
    ["goodsSection", "Colis", "Parcel", "الطرد"],
    ["goodsContent", "Contenu", "Contents", "المحتوى"],
    ["goodsValue", "Valeur de la marchandise (MAD)", "Value of the goods (MAD)", "قيمة البضاعة (درهم)"],
    ["goodsCod", "À encaisser chez le client (MAD)", "Cash to collect from the client (MAD)", "المبلغ المطلوب من الزبون (درهم)"],
    ["goodsCodHint", "0 si le client a déjà payé. Le livreur doit avoir une garantie qui couvre ce montant.", "0 if the client has already paid. The driver's guarantee must cover this amount.", "0 إذا كان الزبون قد دفع. يجب أن يغطي ضمان الموصّل هذا المبلغ."],
    ["deliveryMode", "Mode de livraison", "Delivery mode", "طريقة التوصيل"],
    ["relayAuto", "Le client est dans une autre ville : livraison en relais avec 3 livreurs.", "The client is in another city: relay delivery with 3 drivers.", "الزبون في مدينة أخرى: توصيل بالتتابع مع 3 موصّلين."],
    ["urgentLabel", "Urgent : montrer d’abord les livreurs qui arrivent le plus vite", "Urgent: show the drivers who arrive fastest first", "مستعجل: اعرض أولاً الموصّلين الأسرع وصولاً"],
    ["feeSummary", "Prix de la livraison", "Delivery price", "ثمن التوصيل"],
    ["legShopClient", "Boutique → client", "Shop → client", "من المتجر إلى الزبون"],
    ["legWarehouseClient", "Entrepôt → client", "Warehouse → client", "من المستودع إلى الزبون"],
    ["legToExit", "Boutique → sortie de la ville", "Shop → city exit", "من المتجر إلى مخرج المدينة"],
    ["legIntercity", "Route entre les deux villes", "Road between the two cities", "الطريق بين المدينتين"],
    ["legToClient", "Entrée de la ville → client", "City entrance → client", "من مدخل المدينة إلى الزبون"],
    ["yourBalance", "Votre solde", "Your balance", "رصيدك"],
    ["payAndFind", "Payer et choisir un livreur", "Pay and choose a driver", "ادفع واختر موصّلاً"],
    ["orderCreated", "Livraison créée : choisissez un livreur.", "Delivery created: choose a driver.", "تم إنشاء التوصيل: اختر موصّلاً."],
    ["so_toAssign", "Livreur à choisir", "Choose a driver", "اختر موصّلاً"],
    ["so_waiting", "En attente du livreur", "Waiting for the driver", "في انتظار الموصّل"],
    ["so_coming", "Livreur en route vers le colis", "Driver on the way to the parcel", "الموصّل في الطريق إلى الطرد"],
    ["so_onTheWay", "En route", "On the way", "في الطريق"],
    ["so_delivered", "Livrée", "Delivered", "سُلِّمت"],
    ["so_cancelled", "Annulée", "Cancelled", "أُلغيت"],
    ["leg_open", "Livreur à choisir", "Choose a driver", "اختر موصّلاً"],
    ["leg_requested", "Demande envoyée", "Request sent", "أُرسل الطلب"],
    ["leg_accepted", "Acceptée", "Accepted", "مقبولة"],
    ["leg_picked_up", "Colis récupéré", "Parcel picked up", "تم استلام الطرد"],
    ["leg_done", "Terminée", "Done", "مكتملة"],
    ["leg_cancelled", "Annulée", "Cancelled", "ملغاة"],
    ["soStepCreated", "Commande créée", "Order created", "تم إنشاء الطلب"],
    ["stepLabel", "Étape {n}/{total}", "Step {n}/{total}", "المرحلة {n}/{total}"],
    ["deliveryFee", "Frais de livraison", "Delivery fee", "رسوم التوصيل"],
    ["codLabel", "À encaisser", "To collect", "المبلغ المطلوب تحصيله"],
    ["valueLabel", "Valeur", "Value", "القيمة"],
    ["payoutLabel", "Versement", "Payout", "التحويل"],
    ["payout_none", "Rien à encaisser", "Nothing to collect", "لا شيء للتحصيل"],
    ["payout_waiting", "{hours} h après la livraison", "{hours} h after delivery", "بعد {hours} ساعة من التسليم"],
    ["payout_pending", "Prévu le {date}", "Due on {date}", "مُرتقب يوم {date}"],
    ["payout_paid", "Versé le {date}", "Paid on {date}", "حُوّل يوم {date}"],
    ["trackLinkTitle", "Lien de suivi du client", "Client tracking link", "رابط تتبّع الزبون"],
    ["trackLinkSub", "Envoyé par SMS au client. Vous pouvez aussi le partager.", "Sent to the client by text. You can share it too.", "أُرسل للزبون في رسالة قصيرة. يمكنك أيضاً مشاركته."],
    ["copyLink", "Copier le lien", "Copy link", "نسخ الرابط"],
    ["linkCopied", "Lien copié.", "Link copied.", "تم نسخ الرابط."],
    ["shareWhatsapp", "Partager sur WhatsApp", "Share on WhatsApp", "مشاركة عبر واتساب"],
    ["shareText", "Suivez votre commande {shop} : {url}", "Track your {shop} order: {url}", "تتبّع طلبك من {shop}: {url}"],
    ["legsTitle", "Livreurs", "Drivers", "الموصّلون"],
    ["chooseDriver", "Choisir", "Choose", "اختيار"],
    ["nearestFirst", "Du plus proche au plus loin", "Nearest first", "من الأقرب إلى الأبعد"],
    ["fastestFirst", "Les plus rapides d’abord (urgent)", "Fastest first (urgent)", "الأسرع أولاً (مستعجل)"],
    ["availableOnly", "Disponibles seulement", "Available only", "المتاحون فقط"],
    ["viewList", "Liste", "List", "قائمة"],
    ["viewMap", "Carte", "Map", "خريطة"],
    ["mapCaption", "Point de départ : {place}. Cercles : distance réelle approximative.", "Starting point: {place}. Rings: approximate real distance.", "نقطة الانطلاق: {place}. الدوائر: المسافة الفعلية التقريبية."],
    ["noDriverNear", "Aucun livreur en ligne près de ce point pour l’instant. Réessayez dans quelques minutes.", "No driver online near this point right now. Try again in a few minutes.", "لا يوجد موصّل متصل قرب هذه النقطة حالياً. أعد المحاولة بعد دقائق."],
    ["courierAvailable", "Disponible", "Available", "متاح"],
    ["courierBusyFor", "Occupé · libre dans {n} min", "Busy · free in {n} min", "مشغول · متاح بعد {n} د"],
    ["courierOffline", "Hors ligne", "Offline", "غير متصل"],
    ["soEtaMin", "≈ {n} min", "≈ {n} min", "≈ {n} د"],
    ["guaranteeOk", "Garantie suffisante", "Guarantee covers it", "الضمان كافٍ"],
    ["guaranteeLow", "Garantie insuffisante", "Guarantee too low", "الضمان غير كافٍ"],
    ["deliveriesN", "{n} livraisons", "{n} deliveries", "{n} توصيل"],
    ["vehicle_moto", "Moto", "Motorbike", "دراجة نارية"],
    ["vehicle_car", "Voiture", "Car", "سيارة"],
    ["vehicle_bike", "Vélo", "Bicycle", "دراجة هوائية"],
    ["vehicle_van", "Utilitaire", "Van", "شاحنة صغيرة"],
    ["requestSentT", "Demande envoyée au livreur.", "Request sent to the driver.", "أُرسل الطلب إلى الموصّل."],
    ["pickupCodeLabel", "Code de remise à donner au livreur", "Handoff code to give the driver", "رمز التسليم الذي تعطيه للموصّل"],
    ["pickupCodeWarehouse", "Code à communiquer à l’entrepôt GOTRAJET", "Code to give the GOTRAJET warehouse", "رمز يُعطى لمستودع GOTRAJET"],
    ["pickupCodeSub", "Le livreur le saisit quand il prend le colis : c’est la preuve de la remise.", "The driver types it when taking the parcel: it proves the handoff.", "يُدخله الموصّل عند أخذ الطرد: هو دليل التسليم."],
    ["chooseOther", "Choisir un autre livreur", "Choose another driver", "اختيار موصّل آخر"],
    ["withdrawnT", "Demande retirée. Choisissez un autre livreur.", "Request withdrawn. Choose another driver.", "تم سحب الطلب. اختر موصّلاً آخر."],
    ["legWaitPrev", "Commence quand le colis arrive au point de relais.", "Starts when the parcel reaches the relay point.", "تبدأ عندما يصل الطرد إلى نقطة التتابع."],
    ["cancelDelivery", "Annuler la livraison", "Cancel delivery", "إلغاء التوصيل"],
    ["cancelDeliverySub", "Les frais de livraison vous sont remboursés et les livreurs contactés sont prévenus.", "The delivery fee is refunded and the drivers you contacted are told.", "تُسترجع رسوم التوصيل ويُخبَر الموصّلون الذين تواصلت معهم."],
    ["deliveryCancelledT", "Livraison annulée, frais remboursés.", "Delivery cancelled, fee refunded.", "أُلغي التوصيل واسترجعت الرسوم."],
    ["simulatePayout", "Simuler le versement (démo)", "Simulate the payout (demo)", "محاكاة التحويل (تجريبي)"],
    ["urgentChip", "Urgent", "Urgent", "مستعجل"],
    ["loadingShop", "Chargement…", "Loading…", "جارٍ التحميل…"],
    ["retry", "Réessayer", "Try again", "أعد المحاولة"],
    ["demoCouriers", "Démo : ces livreurs acceptent et avancent tout seuls en quelques secondes.", "Demo: these drivers accept and move on their own within seconds.", "تجريبي: هؤلاء الموصّلون يقبلون ويتقدّمون تلقائياً خلال ثوانٍ."],
    ["soTabActive", "En cours", "In progress", "جارية"],
    ["soTabDelivered", "Livrées", "Delivered", "مُسلَّمة"],
    ["soTabCancelled", "Annulées", "Cancelled", "ملغاة"],
    ["courierSetupTitle", "Devenez livreur GOTRAJET", "Become a GOTRAJET driver", "كن موصّلاً مع GOTRAJET"],
    ["courierSetupSub", "Livrez les commandes des commerçants de votre ville, à votre rythme.", "Deliver orders from shops in your city, at your own pace.", "وصّل طلبات تجّار مدينتك، حسب وقتك."],
    ["courierRule1", "Identité vérifiée : pièce d’identité et selfie (contrôle du visage par l’équipe).", "Verified identity: ID document and selfie (face check by the team).", "هوية موثّقة: بطاقة التعريف وصورة سيلفي (مطابقة الوجه من طرف الفريق)."],
    ["courierRule2", "Une garantie bloquée sur votre solde : vous transportez les colis dont elle couvre la valeur.", "A guarantee locked from your balance: you carry the parcels whose value it covers.", "ضمان محجوز من رصيدك: تنقل الطرود التي يغطي قيمتها."],
    ["courierRule3", "Vous gagnez les frais de chaque course, moins {rate} de commission.", "You earn each job's fee, minus {rate} commission.", "تربح رسوم كل مهمة، ناقص عمولة {rate}."],
    ["vehicleLabel", "Véhicule", "Vehicle", "المركبة"],
    ["courierCity", "Ville où vous livrez", "City where you deliver", "مدينة التوصيل"],
    ["startCourier", "Créer mon espace livreur", "Create my driver space", "إنشاء فضاء الموصّل"],
    ["courierSaved", "Espace livreur enregistré.", "Driver space saved.", "تم حفظ فضاء الموصّل."],
    ["myStatus", "Mon statut", "My status", "حالتي"],
    ["statusAvailable", "Disponible", "Available", "متاح"],
    ["statusBusy", "Occupé", "Busy", "مشغول"],
    ["statusOffline", "Hors ligne", "Offline", "غير متصل"],
    ["busyQuestion", "Vous serez libre dans combien de temps ?", "When will you be free again?", "متى ستصبح متاحاً من جديد؟"],
    ["busySub", "Les commerçants voient quand vous serez disponible et peuvent vous réserver.", "Merchants see when you will be free and can still book you.", "يرى التجار متى ستصبح متاحاً ويمكنهم حجزك."],
    ["minutesN", "{n} min", "{n} min", "{n} د"],
    ["statusSavedT", "Statut mis à jour.", "Status updated.", "تم تحديث الحالة."],
    ["offlineHint", "Hors ligne : les commerçants ne vous voient pas.", "Offline: merchants cannot see you.", "غير متصل: لا يراك التجار."],
    ["availableHint", "Les commerçants proches vous voient et peuvent vous proposer des courses.", "Nearby merchants see you and can offer you jobs.", "يراك التجار القريبون ويمكنهم اقتراح مهام عليك."],
    ["verifyToDrive", "Vérifiez votre identité (pièce + selfie) pour recevoir des courses.", "Verify your identity (ID + selfie) to get jobs.", "وثّق هويتك (البطاقة + سيلفي) لتستقبل المهام."],
    ["guaranteeTitle", "Ma garantie", "My guarantee", "ضماني"],
    ["guaranteeLocked", "Bloquée", "Locked", "محجوز"],
    ["guaranteeUsed", "Couvre mes courses", "Covering my jobs", "يغطي مهامي"],
    ["guaranteeFree", "Disponible", "Free", "متاح"],
    ["guaranteeSub", "Vous ne pouvez accepter une course que si la valeur du colis (ou l’argent à encaisser) est couverte par votre garantie disponible.", "You can only accept a job if the parcel's value (or the cash to collect) is covered by your free guarantee.", "لا يمكنك قبول مهمة إلا إذا كانت قيمة الطرد (أو المبلغ المطلوب تحصيله) مغطاة بضمانك المتاح."],
    ["addGuarantee", "Augmenter ma garantie", "Add to my guarantee", "زيادة ضماني"],
    ["releaseGuarantee", "Récupérer", "Take back", "استرجاع"],
    ["guaranteeAddedT", "Garantie augmentée.", "Guarantee increased.", "تمت زيادة الضمان."],
    ["guaranteeReleasedT", "Garantie rendue sur votre solde.", "Guarantee returned to your balance.", "أُعيد الضمان إلى رصيدك."],
    ["myPosition", "Ma position", "My location", "موقعي"],
    ["updatePosition", "Mettre à jour ma position", "Update my location", "تحديث موقعي"],
    ["positionSavedT", "Position mise à jour.", "Location updated.", "تم تحديث الموقع."],
    ["jobsNew", "Nouvelles demandes", "New requests", "طلبات جديدة"],
    ["jobsActive", "En cours", "In progress", "قيد الإنجاز"],
    ["jobsDone", "Terminées", "Done", "منتهية"],
    ["noJobs", "Aucune course ici pour l’instant.", "No job here yet.", "لا توجد مهام هنا حالياً."],
    ["earnLabel", "Vous gagnez", "You earn", "ستربح"],
    ["kpiJobsMonth", "Gains du mois", "This month's earnings", "أرباح الشهر"],
    ["kpiJobsDone", "Courses livrées", "Jobs delivered", "مهام منجزة"],
    ["fromYou", "à {d} de vous", "{d} from you", "على بعد {d} منك"],
    ["acceptJob", "Accepter", "Accept", "قبول"],
    ["declineJob", "Refuser", "Decline", "رفض"],
    ["jobAcceptedT", "Course acceptée. Allez récupérer le colis.", "Job accepted. Go and pick up the parcel.", "تم قبول المهمة. اذهب لاستلام الطرد."],
    ["jobDeclinedT", "Course refusée.", "Job declined.", "تم رفض المهمة."],
    ["declineJobSub", "Le commerçant choisira un autre livreur. Refuser est gratuit.", "The merchant will choose another driver. Declining is free.", "سيختار التاجر موصّلاً آخر. الرفض مجاني."],
    ["pickupFrom", "Récupérer", "Pick up", "الاستلام"],
    ["dropTo", "Remettre", "Drop off", "التسليم"],
    ["placeLabel", "Lieu", "Place", "المكان"],
    ["giverMerchant", "Code donné par le commerçant", "Code from the merchant", "الرمز من التاجر"],
    ["giverWarehouse", "Code donné par l’entrepôt", "Code from the warehouse", "الرمز من المستودع"],
    ["giverDriver", "Code donné par le livreur précédent", "Code from the previous driver", "الرمز من الموصّل السابق"],
    ["confirmPickup", "J’ai le colis", "I have the parcel", "استلمت الطرد"],
    ["pickupDoneT", "Colis récupéré.", "Parcel picked up.", "تم استلام الطرد."],
    ["handoffCodeTitle", "Code à donner au livreur suivant", "Code to give the next driver", "الرمز الذي تعطيه للموصّل التالي"],
    ["handoffCodeSub", "Votre étape se termine, et vous êtes payé, quand il saisit ce code.", "Your step ends, and you are paid, when they type this code.", "تنتهي مرحلتك وتتوصّل بأجرك عندما يُدخل هذا الرمز."],
    ["nextDriverWait", "Le commerçant n’a pas encore choisi le livreur suivant.", "The merchant has not chosen the next driver yet.", "لم يختر التاجر الموصّل التالي بعد."],
    ["nextDriverIs", "Livreur suivant : {name}", "Next driver: {name}", "الموصّل التالي: {name}"],
    ["clientCodeLabel", "Code du client", "Client's code", "رمز الزبون"],
    ["collectCash", "Encaissez {amount} auprès du client.", "Collect {amount} from the client.", "حصّل {amount} من الزبون."],
    ["codNote", "L’argent encaissé est déduit de votre solde (vous le détenez) ; il est versé au commerçant sous 24 h.", "Cash collected is taken from your balance (you hold it); it is paid to the merchant within 24 h.", "يُخصم المبلغ المحصَّل من رصيدك (لأنه معك)، ويُحوَّل للتاجر خلال 24 ساعة."],
    ["confirmDelivery", "Valider la livraison", "Confirm delivery", "تأكيد التسليم"],
    ["deliveredT", "Livraison validée. Merci !", "Delivery confirmed. Thank you!", "تم تأكيد التسليم. شكراً!"],
    ["openRoute", "Itinéraire", "Directions", "المسار"],
    ["callLabel", "Appeler", "Call", "اتصال"],
    ["demoCodeHint", "Démo : le code est {code}.", "Demo: the code is {code}.", "تجريبي: الرمز هو {code}."],
    ["trackTitle", "Suivi de commande", "Order tracking", "تتبّع الطلب"],
    ["trackSub", "Collez le lien ou le numéro de suivi reçu par SMS.", "Paste the link or tracking number you got by text.", "الصق الرابط أو رقم التتبّع الذي توصّلت به."],
    ["trackInput", "Lien ou numéro de suivi", "Tracking link or number", "رابط أو رقم التتبّع"],
    ["trackBtn", "Suivre", "Track", "تتبّع"],
    ["trackFrom", "Commande {shop}", "{shop} order", "طلب من {shop}"],
    ["yourCode", "Votre code de remise", "Your handoff code", "رمز التسليم الخاص بك"],
    ["yourCodeSub", "Donnez-le au livreur seulement quand vous avez le colis en main.", "Give it to the driver only once the parcel is in your hands.", "لا تعطِه للموصّل إلا بعد أن تتسلّم الطرد."],
    ["payOnDelivery", "À payer à la livraison : {amount}", "To pay on delivery: {amount}", "للأداء عند التسليم: {amount}"],
    ["deliveredOn", "Livrée le {date}", "Delivered on {date}", "سُلِّمت يوم {date}"],
    ["yourDriver", "Votre livreur", "Your driver", "الموصّل"],
    ["trackNotFound", "Aucune commande ne correspond à ce lien.", "No order matches this link.", "لا يوجد طلب يطابق هذا الرابط."],
    ["shopJobRequest", "Nouvelle course proposée", "New job offered", "مهمة جديدة مقترحة"],
    ["shopJobAccepted", "Le livreur a accepté", "The driver accepted", "قبل الموصّل المهمة"],
    ["shopJobDeclined", "Le livreur a refusé : choisissez-en un autre", "The driver declined: choose another", "رفض الموصّل: اختر غيره"],
    ["shopJobWithdrawn", "Course retirée par le commerçant", "Job withdrawn by the merchant", "سحب التاجر المهمة"],
    ["shopPickedUp", "Colis récupéré par le livreur", "Parcel picked up by the driver", "استلم الموصّل الطرد"],
    ["shopDelivered", "Commande livrée au client", "Order delivered to the client", "سُلّم الطلب للزبون"],
    ["shopPayout", "Encaissement versé sur votre solde", "Collected cash paid to your balance", "حُوّل المبلغ المحصَّل إلى رصيدك"],
    ["shopFeeTx", "Frais de livraison (commerçant)", "Delivery fee (merchant)", "رسوم التوصيل (تاجر)"],
    ["shopRefundTx", "Livraison annulée · remboursement", "Delivery cancelled · refund", "إلغاء التوصيل · استرجاع"],
    ["shopPayoutTx", "Encaissement client versé", "Client cash paid out", "تحويل مبلغ الزبون"],
    ["guaranteeLockTx", "Garantie livreur bloquée", "Driver guarantee locked", "حجز ضمان الموصّل"],
    ["guaranteeReleaseTx", "Garantie livreur rendue", "Driver guarantee returned", "استرجاع ضمان الموصّل"],
    ["codCollectedTx", "Argent encaissé chez le client", "Cash collected from the client", "مبلغ محصَّل من الزبون"],
    ["err_shop_required", "Créez d’abord votre boutique.", "Create your shop first.", "أنشئ متجرك أولاً."],
    ["err_courier_required", "Créez d’abord votre espace livreur.", "Create your driver space first.", "أنشئ فضاء الموصّل أولاً."],
    ["err_courier_not_verified", "Vérifiez votre identité (pièce + selfie) pour livrer.", "Verify your identity (ID + selfie) to deliver.", "وثّق هويتك (البطاقة + سيلفي) للتوصيل."],
    ["err_guarantee_too_low", "Garantie disponible insuffisante pour ce colis.", "Free guarantee too low for this parcel.", "الضمان المتاح غير كافٍ لهذا الطرد."],
    ["err_guarantee_in_use", "Cette partie de la garantie couvre des courses en cours.", "That part of the guarantee covers jobs in progress.", "هذا الجزء من الضمان يغطي مهام جارية."],
    ["err_leg_not_open", "Un livreur est déjà sur cette étape.", "A driver is already on this step.", "يوجد موصّل في هذه المرحلة."],
    ["err_courier_not_available", "Ce livreur n’est plus disponible.", "This driver is no longer available.", "هذا الموصّل لم يعد متاحاً."],
    ["err_previous_leg_not_ready", "Le colis n’est pas encore arrivé au point de relais.", "The parcel has not reached the relay point yet.", "لم يصل الطرد إلى نقطة التتابع بعد."],
    ["err_order_closed", "Cette livraison est terminée ou annulée.", "This delivery is finished or cancelled.", "هذا التوصيل منتهٍ أو ملغى."],
    ["err_jobs_in_progress", "Terminez vos courses en cours avant de changer de ville.", "Finish your current jobs before changing city.", "أنهِ مهامك الجارية قبل تغيير المدينة."],
    ["err_no_road", "Pas de route connue entre ces deux villes.", "No known road between these two cities.", "لا توجد طريق معروفة بين المدينتين."],
  ].forEach(([k, fr, en, ar]) => phrase(k, fr, en, ar));

  /* ---------- Places, speeds, prices (same as backend/app/routers/shop.py) ---------- */
  const CITY_POINTS = {
    Casablanca: { center: [33.5731, -7.5898], relay: ["Péage de Bouskoura · autoroute A7", 33.4489, -7.6486], warehouse: ["Entrepôt GOTRAJET · Aïn Sebaâ", 33.6061, -7.5317] },
    Rabat: { center: [34.0209, -6.8416], relay: ["Péage de Rabat-Sud · autoroute A1", 33.9561, -6.877], warehouse: ["Entrepôt GOTRAJET · Technopolis", 34.0347, -6.7536] },
    Marrakech: { center: [31.6295, -7.9811], relay: ["Entrée nord · péage autoroute A7", 31.7017, -7.9858], warehouse: ["Entrepôt GOTRAJET · Sidi Ghanem", 31.6635, -8.0333] },
    Agadir: { center: [30.4278, -9.5981], relay: ["Péage d'Agadir · autoroute A7", 30.4049, -9.495], warehouse: ["Entrepôt GOTRAJET · Tassila", 30.3967, -9.5303] },
    Fès: { center: [34.0181, -5.0078], relay: ["Entrée ouest · péage de Fès, autoroute A2", 34.0236, -5.0756], warehouse: ["Entrepôt GOTRAJET · Sidi Brahim", 34.048, -4.9822] },
    Tanger: { center: [35.7595, -5.834], relay: ["Péage de Tanger · autoroute A1", 35.7226, -5.8601], warehouse: ["Entrepôt GOTRAJET · Gzenaya", 35.7208, -5.9005] },
    Oujda: { center: [34.6814, -1.9086], relay: ["Entrée ouest · autoroute A2", 34.6646, -1.9707], warehouse: ["Entrepôt GOTRAJET · zone industrielle", 34.7013, -1.9311] },
    Meknès: { center: [33.8935, -5.5473], relay: ["Péage de Meknès-Ouest · autoroute A2", 33.9093, -5.605], warehouse: ["Entrepôt GOTRAJET · Mejjat", 33.8619, -5.5839] },
  };
  const SPEED = { bike: 12, moto: 25, car: 20, van: 18 };
  const VEHICLES = ["moto", "car", "bike", "van"];
  const ACTIVE = ["requested", "accepted", "picked_up"];
  const P = { commissionRate: 0.1, localFee: 25, warehouseFee: 20, intercityPerKm: 0.3, payoutHours: 24 }; // server values replace these

  function kmBetween(lat1, lng1, lat2, lng2) {
    const r = (x) => (x * Math.PI) / 180,
      dp = r(lat2 - lat1),
      dl = r(lng2 - lng1);
    const a = Math.sin(dp / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(dl / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(a)) * 1.3;
  }
  const etaOf = (km, vehicle, wait = 0) => wait + Math.max(1, Math.ceil((km / (SPEED[vehicle] || 20)) * 60));
  const round5 = (mad) => Math.max(5, Math.floor(mad / 5 + 0.5) * 5);
  function legFees(mode, from, to) {
    if (mode === "instant") return [P.localFee];
    if (mode === "warehouse") return [P.warehouseFee];
    return [P.localFee, round5(roadKm(from, to) * P.intercityPerKm), P.localFee];
  }
  const netOfFee = (fee) => round2(Number(fee) * (1 - P.commissionRate));
  const riskOf = (o) => Math.max(Number(o.value) || 0, Number(o.cod) || 0);
  const code4 = () => String(Math.floor(Math.random() * 10000)).padStart(4, "0");
  const rid = (prefix, n = 6) => prefix + Math.random().toString(36).slice(2, 2 + n).toUpperCase().padEnd(n, "7");
  const nf = (n, o = {}) => new Intl.NumberFormat(locale(), o).format(n);
  const fmtKm = (km) =>
    km < 1 ? nf(Math.max(10, Math.round((km * 1000) / 10) * 10), { style: "unit", unit: "meter" }) : nf(km, { style: "unit", unit: "kilometer", maximumFractionDigits: 1 });
  const fmtMin = (n) => fill("soEtaMin", { n: nf(n) });
  const when = (iso) => (iso ? new Date(iso).toLocaleString(locale(), { dateStyle: "medium", timeStyle: "short" }) : "—");
  const telLink = (phone) => (phone ? `<a class="text-link" dir="ltr" href="tel:${esc(String(phone).replace(/[^+\d]/g, ""))}">${esc(phone)}</a>` : "");
  const vehicleText = (v) => (VEHICLES.includes(v) ? t("vehicle_" + v) : "");
  const isTyping = () => document.activeElement?.matches?.("input, textarea, select");
  const SHOP_PAGES = ["space-shop", "shop-new", "shop-orders", "shop-order"];
  const COURIER_PAGES = ["space-courier", "courier-job"];

  /* ---------- Register the two spaces ---------- */
  SPACES.push(
    ["shop", "store", "asMerchant", "space-shop", "merchantSpace", "merchantSpaceSub"],
    ["courier", "moto", "asCourier", "space-courier", "courierSpace", "courierSpaceSub"],
  );
  SHOP_PAGES.forEach((p) => (EXTRA_SPACE_PAGES[p] = "shop"));
  COURIER_PAGES.forEach((p) => (EXTRA_SPACE_PAGES[p] = "courier"));
  Object.assign(NAV_ALIAS, { "shop-order": "shop-orders", "courier-job": "space-courier" });
  Object.assign(PAGE_TITLES, {
    "space-shop": "merchantSpace",
    "shop-new": "newDeliveryTitle",
    "shop-orders": "navOrders",
    "shop-order": "shopOrderTitle",
    "space-courier": "courierSpace",
    "courier-job": "courierJobTitle",
    suivi: "trackTitle",
  });
  SPACE_NAV.shop = [
    ["space-shop", "home", "dashboard"],
    ["shop-new", "plus", "navNewDelivery"],
    ["shop-orders", "box", "navOrders"],
    ["wallet", "wallet", "wallet"],
    ["messages", "chat", "messages"],
    ["profile", "user", "profile"],
  ];
  SPACE_NAV.courier = [
    ["space-courier", "home", "dashboard"],
    ["wallet", "wallet", "wallet"],
    ["messages", "chat", "messages"],
    ["profile", "user", "profile"],
  ];

  /* =====================================================================
     Data: demo engine (static site) or the API (backend)
     ===================================================================== */
  const demo = () => (state.shopDemo ??= { shop: null, orders: [], courier: null, jobs: [], seeded: false });
  // Demo drivers: [id, name, vehicle, city, near ("c" centre | "r" relay point), dLat, dLng, status, busyMin, guarantee, rating, deliveries]
  const DEMO_COURIERS = [
    ["DC1", "Hamza R.", "moto", "Casablanca", "c", 0.0021, 0.0012, "available", 0, 1500, 4.9, 312],
    ["DC2", "Imane T.", "moto", "Casablanca", "c", -0.0068, 0.0035, "available", 0, 800, 4.8, 148],
    ["DC3", "Mehdi A.", "car", "Casablanca", "c", 0.0105, -0.008, "busy", 25, 3000, 4.7, 96],
    ["DC4", "Soukaina L.", "bike", "Casablanca", "c", -0.015, -0.0102, "available", 0, 400, 4.9, 61],
    ["DC5", "Rachid O.", "van", "Casablanca", "r", 0.004, 0.003, "available", 0, 5000, 4.6, 203],
    ["DC6", "Ayoub K.", "car", "Casablanca", "r", -0.009, 0.006, "busy", 40, 2500, 4.8, 77],
    ["DM1", "Zakaria F.", "moto", "Marrakech", "r", 0.003, 0.002, "available", 0, 1200, 4.9, 184],
    ["DM2", "Hajar B.", "moto", "Marrakech", "c", 0.004, -0.003, "available", 0, 700, 4.7, 59],
    ["DM3", "Omar E.", "car", "Marrakech", "c", -0.012, 0.008, "busy", 15, 2000, 4.8, 122],
    ["DF1", "Yassine M.", "moto", "Fès", "r", 0.0025, 0.004, "available", 0, 1000, 4.8, 90],
    ["DF2", "Kawtar S.", "car", "Fès", "c", -0.006, 0.002, "available", 0, 1800, 4.9, 134],
    ["DR1", "Anas H.", "moto", "Rabat", "c", 0.003, 0.0025, "available", 0, 900, 4.8, 140],
    ["DR2", "Nora J.", "car", "Rabat", "r", -0.004, 0.005, "busy", 20, 2200, 4.7, 66],
    ["DT1", "Bilal Z.", "moto", "Tanger", "c", 0.0035, -0.002, "available", 0, 1000, 4.8, 73],
    ["DA1", "Saïd N.", "moto", "Agadir", "c", -0.003, 0.0045, "available", 0, 900, 4.7, 58],
    ["DK1", "Ilyas D.", "moto", "Meknès", "c", 0.002, 0.003, "available", 0, 800, 4.8, 44],
    ["DO1", "Mounir C.", "car", "Oujda", "c", -0.0025, 0.004, "available", 0, 1500, 4.6, 39],
  ].map(([id, name, vehicle, city, near, dLat, dLng, status, busy, guarantee, rating, deliveries], i) => {
    const base = near === "r" ? CITY_POINTS[city].relay.slice(1) : CITY_POINTS[city].center;
    return { id, name, vehicle, city, lat: base[0] + dLat, lng: base[1] + dLng, status, busy, guarantee, rating, deliveries, phone: `+212 600 00${String(i + 10).padStart(2, "0")} 11` };
  });
  const demoCourier = (cid) => DEMO_COURIERS.find((c) => c.id === cid);
  function demoUsed(cid) {
    return demo()
      .orders.filter((o) => !["cancelled", "delivered"].includes(o.status))
      .reduce((s, o) => s + o.legs.filter((l) => l.courier?.id === cid && ACTIVE.includes(l.status)).length * riskOf(o), 0);
  }
  function demoCandidates(o, leg) {
    const risk = riskOf(o);
    const list = DEMO_COURIERS.filter((c) => c.city === leg.city && c.status !== "offline").map((c) => {
      const km = kmBetween(leg.startLat, leg.startLng, c.lat, c.lng);
      return { id: c.id, name: c.name, vehicle: c.vehicle, status: c.status, busyMinutes: c.busy, km: round2(km), etaMinutes: etaOf(km, c.vehicle, c.busy), lat: c.lat, lng: c.lng, guaranteeOk: c.guarantee - demoUsed(c.id) >= risk, verified: true, rating: c.rating, reviews: 12, deliveries: c.deliveries };
    });
    return list.sort((a, b) => (o.urgent ? a.etaMinutes - b.etaMinutes || a.km - b.km : a.km - b.km || a.etaMinutes - b.etaMinutes));
  }
  function buildLegs(mode, shop, toCity, address) {
    const origin = CITY_POINTS[shop.city],
      dest = CITY_POINTS[toCity];
    const fees = legFees(mode, shop.city, toCity);
    const shopLabel = shop.address ? `${shop.name} · ${shop.address}` : shop.name;
    const clientLabel = `${address}, ${toCity}`;
    const plan =
      mode === "instant"
        ? [["local", shop.city, shopLabel, clientLabel, shop.lat, shop.lng]]
        : mode === "warehouse"
          ? [["local", shop.city, origin.warehouse[0], clientLabel, origin.warehouse[1], origin.warehouse[2]]]
          : [
              ["local", shop.city, shopLabel, `${origin.relay[0]}, ${shop.city}`, shop.lat, shop.lng],
              ["intercity", shop.city, `${origin.relay[0]}, ${shop.city}`, `${dest.relay[0]}, ${toCity}`, origin.relay[1], origin.relay[2]],
              ["local", toCity, `${dest.relay[0]}, ${toCity}`, clientLabel, dest.relay[1], dest.relay[2]],
            ];
    return plan.map(([kind, city, start, end, lat, lng], i) => ({ id: rid("SL", 8), seq: i + 1, kind, city, start, end, startLat: lat, startLng: lng, fee: fees[i], status: "open", courier: null, code: code4() }));
  }
  /* Demo drivers answer and move on by themselves; payouts fall due 24 h after delivery. */
  function demoTick() {
    if (SERVER) return false;
    const d = demo(),
      now = Date.now();
    let changed = false;
    d.orders.forEach((o) => {
      if (["cancelled", "delivered"].includes(o.status)) return;
      o.legs.forEach((l, i) => {
        if (!l.courier || !demoCourier(l.courier.id)) return;
        const since = now - (l.t || 0),
          prev = o.legs[i - 1];
        if (l.status === "requested" && since > 4000) {
          Object.assign(l, { status: "accepted", t: now });
          l.courier.phone = demoCourier(l.courier.id).phone;
          notify("shopJobAccepted", `${l.courier.name} · #${o.id}`, "shop-order/" + o.id);
          changed = true;
        } else if (l.status === "accepted" && since > 6000 && (!prev || prev.status === "picked_up")) {
          Object.assign(l, { status: "picked_up", t: now });
          if (prev) Object.assign(prev, { status: "done", doneAt: new Date().toISOString() });
          o.status = "in_progress";
          notify("shopPickedUp", `${l.courier.name} · ${l.start}`, "shop-order/" + o.id);
          changed = true;
        } else if (l.status === "picked_up" && i === o.legs.length - 1 && since > 8000) {
          Object.assign(l, { status: "done", doneAt: new Date().toISOString() });
          Object.assign(o, { status: "delivered", deliveredAt: new Date().toISOString() });
          if (o.cod > 0) Object.assign(o, { payoutStatus: "pending", payoutDueAt: new Date(now + P.payoutHours * 3600000).toISOString() });
          notify("shopDelivered", `#${o.id} · ${o.clientName}`, "shop-order/" + o.id);
          changed = true;
        }
      });
    });
    d.orders.forEach((o) => {
      if (o.payoutStatus === "pending" && Date.parse(o.payoutDueAt) <= now) changed = demoSettle(o) || changed;
    });
    if (changed) persist();
    return changed;
  }
  function demoSettle(o) {
    state.balance = round2(state.balance + Number(o.cod));
    transaction("shopPayoutTx", Number(o.cod), "#" + o.id);
    Object.assign(o, { payoutStatus: "paid", paidAt: new Date().toISOString() });
    notify("shopPayout", `${money(o.cod)} · #${o.id}`, "shop-order/" + o.id);
    return true;
  }
  const demoVerified = () => ["id", "photo", "phone"].every((k) => state.verification[k] === "verified");
  function demoCourierOut() {
    const c = demo().courier;
    if (!c) return null;
    const busyLeft = c.status === "busy" && c.busyUntil > Date.now() ? Math.ceil((c.busyUntil - Date.now()) / 60000) : 0;
    const used = demo()
      .jobs.filter((j) => ACTIVE.includes(j.status))
      .reduce((s, j) => s + riskOf(j), 0);
    return { ...c, status: c.status === "busy" && !busyLeft ? "available" : c.status, busyMinutes: busyLeft, guaranteeUsed: used, guaranteeFree: Math.max(0, round2(c.guarantee - used)) };
  }
  function demoJobs(city) {
    const c = CITY_POINTS[city].center,
      at = new Date().toISOString();
    const job = (shopName, start, dLat, dLng, content, value, cod, urgent, client) => ({
      id: rid("SL", 8), orderId: rid("SO"), seq: 1, legs: 1, kind: "local", mode: "instant", city, start: `${shopName} · ${start}`, end: `${client[2]}, ${city}`,
      startLat: c[0] + dLat, startLng: c[1] + dLng, status: "requested", content, value, cod, urgent, earn: netOfFee(P.localFee), fee: P.localFee, isLast: true,
      shopName, shopPhone: "+212 600 000 201", clientName: client[0], clientPhone: client[1], clientAddress: client[2], requestedAt: at, demoPickupCode: code4(), demoClientCode: code4(),
    });
    return [
      job("Boutique Zina", "rue Tarik Ibn Ziad", 0.004, -0.003, "Caftan brodé", 450, 450, false, ["Leila A.", "+212 600 000 202", "8 rue Al Massira"]),
      job("Épicerie fine Atlas", "boulevard Zerktouni", -0.006, 0.004, "Épices et huile d’argan", 180, 0, true, ["Karim S.", "+212 600 000 203", "21 avenue des FAR"]),
    ];
  }
  const fail = (detail) => {
    throw { detail };
  };

  const demoOps = {
    async saveShop(d) {
      const prev = demo().shop;
      demo().shop = { ...prev, ...d, lat: d.lat ?? CITY_POINTS[d.city].center[0], lng: d.lng ?? CITY_POINTS[d.city].center[1], gps: d.lat != null };
      persist();
    },
    async createOrder(d) {
      const shop = demo().shop || fail("shop_required");
      const mode = d.toCity !== shop.city ? "relay" : d.mode === "warehouse" ? "warehouse" : "instant";
      if (mode === "relay" && !roadKm(shop.city, d.toCity)) fail("no_road");
      const legs = buildLegs(mode, shop, d.toCity, d.clientAddress);
      const fee = legs.reduce((s, l) => s + l.fee, 0);
      if (state.balance < fee) fail("insufficient_balance");
      const o = { ...d, id: rid("SO"), mode, fromCity: shop.city, fee, status: "open", payoutStatus: "none", createdAt: new Date().toISOString(), trackToken: rid("", 16), clientCode: code4(), legs };
      state.balance = round2(state.balance - fee);
      transaction("shopFeeTx", -fee, "#" + o.id);
      demo().orders.unshift(o);
      persist();
      return o;
    },
    async request(oid, seq, cid) {
      const o = demo().orders.find((x) => x.id === oid) || fail("order_not_found");
      if (["cancelled", "delivered"].includes(o.status)) fail("order_closed");
      const leg = o.legs[seq - 1];
      if (leg.status !== "open") fail("leg_not_open");
      const c = demoCandidates(o, leg).find((x) => x.id === cid) || fail("courier_not_available");
      if (!c.guaranteeOk) fail("guarantee_too_low");
      Object.assign(leg, { status: "requested", courier: { id: c.id, name: c.name, vehicle: c.vehicle }, t: Date.now() });
      persist();
    },
    async withdraw(oid, seq) {
      const leg = demo().orders.find((x) => x.id === oid)?.legs[seq - 1];
      if (!leg || !["requested", "accepted"].includes(leg.status)) fail("cannot_withdraw");
      Object.assign(leg, { status: "open", courier: null, t: 0 });
      persist();
    },
    async cancel(oid) {
      const o = demo().orders.find((x) => x.id === oid);
      if (!o || ["cancelled", "delivered"].includes(o.status) || o.legs.some((l) => ["picked_up", "done"].includes(l.status))) fail("cannot_cancel");
      o.legs.forEach((l) => (l.status = "cancelled"));
      o.status = "cancelled";
      state.balance = round2(state.balance + o.fee);
      transaction("shopRefundTx", o.fee, "#" + o.id);
      persist();
    },
    async payoutNow(oid) {
      const o = demo().orders.find((x) => x.id === oid);
      if (o?.payoutStatus === "pending") demoSettle(o);
      persist();
    },
    async saveCourier(d) {
      const c = demo().courier;
      if (c && c.city !== d.city && demo().jobs.some((j) => ACTIVE.includes(j.status) && j.status !== "requested")) fail("jobs_in_progress");
      const center = CITY_POINTS[d.city].center;
      demo().courier = { status: "offline", busyUntil: 0, guarantee: 0, ...c, ...d, lat: d.lat ?? center[0], lng: d.lng ?? center[1], gps: d.lat != null };
      if (c && c.city !== d.city) {
        demo().jobs = demo().jobs.filter((j) => j.status !== "requested");
        demo().seeded = false;
      }
      persist();
    },
    async status(s, minutes = 0) {
      const c = demo().courier || fail("courier_required");
      if (s !== "offline" && !demoVerified()) fail("courier_not_verified");
      Object.assign(c, { status: s, busyUntil: s === "busy" ? Date.now() + minutes * 60000 : 0 });
      // First time online: two shops of the city offer jobs (demo).
      if (s !== "offline" && !demo().seeded) {
        demo().jobs.unshift(...demoJobs(c.city));
        demo().seeded = true;
        notify("shopJobRequest", demo().jobs[0].start, "courier-job/" + demo().jobs[0].id);
      }
      persist();
    },
    async position(lat, lng) {
      Object.assign(demo().courier || fail("courier_required"), { lat, lng, gps: true });
      persist();
    },
    async lock(amount) {
      const c = demo().courier || fail("courier_required");
      if (state.balance < amount) fail("insufficient_balance");
      state.balance = round2(state.balance - amount);
      c.guarantee = round2(c.guarantee + amount);
      transaction("guaranteeLockTx", -amount);
      persist();
    },
    async release(amount) {
      const c = demo().courier || fail("courier_required");
      if (amount > demoCourierOut().guaranteeFree) fail("guarantee_in_use");
      state.balance = round2(state.balance + amount);
      c.guarantee = round2(c.guarantee - amount);
      transaction("guaranteeReleaseTx", amount);
      persist();
    },
    async accept(jid) {
      const j = demo().jobs.find((x) => x.id === jid) || fail("job_not_found");
      if (j.status !== "requested") fail("not_requested");
      if (!demoVerified()) fail("courier_not_verified");
      const c = demoCourierOut();
      if (c.guaranteeUsed > c.guarantee) fail("guarantee_too_low"); // includes this job
      j.status = "accepted";
      persist();
    },
    async decline(jid) {
      demo().jobs = demo().jobs.filter((x) => x.id !== jid || !["requested", "accepted"].includes(x.status));
      persist();
    },
    async pickup(jid, code) {
      const j = demo().jobs.find((x) => x.id === jid) || fail("job_not_found");
      if (j.status !== "accepted") fail("not_accepted");
      if (code !== j.demoPickupCode) fail("wrong_code");
      j.status = "picked_up";
      persist();
    },
    async deliver(jid, code) {
      const j = demo().jobs.find((x) => x.id === jid) || fail("job_not_found");
      if (j.status !== "picked_up") fail("not_picked_up");
      if (code !== j.demoClientCode) fail("wrong_code");
      Object.assign(j, { status: "done", doneAt: new Date().toISOString() });
      state.balance = round2(state.balance + j.earn);
      transaction("earning", j.earn, "#" + j.orderId);
      if (j.cod > 0) {
        state.balance = round2(state.balance - j.cod);
        transaction("codCollectedTx", -j.cod, "#" + j.orderId);
      }
      persist();
    },
  };

  /* ---------- Backend: cached reads, re-rendered when the data changes ---------- */
  const SV = { shop: undefined, orders: [], courier: undefined, jobs: [], verified: false, earnings: {}, at: {}, json: {}, busy: {}, err: {}, cand: {}, track: {} };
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
  const loadShop = (force) =>
    load("shop", "/api/me/shop", (r) => {
      SV.shop = r.shop;
      SV.orders = r.orders;
      Object.assign(P, r.pricing);
    }, 8000, force);
  const loadCourier = (force) =>
    load("courier", "/api/me/courier", (r) => {
      SV.courier = r.courier;
      SV.jobs = r.jobs;
      SV.verified = r.verified;
      SV.earnings = r.earnings;
      Object.assign(P, r.pricing);
    }, 8000, force);
  const loadCandidates = (o, leg, force) =>
    load("cand:" + leg.id, `/api/shop/orders/${encodeURIComponent(o.id)}/legs/${leg.seq}/couriers`, (r) => (SV.cand[leg.id] = r.couriers), 15000, force);
  const loadTrack = (token) => load("track:" + token, `/api/track/${encodeURIComponent(token)}`, (r) => (SV.track[token] = r.order), 10000);
  function later(promise) {
    promise.then((changed) => changed && rerender()).catch(() => {});
  }
  function rerender() {
    if (!$("#modal").hidden || isTyping()) return;
    render();
  }
  const upsert = (o) => {
    const i = SV.orders.findIndex((x) => x.id === o.id);
    if (i >= 0) SV.orders[i] = o;
    else SV.orders.unshift(o);
  };
  const serverOps = {
    async saveShop(d) {
      await api("/api/me/shop", { method: "PUT", body: d });
      await loadShop(true);
    },
    async createOrder(d) {
      const r = await api("/api/shop/orders", { method: "POST", body: d });
      upsert(r.order);
      await window.GJ.refresh();
      return r.order;
    },
    async request(oid, seq, cid) {
      const r = await api(`/api/shop/orders/${encodeURIComponent(oid)}/legs/${seq}/request`, { method: "POST", body: { courierId: cid } });
      upsert(r.order);
    },
    async withdraw(oid, seq) {
      const r = await api(`/api/shop/orders/${encodeURIComponent(oid)}/legs/${seq}/withdraw`, { method: "POST" });
      upsert(r.order);
      r.order.legs.forEach((l) => delete SV.at["cand:" + l.id]);
    },
    async cancel(oid) {
      upsert((await api(`/api/shop/orders/${encodeURIComponent(oid)}/cancel`, { method: "POST" })).order);
      await window.GJ.refresh();
    },
    async payoutNow() {},
    async saveCourier(d) {
      await api("/api/me/courier", { method: "PUT", body: d });
      await loadCourier(true);
    },
    async status(s, minutes = 0) {
      await api("/api/me/courier/status", { method: "POST", body: { status: s, minutes } });
      await loadCourier(true);
    },
    async position(lat, lng) {
      await api("/api/me/courier/position", { method: "POST", body: { lat, lng } });
      await loadCourier(true);
    },
    async lock(amount) {
      await api("/api/me/courier/guarantee", { method: "POST", body: { amount } });
      await Promise.all([loadCourier(true), window.GJ.refresh()]);
    },
    async release(amount) {
      await api("/api/me/courier/guarantee/release", { method: "POST", body: { amount } });
      await Promise.all([loadCourier(true), window.GJ.refresh()]);
    },
    async accept(jid) {
      await api(`/api/courier/legs/${encodeURIComponent(jid)}/accept`, { method: "POST" });
      await loadCourier(true);
    },
    async decline(jid) {
      await api(`/api/courier/legs/${encodeURIComponent(jid)}/decline`, { method: "POST" });
      await loadCourier(true);
    },
    async pickup(jid, code) {
      await api(`/api/courier/legs/${encodeURIComponent(jid)}/pickup`, { method: "POST", body: { code } });
      await Promise.all([loadCourier(true), window.GJ.refresh()]);
    },
    async deliver(jid, code) {
      await api(`/api/courier/legs/${encodeURIComponent(jid)}/deliver`, { method: "POST", body: { code } });
      await Promise.all([loadCourier(true), window.GJ.refresh()]);
    },
  };
  const ops = SERVER ? serverOps : demoOps;
  /* Runs an operation; on error explains it (or offers a top-up when the balance is too low). */
  async function run(fn, okKey) {
    try {
      const r = await fn();
      if (okKey) toast(t(okKey));
      return r ?? true;
    } catch (e) {
      if (e?.detail === "insufficient_balance") {
        modal(`<h2>${t("err_insufficient_balance")}</h2><div class="payment-row"><span>${t("yourBalance")}</span><b>${money(state.balance)}</b></div><div class="detail-actions"><button class="btn" data-action="topup">${icon("plus")}${t("topup")}</button><button class="btn outline" data-action="close">${t("cancel")}</button></div>`);
        return null;
      }
      toast(COPY["err_" + e?.detail] ? t("err_" + e.detail) : t("err_error"));
      return null;
    }
  }

  /* ---------- What the screens read ---------- */
  function merchantData() {
    if (!SERVER) return { shop: demo().shop, orders: demo().orders };
    later(loadShop());
    return { shop: SV.shop, orders: SV.orders, loading: SV.shop === undefined && !SV.err.shop, error: SV.shop === undefined && SV.err.shop };
  }
  function courierData() {
    if (!SERVER) {
      const done = demo().jobs.filter((j) => j.status === "done"),
        month = today().slice(0, 7);
      const sum = (l) => round2(l.reduce((s, j) => s + Number(j.earn), 0));
      return { courier: demoCourierOut(), jobs: demo().jobs, verified: demoVerified(), earnings: { total: sum(done), month: sum(done.filter((j) => String(j.doneAt).startsWith(month))), count: done.length } };
    }
    later(loadCourier());
    return { courier: SV.courier, jobs: SV.jobs, verified: SV.verified, earnings: SV.earnings, loading: SV.courier === undefined && !SV.err.courier, error: SV.courier === undefined && SV.err.courier };
  }
  function candidatesFor(o, leg) {
    if (!SERVER) return demoCandidates(o, leg);
    later(loadCandidates(o, leg));
    return SV.cand[leg.id] ?? null;
  }
  function trackData(token) {
    if (!SERVER) {
      const o = demo().orders.find((x) => x.trackToken === token);
      if (!o) return null;
      return {
        id: o.id, shopName: demo().shop?.name || "", mode: o.mode, fromCity: o.fromCity, toCity: o.toCity, status: o.status, code: o.status !== "delivered" ? o.clientCode : null, cod: o.cod, createdAt: o.createdAt, deliveredAt: o.deliveredAt,
        legs: o.legs.map((l) => ({ seq: l.seq, kind: l.kind, start: l.start, end: l.end, status: l.status, courier: l.courier && ["accepted", "picked_up", "done"].includes(l.status) ? { name: l.courier.name, vehicle: l.courier.vehicle } : null })),
      };
    }
    later(loadTrack(token));
    if (SV.err["track:" + token]) return null;
    return SV.track[token];
  }
  const pickupCodeOf = (leg) => (SERVER ? leg.pickupCode : leg.seq === 1 && ["requested", "accepted"].includes(leg.status) ? leg.code : null);

  /* =====================================================================
     Building blocks
     ===================================================================== */
  const STAGE_CLASS = { toAssign: "pending", waiting: "awaiting", coming: "accepted", onTheWay: "transit", delivered: "delivered", cancelled: "cancelled" };
  const LEG_CLASS = { open: "pending", requested: "awaiting", accepted: "accepted", picked_up: "transit", done: "delivered", cancelled: "cancelled" };
  function stageOf(o) {
    if (o.status === "cancelled" || o.status === "delivered") return o.status;
    if (o.status === "in_progress") return "onTheWay";
    return { open: "toAssign", requested: "waiting", accepted: "coming" }[o.legs[0]?.status] || "toAssign";
  }
  const stageBadge = (o) => `<span class="badge status-${STAGE_CLASS[stageOf(o)]}">${t("so_" + stageOf(o))}</span>`;
  const legBadge = (s) => `<span class="badge status-${LEG_CLASS[s] || "pending"}">${t("leg_" + s)}</span>`;
  const modeIcon = (m) => ({ instant: "moto", warehouse: "warehouse", relay: "route" })[m] || "box";
  function legKey(mode, seq) {
    if (mode === "instant") return "legShopClient";
    if (mode === "warehouse") return "legWarehouseClient";
    return ["legToExit", "legIntercity", "legToClient"][seq - 1] || "legToClient";
  }
  const fromTo = (a, b) => `<span class="so-fromto"><span>${esc(a)}</span>${icon("arrow", "flip")}<span>${esc(b)}</span></span>`;
  function loadingView(error, retryAction) {
    return panel(error ? `<div class="empty">${icon("alert")}<p>${t(error.detail === "network" ? "err_network" : "err_error")}</p><button class="btn outline" data-action="${retryAction}">${t("retry")}</button></div>` : `<p class="muted so-loading" role="status">${t("loadingShop")}</p>`);
  }
  function spaceBanner(kind, title) {
    const shop = kind === "shop";
    return `<section class="space-hero ${kind}"><div><span class="eyebrow">GOTRAJET · ${t(shop ? "asMerchant" : "asCourier")}</span><h1>${esc(title)}</h1><p>${t(shop ? "merchantSpaceSub" : "courierSpaceSub")}</p></div><div class="space-hero-actions">${shop ? btn(icon("plus") + t("navNewDelivery"), "shop-new", "") : ""}<button type="button" class="btn ghost" data-action="switch-space" data-value="${shop ? "courier" : "shop"}">${icon(shop ? "moto" : "store")}${t(shop ? "courierSpace" : "merchantSpace")}</button></div></section>`;
  }
  const geoField = (gps, city) =>
    `<input type="hidden" name="lat"><input type="hidden" name="lng"><div class="so-geo"><button type="button" class="btn outline" data-action="geo-fill">${icon("pin")}${t("useMyPosition")}</button><small class="muted" data-geo-status>${gps ? t("positionGps") : fill("positionCity", { city: esc(city || CITIES[0]) })}</small></div>`;

  /* ---------- Merchant ---------- */
  function shopForm(shop) {
    return `<form id="shop-form" class="so-form"><div class="form-grid">${field(t("shopName"), "name", shop?.name || "", "text", 'required minlength="2" maxlength="80" autocomplete="organization"')}${cityField(t("city"), "city", shop?.city || "Casablanca")}${field(t("shopAddress"), "address", shop?.address || "", "text", 'maxlength="200" autocomplete="street-address"')}${field(t("shopPhone"), "phone", shop?.phone || "", "tel", 'maxlength="30" autocomplete="tel"')}</div>${geoField(shop?.gps || (shop && SERVER), shop?.city)}<button class="btn wide">${icon("check")}${t("saveShop")}</button></form>`;
  }
  function shopSetup() {
    return head("shopSetupTitle", t("shopSetupSub")) + `<div class="so-setup">${panel(shopForm(null))}${modesPanel()}</div>` + localNote();
  }
  function modesPanel() {
    return panel(
      `<h2>${t("modesTitle")}</h2><ul class="so-modes">${["instant", "warehouse", "relay"].map((m) => `<li><span class="so-mode-icon">${icon(modeIcon(m))}</span><div><b>${t("mode_" + m)}</b><small>${t("mode_" + m + "Sub")}</small></div></li>`).join("")}</ul>`,
    );
  }
  function moneyPanel() {
    return panel(
      `<h2>${t("moneyTitle")}</h2><ul class="so-facts"><li>${icon("card")}<span>${t("moneyFee")}</span></li><li>${icon("clock")}<span>${fill("moneyCod", { hours: nf(P.payoutHours) })}</span></li><li>${icon("wallet")}<span>${fill("moneyCommission", { rate: pct(P.commissionRate) })}</span></li></ul>`,
    );
  }
  function orderRow(o) {
    return `<a class="so-row" href="#shop-order/${esc(o.id)}"><span class="so-row-icon">${icon(modeIcon(o.mode))}</span><span class="so-row-main"><b>${esc(o.clientName)} · ${esc(o.toCity)}</b><small>#${esc(o.id)} · ${t("mode_" + o.mode)} · ${esc(o.content)}</small></span><span class="so-row-end">${stageBadge(o)}${Number(o.cod) ? `<small>${money(o.cod)}</small>` : ""}</span></a>`;
  }
  function merchantSpace() {
    const d = merchantData();
    if (d.loading || d.error) return loadingView(d.error, "shop-retry");
    if (!d.shop) return shopSetup();
    const month = today().slice(0, 7),
      stages = d.orders.map(stageOf);
    const pending = round2(d.orders.filter((o) => o.payoutStatus === "pending").reduce((s, o) => s + Number(o.cod), 0));
    return (
      spaceBanner("shop", d.shop.name) +
      `<div class="kpi-grid">${kpi("alert", stages.filter((s) => s === "toAssign").length, t("kpiToAssign"), stages.includes("toAssign") ? "alert" : "")}${kpi("moto", stages.filter((s) => ["waiting", "coming", "onTheWay"].includes(s)).length, t("kpiOnTheWay"), "blue")}${kpi("check", d.orders.filter((o) => o.status === "delivered" && String(o.deliveredAt || "").startsWith(month)).length, t("kpiDeliveredMonth"), "green")}${kpi("wallet", money(pending), t("kpiPayoutPending"), "orange")}</div>` +
      `<div class="space-columns"><div>${panel(
        `<div class="section-heading"><h2>${t("recentDeliveries")}</h2><a class="text-link" href="#shop-orders">${t("seeAll")}${icon("arrow", "flip")}</a></div>${d.orders.length ? `<div class="so-rows">${d.orders.slice(0, 6).map(orderRow).join("")}</div>` : `<div class="empty">${icon("box")}<p>${t("noDeliveryYet")}</p>${btn(icon("plus") + t("navNewDelivery"), "shop-new", "")}</div>`}`,
      )}</div><div>${panel(`<div class="section-heading"><h2>${icon("store")} ${esc(d.shop.name)}</h2><button class="text-link" data-action="edit-shop">${t("editShop")}</button></div>${infoList([["city", esc(d.shop.city)], ["shopAddress", esc(d.shop.address || "—")], ["shopPhone", d.shop.phone ? telLink(d.shop.phone) : "—"]])}`)}${modesPanel()}${moneyPanel()}</div></div>` +
      localNote()
    );
  }
  let orderTab = "soTabActive";
  function ordersPage() {
    const d = merchantData();
    if (d.loading || d.error) return loadingView(d.error, "shop-retry");
    if (!d.shop) return shopSetup();
    const group = { soTabActive: ["open", "in_progress"], soTabDelivered: ["delivered"], soTabCancelled: ["cancelled"] }[orderTab];
    const list = d.orders.filter((o) => group.includes(o.status));
    return head("navOrders", t("merchantSpaceSub"), btn(icon("plus") + t("navNewDelivery"), "shop-new", "")) + tabs(["soTabActive", "soTabDelivered", "soTabCancelled"], orderTab, "so-tab") + (list.length ? panel(`<div class="so-rows">${list.map(orderRow).join("")}</div>`) : empty(btn(t("navNewDelivery"), "shop-new"))) + localNote();
  }

  let orderDraft = null;
  function feeSummary(shop, toCity, mode) {
    const m = toCity !== shop.city ? "relay" : mode;
    const fees = legFees(m, shop.city, toCity),
      total = fees.reduce((a, b) => a + b, 0);
    return `<h3>${t("feeSummary")}</h3>${fees.map((f, i) => `<div class="payment-row"><span>${fees.length > 1 ? fill("stepLabel", { n: i + 1, total: fees.length }) + " · " : ""}${t(legKey(m, i + 1))}</span><b>${money(f)}</b></div>`).join("")}<div class="payment-row total"><span>${t("total")}</span><strong>${money(total)}</strong></div><div class="payment-row"><span>${t("yourBalance")}</span><b>${money(state.balance)}</b></div>${state.balance < total ? `<div class="notice">${t("err_insufficient_balance")} <button type="button" class="text-link" data-action="topup">${t("topup")}</button></div>` : ""}<small class="muted">${fill("moneyCommission", { rate: pct(P.commissionRate) })}</small>`;
  }
  function modeBlock(shop, toCity, mode) {
    if (toCity !== shop.city) return `<div class="notice so-relay-note">${icon("route")}<span><b>${t("mode_relay")}</b> · ${t("relayAuto")}<small class="block">${t("mode_relaySub")}</small></span></div>`;
    return `<fieldset class="so-mode-pick"><legend>${t("deliveryMode")}</legend>${["instant", "warehouse"].map((m) => `<label class="payment-option"><input type="radio" name="mode" value="${m}" ${mode === m ? "checked" : ""}>${icon(modeIcon(m))}<span>${t("mode_" + m)}<small class="block">${t("mode_" + m + "Sub")}</small></span></label>`).join("")}</fieldset>`;
  }
  function newOrderPage() {
    const d = merchantData();
    if (d.loading || d.error) return loadingView(d.error, "shop-retry");
    if (!d.shop) return shopSetup();
    const f = (orderDraft ??= { clientName: "", clientPhone: "", clientAddress: "", toCity: d.shop.city, content: "", value: "", cod: "", mode: "instant", urgent: false });
    return (
      head("newDeliveryTitle", t("newDeliverySub")) +
      `<form id="shop-order-form" class="so-new"><div class="so-new-main">${panel(
        `<h2>${icon("user")} ${t("clientSection")}</h2><div class="form-grid">${field(t("clientName"), "clientName", f.clientName, "text", 'required minlength="2" maxlength="80" autocomplete="off"')}${field(t("clientPhone"), "clientPhone", f.clientPhone, "tel", 'required minlength="6" maxlength="30" autocomplete="off"')}${field(t("clientAddress"), "clientAddress", f.clientAddress, "text", 'required minlength="3" maxlength="200" autocomplete="off"')}${cityField(t("clientCity"), "toCity", f.toCity)}</div>`,
      )}${panel(
        `<h2>${icon("box")} ${t("goodsSection")}</h2><label class="form-label">${t("goodsContent")}<textarea name="content" required minlength="2" maxlength="200" rows="2" data-risk="so-risk">${esc(f.content)}</textarea></label><div id="so-risk">${riskBox(f.content)}</div><div class="form-grid">${field(t("goodsValue"), "value", f.value, "number", 'required min="0" max="50000" step="1" inputmode="numeric"')}<label class="form-label">${t("goodsCod")}<input name="cod" type="number" value="${esc(f.cod)}" min="0" max="50000" step="1" inputmode="numeric" aria-describedby="so-cod-hint"><small id="so-cod-hint" class="muted">${t("goodsCodHint")}</small></label></div>`,
      )}${panel(`<div id="so-mode">${modeBlock(d.shop, f.toCity, f.mode)}</div><label class="check-label"><input type="checkbox" name="urgent" ${f.urgent ? "checked" : ""}>${t("urgentLabel")}</label>`)}</div><aside class="so-new-side">${panel(`<div id="so-fee">${feeSummary(d.shop, f.toCity, f.mode)}</div><button class="btn wide">${icon("moto")}${t("payAndFind")}</button>`, "so-sticky")}</aside></form>` +
      localNote()
    );
  }

  /* Drivers around the starting point, drawn to scale (square-root rings so near drivers stay readable). */
  function radar(leg, list) {
    const S = 320,
      c = S / 2,
      R = 140;
    const maxKm = Math.max(0.5, ...list.map((x) => x.km));
    const scale = (km) => R * Math.sqrt(Math.min(km, maxKm) / maxKm);
    const rings = [0.5, 1, 2, 5, 10, 25].filter((k) => k < maxKm).slice(-3).concat([maxKm]);
    const kx = Math.cos((leg.startLat * Math.PI) / 180);
    const dots = list
      .map((x, i) => {
        const dx = (x.lng - leg.startLng) * kx,
          dy = x.lat - leg.startLat,
          len = Math.hypot(dx, dy) || 1,
          r = scale(x.km);
        const px = c + (r * dx) / len,
          py = c - (r * dy) / len;
        return `<g class="radar-dot ${x.status}${x.guaranteeOk ? "" : " blocked"}"><circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="13"/><text x="${px.toFixed(1)}" y="${(py + 4).toFixed(1)}" text-anchor="middle">${i + 1}</text><title>${esc(x.name)} · ${esc(fmtKm(x.km))}</title></g>`;
      })
      .join("");
    return `<figure class="radar"><svg viewBox="0 0 ${S} ${S}" role="img" aria-label="${esc(t("viewMap"))}">${rings.map((k) => `<circle class="radar-ring" cx="${c}" cy="${c}" r="${scale(k).toFixed(1)}"/><text class="radar-label" x="${c}" y="${(c - scale(k) + 12).toFixed(1)}" text-anchor="middle">${esc(fmtKm(k))}</text>`).join("")}<circle class="radar-origin" cx="${c}" cy="${c}" r="7"/>${dots}</svg><figcaption>${icon("pin")}${fill("mapCaption", { place: esc(leg.start) })}</figcaption></figure>`;
  }
  let dispatchView = "list",
    availableOnly = false;
  function statusChip(c) {
    if (c.status === "busy") return `<span class="chip chip-busy">${icon("clock")}${fill("courierBusyFor", { n: nf(c.busyMinutes) })}</span>`;
    if (c.status === "offline") return `<span class="chip">${t("courierOffline")}</span>`;
    return `<span class="chip chip-trust">${icon("check")}${t("courierAvailable")}</span>`;
  }
  function candRow(o, leg, c, i) {
    return `<li class="cand ${c.guaranteeOk ? "" : "is-blocked"}"><span class="cand-rank" aria-hidden="true">${i + 1}</span>${avatar(c.name)}<div class="cand-main"><b>${esc(c.name)}</b><small>${icon(c.vehicle === "car" || c.vehicle === "van" ? "car" : "moto")}${vehicleText(c.vehicle)}${c.rating ? ` · ${icon("star")}${nf(c.rating, { maximumFractionDigits: 1 })}` : ""} · ${fill("deliveriesN", { n: nf(c.deliveries || 0) })}</small><div class="chip-row">${statusChip(c)}<span class="chip chip-trust">${icon("shield")}${t("idVerified")}</span><span class="chip ${c.guaranteeOk ? "" : "chip-warn"}">${icon(c.guaranteeOk ? "check" : "alert")}${t(c.guaranteeOk ? "guaranteeOk" : "guaranteeLow")}</span></div></div><div class="cand-dist"><b>${fmtKm(c.km)}</b><small>${fmtMin(c.etaMinutes)}</small></div><button class="btn ${c.guaranteeOk ? "" : "outline"}" data-action="pick-courier" data-value="${esc(o.id)}|${leg.seq}|${esc(c.id)}" ${c.guaranteeOk ? "" : "disabled"} aria-label="${esc(t("chooseDriver") + " · " + c.name)}">${t("chooseDriver")}</button></li>`;
  }
  function dispatcher(o, leg) {
    const list = candidatesFor(o, leg);
    if (list === null) return `<p class="muted so-loading" role="status">${t("loadingShop")}</p>`;
    const shown = availableOnly ? list.filter((c) => c.status === "available") : list;
    const bar = `<div class="dispatch-bar"><span class="muted">${icon("radar")}${t(o.urgent ? "fastestFirst" : "nearestFirst")}</span><label class="check-label"><input type="checkbox" data-shop-filter ${availableOnly ? "checked" : ""}>${t("availableOnly")}</label><div class="so-views" role="group" aria-label="${esc(t("viewMap"))}">${["list", "map"].map((v) => `<button type="button" class="${dispatchView === v ? "active" : ""}" aria-pressed="${dispatchView === v}" data-action="dispatch-view" data-value="${v}">${icon(v === "list" ? "list" : "radar")}${t(v === "list" ? "viewList" : "viewMap")}</button>`).join("")}</div></div>`;
    if (!shown.length) return bar + `<div class="empty-alert">${icon("alert")}<p>${t("noDriverNear")}</p></div>`;
    return bar + (dispatchView === "map" ? radar(leg, shown) : "") + `<ol class="cand-list">${shown.map((c, i) => candRow(o, leg, c, i)).join("")}</ol>` + (SERVER ? "" : `<p class="map-note">${t("demoCouriers")}</p>`);
  }
  function legCourier(leg) {
    const c = leg.courier;
    if (!c) return "";
    return `<div class="cand-picked">${avatar(c.name)}<span><b>${esc(c.name)}</b><small>${vehicleText(c.vehicle)}${c.phone ? " · " + telLink(c.phone) : ""}</small></span>${c.phone ? `<a class="btn outline" href="tel:${esc(String(c.phone).replace(/[^+\d]/g, ""))}">${icon("phone")}${t("callLabel")}</a>` : ""}</div>`;
  }
  function legCard(o, leg) {
    const top = `<header class="so-leg-head"><span class="so-leg-num">${leg.seq}</span><div><b>${t(legKey(o.mode, leg.seq))}</b><small>${fromTo(leg.start, leg.end)}</small></div>${legBadge(leg.status)}</header>`;
    let body = "";
    const prev = o.legs[leg.seq - 2];
    if (o.status !== "cancelled") {
      if (leg.status === "open") body = dispatcher(o, leg);
      else if (["requested", "accepted"].includes(leg.status)) {
        const code = pickupCodeOf(leg);
        body =
          legCourier(leg) +
          (code ? `<div class="code-box"><small>${t(o.mode === "warehouse" ? "pickupCodeWarehouse" : "pickupCodeLabel")}</small><strong dir="ltr">${esc(code)}</strong><small>${t("pickupCodeSub")}</small></div>` : "") +
          (prev && prev.status !== "picked_up" ? `<p class="muted">${icon("clock")} ${t("legWaitPrev")}</p>` : "") +
          `<div class="detail-actions"><button class="btn outline" data-action="withdraw-courier" data-value="${esc(o.id)}|${leg.seq}">${t("chooseOther")}</button></div>`;
      } else body = legCourier(leg);
    }
    return `<article class="so-leg so-leg-${leg.status}">${top}${body}</article>`;
  }
  function orderPage() {
    const d = merchantData();
    if (d.loading || d.error) return loadingView(d.error, "shop-retry");
    const o = d.orders.find((x) => x.id === route.param);
    if (!o) return head("shopOrderTitle") + empty(btn(t("navOrders"), "shop-orders"));
    const steps = ["soStepCreated", ...o.legs.map((l) => legKey(o.mode, l.seq)), "so_delivered"];
    const current = o.status === "delivered" ? steps.length - 1 : 1 + Math.max(0, o.legs.findIndex((l) => l.status !== "done"));
    const url = `${location.origin}${location.pathname}#suivi/${o.trackToken}`;
    const payout = o.payoutStatus === "paid" ? fill("payout_paid", { date: esc(when(o.paidAt)) }) : o.payoutStatus === "pending" ? fill("payout_pending", { date: esc(when(o.payoutDueAt)) }) : Number(o.cod) ? fill("payout_waiting", { hours: nf(P.payoutHours) }) : t("payout_none");
    const cancellable = !["cancelled", "delivered"].includes(o.status) && !o.legs.some((l) => ["picked_up", "done"].includes(l.status));
    return (
      head("shopOrderTitle", `#${esc(o.id)} · ${esc(o.clientName)}${o.urgent ? ` · ${t("urgentChip")}` : ""}`, stageBadge(o)) +
      stepper(steps, current, o.status === "cancelled") +
      `<div class="detail-grid">${infoCard("user", "clientSection", infoList([["clientName", esc(o.clientName)], ["clientPhone", telLink(o.clientPhone)], ["clientAddress", `${esc(o.clientAddress)}, ${esc(o.toCity)}`], ["deliveryMode", `${icon(modeIcon(o.mode))} ${t("mode_" + o.mode)}`]]))}${infoCard(
        "wallet",
        "moneyTitle",
        infoList([["goodsContent", esc(o.content)], ["valueLabel", money(o.value)], ["codLabel", money(o.cod)], ["deliveryFee", money(o.fee)], ["payoutLabel", payout]]) +
          (o.payoutStatus === "pending" && !SERVER ? `<div class="detail-actions"><button class="btn outline" data-action="payout-now" data-value="${esc(o.id)}">${t("simulatePayout")}</button></div>` : ""),
      )}</div>` +
      (o.status !== "cancelled"
        ? panel(`<div class="section-heading"><div><h2>${icon("globe")} ${t("trackLinkTitle")}</h2><small class="muted">${t("trackLinkSub")}</small></div></div><div class="so-link"><input readonly value="${esc(url)}" aria-label="${esc(t("trackLinkTitle"))}" dir="ltr"><button class="btn outline" data-action="copy-track" data-value="${esc(url)}">${icon("copy")}${t("copyLink")}</button><a class="btn outline" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(fill("shareText", { shop: d.shop?.name || "GOTRAJET", url }))}">${icon("chat")}${t("shareWhatsapp")}</a></div>`)
        : "") +
      `<section class="trip-section"><h2>${t("legsTitle")}</h2><div class="so-legs">${o.legs.map((l) => legCard(o, l)).join("")}</div></section>` +
      (cancellable ? `<div class="detail-actions">${`<button class="btn outline danger" data-action="cancel-order" data-value="${esc(o.id)}">${t("cancelDelivery")}</button>`}</div>` : "") +
      localNote()
    );
  }

  /* ---------- Driver ---------- */
  function vehiclePick(value) {
    return `<fieldset class="so-vehicles"><legend>${t("vehicleLabel")}</legend>${VEHICLES.map((v) => `<label class="payment-option"><input type="radio" name="vehicle" value="${v}" ${value === v ? "checked" : ""}>${icon(v === "car" || v === "van" ? "car" : "moto")}<span>${t("vehicle_" + v)}</span></label>`).join("")}</fieldset>`;
  }
  function verifyList(verified) {
    const v = state.verification;
    const row = (k, name, i) => `<li class="${v[k] === "verified" ? "ok" : ""}">${icon(v[k] === "verified" ? "check" : i)}<span>${t(name)}</span><span class="badge doc-${v[k] === "verified" ? "verified" : v[k] === "inReview" ? "inReview" : "missing"}">${t(v[k] === "verified" ? "verified" : v[k] === "inReview" ? "inReview" : "missing")}</span></li>`;
    return `<ul class="so-verify">${row("phone", "docPhone", "chat")}${row("id", "docId", "card")}${row("photo", "docPhoto", "user")}</ul>${verified ? "" : `<a class="btn outline" href="#verification">${icon("shield")}${t("completeProfile")}</a>`}`;
  }
  function courierSetup(d) {
    return (
      head("courierSetupTitle", t("courierSetupSub")) +
      `<div class="so-setup">${panel(`<form id="courier-form" class="so-form">${cityField(t("courierCity"), "city", "Casablanca")}${vehiclePick("moto")}${geoField(false, "Casablanca")}<button class="btn wide">${icon("moto")}${t("startCourier")}</button></form>`)}${panel(`<ul class="so-facts"><li>${icon("shield")}<span>${t("courierRule1")}</span></li><li>${icon("wallet")}<span>${t("courierRule2")}</span></li><li>${icon("card")}<span>${fill("courierRule3", { rate: pct(P.commissionRate) })}</span></li></ul>${verifyList(d.verified)}`)}</div>` +
      localNote()
    );
  }
  let jobTab = "jobsNew";
  function jobCard(j, c) {
    const km = c ? kmBetween(c.lat, c.lng, j.startLat, j.startLng) : 0;
    return `<article class="so-job"><header><span class="so-row-icon">${icon(j.kind === "intercity" ? "route" : "moto")}</span><div><b>${esc(j.shopName)}${j.legs > 1 ? ` · ${fill("stepLabel", { n: j.seq, total: j.legs })}` : ""}</b><small>${fromTo(j.start, j.end)}</small></div>${legBadge(j.status)}</header><div class="envoi-meta"><span>${icon("box")}${esc(j.content)}</span><span>${icon("shield")}${t("valueLabel")} ${money(j.value)}</span>${j.isLast && Number(j.cod) ? `<span>${icon("wallet")}${t("codLabel")} ${money(j.cod)}</span>` : ""}${c && j.status === "requested" ? `<span>${icon("pin")}${fill("fromYou", { d: fmtKm(km) })} · ${fmtMin(etaOf(km, c.vehicle))}</span>` : ""}${j.urgent ? `<span class="chip chip-warn">${icon("alert")}${t("urgentChip")}</span>` : ""}<strong>${t("earnLabel")} ${money(j.earn)}</strong></div><footer>${j.status === "requested" ? `<button class="btn" data-action="job-accept" data-value="${esc(j.id)}">${icon("check")}${t("acceptJob")}</button><button class="btn outline" data-action="job-decline" data-value="${esc(j.id)}">${t("declineJob")}</button>` : ""}${btn(t("details") + icon("arrow", "flip"), "courier-job/" + j.id, "ghost")}</footer></article>`;
  }
  function courierSpace() {
    const d = courierData();
    if (d.loading || d.error) return loadingView(d.error, "courier-retry");
    if (!d.courier) return courierSetup(d);
    const c = d.courier;
    const groups = { jobsNew: ["requested"], jobsActive: ["accepted", "picked_up"], jobsDone: ["done"] };
    const list = d.jobs.filter((j) => groups[jobTab].includes(j.status));
    const newCount = d.jobs.filter((j) => j.status === "requested").length;
    const statusLine = c.status === "busy" ? fill("courierBusyFor", { n: nf(c.busyMinutes) }) : t(c.status === "offline" ? "offlineHint" : "availableHint");
    return (
      spaceBanner("courier", t("courierSpace")) +
      (d.verified ? "" : `<a class="verify-banner" href="#verification">${icon("shield")}<div><b>${t("verification")}</b><small>${t("verifyToDrive")}</small></div><span class="btn light">${t("completeProfile")}</span></a>`) +
      `<div class="kpi-grid">${kpi("wallet", money(d.earnings.month || 0), t("kpiJobsMonth"), "orange")}${kpi("check", nf(d.earnings.count || 0), t("kpiJobsDone"), "green")}${kpi("shield", money(c.guaranteeFree), t("guaranteeFree"), "blue")}${kpi("bell", nf(newCount), t("jobsNew"), newCount ? "alert" : "")}</div>` +
      `<div class="space-columns"><div>${panel(
        `<div class="section-heading"><h2>${t("myStatus")}</h2></div><div class="so-status" role="group" aria-label="${esc(t("myStatus"))}">${[["available", "check", "statusAvailable"], ["busy", "clock", "statusBusy"], ["offline", "logout", "statusOffline"]].map(([s, i, k]) => `<button type="button" class="${c.status === s ? "active " + s : ""}" aria-pressed="${c.status === s}" data-action="courier-status" data-value="${s}">${icon(i)}${t(k)}</button>`).join("")}</div><p class="muted so-status-line">${statusLine}</p>`,
      )}${panel(`<div class="section-heading"><h2>${t("navJobsTitle")}</h2></div>${tabs(["jobsNew", "jobsActive", "jobsDone"], jobTab, "job-tab")}${list.length ? `<div class="so-jobs">${list.map((j) => jobCard(j, c)).join("")}</div>` : `<p class="muted">${t("noJobs")}</p>`}`)}</div><div>${panel(
        `<h2>${t("guaranteeTitle")}</h2><div class="so-guarantee"><div><small>${t("guaranteeLocked")}</small><strong>${money(c.guarantee)}</strong></div><div><small>${t("guaranteeUsed")}</small><strong>${money(c.guaranteeUsed)}</strong></div><div><small>${t("guaranteeFree")}</small><strong class="positive">${money(c.guaranteeFree)}</strong></div></div><p class="muted">${t("guaranteeSub")}</p><div class="detail-actions"><button class="btn" data-action="guarantee" data-value="lock">${icon("plus")}${t("addGuarantee")}</button><button class="btn outline" data-action="guarantee" data-value="release" ${c.guaranteeFree > 0 ? "" : "disabled"}>${t("releaseGuarantee")}</button></div>`,
      )}${panel(`<h2>${t("myPosition")}</h2><p>${icon("pin")} ${c.gps || SERVER ? `${esc(c.city)} · ${t("positionGps")}` : fill("positionCity", { city: esc(c.city) })}</p><p class="muted">${icon(c.vehicle === "car" || c.vehicle === "van" ? "car" : "moto")} ${vehicleText(c.vehicle)}</p><div class="detail-actions"><button class="btn outline" data-action="courier-geo">${icon("pin")}${t("updatePosition")}</button><button class="btn ghost" data-action="edit-courier">${t("edit")}</button></div>`)}${panel(`<h2>${t("verification")}</h2>${verifyList(d.verified)}`)}</div></div>` +
      localNote()
    );
  }
  function jobPage() {
    const d = courierData();
    if (d.loading || d.error) return loadingView(d.error, "courier-retry");
    const j = d.jobs.find((x) => x.id === route.param);
    if (!j) return head("courierJobTitle") + empty(btn(t("courierSpace"), "space-courier"));
    const giver = j.seq > 1 ? "giverDriver" : j.mode === "warehouse" ? "giverWarehouse" : "giverMerchant";
    const hint = (code) => (!SERVER && code ? `<p class="map-note">${fill("demoCodeHint", { code: esc(code) })}</p>` : "");
    const codeForm = (id, label, button, demoCode) =>
      `<form id="${id}" data-id="${esc(j.id)}" class="so-code-form">${field(t(label), "code", "", "text", 'required inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="one-time-code" dir="ltr"')}<button class="btn">${icon("check")}${t(button)}</button></form>${hint(demoCode)}`;
    let action = "";
    if (j.status === "requested") action = `<div class="detail-actions"><button class="btn" data-action="job-accept" data-value="${esc(j.id)}">${icon("check")}${t("acceptJob")}</button><button class="btn outline" data-action="job-decline" data-value="${esc(j.id)}">${t("declineJob")}</button></div>`;
    else if (j.status === "accepted") action = codeForm("job-pickup-form", giver, "confirmPickup", j.demoPickupCode) + `<div class="detail-actions"><button class="btn outline" data-action="job-decline" data-value="${esc(j.id)}">${t("declineJob")}</button></div>`;
    else if (j.status === "picked_up" && !j.isLast)
      action = j.handoffCode
        ? `<div class="code-box"><small>${t("handoffCodeTitle")}</small><strong dir="ltr">${esc(j.handoffCode)}</strong><small>${j.nextCourier ? fill("nextDriverIs", { name: esc(j.nextCourier.name) }) + " · " : ""}${t("handoffCodeSub")}</small></div>`
        : `<p class="muted">${t("nextDriverWait")}</p>`;
    else if (j.status === "picked_up") action = (Number(j.cod) ? `<div class="notice">${icon("wallet")}<span><b>${fill("collectCash", { amount: money(j.cod) })}</b><small class="block">${t("codNote")}</small></span></div>` : "") + codeForm("job-deliver-form", "clientCodeLabel", "confirmDelivery", j.demoClientCode);
    return (
      head("courierJobTitle", `#${esc(j.orderId)}${j.legs > 1 ? " · " + fill("stepLabel", { n: j.seq, total: j.legs }) : ""}`, legBadge(j.status)) +
      `<div class="detail-grid">${infoCard("pin", "pickupFrom", infoList([["placeLabel", esc(j.start)], ["shopName", esc(j.shopName)], ["shopPhone", telLink(j.shopPhone)]]) + `<a class="btn outline" target="_blank" rel="noopener" href="${googleMapLink({ q: `${j.startLat},${j.startLng}` })}">${icon("route")}${t("openRoute")}</a>`)}${infoCard(
        "route",
        "dropTo",
        infoList([["placeLabel", esc(j.end)], ["clientName", j.isLast ? esc(j.clientName) : ""], ["clientPhone", j.isLast ? telLink(j.clientPhone) : ""]]) + `<a class="btn outline" target="_blank" rel="noopener" href="${googleMapLink({ q: j.end })}">${icon("route")}${t("openRoute")}</a>`,
      )}</div>` +
      panel(`<h2>${icon("box")} ${t("goodsSection")}</h2>${infoList([["goodsContent", esc(j.content)], ["valueLabel", money(j.value)], ["codLabel", j.isLast ? money(j.cod || 0) : ""], ["earnLabel", `<strong class="positive">${money(j.earn)}</strong>`]])}${j.urgent ? `<span class="chip chip-warn">${icon("alert")}${t("urgentChip")}</span>` : ""}`) +
      (action ? panel(action, "so-action") : "") +
      localNote()
    );
  }

  /* ---------- Client tracking (public, no account) ---------- */
  function trackPage() {
    const token = route.param;
    if (!token)
      return head("trackTitle", t("trackSub")) + panel(`<form id="track-form" class="so-code-form">${field(t("trackInput"), "token", "", "text", 'required minlength="6" maxlength="300" autocomplete="off" dir="ltr"')}<button class="btn">${icon("search")}${t("trackBtn")}</button></form>`);
    const o = trackData(token);
    if (o === undefined) return head("trackTitle") + loadingView(null);
    if (!o) return head("trackTitle") + empty(btn(t("trackBtn"), "suivi"));
    const steps = ["soStepCreated", ...o.legs.map((l) => legKey(o.mode, l.seq)), "so_delivered"];
    const current = o.status === "delivered" ? steps.length - 1 : 1 + Math.max(0, o.legs.findIndex((l) => l.status !== "done"));
    const now = o.legs.find((l) => l.courier && l.status !== "done") || [...o.legs].reverse().find((l) => l.courier);
    const stage = o.status === "cancelled" ? "cancelled" : o.status === "delivered" ? "delivered" : o.status === "in_progress" ? "onTheWay" : "waiting";
    return (
      `<section class="track-hero"><span class="eyebrow">${fill("trackFrom", { shop: esc(o.shopName || "GOTRAJET") })} · #${esc(o.id)}</span><h1>${t("so_" + stage)}</h1><p>${fromTo(o.fromCity, o.toCity)}</p></section>` +
      stepper(steps, current, o.status === "cancelled") +
      `<div class="detail-grid">${o.code ? `<section class="panel"><div class="code-box big"><small>${t("yourCode")}</small><strong dir="ltr">${esc(o.code)}</strong><small>${t("yourCodeSub")}</small></div>${Number(o.cod) ? `<p class="notice">${icon("wallet")}${fill("payOnDelivery", { amount: money(o.cod) })}</p>` : ""}</section>` : o.deliveredAt ? panel(`<p>${icon("check")} ${fill("deliveredOn", { date: esc(when(o.deliveredAt)) })}</p>`) : ""}${now ? panel(`<h2>${t("yourDriver")}</h2>${legCourier({ courier: now.courier })}<p class="muted">${t(legKey(o.mode, now.seq))} · ${t("leg_" + now.status)}</p>`) : ""}</div>`
    );
  }

  Object.assign(pages, { "space-shop": merchantSpace, "shop-new": newOrderPage, "shop-orders": ordersPage, "shop-order": orderPage, "space-courier": courierSpace, "courier-job": jobPage, suivi: trackPage });
  phrase("navJobsTitle", "Mes courses", "My jobs", "مهامي");

  /* =====================================================================
     Actions and forms
     ===================================================================== */
  const num = (v) => (v === "" || v == null ? null : Number(v));
  function locate() {
    return new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition((p) => resolve([p.coords.latitude, p.coords.longitude]), () => resolve(null), { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
    });
  }
  const inMorocco = (p) => p && p[0] >= 20.5 && p[0] <= 36.1 && p[1] >= -17.2 && p[1] <= -0.9;
  Object.assign(actions, {
    "shop-retry": () => later(loadShop(true)),
    "courier-retry": () => later(loadCourier(true)),
    "edit-shop": () => modal(`<h2>${t("editShop")}</h2>${shopForm(merchantData().shop)}`),
    "edit-courier": () => {
      const c = courierData().courier;
      modal(`<h2>${t("courierSpace")}</h2><form id="courier-form" class="so-form">${cityField(t("courierCity"), "city", c.city)}${vehiclePick(c.vehicle)}${geoField(c.gps || SERVER, c.city)}<button class="btn wide">${icon("check")}${t("save")}</button></form>`);
    },
    "geo-fill": async (el) => {
      const form = el.closest("form"),
        status = form.querySelector("[data-geo-status]");
      status.textContent = t("loadingShop");
      const p = await locate();
      if (!inMorocco(p)) return (status.textContent = t("positionDenied"));
      form.elements.lat.value = p[0];
      form.elements.lng.value = p[1];
      status.textContent = t("positionGps");
    },
    "so-tab": (el) => {
      orderTab = el.dataset.value;
      render();
    },
    "job-tab": (el) => {
      jobTab = el.dataset.value;
      render();
    },
    "dispatch-view": (el) => {
      dispatchView = el.dataset.value === "map" ? "map" : "list";
      render();
    },
    "pick-courier": async (el) => {
      const [oid, seq, cid] = el.dataset.value.split("|");
      el.disabled = true;
      if (await run(() => ops.request(oid, Number(seq), cid), "requestSentT")) render();
      else el.disabled = false;
    },
    "withdraw-courier": async (el) => {
      const [oid, seq] = el.dataset.value.split("|");
      if (await run(() => ops.withdraw(oid, Number(seq)), "withdrawnT")) render();
    },
    "cancel-order": (el) =>
      modal(`<h2>${t("cancelDelivery")}</h2><p>${t("cancelDeliverySub")}</p><div class="detail-actions"><button class="btn danger" data-action="confirm-cancel-order" data-value="${esc(el.dataset.value)}">${t("cancelDelivery")}</button><button class="btn outline" data-action="close">${t("cancel")}</button></div>`),
    "confirm-cancel-order": async (el) => {
      if (await run(() => ops.cancel(el.dataset.value), "deliveryCancelledT")) {
        closeModal();
        render();
      }
    },
    "payout-now": async (el) => {
      if (await run(() => ops.payoutNow(el.dataset.value), "shopPayout")) render();
    },
    "copy-track": (el) => {
      const done = () => toast(t("linkCopied"));
      navigator.clipboard?.writeText(el.dataset.value).then(done, () => el.parentElement.querySelector("input")?.select());
    },
    "courier-status": async (el) => {
      const s = el.dataset.value;
      if (s === "busy")
        return modal(`<h2>${t("busyQuestion")}</h2><p>${t("busySub")}</p><div class="so-minutes">${[10, 20, 30, 45, 60, 90, 120].map((n) => `<button class="btn outline" data-action="courier-busy" data-value="${n}">${fill("minutesN", { n: nf(n) })}</button>`).join("")}</div>`);
      if (await run(() => ops.status(s), "statusSavedT")) render();
    },
    "courier-busy": async (el) => {
      if (await run(() => ops.status("busy", Number(el.dataset.value)), "statusSavedT")) {
        closeModal();
        render();
      }
    },
    "courier-geo": async () => {
      const p = await locate();
      if (!inMorocco(p)) return toast(t("positionDenied"));
      if (await run(() => ops.position(p[0], p[1]), "positionSavedT")) render();
    },
    guarantee: (el) => {
      const lock = el.dataset.value === "lock",
        c = courierData().courier;
      modal(
        `<h2>${t(lock ? "addGuarantee" : "releaseGuarantee")} · ${t("guaranteeTitle")}</h2><p>${t("guaranteeSub")}</p><div class="payment-row"><span>${t(lock ? "yourBalance" : "guaranteeFree")}</span><b>${money(lock ? state.balance : c.guaranteeFree)}</b></div><form id="guarantee-form" data-mode="${lock ? "lock" : "release"}">${field(t("amount"), "amount", lock ? 500 : c.guaranteeFree, "number", `required min="1" max="${lock ? 100000 : c.guaranteeFree}" step="1"`)}<button class="btn wide">${t("confirm")}</button></form>`,
      );
    },
    "job-accept": async (el) => {
      if (await run(() => ops.accept(el.dataset.value), "jobAcceptedT")) go("courier-job", el.dataset.value);
    },
    "job-decline": (el) =>
      modal(`<h2>${t("declineJob")}</h2><p>${t("declineJobSub")}</p><div class="detail-actions"><button class="btn" data-action="confirm-job-decline" data-value="${esc(el.dataset.value)}">${t("declineJob")}</button><button class="btn outline" data-action="close">${t("cancel")}</button></div>`),
    "confirm-job-decline": async (el) => {
      if (await run(() => ops.decline(el.dataset.value), "jobDeclinedT")) go("space-courier");
    },
  });
  const formData = (form) => Object.fromEntries(new FormData(form));
  Object.assign(submits, {
    "shop-form": async (form) => {
      const d = formData(form);
      const body = { name: d.name.trim(), city: d.city, address: d.address.trim(), phone: d.phone.trim(), lat: num(d.lat), lng: num(d.lng) };
      if (await run(() => ops.saveShop(body), "shopSaved")) {
        closeModal();
        render();
      }
    },
    "shop-order-form": async (form) => {
      const d = formData(form);
      if (contentRisk(d.content).level === "block") return toast(t("riskBlocked"));
      const body = { clientName: d.clientName.trim(), clientPhone: d.clientPhone.trim(), clientAddress: d.clientAddress.trim(), toCity: d.toCity, content: d.content.trim(), value: Number(d.value) || 0, cod: Number(d.cod) || 0, mode: d.mode || "instant", urgent: !!d.urgent };
      const button = form.querySelector("button.btn.wide");
      button.disabled = true;
      const o = await run(() => ops.createOrder(body), "orderCreated");
      button.disabled = false;
      if (o) {
        orderDraft = null;
        go("shop-order", o.id);
      }
    },
    "courier-form": async (form) => {
      const d = formData(form);
      if (await run(() => ops.saveCourier({ city: d.city, vehicle: d.vehicle || "moto", lat: num(d.lat), lng: num(d.lng) }), "courierSaved")) {
        closeModal();
        render();
      }
    },
    "guarantee-form": async (form) => {
      const amount = Number(new FormData(form).get("amount"));
      const lock = form.dataset.mode === "lock";
      if (await run(() => (lock ? ops.lock(amount) : ops.release(amount)), lock ? "guaranteeAddedT" : "guaranteeReleasedT")) {
        closeModal();
        render();
      }
    },
    "job-pickup-form": async (form) => {
      if (await run(() => ops.pickup(form.dataset.id, new FormData(form).get("code")), "pickupDoneT")) render();
    },
    "job-deliver-form": async (form) => {
      if (await run(() => ops.deliver(form.dataset.id, new FormData(form).get("code")), "deliveredT")) render();
    },
    "track-form": (form) => {
      const v = String(new FormData(form).get("token")).trim();
      go("suivi", decodeURIComponent(v.includes("suivi/") ? v.split("suivi/").pop() : v));
    },
  });
  /* Live parts of the new-delivery form: mode block and price follow the client's city. */
  document.addEventListener("input", (e) => {
    const form = e.target.closest?.("#shop-order-form");
    if (!form || !orderDraft) return;
    const { name, type, checked, value } = e.target;
    if (name in orderDraft) orderDraft[name] = type === "checkbox" ? checked : value;
    if (["toCity", "mode"].includes(name)) {
      const shop = merchantData().shop;
      if (name === "toCity") $("#so-mode").innerHTML = modeBlock(shop, orderDraft.toCity, orderDraft.mode);
      $("#so-fee").innerHTML = feeSummary(shop, orderDraft.toCity, orderDraft.mode);
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.matches?.("#shop-order-form select, #shop-order-form input[type=radio], #shop-order-form input[type=checkbox]")) e.target.dispatchEvent(new Event("input", { bubbles: true }));
    if (e.target.matches?.("[data-shop-filter]")) {
      availableOnly = e.target.checked;
      render();
    }
  });
  /* Demo drivers move on; with the backend, open screens refresh their data. */
  setInterval(() => {
    if (document.visibilityState !== "visible") return;
    const page = route.page,
      here = SHOP_PAGES.includes(page) || COURIER_PAGES.includes(page) || page === "suivi";
    if (!SERVER) {
      if (demoTick() && here) rerender();
      else if (here && page === "space-courier" && demo().courier?.status === "busy") rerender();
      return;
    }
    if (!window.GJ?.S?.me && page !== "suivi") return;
    if (SHOP_PAGES.includes(page)) later(loadShop());
    if (COURIER_PAGES.includes(page)) later(loadCourier());
    if (page === "suivi" && route.param) later(loadTrack(route.param));
  }, 3000);
  /* business.js (bulk import, recipients, invoices…) creates orders and prefills the form with these. */
  const prefillOrder = (d) => (orderDraft = { clientName: "", clientPhone: "", clientAddress: "", toCity: merchantData().shop?.city || CITIES[0], content: "", value: "", cod: "", mode: "instant", urgent: false, ...d });
  window.GJShop = { SV, demo, ops, P, CITY_POINTS, legFees, kmBetween, courierData, merchantData, stageOf, demoCandidates, prefillOrder, VEHICLES }; // courierData: read by ecom.js (driver missions); handy in the console and in tests
})();
