"""Demo data: a living GOTRAJET for the test server.

About fifty fictional members of every kind (senders, travellers, shops, delivery drivers, carriers, companies),
with months of history: trips, parcels at every stage, conversations, reviews, E-COM requests and offers, shop
orders, freight trips and requests, wallets. Everything is consistent with what the real screens produce
(money held then released, reviews only on delivered parcels, contacts only between people who share a parcel).

- Never in production (ENV=prod). On Vercel test servers it loads by itself (SEED_DEMO_DATA, default on there).
- Every demo account id starts with "U0" (real ids never contain 0) and every e-mail ends with @demo.gotrajet.test,
  so remove() deletes exactly the demo records. The admin panel loads and removes it (routers/demo.py).
- All demo accounts share the password DEMO_PASSWORD.

Run locally:  python -m backend.app.demo load | remove | status
"""
import logging
import os
import random
import secrets
from datetime import date, datetime, timedelta

from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from .config import settings
from .models import (
    AppSetting, CashTopup, Courier, Dispute, EcomOffer, EcomPhoto, EcomRequest, EcomTracking, FreightRequest,
    FreightTrip, LedgerEntry, LogisticsPass, Message, MessagePhoto, Notification, Parcel, ParcelPhoto, PasswordReset,
    Payout, PhoneCode, Review, RouteAlert, Shop, ShopLeg, ShopOrder, SupportTicket, TravelerCancellation, Trip,
    TripOption, TwoFactor, User, Vehicle, VerificationDoc, now,
)
from .security import hash_password

log = logging.getLogger("gotrajet.demo")

DEMO_PASSWORD = "demo1234"
DEMO_DOMAIN = "demo.gotrajet.test"
ID_PREFIX = "U0D"  # "0" is not in models.new_id's alphabet: no real account can start with "U0"
FLAG = "DEMO_DATA"  # app_settings row: 1 = loaded, 0 = removed by the team (not loaded again by itself)


def auto_enabled() -> bool:
    default = "true" if settings.on_vercel and not settings.is_prod else "false"
    return not settings.is_prod and os.getenv("SEED_DEMO_DATA", default).strip().lower() == "true"


def is_loaded(db: Session) -> bool:
    return db.get(User, ID_PREFIX + "01") is not None


def was_removed(db: Session) -> bool:
    s = db.get(AppSetting, FLAG)
    return bool(s and s.value == 0)


def _flag(db: Session, value: float, admin_id: str = "") -> None:
    s = db.get(AppSetting, FLAG) or AppSetting(key=FLAG, value=value)
    s.value, s.updated_by, s.updated_at = value, admin_id, now()
    db.add(s)


def ensure(db: Session) -> bool:
    """Start-up: loads the demo data once, unless the team removed it. Then keeps future dates in the future."""
    if is_loaded(db):
        roll_dates(db)
        return False
    if was_removed(db):
        return False
    load(db)
    return True


def status(db: Session) -> dict:
    ids = select(User.id).where(User.id.like(ID_PREFIX + "%"))
    return {
        "loaded": is_loaded(db), "removed": was_removed(db), "allowed": not settings.is_prod,
        "password": DEMO_PASSWORD, "domain": DEMO_DOMAIN,
        "users": db.scalar(select(func.count()).select_from(ids.subquery())) or 0,
        "trips": db.scalar(select(func.count(Trip.id)).where(Trip.traveler_id.in_(ids))) or 0,
        "parcels": db.scalar(select(func.count(Parcel.id)).where(Parcel.sender_id.in_(ids))) or 0,
        "messages": db.scalar(select(func.count(Message.id)).where(Message.sender_id.in_(ids))) or 0,
        "reviews": db.scalar(select(func.count(Review.id)).where(Review.author_id.in_(ids))) or 0,
        "accounts": _accounts(db),
    }


def _accounts(db: Session) -> list[dict]:
    """The most active demo member of each kind, to log in as from the admin panel."""
    def counts(col, *where) -> dict[str, int]:
        q = select(col, func.count()).where(col.like(ID_PREFIX + "%"), *where).group_by(col)
        return {k: n for k, n in db.execute(q)}

    sent, got = counts(Message.sender_id), counts(Message.receiver_id)
    score = {}
    for d in (sent, got, counts(Parcel.sender_id), counts(EcomRequest.sender_id), counts(Trip.traveler_id),
              counts(ShopOrder.merchant_id), counts(ShopLeg.courier_id), counts(FreightTrip.carrier_id),
              counts(FreightRequest.client_id)):
        for k, n in d.items():
            score[k] = score.get(k, 0) + n
    out = []
    for kind, group in (("sender", SENDERS), ("traveler", TRAVELERS), ("merchant", MERCHANTS), ("courier", COURIERS),
                        ("carrier", CARRIERS), ("company", COMPANIES)):
        best = max((ID_PREFIX + g[0] for g in group), key=lambda uid: (score.get(uid, 0), uid))
        u = db.get(User, best)
        if u:
            out.append({"kind": kind, "name": u.name, "email": u.email})
    return out


# ---------- Who ----------
# (id suffix, display name, e-mail local part, home city)
SENDERS = [
    ("01", "Amina E.", "amina.elidrissi", "Casablanca"), ("02", "Karim B.", "karim.benjelloun", "Rabat"),
    ("03", "Fatima Zahra A.", "fatimazahra.alaoui", "Fès"), ("04", "Mehdi T.", "mehdi.tazi", "Casablanca"),
    ("05", "Nadia C.", "nadia.chraibi", "Marrakech"), ("06", "Omar B.", "omar.bennani", "Tanger"),
    ("07", "Leila F.", "leila.fassi", "Rabat"), ("08", "Hamza B.", "hamza.berrada", "Casablanca"),
    ("09", "Imane O.", "imane.ouazzani", "Meknès"), ("10", "Rachid L.", "rachid.lahlou", "Agadir"),
    ("11", "Sara K.", "sara.kettani", "Casablanca"), ("12", "Yassine A.", "yassine.amrani", "Oujda"),
    ("13", "Khadija N.", "khadija.naciri", "Marrakech"), ("14", "Anas S.", "anas.sefrioui", "Fès"),
    ("15", "Meryem B.", "meryem.bouzidi", "Tanger"), ("16", "Driss S.", "driss.squalli", "Rabat"),
]
# (id, name, e-mail, home city, vehicle model, vehicle type)
TRAVELERS = [
    ("20", "Youssef A.", "youssef.aitlahcen", "Casablanca", "Dacia Logan · grise", "car"),
    ("21", "Salma R.", "salma.rhazi", "Rabat", "Peugeot 208 · blanche", "car"),
    ("22", "Ayoub K.", "ayoub.kabbaj", "Marrakech", "Renault Clio · bleue", "car"),
    ("23", "Hajar M.", "hajar.mansouri", "Fès", "Hyundai i10 · rouge", "car"),
    ("24", "Badr T.", "badr.touimi", "Tanger", "Volkswagen Golf · noire", "car"),
    ("25", "Zineb L.", "zineb.lamrani", "Casablanca", "Train Al Boraq", "train"),
    ("26", "Othmane C.", "othmane.cherkaoui", "Agadir", "Toyota Corolla · grise", "car"),
    ("27", "Ilham S.", "ilham.saidi", "Meknès", "Kia Picanto · blanche", "car"),
    ("28", "Adil N.", "adil.nejjar", "Oujda", "Dacia Duster · marron", "car"),
    ("29", "Soukaina H.", "soukaina.hilali", "Rabat", "Car CTM", "bus"),
    ("30", "Reda F.", "reda.filali", "Casablanca", "Mercedes Vito · blanc", "van"),
    ("31", "Noura B.", "noura.benkirane", "Marrakech", "Fiat Tipo · grise", "car"),
    ("32", "Jamal E.", "jamal.elkhatib", "Fès", "Renault Kangoo · blanc", "van"),
    ("33", "Ghita Z.", "ghita.zniber", "Tanger", "Seat Ibiza · rouge", "car"),
]
# (id, owner name, e-mail, shop name, city, address, what they sell)
MERCHANTS = [
    ("40", "Hicham O.", "hicham.ouali", "Casa Sneakers", "Casablanca", "Bd d'Anfa, Maârif", "baskets"),
    ("41", "Asma R.", "asma.rami", "Atelier Argan Souss", "Agadir", "Av. Hassan II, Talborjt", "argan"),
    ("42", "Mourad B.", "mourad.bensouda", "Bab Zellige Déco", "Fès", "Route d'Imouzzer", "deco"),
    ("43", "Siham E.", "siham.elmalki", "Librairie Al Andalous", "Rabat", "Av. Mohammed V, Hassan", "books"),
    ("44", "Nabil H.", "nabil.haddioui", "Épices de la Médina", "Marrakech", "Rue Riad Zitoun, Médina", "spices"),
]
# (id, name, e-mail, city, vehicle)
COURIERS = [
    ("45", "Said M.", "said.mouline", "Casablanca", "moto"), ("46", "Mounir A.", "mounir.azzouzi", "Casablanca", "moto"),
    ("47", "Kawtar E.", "kawtar.ennaji", "Casablanca", "car"), ("48", "Ismail R.", "ismail.rachidi", "Rabat", "moto"),
    ("49", "Asmae D.", "asmae.douiri", "Rabat", "bike"), ("50", "Walid H.", "walid.hamdouchi", "Marrakech", "moto"),
    ("51", "Tarik L.", "tarik.lazrak", "Agadir", "van"), ("52", "Yahya B.", "yahya.bouchta", "Fès", "moto"),
]
# (id, name, e-mail, company)
CARRIERS = [
    ("53", "Abdelkader T.", "abdelkader.tahiri", "Transports Atlas"),
    ("54", "Mustapha Z.", "mustapha.zerouali", "Zerouali Déménagement"),
    ("55", "Rkia A.", "rkia.alami", "Souss Fret Express"),
    ("56", "Brahim O.", "brahim.oubella", "Rif Logistique"),
]
# (id, name, e-mail, company, activity, home city)
COMPANIES = [
    ("58", "Hassan I.", "hassan.idrissi", "Menara Distribution SARL", "company", "Marrakech"),
    ("59", "Loubna K.", "loubna.kadiri", "Riad Meubles", "merchant", "Fès"),
    ("60", "Samir J.", "samir.jettou", "Atlas Agro Export", "company", "Agadir"),
]

ROUTES = [  # common trips with a typical price per parcel (MAD)
    ("Casablanca", "Rabat", 45), ("Rabat", "Casablanca", 45), ("Casablanca", "Marrakech", 90),
    ("Marrakech", "Casablanca", 90), ("Rabat", "Tanger", 95), ("Tanger", "Rabat", 95), ("Rabat", "Fès", 80),
    ("Fès", "Rabat", 80), ("Fès", "Meknès", 30), ("Meknès", "Fès", 30), ("Marrakech", "Agadir", 85),
    ("Agadir", "Marrakech", 85), ("Casablanca", "Agadir", 150), ("Fès", "Oujda", 120), ("Oujda", "Fès", 120),
    ("Casablanca", "Tanger", 140), ("Tanger", "Fès", 110), ("Meknès", "Rabat", 70), ("Casablanca", "Fès", 115),
]
PLACES = {
    "Casablanca": ["Gare Casa-Voyageurs", "Maârif, place Ibn Tachfine", "Gare Casa-Port", "Ain Sebaâ, station Afriquia", "Morocco Mall, parking"],
    "Rabat": ["Gare Rabat-Agdal", "Hay Riad, Mahaj Riad", "Gare Rabat-Ville", "Bab El Had", "Souissi, avenue Mohammed VI"],
    "Marrakech": ["Gare de Marrakech", "Guéliz, place du 16 Novembre", "Bab Doukkala", "Massira, Marjane"],
    "Agadir": ["Gare routière d'Agadir", "Talborjt", "Founty, Marina", "Hay Dakhla, faculté"],
    "Fès": ["Gare de Fès", "Ville nouvelle, place Florence", "Bab Boujloud", "Route d'Imouzzer, Marjane"],
    "Tanger": ["Gare Tanger-Ville", "Boulevard Pasteur", "Malabata", "Iberia, place des Nations"],
    "Oujda": ["Gare d'Oujda", "Place du 16 Août", "Lazaret"],
    "Meknès": ["Gare Meknès-Amir Abdelkader", "Ville nouvelle, Hamria", "Place El Hedim"],
}
CONTENTS = [
    ("documents", "Dossier de visa", 0.3, 0), ("documents", "Contrat signé à remettre en main propre", 0.2, 0),
    ("documents", "Diplômes et relevés de notes", 0.4, 0), ("small", "Clés de l'appartement", 0.2, 0),
    ("small", "Médicaments pour ma mère", 0.8, 200), ("small", "Téléphone réparé", 0.5, 2500),
    ("small", "Huile d'argan (2 bouteilles)", 1.5, 300), ("small", "Cadeau d'anniversaire", 1.2, 400),
    ("small", "Lunettes de vue", 0.3, 1200), ("small", "Chargeur et câbles d'ordinateur", 0.7, 350),
    ("medium", "Vêtements pour l'Aïd", 3.0, 800), ("medium", "Livres scolaires", 4.5, 450),
    ("medium", "Gâteaux marocains (fragile)", 2.5, 250), ("medium", "Ordinateur portable", 2.2, 6500),
    ("medium", "Pièces auto (plaquettes de frein)", 4.0, 900), ("medium", "Caftan pour un mariage", 2.0, 3000),
    ("large", "Valise de vêtements", 12.0, 1500), ("large", "Petit meuble démonté", 14.0, 1200),
    ("large", "Machine à coudre", 9.0, 1800), ("medium", "Amlou et miel de la région", 3.5, 400),
]
RECIPIENTS = ["Mohamed", "Aicha", "Hassan", "Zahra", "Abdellah", "Naima", "Ali", "Houda", "Mustapha", "Btissam",
              "Rachida", "Khalid", "Saida", "Ahmed", "Malika", "Younes", "Hind", "Abdelaziz", "Wafae", "Mohcine"]

# Reviews of travellers, written by senders: (rating, text)
TRAVELER_REVIEWS = [
    (5, "Ponctuel et très aimable, mon colis est arrivé en parfait état. Je recommande !"),
    (5, "Communication au top du début à la fin, il m'a envoyé un message à chaque étape."),
    (5, "Rapide et sérieux. Ma sœur a reçu les documents le jour même."),
    (5, "Très arrangeante, elle a accepté de passer prendre le colis près de chez moi."),
    (5, "Excellent voyageur, colis fragile livré sans une égratignure. Merci !"),
    (4, "Bonne expérience, juste 20 minutes de retard au rendez-vous mais il a prévenu."),
    (4, "Sérieux et poli. Le point de remise était un peu loin mais tout s'est bien passé."),
    (5, "Parfait, je referai appel à lui pour mes prochains envois vers Rabat."),
    (5, "الله يعطيك الصحة، وصل الكولي فالوقت وبلا مشاكل"),
    (5, "خدمة ممتازة وتواصل مزيان، أنصح بيه"),
    (4, "مزيان بزاف، غير تعطل شوية فالموعد ولكن عيط عليا"),
    (5, "Great experience, the parcel arrived on time and he kept me updated."),
    (5, "Very kind and reliable, I will book again."),
    (5, "Top ! Livraison le soir même à Marrakech, ma famille était ravie."),
    (4, "Bien dans l'ensemble, un peu difficile à joindre le matin."),
    (3, "Le colis est arrivé, mais avec une heure de retard sans prévenir."),
    (5, "Elle a pris soin des gâteaux comme si c'étaient les siens 😄 Merci beaucoup."),
    (5, "Rien à redire : rendez-vous respecté, code donné, colis remis."),
    (5, "Voyageur de confiance, deuxième envoi avec lui et toujours aussi sérieux."),
    (4, "Bon contact, prix correct. Je recommande."),
    (2, "Rendez-vous changé deux fois à la dernière minute. Colis livré quand même."),
    (5, "Merci pour la flexibilité, il a attendu que je sorte du travail."),
]
SENDER_REVIEWS = [  # travellers rating senders
    (5, "Colis bien emballé et rendez-vous respecté. Expéditeur très sympa."),
    (5, "Échange agréable, tout était prêt à l'heure."),
    (5, "Destinataire joignable et disponible, livraison facile."),
    (4, "Petit retard au rendez-vous, mais très correct."),
    (5, "مرسل محترم والكولي كان مغلف مزيان"),
    (5, "Very clear instructions, smooth handover."),
    (4, "Tout s'est bien passé, le destinataire a juste mis du temps à répondre."),
    (5, "Je transporte volontiers ses colis, toujours bien préparés."),
]

# Conversations: (who speaks: "s" sender / "t" traveller, text); {from} {to} {time} {place} {recipient} {weight}
THREAD_AWAITING = [
    [("s", "Bonjour ! Je viens de vous envoyer une demande pour un colis de {weight} kg vers {to}. C'est possible pour vous ?")],
    [("s", "السلام عليكم، صيفطت ليك طلب واحد الكولي صغير ل{to}. واش ممكن؟")],
    [("s", "Bonsoir, est-ce que vous pouvez récupérer le colis à {place} ? Merci d'avance.")],
    [("s", "Hello! I just sent a request for a small parcel to {to}. Let me know if it works for you.")],
]
THREAD_ACCEPTED = [
    [("s", "Bonjour, merci d'avoir accepté ! On se retrouve où pour la remise ?"),
     ("t", "Avec plaisir. Je serai à {place} vers {time}, ça vous va ?"),
     ("s", "Parfait, j'y serai 10 minutes avant. Le colis fait {weight} kg."),
     ("t", "Très bien, à demain alors 👍")],
    [("t", "Salam, j'ai accepté votre demande. Vous êtes disponible à {time} à {place} ?"),
     ("s", "Oui c'est parfait. Le destinataire s'appelle {recipient}, il vous attendra à l'arrivée."),
     ("t", "Noté. Je vous écris dès que je pars.")],
    [("s", "السلام عليكم، شكرا على القبول. فين نتلاقاو؟"),
     ("t", "وعليكم السلام، غادي نكون ف{place} مع {time}"),
     ("s", "واخا، الله يجازيك بخير")],
    [("t", "Hi! Request accepted. I can pick it up at {place} around {time}."),
     ("s", "Great, thanks a lot. The recipient is {recipient}, I'll share your number with them."),
     ("t", "Perfect, see you then.")],
]
THREAD_TRANSIT = [
    [("t", "Bonjour, je suis à {place}, vous arrivez ?"),
     ("s", "J'arrive dans 5 minutes, désolé pour l'attente !"),
     ("t", "Pas de souci. Colis récupéré, je prends la route vers {to} 🚗"),
     ("s", "Merci beaucoup ! {recipient} vous attend à l'arrivée."),
     ("t", "Je suis à mi-chemin, arrivée prévue dans environ 1h30.")],
    [("t", "C'est bon, j'ai le colis. Départ dans 10 minutes."),
     ("s", "Super, merci ! N'oubliez pas de demander le code à {recipient}."),
     ("t", "Bien sûr, je l'appelle en arrivant à {to}.")],
    [("t", "خديت الكولي، راني فالطريق ل{to}"),
     ("s", "الله يوصلك على خير، {recipient} كيتسناك"),
     ("t", "إن شاء الله، غادي نعيط عليه ملي نوصل")],
]
THREAD_DELIVERED = [
    [("s", "Bonjour, je vous confirme le rendez-vous à {place} à {time}."),
     ("t", "C'est noté, à tout à l'heure."),
     ("t", "Colis remis à {recipient}, il m'a donné le code. Bonne journée !"),
     ("s", "Merci infiniment, c'était rapide 🙏 Je vous laisse un avis.")],
    [("t", "Bonjour, je pars de {from} vers {time}. On se voit à {place} ?"),
     ("s", "Oui parfait, je descends avec le colis."),
     ("t", "Livré ! {recipient} était là à l'heure."),
     ("s", "Merci, au plaisir pour un prochain envoi.")],
    [("s", "السلام عليكم، الكولي واجد. فوقاش تقدر تجي؟"),
     ("t", "مع {time} ف{place}"),
     ("t", "وصلت الكولي ل{recipient}، الله يسهل"),
     ("s", "شكرا بزاف، الله يجازيك بخير")],
    [("t", "Hi, I'm at {place}."), ("s", "Coming down now!"),
     ("t", "Delivered to {recipient}, all good."), ("s", "Thank you so much, great service!")],
]
SUPPORT_THREADS = [
    [("u", "Bonjour, comment modifier l'adresse de remise d'un colis déjà réservé ?"),
     ("a", "Bonjour ! Tant que le voyageur n'a pas accepté, ouvrez le colis et touchez « Modifier la demande ». Après, écrivez-lui directement dans la messagerie.")],
    [("u", "Salam, mon retrait est en attente depuis hier, c'est normal ?"),
     ("a", "Bonjour, oui : les retraits sont traités sous 24 à 48 h ouvrées. Le vôtre est en cours de vérification.")],
    [("u", "Hello, can I send a parcel to Oujda even if no trip is listed yet?"),
     ("a", "Yes! Create a route alert from the search page, or publish an E-COM request: travellers going that way will send you offers.")],
]
TICKETS = [
    ("payment", "Recharge Cash Plus non reçue", "J'ai payé 200 MAD chez Cash Plus avec la référence, mais mon solde n'a pas bougé.", "closed"),
    ("account", "Changer mon numéro de téléphone", "Bonjour, j'ai changé de numéro, comment le mettre à jour sur mon compte ?", "open"),
    ("parcel", "Colis livré mais pas encore payé", "Le destinataire a confirmé la livraison il y a 2 jours, je n'ai pas encore reçu le paiement.", "open"),
    ("other", "Suggestion : trajets Agadir → Tanger", "Ce serait bien d'avoir plus de trajets directs Agadir → Tanger le week-end.", "closed"),
    ("safety", "Objet interdit ?", "Est-ce que je peux transporter du parfum en flacon pour quelqu'un ?", "closed"),
]
OFFER_MESSAGES = [
    "Je passe par là demain matin, je peux le prendre sans problème.",
    "Disponible, je fais ce trajet chaque semaine.",
    "Je peux livrer le jour même, voiture climatisée.",
    "Bonjour, je pars à l'heure indiquée, colis bien protégé dans le coffre.",
    "J'ai de la place, je peux passer au point de départ en 15 minutes.",
    "Livraison en main propre au destinataire, je vous envoie une photo à la remise.",
    "Je travaille dans le quartier, je peux le déposer à midi.",
]
SHOP_ITEMS = {
    "baskets": [("Paire de baskets taille 42", 650), ("Sneakers édition limitée", 1200), ("Sweat à capuche", 350)],
    "argan": [("Coffret huile d'argan cosmétique", 280), ("Savon noir et ghassoul", 120), ("Amlou 500 g", 150)],
    "deco": [("Table basse en zellige", 1800), ("Lot de 6 verres à thé", 220), ("Miroir en cuivre", 900)],
    "books": [("Manuels scolaires 2e bac", 480), ("Roman « La boîte à merveilles »", 70), ("Coran illustré", 250)],
    "spices": [("Ras el hanout 250 g", 90), ("Coffret 6 épices", 260), ("Safran de Taliouine 5 g", 300)],
}
CLIENTS = ["Rim A.", "Soufiane B.", "Hanane C.", "Ilyas D.", "Maha E.", "Zakaria F.", "Oumaima G.", "Anouar H.",
           "Chaimae I.", "Marouane J.", "Salima K.", "Ayman L.", "Fadwa M.", "Hatim N."]
VEHICLES = [  # (id, owner, type, model, kg, m3, base, zones, helpers, day MAD, km MAD, description)
    ("V0D01", "53", "truck", "Isuzu NPR · 7,5 t bâché", 5000, 32, "Casablanca", "", True, 1300, 9,
     "Camion bâché avec hayon. Déménagements et palettes partout au Maroc, deux manutentionnaires disponibles."),
    ("V0D02", "53", "honda", "Hyundai H100 plateau", 1500, 8, "Casablanca", "Casablanca,Rabat,Marrakech", True, 450, 4,
     "Honda pour petits déménagements et livraisons d'électroménager en ville."),
    ("V0D03", "54", "truck", "Mercedes Atego · 12 t", 8000, 45, "Rabat", "", True, 1800, 11,
     "Déménagements complets avec emballage, démontage et remontage des meubles."),
    ("V0D04", "54", "van", "Renault Master L3H2", 1300, 13, "Rabat", "Rabat,Casablanca,Meknès,Fès,Tanger", True, 650, 4.5,
     "Fourgon pour studios et petits appartements, couvertures de protection fournies."),
    ("V0D05", "55", "truck", "Mitsubishi Canter frigorifique", 3500, 20, "Agadir", "Agadir,Marrakech,Casablanca", False, 1500, 10,
     "Camion frigorifique : fruits, légumes et produits frais du Souss."),
    ("V0D06", "55", "honda", "Isuzu D-Max plateau", 1000, 5, "Agadir", "Agadir,Marrakech", False, 400, 3.5,
     "Plateau pour matériaux et marchandises légères."),
    ("V0D07", "56", "truck", "DAF LF · 10 t", 7000, 40, "Tanger", "", True, 1600, 10,
     "Transport de marchandises depuis le port de Tanger Med vers tout le Maroc."),
    ("V0D08", "56", "van", "Fiat Ducato L2H2", 1400, 11, "Tanger", "Tanger,Rabat,Fès,Meknès", False, 600, 4,
     "Fourgon rapide pour colis volumineux et livraisons de magasins."),
]


class _Builder:
    def __init__(self, db: Session, seed: int = 2026):
        self.db = db
        self.r = random.Random(seed)
        self.today = (now() + timedelta(hours=1)).date()  # Morocco date, as market.morocco_today
        self.rows: list = []
        self.pw = hash_password(DEMO_PASSWORD)  # one hash for every account: hashing is deliberately slow
        self.users: dict[str, User] = {}
        self.platform_ref = 0
        self.support = db.scalar(select(User).where(User.is_admin.is_(True)).order_by(User.created_at))

    # time helpers
    def day(self, offset: int) -> date:
        return self.today + timedelta(days=offset)

    def at(self, d: date | int, hh: int = 10, mm: int = 0) -> datetime:
        d = self.day(d) if isinstance(d, int) else d
        return datetime(d.year, d.month, d.day, hh, mm) - timedelta(hours=1)  # Morocco time → UTC

    def add(self, obj):
        self.rows.append(obj)
        return obj

    def uid(self, suffix: str) -> str:
        return ID_PREFIX + suffix

    def ledger(self, user_id: str | None, kind: str, amount: int, when: datetime, parcel_id: str | None = None,
               ref: str = ""):
        return self.add(LedgerEntry(user_id=user_id, kind=kind, amount_cents=int(amount), parcel_id=parcel_id,
                                    ref=ref[:200], created_at=when))

    def notify(self, user_id: str, key: str, body: str, target: str, when: datetime, read: bool = True):
        self.add(Notification(user_id=user_id, key=key, body=body[:300], target=target, read=read, created_at=when))

    def phone(self, n: int) -> str:
        return f"+2126000{n:05d}"

    # ---------- people ----------
    def people(self):
        r = self.r

        def user(suffix, name, local, created_days, role="individual"):
            u = User(id=self.uid(suffix), name=name, email=f"{local}@{DEMO_DOMAIN}", phone=self.phone(1000 + int(suffix)),
                     phone_verified=True, password_hash=self.pw, role=role,
                     created_at=self.at(-created_days, r.randint(8, 21), r.randint(0, 59)))
            self.users[u.id] = self.add(u)
            return u

        def verified(u, kinds=("id", "photo")):
            for k in kinds:
                self.add(VerificationDoc(user_id=u.id, kind=k, stored_name="demo-no-file", original_name="démo",
                                         content_type="image/jpeg", status="approved",
                                         created_at=u.created_at + timedelta(hours=2),
                                         reviewed_at=u.created_at + timedelta(hours=20),
                                         reviewed_by=self.support.id if self.support else None))

        for s, name, local, _city in SENDERS:
            user(s, name, local, r.randint(60, 330))
        for s, name, local, _city, _m, vtype in TRAVELERS:
            u = user(s, name, local, r.randint(150, 400))
            verified(u, ("id", "photo", "license", "vehicle") if vtype in ("car", "van") else ("id", "photo"))
        for s, name, local, *_ in MERCHANTS:
            u = user(s, name, local, r.randint(90, 250))
            verified(u)
        for s, name, local, *_ in COURIERS:
            u = user(s, name, local, r.randint(60, 300))
            verified(u, ("id", "photo", "license"))
        for s, name, local, _company in CARRIERS:
            u = user(s, name, local, r.randint(120, 380), role="carrier")
            verified(u, ("id", "photo", "license", "vehicle"))
        for s, name, local, *_ in COMPANIES:
            user(s, name, local, r.randint(40, 200))

    # ---------- trips, parcels, conversations, reviews ----------
    def fill(self, text: str, p: dict) -> str:
        return text.format(**p)

    def thread(self, sender: str, traveler: str, lines, ctx: dict, start: datetime, unread_last: bool = False):
        when = start
        out = []
        for who, text in lines:
            when += timedelta(minutes=self.r.randint(3, 140))
            a, b = (sender, traveler) if who == "s" else (traveler, sender)
            out.append(self.add(Message(sender_id=a, receiver_id=b, body=self.fill(text, ctx), created_at=when,
                                        read_at=when + timedelta(minutes=self.r.randint(1, 30)))))
        if out and when > now() - timedelta(minutes=3):  # a conversation still going on: it ends a moment ago
            shift = when - (now() - timedelta(minutes=self.r.randint(3, 40)))
            for m in out:
                m.created_at -= shift
                m.read_at -= shift
            when -= shift
            unread_last = True
        for m in out:
            if m.read_at > now():
                m.read_at = None
        if unread_last and out:
            out[-1].read_at = None
        return when

    def trips_and_parcels(self):
        r = self.r
        senders = [self.uid(s[0]) for s in SENDERS] + [self.uid(c[0]) for c in COMPANIES]
        self.delivered: list[Parcel] = []
        self.active: list[Parcel] = []
        for s, name, _local, city, model, vtype in TRAVELERS:
            tid = self.uid(s)
            mine = [x for x in ROUTES if city in (x[0], x[1])] or ROUTES
            # past trips, then today's or upcoming ones
            plan = [(-r.randint(3, 160), "completed") for _ in range(r.randint(4, 7))]
            hour = (now() + timedelta(hours=1)).hour
            if r.random() < 0.35 and hour >= 8:  # on the road right now (left a couple of hours ago)
                plan.append((0, "in_progress"))
            plan += [(r.randint(1, 13), "upcoming") for _ in range(r.randint(2, 4))]
            for offset, status in plan:
                a, b, price = r.choice(mine)
                price = max(20, price + r.choice((-10, -5, 0, 0, 5, 10)))
                t = self.add(Trip(
                    id=f"TR0D{len(self.rows):05d}"[-12:], traveler_id=tid, from_city=a, to_city=b,
                    date=self.day(offset).isoformat(), time=f"{r.choice((6, 7, 8, 9, 10, 13, 14, 16, 17, 18)):02d}:{r.choice(('00', '15', '30', '45'))}",
                    price_cents=price * 100, seats=r.randint(2, 5), max_weight_kg=r.choice((5, 8, 10, 15, 20, 25)),
                    vehicle=vtype, vehicle_model=model, pickup=r.choice(PLACES[a]), dropoff=r.choice(PLACES[b]),
                    notes=r.choice(("", "", "Pas d'animaux ni d'objets interdits, merci.", "Colis bien emballés svp.",
                                    "Je peux faire un petit détour dans la ville d'arrivée.")),
                    status=status, created_at=min(self.at(offset - r.randint(2, 10), r.randint(8, 22)),
                                                  now() - timedelta(days=r.randint(1, 3), hours=r.randint(1, 9)))))
                if status == "in_progress":
                    t.time = f"{hour - 2:02d}:{r.choice(('00', '30'))}"
                if status == "upcoming" and r.random() < 0.4:
                    stops = [c for c in (self._stop(a, b),) if c]
                    hh = int(t.time[:2]) + max(1, round(_km(a, b) / 90))
                    arr = self.day(offset) + timedelta(days=hh // 24)
                    self.add(TripOption(trip_id=t.id, arrival=f"{arr.isoformat()}T{hh % 24:02d}:{t.time[3:]}",
                                        volume_l=r.choice((0, 60, 120, 300)), detour_km=r.choice((0, 5, 10, 20)),
                                        stops="|".join(stops)))
                self._parcels_on(t, offset, status, senders)

    def _stop(self, a, b):
        from .services import road_path
        path, _ = road_path(a, b)
        return path[1] if len(path) > 2 else ""

    def _parcels_on(self, t: Trip, offset: int, status: str, senders: list[str]):
        r = self.r
        n = {"completed": r.choice((1, 1, 2, 2, 3)), "in_progress": r.choice((1, 2)), "upcoming": r.choice((0, 1, 1, 2))}[status]
        used = 0
        for who in r.sample(senders, n):
            if used >= t.seats:
                break
            typ, content, kg, value = r.choice([c for c in CONTENTS if c[2] <= t.max_weight_kg] or CONTENTS[:3])
            qty = 1
            used += qty
            insurance = value >= 1000 and r.random() < 0.6
            price = t.price_cents * qty + (settings.insurance_fee_cents * qty if insurance else 0)
            dep = self.at(offset, int(t.time[:2]), int(t.time[3:]))
            # booked between the trip's publication and its departure (or now, for trips still to come)
            latest = min(dep - timedelta(hours=3), now() - timedelta(hours=2))
            created = t.created_at + (latest - t.created_at) * r.uniform(0.15, 0.85)
            if status == "completed":
                st = r.choices(("delivered", "cancelled", "declined"), (88, 7, 5))[0]
            elif status == "in_progress":
                st = "picked_up"
            else:
                st = r.choices(("awaiting", "accepted"), (45, 55))[0]
                if st == "awaiting":  # sent recently: the traveller has not answered yet
                    created = max(t.created_at, now() - timedelta(hours=r.randint(1, 20), minutes=r.randint(0, 59)))
            recip = r.choice(RECIPIENTS)
            p = self.add(Parcel(
                id=f"GJ0D{len(self.rows):05d}"[-12:], trip_id=t.id, sender_id=who, type=typ, content=content,
                declared_value_cents=value * 100, weight_kg=kg, quantity=qty, recipient=f"{recip} {self.r.choice('ABCDEFGHKLMNRST')}.",
                recipient_phone=self.phone(5000 + len(self.rows) % 9000), pickup=t.pickup, dropoff=t.dropoff,
                notes=r.choice(("", "", "Fragile, merci de le garder à plat.", "Appeler le destinataire 30 min avant.")),
                insurance=insurance, payment=r.choice(("wallet", "wallet", "card")), price_cents=price,
                handoff_code=f"{r.randint(1000, 9999)}", status=st, escrow="held", created_at=created))
            self.ledger(who, "payment", -price, created, p.id, f"{t.from_city} → {t.to_city}")
            ctx = {"from": t.from_city, "to": t.to_city, "time": t.time.replace(":", "h"), "place": t.pickup,
                   "recipient": recip, "weight": f"{kg:g}"}
            sender_name = self.users[who].name
            route = f"{t.from_city} → {t.to_city}"
            self.notify(t.traveler_id, "newRequest", f"{sender_name} · {route}", f"request/{p.id}", created + timedelta(seconds=5),
                        read=st != "awaiting")
            if st in ("accepted", "picked_up", "delivered"):
                p.accepted_at = min(created + timedelta(hours=r.randint(1, 10)), created + (now() - created) / 2)
                self.notify(who, "requestAccepted", f"{self.users[t.traveler_id].name} · {route}", f"parcel/{p.id}",
                            p.accepted_at, read=st != "accepted" or r.random() < 0.5)
            if st in ("picked_up", "delivered"):
                p.picked_at = max(p.accepted_at + timedelta(minutes=30), dep - timedelta(minutes=r.randint(5, 40)))
                if st == "picked_up":
                    p.picked_at = min(p.picked_at, now() - timedelta(minutes=r.randint(20, 90)))
                self.notify(who, "onRoad", f"{route} · #{p.id}", f"tracking/{p.id}", p.picked_at, read=st == "delivered")
            if st == "delivered":
                p.delivered_at = dep + timedelta(hours=max(1, round(_km(t.from_city, t.to_city) / 85)), minutes=r.randint(0, 50))
                net = int(round((price - (settings.insurance_fee_cents * qty if insurance else 0)) * (1 - settings.commission_rate)))
                self.ledger(t.traveler_id, "earning", net, p.delivered_at, p.id, route)
                self.ledger(None, "commission", price - net, p.delivered_at, p.id, "commission + assurance")
                p.escrow = "released"
                self.notify(who, "delivered", f"#{p.id}", f"parcel/{p.id}", p.delivered_at)
                self.delivered.append(p)
                p._trip = t
                if r.random() < 0.8:
                    self.thread(who, t.traveler_id, r.choice(THREAD_DELIVERED), ctx, dep - timedelta(hours=r.randint(3, 20)))
            elif st in ("cancelled", "declined"):
                p.escrow = "refunded"
                when = created + timedelta(hours=r.randint(2, 20))
                self.ledger(who, "refund", price, when, p.id, f"{route} · " + ("annulé" if st == "cancelled" else "refusé"))
                if st == "declined":
                    self.notify(who, "requestDeclined", f"{self.users[t.traveler_id].name} · {route}", "parcels", when)
            else:
                p._trip = t
                self.active.append(p)
                lines = {"awaiting": THREAD_AWAITING, "accepted": THREAD_ACCEPTED, "picked_up": THREAD_TRANSIT}[st]
                start = created if st == "awaiting" else p.accepted_at
                if st == "awaiting" and r.random() < 0.1:
                    continue
                self.thread(who, t.traveler_id, r.choice(lines), ctx, start, unread_last=r.random() < 0.5)

    def reviews(self):
        r = self.r
        for p in self.delivered:
            t = p._trip
            when = p.delivered_at + timedelta(hours=r.randint(1, 30))
            if r.random() < 0.82:
                rating, text = r.choice(TRAVELER_REVIEWS)
                if r.random() < 0.15:
                    text = ""
                self.add(Review(id=f"RV0D{len(self.rows):05d}"[-12:], parcel_id=p.id, author_id=p.sender_id,
                                target_id=t.traveler_id, rating=rating, comment=text, created_at=when))
            if r.random() < 0.55:
                rating, text = r.choice(SENDER_REVIEWS)
                self.add(Review(id=f"RV0D{len(self.rows):05d}"[-12:], parcel_id=p.id, author_id=t.traveler_id,
                                target_id=p.sender_id, rating=rating, comment=text,
                                created_at=when + timedelta(hours=r.randint(1, 12))))

    def troubles(self):
        """An open dispute, a settled one, a traveller cancellation with a claim, support tickets and chats."""
        r = self.r
        transit = [p for p in self.active if p.status == "picked_up"] or [p for p in self.active if p.status == "accepted"]
        if transit:
            p = transit[0]
            p.escrow = "frozen"
            self.add(Dispute(parcel_id=p.id, opened_by=p.sender_id, escrow_before="held",
                             reason="Le voyageur ne répond plus depuis ce matin et le destinataire n'a pas encore reçu le colis.",
                             created_at=now() - timedelta(hours=3)))
        if len(self.delivered) > 5:
            p = self.delivered[5]
            opened = p.delivered_at + timedelta(hours=5)
            self.add(Dispute(parcel_id=p.id, opened_by=p.sender_id, status="resolved", resolution="release_traveler",
                             escrow_before="released", reason="Le carton est arrivé un peu abîmé sur un coin.",
                             admin_note="Photos vérifiées : contenu intact, emballage seulement. Paiement du voyageur confirmé.",
                             created_at=opened, resolved_at=opened + timedelta(days=1)))
        accepted = [p for p in self.active if p.status == "accepted"]
        if accepted:
            p = accepted[-1]
            t = p._trip
            p.status, p.escrow = "cancelled", "refunded"
            self.active.remove(p)
            when = p.accepted_at + timedelta(hours=6)
            fee = int(round(p.price_cents * settings.cancel_fee_rate))
            self.ledger(p.sender_id, "refund", p.price_cents, when, p.id, f"{t.from_city} → {t.to_city} · annulé par le voyageur")
            self.ledger(t.traveler_id, "cancel_fee", -fee, when, p.id, f"Frais d'annulation #{p.id}")
            self.ledger(None, "commission", fee, when, p.id, f"Frais d'annulation · {t.traveler_id}")
            self.add(TravelerCancellation(parcel_id=p.id, traveler_id=t.traveler_id, fee_cents=fee, claim_status="pending",
                                          claim_reason="Ma voiture est tombée en panne la veille du départ, j'ai la facture du garage.",
                                          created_at=when))
            self.notify(p.sender_id, "cancelled", f"#{p.id}", f"parcel/{p.id}", when)
        users = [self.uid(s[0]) for s in SENDERS] + [self.uid(s[0]) for s in TRAVELERS]
        for (topic, subject, message, st), who in zip(TICKETS, r.sample(users, len(TICKETS))):
            self.add(SupportTicket(user_id=who, topic=topic, subject=subject, message=message, status=st,
                                   created_at=self.at(-r.randint(1, 25), r.randint(9, 20))))
        if self.support:
            for lines, who in zip(SUPPORT_THREADS, r.sample(users, len(SUPPORT_THREADS))):
                when = self.at(-r.randint(1, 20), r.randint(9, 18))
                for side, text in lines:
                    when += timedelta(minutes=r.randint(10, 90))
                    a, b = (who, self.support.id) if side == "u" else (self.support.id, who)
                    self.add(Message(sender_id=a, receiver_id=b, body=text, created_at=when, read_at=when + timedelta(minutes=20)))
        for who, (a, b) in zip(r.sample([self.uid(s[0]) for s in SENDERS], 6),
                               [("Agadir", "Tanger"), ("Oujda", "Casablanca"), ("Fès", "Agadir"),
                                ("Meknès", "Marrakech"), ("Tanger", "Oujda"), ("Rabat", "Agadir")]):
            self.add(RouteAlert(user_id=who, from_city=a, to_city=b, created_at=self.at(-r.randint(1, 30))))

    # ---------- E-COM: requests and offers ----------
    def ecom(self):
        from .routers.ecom import DISTRICTS, ecom_cap
        from .services import ecom_commission
        r = self.r
        travelers = [self.uid(t[0]) for t in TRAVELERS]
        clients = [self.uid(s[0]) for s in SENDERS] + [self.uid(c[0]) for c in COMPANIES]
        upcoming = [t for t in self.rows if isinstance(t, Trip) and t.status == "upcoming"]
        cats = [("documents", "Documents à signer", 0.3), ("small", "Boîte de pâtisseries", 1.5),
                ("medium", "Carton de vêtements", 5), ("fragile", "Service à thé en verre", 3),
                ("large", "Valise", 15), ("small", "Téléphone neuf sous blister", 0.6),
                ("medium", "Courses pour ma grand-mère", 6)]
        plans = (["open"] * 16) + ["accepted", "accepted", "picked_up", "picked_up", "delivered", "delivered",
                                    "delivered", "closed", "closed", "closed", "cancelled"]
        for i, plan in enumerate(plans):
            local = r.random() < 0.4
            if local:
                a = b = r.choice(["Casablanca", "Rabat", "Marrakech", "Fès", "Tanger"])
                areas = list(DISTRICTS.get(a, {})) or ["Centre"]
                pa, da = r.sample(areas, 2) if len(areas) > 1 else (areas[0], areas[0])
            else:
                a, b, _ = r.choice(ROUTES)
                pa = r.choice(list(DISTRICTS.get(a, {})) or ["Centre"])
                da = r.choice(list(DISTRICTS.get(b, {})) or ["Centre"])
            who = r.choice(clients)
            company = who in [self.uid(c[0]) for c in COMPANIES]
            cat, content, kg = (("goods", "Cartons de marchandises", 120) if company and not local else r.choice(cats))
            urgent = r.random() < 0.2
            future = plan == "open"
            # wished day: still to come for open and planned ones, today for those on the road,
            # yesterday for those delivered (client can still report a problem), weeks ago for closed ones
            offset = {"open": r.randint(1, 6), "accepted": r.randint(1, 3), "picked_up": 0, "delivered": -1,
                      "closed": -r.randint(4, 40), "cancelled": r.randint(1, 5)}[plan]
            cap = ecom_cap("local" if local else "national", a, b, cat, kg, 1, urgent, r.uniform(3, 14) if local else None)
            created = min(self.at(min(offset, 0) - r.randint(2, 4), r.randint(8, 21)), now() - timedelta(days=1, hours=2))
            if future:
                created = now() - timedelta(hours=r.randint(3, 40))
            req = self.add(EcomRequest(
                id=f"EC0D{i:03d}", sender_id=who, market="local" if local else "national", from_city=a, to_city=b,
                pickup_area=pa, pickup_address=f"{r.randint(1, 120)} rue {r.choice(('des Orangers', 'Ibn Sina', 'Al Massira', 'Moulay Youssef', 'Allal Ben Abdellah'))}",
                dropoff_area=da, dropoff_address=f"Résidence {r.choice(('Al Amal', 'Yasmine', 'Nour', 'Les Jardins'))}, apt {r.randint(1, 40)}",
                access_notes=r.choice(("", "Interphone 12, 3e étage", "Appeler en arrivant devant la pharmacie")),
                category=cat, content=content, weight_kg=kg, quantity=1, value_cents=r.choice((0, 300, 800, 1500)) * 100,
                date=self.day(offset).isoformat(), flex_days=r.choice((0, 1, 2, 3)), slot=r.choice(("any", "morning", "afternoon", "evening")),
                urgent=urgent, distance_km=cap["km"], recipient=f"{r.choice(RECIPIENTS)} {r.choice('ABCDEHKLMN')}.",
                recipient_phone=self.phone(7000 + i), cap_cents=cap["cap"], pickup_code=f"{r.randint(1000, 9999)}",
                created_at=created))
            if plan == "cancelled":
                req.status = "cancelled"
                continue
            fitting = [t for t in upcoming if t.traveler_id != who and (
                (local and a in (t.from_city, t.to_city)) or (not local and t.from_city == a and t.to_city == b))]
            bidders = r.sample(travelers, r.randint(1, 4))
            offers = []
            for j, tv in enumerate(bidders):
                trip = next((t for t in fitting if t.traveler_id == tv), None)
                price = int(round(cap["cap"] * r.uniform(0.7, 1.0) / 500)) * 500 or 500
                hh = r.randint(8, 18)
                offers.append(self.add(EcomOffer(
                    id=f"OF0D{i:03d}{j}", request_id=req.id, traveler_id=tv, trip_id=trip.id if trip else None,
                    price_cents=min(price, cap["cap"]), depart_time=f"{hh:02d}:00", eta=f"{min(23, hh + (1 if local else 4)):02d}:30",
                    vehicle="van" if cat == "goods" else r.choice(("car", "car", "moto", "van")), detour_km=r.choice((0, 2, 5, 8)),
                    message=r.choice(OFFER_MESSAGES),
                    created_at=min(created + timedelta(minutes=r.randint(15, 300)), now() - timedelta(minutes=r.randint(5, 60))))))
                self.notify(who, "ecomNewOffer", f"{self.users[tv].name} · {a} → {b}", f"ecom-request/{req.id}",
                            offers[-1].created_at, read=not future)
            if plan == "open":
                continue
            chosen = offers[0]
            for o in offers[1:]:
                o.status = "rejected"
            chosen.status = "accepted"
            chosen_at = max(o.created_at for o in offers) + timedelta(hours=r.randint(1, 5))
            trip = self.add(Trip(
                id=f"TR0DE{i:03d}", traveler_id=chosen.traveler_id, from_city=a, to_city=b, date=req.date,
                time=chosen.depart_time, price_cents=chosen.price_cents, seats=1, max_weight_kg=max(kg, 0.1),
                vehicle=chosen.vehicle, pickup=pa, dropoff=da, notes=f"E-COM #{req.id}",
                status="completed" if plan in ("delivered", "closed") else "upcoming", created_at=chosen_at))
            p = self.add(Parcel(
                id=f"GJ0DE{i:03d}", trip_id=trip.id, sender_id=who,
                type={"fragile": "medium", "goods": "large", "pallet": "large"}.get(cat, cat), content=content,
                declared_value_cents=req.value_cents, weight_kg=kg, quantity=1, recipient=req.recipient,
                recipient_phone=req.recipient_phone, pickup=f"{req.pickup_address}, {a}", dropoff=f"{req.dropoff_address}, {b}",
                notes=" · ".join(x for x in (f"E-COM #{req.id}", req.access_notes) if x), insurance=False,
                payment="wallet", price_cents=chosen.price_cents, handoff_code=f"{r.randint(1000, 9999)}",
                status="accepted", escrow="held", created_at=chosen_at, accepted_at=chosen_at))
            req.status, req.offer_id, req.parcel_id = "booked", chosen.id, p.id
            self.add(EcomTracking(request_id=req.id, token=secrets.token_urlsafe(18), created_at=chosen_at))
            self.ledger(who, "payment", -p.price_cents, chosen_at, p.id, f"E-COM {a} → {b}")
            self.notify(chosen.traveler_id, "ecomOfferAccepted", f"{self.users[who].name} · {a} → {b}", f"ecom-job/{req.id}",
                        chosen_at, read=plan != "accepted")
            dep = self.at(date.fromisoformat(req.date), int(chosen.depart_time[:2]))
            if plan == "picked_up":
                p.status, p.picked_at = "picked_up", max(chosen_at + timedelta(minutes=20), now() - timedelta(hours=r.randint(1, 3)))
                if i % 2:
                    req.arrived_at = now() - timedelta(minutes=15)
            if plan in ("delivered", "closed"):
                p.status, p.picked_at = "delivered", max(dep, chosen_at + timedelta(minutes=20))
                p.delivered_at = p.picked_at + timedelta(hours=1 if local else 4)
            if plan == "closed":
                rate = ecom_commission(req.market)
                net = int(round(p.price_cents * (1 - rate)))
                paid = p.delivered_at + timedelta(hours=settings.ecom_release_hours)
                self.ledger(chosen.traveler_id, "earning", net, paid, p.id, f"{a} → {b}")
                self.ledger(None, "commission", p.price_cents - net, paid, p.id, "commission + assurance")
                p.escrow = "released"
                self.notify(chosen.traveler_id, "ecomPaid", f"{net / 100:g} MAD · #{req.id}", f"ecom-job/{req.id}", paid)
                rating, text = r.choice(TRAVELER_REVIEWS[:14])
                self.add(Review(id=f"RV0DE{i:03d}", parcel_id=p.id, author_id=who, target_id=chosen.traveler_id,
                                rating=rating, comment=text, created_at=p.delivered_at + timedelta(hours=3)))
            ctx = {"from": a, "to": b, "time": chosen.depart_time.replace(":", "h"), "place": pa,
                   "recipient": req.recipient.split()[0], "weight": f"{kg:g}"}
            lines = r.choice(THREAD_ACCEPTED if plan == "accepted" else THREAD_TRANSIT if plan == "picked_up" else THREAD_DELIVERED)
            self.thread(who, chosen.traveler_id, lines, ctx, chosen_at)

    # ---------- Local e-commerce: shops, drivers, orders ----------
    def shops(self):
        from .routers.shop import CITY_POINTS, leg_fees, net_of
        r = self.r
        couriers: dict[str, list[str]] = {}
        for s, _name, _local, city, vehicle in COURIERS:
            uid = self.uid(s)
            cx, cy = CITY_POINTS[city]["center"]
            g = r.choice((1500, 2000, 3000, 5000)) * 100
            self.add(Courier(user_id=uid, city=city, vehicle=vehicle, lat=cx + r.uniform(-0.03, 0.03),
                             lng=cy + r.uniform(-0.03, 0.03), status=r.choice(("available", "available", "busy", "offline")),
                             guarantee_cents=g, updated_at=now()))
            when = self.users[uid].created_at + timedelta(days=1)
            self.ledger(uid, "topup", g, when, None, "Carte bancaire (sandbox)")
            self.ledger(uid, "guarantee_lock", -g, when + timedelta(minutes=2), None, "Garantie livreur")
            couriers.setdefault(city, []).append(uid)
        n = 0
        for s, _owner, _local, shop, city, address, kind in MERCHANTS:
            mid = self.uid(s)
            cx, cy = CITY_POINTS[city]["center"]
            lat, lng = cx + r.uniform(-0.01, 0.01), cy + r.uniform(-0.01, 0.01)
            self.add(Shop(user_id=mid, name=shop, city=city, address=address, phone=self.users[mid].phone, lat=lat, lng=lng,
                          created_at=self.users[mid].created_at + timedelta(hours=3)))
            for k in range(r.randint(7, 11)):
                n += 1
                to = city if r.random() < 0.65 else r.choice([c for c in couriers if c != city and _km(city, c)])
                mode = "relay" if to != city else r.choice(("instant", "instant", "warehouse"))
                fees = leg_fees(mode, city, to)
                item, value = r.choice(SHOP_ITEMS[kind])
                st = r.choices(("delivered", "in_progress", "requested", "open", "cancelled"), (60, 12, 12, 10, 6))[0]
                created = self.at(-r.randint(0 if st != "delivered" else 1, 2 if st != "delivered" else 45), r.randint(9, 20))
                if created > now():
                    created = now() - timedelta(hours=r.randint(1, 5))
                o = self.add(ShopOrder(
                    id=f"SO0D{n:03d}", merchant_id=mid, mode=mode, from_city=city, to_city=to, client_name=r.choice(CLIENTS),
                    client_phone=self.phone(8000 + n), client_address=f"{r.randint(1, 90)} {r.choice(('rue Tarik Ibn Ziad', 'avenue des FAR', 'boulevard Zerktouni', 'rue Oued Sebou'))}",
                    content=item, value_cents=value * 100, cod_cents=(value * 100 if r.random() < 0.6 else 0),
                    fee_cents=sum(fees), urgent=r.random() < 0.15, client_code=f"{r.randint(0, 9999):04d}",
                    track_token=secrets.token_urlsafe(12), status="open", created_at=created))
                self.ledger(mid, "shop_fee", -o.fee_cents, created, None, f"Livraison #{o.id} · {o.client_name}")
                origin, dest = CITY_POINTS[city], CITY_POINTS[to]
                label, client = f"{shop} · {address}", f"{o.client_address}, {to}"
                if mode == "instant":
                    plan = [("local", city, label, client, lat, lng)]
                elif mode == "warehouse":
                    w = origin["warehouse"]
                    plan = [("local", city, w[0], client, w[1], w[2])]
                else:
                    a, b = origin["relay"], dest["relay"]
                    plan = [("local", city, label, f"{a[0]}, {city}", lat, lng),
                            ("intercity", city, f"{a[0]}, {city}", f"{b[0]}, {to}", a[1], a[2]),
                            ("local", to, f"{b[0]}, {to}", client, b[1], b[2])]
                legs = []
                for seq, (lk, lc, start, end, la, ln) in enumerate(plan, start=1):
                    legs.append(self.add(ShopLeg(order_id=o.id, seq=seq, kind=lk, city=lc, start_label=start[:200],
                                                 end_label=end[:200], start_lat=la, start_lng=ln, fee_cents=fees[seq - 1],
                                                 pickup_code=f"{r.randint(0, 9999):04d}")))
                pick = lambda c: r.choice(couriers.get(c) or [None])  # noqa: E731
                if st == "cancelled":
                    o.status = "cancelled"
                    for leg in legs:
                        leg.status = "cancelled"
                    self.ledger(mid, "shop_refund", o.fee_cents, created + timedelta(minutes=30), None, f"Livraison annulée #{o.id}")
                elif st == "requested":
                    c = pick(legs[0].city)
                    if c:
                        legs[0].courier_id, legs[0].status, legs[0].requested_at = c, "requested", now() - timedelta(minutes=r.randint(2, 25))
                        self.notify(c, "shopJobRequest", f"#{o.id} · {legs[0].start_label}", "space-courier",
                                    legs[0].requested_at, read=False)
                elif st == "in_progress":
                    c = pick(legs[0].city)
                    if c:
                        legs[0].courier_id, legs[0].status = c, "picked_up"
                        legs[0].requested_at = created + timedelta(minutes=5)
                        legs[0].accepted_at = created + timedelta(minutes=8)
                        legs[0].picked_at = min(created + timedelta(minutes=30), now() - timedelta(minutes=5))
                        o.status = "in_progress"
                        self.notify(mid, "shopPickedUp", f"{self.users[c].name} · {legs[0].start_label}", f"shop-order/{o.id}",
                                    legs[0].picked_at, read=False)
                elif st == "delivered":
                    t0 = created + timedelta(minutes=10)
                    for leg in legs:
                        c = pick(leg.city)
                        if not c:
                            break
                        leg.courier_id, leg.status = c, "done"
                        leg.requested_at, leg.accepted_at = t0, t0 + timedelta(minutes=3)
                        leg.picked_at = t0 + timedelta(minutes=20)
                        leg.done_at = t0 + timedelta(minutes=55 if leg.kind == "local" else 240)
                        net = net_of(leg.fee_cents)
                        self.ledger(c, "earning", net, leg.done_at, None, f"Livraison #{o.id} · étape {leg.seq}")
                        self.ledger(None, "commission", leg.fee_cents - net, leg.done_at, None, f"Commission livraison #{o.id} · {c}")
                        t0 = leg.done_at
                    else:
                        o.status, o.delivered_at = "delivered", t0
                        self.notify(mid, "shopDelivered", f"#{o.id} · {o.client_name}", f"shop-order/{o.id}", t0)
                        if o.cod_cents:
                            self.ledger(legs[-1].courier_id, "cod_collected", -o.cod_cents, t0, None, f"Encaissé pour #{o.id}")
                            due = t0 + timedelta(hours=settings.shop_payout_hours)
                            o.payout_due_at = due
                            if due < now():
                                o.payout_status, o.paid_at = "paid", due
                                self.ledger(mid, "shop_payout", o.cod_cents, due, None, f"Encaissement #{o.id} · {o.client_name}")
                                self.notify(mid, "shopPayout", f"{o.cod_cents / 100:g} MAD · #{o.id}", f"shop-order/{o.id}", due)
                            else:
                                o.payout_status = "pending"

    # ---------- Moving & logistics ----------
    def logistics(self):
        r = self.r
        for vid, owner, typ, model, kg, m3, base, zones, helpers, day, km, desc in VEHICLES:
            uid = self.uid(owner)
            self.add(Vehicle(id=vid, owner_id=uid, type=typ, model=model, capacity_kg=kg, volume_m3=m3, base_city=base,
                             zones=zones, helpers=helpers, contact_name=self.users[uid].name, contact_phone=self.users[uid].phone,
                             day_rate_cents=day * 100, km_rate_cents=int(km * 100), description=desc,
                             created_at=self.users[uid].created_at + timedelta(days=2)))
        clients = [self.uid(c[0]) for c in COMPANIES] + [self.uid(s[0]) for s in SENDERS[:8]] + [self.uid(m[0]) for m in MERCHANTS]
        goods = [("Électroménager (frigo + machine à laver)", 180, 2.5), ("Palettes de carrelage", 900, 3),
                 ("Meubles d'un salon", 400, 8), ("Cartons de livres", 250, 2), ("Agrumes en cagettes", 1200, 6),
                 ("Matériel de chantier", 600, 4), ("Stock de vêtements", 300, 5)]
        n = 0
        for vid, owner, typ, model, kg, m3, base, zones, *_ in VEHICLES:
            uid = self.uid(owner)
            for k in range(r.randint(2, 3)):
                n += 1
                future = k > 0 or r.random() < 0.5
                offset = r.randint(1, 12) if future else -r.randint(3, 30)
                dest = r.choice([c for c in PLACES if c != base])
                a, b = (dest, base) if r.random() < 0.6 else (base, dest)
                kind = r.choice(("empty", "empty", "partial"))
                free = kg if kind == "empty" else round(kg * r.uniform(0.3, 0.6))
                price = int(max(300, _km(a, b) * (km_rate(vid) * 0.6)) // 50 * 50)
                f = self.add(FreightTrip(
                    id=f"FR0D{n:03d}", carrier_id=uid, vehicle_id=vid, kind=kind, from_city=a, to_city=b,
                    date=self.day(offset).isoformat(), time=f"{r.choice((5, 6, 7, 8, 14)):02d}:00", flex_days=r.choice((0, 0, 1, 2)),
                    free_kg=free, free_m3=round(m3 * (1 if kind == "empty" else 0.5), 1), price_cents=price * 100,
                    notes=r.choice(("Retour à vide, prix négociable.", "Chargement possible la veille au soir.",
                                    "Sangles et couvertures fournies.", "")),
                    status="open" if future else "completed", created_at=self.at(min(offset, 0) - r.randint(2, 8))))
                for j in range(r.choice((0, 1, 1, 2))):
                    who = r.choice(clients)
                    g, gkg, gm3 = r.choice(goods)
                    st = r.choice(("pending", "accepted", "declined")) if future else "accepted"
                    created = min(f.created_at + timedelta(hours=r.randint(2, 40)), now() - timedelta(minutes=r.randint(30, 300)))
                    q = self.add(FreightRequest(
                        id=f"FQ0D{n:03d}{j}", freight_id=f.id, client_id=who, goods=g, weight_kg=min(gkg, free),
                        volume_m3=gm3, pickup=r.choice(PLACES[a]), dropoff=r.choice(PLACES[b]),
                        offer_cents=int(price * r.uniform(0.3, 0.8)) * 100,
                        message=r.choice(("Bonjour, c'est possible de charger le matin ?", "Marchandise bien emballée, 2 personnes pour aider.",
                                          "Merci de m'appeler pour confirmer l'adresse.")),
                        status=st, created_at=created,
                        answered_at=min(created + timedelta(hours=3), created + (now() - created) / 2) if st != "pending" else None))
                    self.notify(uid, "freightRequest", f"{self.users[who].name} · {a} → {b}", "space-logistics", created,
                                read=st != "pending")
                    if st == "accepted":
                        self.notify(who, "freightAccepted", f"{self.users[uid].name} · {a} → {b}", "space-logistics", q.answered_at)
                    elif st == "declined":
                        self.notify(who, "freightDeclined", f"{a} → {b}", "space-logistics", q.answered_at)
        fee = settings.logistics_pro_monthly_cents
        for s, _name, _local, company, activity, _city in COMPANIES:
            uid = self.uid(s)
            start = self.at(-r.randint(2, 20), 11)
            self.add(LogisticsPass(user_id=uid, kind="pro", company=company, activity=activity, amount_cents=fee,
                                   ice=f"00{r.randint(1000000000000, 9999999999999)}"[:15],
                                   starts_at=start, ends_at=start + timedelta(days=settings.logistics_pro_days), created_at=start))
            self.ledger(uid, "logistics_pro", -fee, start, None, f"GOTRAJET Pro · {company}")
            self.ledger(None, "commission", fee, start, None, f"GOTRAJET Pro · {uid}")
            self.notify(uid, "logisticsProActive", company, "space-logistics", start)
            for vid in r.sample([v[0] for v in VEHICLES], 2):
                self.add(LogisticsPass(user_id=uid, kind="view", vehicle_id=vid, amount_cents=0,
                                       created_at=start + timedelta(days=1)))

    # ---------- Wallets: subscriptions, top-ups so nobody is negative, payouts ----------
    def wallets(self):
        from .services import subscription_ref
        r = self.r
        fee = settings.monthly_fee_cents
        this_month = self.today.replace(day=1)
        for s, *_ in TRAVELERS:
            uid = self.uid(s)
            m = this_month
            for back in range(r.randint(1, 4)):
                key = m.strftime("%Y-%m")
                when = self.at(m, 9, r.randint(0, 59))
                if back and when < self.users[uid].created_at:
                    break  # no subscription for months before they joined
                when = min(max(when, self.users[uid].created_at + timedelta(days=1)), now() - timedelta(hours=1))
                self.ledger(uid, "subscription", -fee, when, None, subscription_ref(key))
                self.ledger(None, "commission", fee, when, None, f"{subscription_ref(key)} · {uid}")
                if back == 0:
                    self.notify(uid, "subscriptionPaid", f"{fee / 100:g} MAD · {key}", "space-traveler", when)
                m = (m - timedelta(days=1)).replace(day=1)
        # Payouts: travellers withdraw part of their earnings (one still waiting for the team)
        balances = self._balances()
        for k, (s, *_rest) in enumerate(TRAVELERS):
            uid = self.uid(s)
            bal = balances.get(uid, 0)
            if bal > 30000 and k % 3 != 2:
                amount = int(bal * r.uniform(0.4, 0.7)) // 1000 * 1000
                when = now() - timedelta(days=r.randint(1, 20))
                st = "requested" if k == 0 else "paid"
                po = self.add(Payout(id=f"PO0D{k:03d}", user_id=uid, amount_cents=amount, method=r.choice(("bank", "cash")),
                                     details=r.choice(("RIB 011 780 0000 1234 5678 9012 34", "Retrait Wafacash")),
                                     status=st, created_at=when, processed_at=when + timedelta(days=1) if st == "paid" else None))
                self.ledger(uid, "payout", -amount, when, None, f"Retrait {po.id}")
                self.notify(uid, "payoutPaid" if st == "paid" else "payoutRequested", f"{amount / 100:g} MAD", "earnings",
                            po.processed_at or when)
        # Top-ups: card or cash agencies, before the first spending, so every balance stays positive
        balances = self._balances()
        first = self._first_movement()
        k = 0
        for uid, u in self.users.items():
            bal = balances.get(uid, 0)
            need = -bal + r.choice((0, 50, 120, 200, 350)) * 100
            if need <= 0:
                continue
            when = min(first.get(uid, now()), now()) - timedelta(hours=r.randint(2, 48))
            when = max(when, u.created_at + timedelta(minutes=30))
            amount = int(-(-need // 1000) * 1000)
            if r.random() < 0.35:
                k += 1
                net = r.choice(("Cash Plus", "Wafacash", "Barid Cash", "Damane Cash"))
                ref = f"{r.randint(10 ** 9, 10 ** 10 - 1)}"
                self.add(CashTopup(id=f"CT0D{k:04d}", user_id=uid, network=net, reference=ref, amount_cents=amount,
                                   status="paid", created_at=when - timedelta(hours=1), expires_at=when + timedelta(days=2),
                                   paid_at=when, agency_txn_id=f"DEMO-{k:05d}"))
                self.ledger(uid, "topup", amount, when, None, f"{net} · {ref}")
                self.notify(uid, "paymentConfirmed", f"{amount / 100:g} MAD · {net}", "wallet", when)
            else:
                self.ledger(uid, "topup", amount, when, None, "Carte bancaire (sandbox)")

    def _balances(self) -> dict[str, int]:
        out: dict[str, int] = {}
        for x in self.rows:
            if isinstance(x, LedgerEntry) and x.user_id:
                out[x.user_id] = out.get(x.user_id, 0) + x.amount_cents
        return out

    def _first_movement(self) -> dict[str, datetime]:
        out: dict[str, datetime] = {}
        for x in self.rows:
            if isinstance(x, LedgerEntry) and x.user_id and x.amount_cents < 0:
                out[x.user_id] = min(out.get(x.user_id, x.created_at), x.created_at)
        return out

    def chatter(self):
        """A few unread notifications so the bell is alive for every kind of member."""
        for p in self.active:
            if p.status == "awaiting":
                self.notify(p.sender_id, "requestSent", f"{p._trip.from_city} → {p._trip.to_city}", f"parcel/{p.id}", p.created_at)
        for m in [x for x in self.rows if isinstance(x, Message) and x.read_at is None]:
            if m.receiver_id in self.users and m.sender_id in self.users:
                self.notify(m.receiver_id, "newMessage", self.users[m.sender_id].name, "messages", m.created_at, read=False)

    def build(self):
        self.people()
        self.trips_and_parcels()
        self.reviews()
        self.troubles()
        self.ecom()
        self.shops()
        self.logistics()
        self.wallets()
        self.chatter()
        return self.rows


def _km(a: str, b: str) -> int:
    from .services import road_path
    return road_path(a, b)[1]


def km_rate(vid: str) -> float:
    return next(v[10] for v in VEHICLES if v[0] == vid)


def load(db: Session, admin_id: str = "") -> dict:
    """Adds the demo data in one transaction (a handful of round trips, also on a distant database)."""
    if settings.is_prod:
        raise RuntimeError("demo data is never loaded in production")
    if is_loaded(db):
        return status(db)
    rows = _Builder(db).build()
    order = [User, VerificationDoc, Trip, TripOption, Parcel, EcomRequest, EcomOffer, EcomTracking, Shop, Courier,
             ShopOrder, ShopLeg, Vehicle, FreightTrip, FreightRequest, LogisticsPass, Review, Dispute,
             TravelerCancellation, LedgerEntry, CashTopup, Payout, Message, Notification, SupportTicket, RouteAlert]
    missing = {type(x).__name__ for x in rows} - {m.__name__ for m in order}
    assert not missing, missing
    for model in order:  # parents first: the objects carry ids only, no relationships
        batch = [x for x in rows if type(x) is model]
        for x in batch:
            x.__dict__.pop("_trip", None)
        db.add_all(batch)
        db.flush()
    _flag(db, 1, admin_id)
    db.commit()
    log.warning("Demo data loaded: %d records (password %s, e-mails @%s)", len(rows), DEMO_PASSWORD, DEMO_DOMAIN)
    return status(db)


def remove(db: Session, admin_id: str = "") -> dict:
    """Deletes every demo record, children first. Records of real members linked to demo ones (a parcel a real
    member booked on a demo trip, a message to a demo member) go with them, as if they never happened."""
    users = select(User.id).where(User.id.like(ID_PREFIX + "%"))
    trips = select(Trip.id).where(Trip.traveler_id.in_(users))
    parcels = select(Parcel.id).where(or_(Parcel.sender_id.in_(users), Parcel.trip_id.in_(trips)))
    requests = select(EcomRequest.id).where(EcomRequest.sender_id.in_(users))
    orders = select(ShopOrder.id).where(ShopOrder.merchant_id.in_(users))
    freights = select(FreightTrip.id).where(FreightTrip.carrier_id.in_(users))
    vehicles = select(Vehicle.id).where(Vehicle.owner_id.in_(users))
    messages = select(Message.id).where(or_(Message.sender_id.in_(users), Message.receiver_id.in_(users)))
    p_ids = list(db.scalars(parcels))
    steps = [
        delete(MessagePhoto).where(MessagePhoto.message_id.in_(messages)),
        delete(Message).where(or_(Message.sender_id.in_(users), Message.receiver_id.in_(users))),
        delete(Notification).where(Notification.user_id.in_(users)),
        delete(Review).where(or_(Review.parcel_id.in_(p_ids), Review.author_id.in_(users), Review.target_id.in_(users))),
        delete(ParcelPhoto).where(ParcelPhoto.parcel_id.in_(p_ids)),
        delete(Dispute).where(Dispute.parcel_id.in_(p_ids)),
        delete(TravelerCancellation).where(or_(TravelerCancellation.parcel_id.in_(p_ids), TravelerCancellation.traveler_id.in_(users))),
        delete(EcomTracking).where(EcomTracking.request_id.in_(requests)),
        delete(EcomPhoto).where(EcomPhoto.request_id.in_(requests)),
        delete(EcomOffer).where(or_(EcomOffer.request_id.in_(requests), EcomOffer.traveler_id.in_(users))),
        delete(EcomRequest).where(EcomRequest.id.in_(requests)),
        delete(LedgerEntry).where(or_(LedgerEntry.user_id.in_(users), LedgerEntry.parcel_id.in_(p_ids),
                                      (LedgerEntry.user_id.is_(None) & LedgerEntry.ref.like("%" + ID_PREFIX + "%")))),
        delete(Parcel).where(Parcel.id.in_(p_ids)),
        delete(TripOption).where(TripOption.trip_id.in_(trips)),
        delete(Trip).where(Trip.traveler_id.in_(users)),
        delete(ShopLeg).where(or_(ShopLeg.order_id.in_(orders), ShopLeg.courier_id.in_(users))),
        delete(ShopOrder).where(ShopOrder.merchant_id.in_(users)),
        delete(Shop).where(Shop.user_id.in_(users)),
        delete(Courier).where(Courier.user_id.in_(users)),
        delete(FreightRequest).where(or_(FreightRequest.freight_id.in_(freights), FreightRequest.client_id.in_(users))),
        delete(FreightTrip).where(or_(FreightTrip.carrier_id.in_(users), FreightTrip.vehicle_id.in_(vehicles))),
        delete(LogisticsPass).where(or_(LogisticsPass.user_id.in_(users), LogisticsPass.vehicle_id.in_(vehicles))),
        delete(Vehicle).where(Vehicle.owner_id.in_(users)),
        delete(RouteAlert).where(RouteAlert.user_id.in_(users)),
        delete(SupportTicket).where(SupportTicket.user_id.in_(users)),
        delete(CashTopup).where(CashTopup.user_id.in_(users)),
        delete(Payout).where(Payout.user_id.in_(users)),
        delete(VerificationDoc).where(VerificationDoc.user_id.in_(users)),
        delete(PhoneCode).where(PhoneCode.user_id.in_(users)),
        delete(TwoFactor).where(TwoFactor.user_id.in_(users)),
        delete(PasswordReset).where(PasswordReset.user_id.in_(users)),
        delete(User).where(User.id.like(ID_PREFIX + "%")),
    ]
    for stmt in steps:
        db.execute(stmt.execution_options(synchronize_session=False))
    _flag(db, 0, admin_id)
    db.commit()
    log.warning("Demo data removed")
    return status(db)


def roll_dates(db: Session) -> None:
    """Keeps the demo market alive: upcoming demo trips, open E-COM requests and freight trips whose date has
    passed move forward by whole weeks; demo requests that expired meanwhile open again with their offers."""
    today = (now() + timedelta(hours=1)).date()
    users = select(User.id).where(User.id.like(ID_PREFIX + "%"))

    def later(d: str) -> str:
        x = date.fromisoformat(d)
        while x < today + timedelta(days=1):
            x += timedelta(days=7)
        return x.isoformat()

    changed = False
    for t in db.scalars(select(Trip).where(Trip.traveler_id.in_(users), Trip.status == "upcoming",
                                           Trip.date < today.isoformat())):
        t.date, changed = later(t.date), True
        o = db.get(TripOption, t.id)
        if o and o.arrival:
            o.arrival = ""
    for r in db.scalars(select(EcomRequest).where(EcomRequest.sender_id.in_(users), EcomRequest.status.in_(("open", "expired")),
                                                  EcomRequest.date < today.isoformat())):
        if r.status == "expired":
            for o in db.scalars(select(EcomOffer).where(EcomOffer.request_id == r.id, EcomOffer.status == "rejected")):
                o.status = "pending"
        r.status, r.date, changed = "open", later(r.date), True
    for f in db.scalars(select(FreightTrip).where(FreightTrip.carrier_id.in_(users), FreightTrip.status == "open",
                                                  FreightTrip.date < today.isoformat())):
        f.date, changed = later(f.date), True
    if changed:
        db.commit()


if __name__ == "__main__":  # python -m backend.app.demo load | remove | status
    import json
    import sys

    from .db import Base, SessionLocal, engine
    Base.metadata.create_all(engine)
    cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
    with SessionLocal() as s:
        out = load(s) if cmd == "load" else remove(s) if cmd == "remove" else status(s)
    print(json.dumps(out, ensure_ascii=False, indent=2))
