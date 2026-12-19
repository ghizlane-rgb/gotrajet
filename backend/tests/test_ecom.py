"""E-COM: requests in two markets, GOTRAJET price cap, travellers' offers, the client's choice with escrow,
pickup code, arrival, delivery code, commission and the admin indicators.
Run: python -m pytest backend/tests -q"""
from datetime import date, timedelta

import pytest
from sqlalchemy import select

# test_api must be imported first: it points the app at a temporary database before the settings load.
from .test_api import TOMORROW, admin, balance, make_verified_traveler, publish, register, server  # noqa: F401, I001

from backend.app.config import settings  # noqa: E402
from backend.app.db import SessionLocal  # noqa: E402
from backend.app.models import EcomRequest, Parcel  # noqa: E402
from backend.app.routers.ecom import ecom_cap  # noqa: E402


@pytest.fixture(autouse=True)
def scale(monkeypatch):
    for k, v in {"ecom_local_base_cents": 30_00, "ecom_local_cents_per_km": 3_00, "ecom_national_base_cents": 40_00,
                 "ecom_national_cents_per_km": 30, "ecom_free_kg": 5.0, "ecom_cents_per_extra_kg": 2_00,
                 "ecom_urgent_rate": 0.2, "ecom_max_detour_km": 30.0, "ecom_release_hours": 48.0}.items():
        monkeypatch.setattr(settings, k, v)


def body(**kw):
    b = {"market": "national", "from": "Casablanca", "to": "Marrakech", "category": "small", "weight": 3,
         "pickupArea": "Maârif", "pickupAddress": "12 rue Ibn Batouta", "dropoffArea": "Guéliz",
         "dropoffAddress": "45 avenue Mohammed V", "accessNotes": "3e étage", "content": "Livres",
         "date": TOMORROW, "recipient": "Hind A.", "recipientPhone": "0600000301", "acceptRules": True}
    b.update(kw)
    return b


def sender(email, phone, money=500):
    s = register("Client " + email[:4], email, phone)
    if money:
        assert s.post("/api/wallet/card-topup", json={"amount": money}).status_code == 200
    return s


def offer(t, rid, price, **kw):
    return t.post(f"/api/ecom/requests/{rid}/offers", json={"price": price, "departTime": "09:00", "eta": "13:00", **kw})


def test_cap_formula():
    # national Casablanca → Marrakech: 40 + 240 km × 0.30 = 112 → 115 MAD (rounded up to 5)
    assert ecom_cap("national", "Casablanca", "Marrakech", "small", 3)["cap"] == 115_00
    # local, 8 km by default: 30 + 24 = 54 → 55; 10 kg adds (10 − 5) × 2 = 10 → 64 → 65
    assert ecom_cap("local", "Casablanca", "Casablanca", "small", 3)["cap"] == 55_00
    assert ecom_cap("local", "Casablanca", "Casablanca", "small", 10)["cap"] == 65_00
    # volumetric weight counts when larger: 60 × 50 × 50 / 5000 = 30 kg
    assert ecom_cap("local", "Casablanca", "Casablanca", "small", 1, dims=(60, 50, 50))["billableKg"] == 30
    # category, quantity and urgency multiply
    assert ecom_cap("national", "Casablanca", "Marrakech", "large", 3)["cap"] == 195_00  # 112 × 1.7 = 190.4
    assert ecom_cap("national", "Casablanca", "Marrakech", "small", 3, quantity=2)["cap"] == 170_00  # 168
    assert ecom_cap("national", "Casablanca", "Marrakech", "small", 3, urgent=True)["cap"] == 135_00  # 134.4


def test_quote_and_market_rules(server):
    r = server.post("/api/ecom/quote", json={"market": "local", "from": "Rabat", "to": "Rabat", "weight": 2})
    assert r.status_code == 200 and r.json()["quote"]["cap"] == 55
    assert server.post("/api/ecom/quote", json={"market": "local", "from": "Rabat", "to": "Fès", "weight": 2}
                       ).json()["detail"] == "local_same_city"
    assert server.post("/api/ecom/quote", json={"market": "national", "from": "Rabat", "to": "Rabat", "weight": 2}
                       ).json()["detail"] == "national_two_cities"
    assert server.get("/api/ecom/config").json()["scale"]["national"]["base"] == 40


def test_full_national_flow(server, monkeypatch):
    monkeypatch.setattr(settings, "commission_rate", 0.10)
    s = sender("ec1@test.ma", "+212600030001")
    t1 = make_verified_traveler("ec1t@test.ma", "+212600030002")
    t2 = make_verified_traveler("ec2t@test.ma", "+212600030003")
    trip = publish(t1, **{"from": "Tanger", "to": "Agadir", "seats": 3, "weight": 20})  # passes through Casa → Marrakech

    r = s.post("/api/ecom/requests", json=body())
    assert r.status_code == 200, r.text
    req = r.json()["request"]
    rid, cap = req["id"], req["cap"]
    assert cap == 115 and req["stage"] == "published" and req["pickupCode"]
    # t1's trip passes through both cities: notified and sees it as compatible
    assert any(n["key"] == "ecomNewRequest" for n in t1.get("/api/me/bootstrap").json()["notifications"])
    feed = t1.get("/api/ecom/feed").json()["requests"]
    assert [x["id"] for x in feed] == [rid] and feed[0]["match"]["kind"] == "along"
    assert "pickupAddress" not in feed[0] and feed[0]["pickupArea"] == "Maârif"  # exact address hidden before choice
    assert t2.get("/api/ecom/feed").json()["requests"] == []  # no trip
    assert rid in [x["id"] for x in t2.get("/api/ecom/feed?scope=all").json()["requests"]]

    # Offers: above the cap refused, at or below accepted; one offer per traveller (updated)
    assert offer(t1, rid, 125).json()["detail"] == "offer_above_cap"
    assert offer(s, rid, 90).json()["detail"] == "own_request"
    assert offer(t1, rid, 100, tripId=trip["id"]).status_code == 200
    assert offer(t1, rid, 90, tripId=trip["id"]).status_code == 200
    assert offer(t2, rid, 110, detourKm=45).json()["detail"] == "detour_too_long"
    assert offer(t2, rid, 110, vehicle="van").status_code == 200
    mine = s.get(f"/api/ecom/requests/{rid}").json()["request"]
    assert mine["stage"] == "offersReceived" and [o["price"] for o in mine["offers"]] == [90, 110]
    o1 = mine["offers"][0]
    assert o1["traveler"]["verified"] and o1["tripId"] == trip["id"]

    # Choice: paid, held, the other offer rejected, the parcel is on t1's trip
    before = balance(s)
    r = s.post(f"/api/ecom/offers/{o1['id']}/accept", json={"payment": "wallet"})
    assert r.status_code == 200, r.text
    req = r.json()["request"]
    assert req["status"] == "booked" and req["stage"] == "pickupPlanned" and balance(s) == before - 90
    assert req["parcel"]["escrow"] == "held" and req["parcel"]["deliveryCode"]
    other = t2.get(f"/api/ecom/requests/{rid}").json()["request"]
    assert other["myOffer"]["status"] == "rejected" and not other["selected"] and "pickupAddress" not in other
    job = t1.get(f"/api/ecom/requests/{rid}").json()["request"]
    assert job["selected"] and job["pickupAddress"] == "12 rue Ibn Batouta" and job["net"] == 85.5  # national: 5 %
    with SessionLocal() as db:
        p = db.get(Parcel, job["parcelId"])
        assert p.trip_id == trip["id"] and p.status == "accepted"
    assert s.post(f"/api/ecom/offers/{other['myOffer']['id']}/accept", json={}).json()["detail"] == "request_not_open"

    # Collection needs the sender's pickup code; the generic route refuses
    assert t1.post(f"/api/parcels/{job['parcelId']}/pickup").json()["detail"] == "pickup_code_required"
    assert t1.post(f"/api/ecom/requests/{rid}/arrived").json()["detail"] == "not_picked_up"
    wrong = "0000" if req["pickupCode"] != "0000" else "1111"
    assert t1.post(f"/api/ecom/requests/{rid}/pickup", json={"code": wrong}).json()["detail"] == "wrong_code"
    assert t2.post(f"/api/ecom/requests/{rid}/pickup", json={"code": req["pickupCode"]}).json()["detail"] == "not_selected"
    r = t1.post(f"/api/ecom/requests/{rid}/pickup", json={"code": req["pickupCode"]})
    assert r.status_code == 200 and r.json()["request"]["stage"] == "inTransit"
    assert t1.post(f"/api/ecom/requests/{rid}/arrived").json()["request"]["stage"] == "arriving"
    assert s.get(f"/api/ecom/requests/{rid}").json()["request"]["stage"] == "arriving"

    # Delivery with the recipient's code: the money stays held while the client can report a problem (§9)
    pid = job["parcelId"]
    before_t = balance(t1)
    r = t1.post(f"/api/parcels/{pid}/deliver", json={"code": req["parcel"]["deliveryCode"]})
    assert r.status_code == 200, r.text
    assert balance(t1) == before_t
    done = s.get(f"/api/ecom/requests/{rid}").json()["request"]
    assert done["stage"] == "delivered" and done["timeline"]["delivered"] and not done["timeline"]["paid"]
    assert done["parcel"]["escrow"] == "held" and done["parcel"]["releaseAt"]
    assert t1.get(f"/api/ecom/requests/{rid}").json()["request"]["releaseAt"]

    # Both sides rate each other (§12)
    assert s.post(f"/api/parcels/{pid}/review", json={"rating": 5}).status_code == 200
    assert t1.post(f"/api/parcels/{pid}/review", json={"rating": 4}).status_code == 200
    assert s.get(f"/api/ecom/requests/{rid}").json()["request"]["rated"] == 5
    assert t1.get(f"/api/ecom/requests/{rid}").json()["request"]["rated"] == 4

    # Once the complaint period is over, the traveller is paid minus 5 % and the transaction closes
    with SessionLocal() as db:
        p = db.get(Parcel, pid)
        p.delivered_at -= timedelta(hours=settings.ecom_release_hours + 1)
        db.commit()
    done = s.get(f"/api/ecom/requests/{rid}").json()["request"]
    assert done["stage"] == "closed" and done["timeline"]["paid"] and done["parcel"]["releaseAt"] is None
    assert balance(t1) == before_t + 85.5
    assert any(n["key"] == "ecomPaid" for n in t1.get("/api/me/bootstrap").json()["notifications"])

    k = admin().get("/api/admin/ecom").json()
    assert k["kpis"]["national"]["delivered"] >= 1 and k["kpis"]["all"]["commission"] >= 4.5
    assert k["kpis"]["national"]["avgRating"] and k["travelers"]["registered"] >= 1
    assert k["trips"]["published"]["national"] >= 1


def test_local_flow_creates_its_own_trip(server):
    s = sender("ec3@test.ma", "+212600030011")
    t = make_verified_traveler("ec3t@test.ma", "+212600030012")
    r = s.post("/api/ecom/requests", json=body(market="local", to="Casablanca", distanceKm=12, slot="evening"))
    assert r.status_code == 200, r.text
    req = r.json()["request"]
    assert req["cap"] == 70  # 30 + 12 × 3 = 66 → 70
    assert t.get("/api/ecom/feed").json()["requests"] == []  # no trip in Casablanca
    publish(t, **{"from": "Rabat", "to": "Casablanca"})  # arriving in Casablanca that day
    assert [x["match"]["kind"] for x in t.get("/api/ecom/feed?market=local").json()["requests"]] == ["local"]
    assert offer(t, req["id"], 50, vehicle="moto").status_code == 200  # no tripId: a dedicated trip is created
    oid = s.get(f"/api/ecom/requests/{req['id']}").json()["request"]["offers"][0]["id"]
    assert s.post(f"/api/ecom/offers/{oid}/accept", json={"payment": "card"}).status_code == 200
    with SessionLocal() as db:
        r = db.get(EcomRequest, req["id"])
        p = db.get(Parcel, r.parcel_id)
        assert p.trip.from_city == p.trip.to_city == "Casablanca" and p.trip.vehicle == "moto"
    # the dedicated trip is full, so it never appears in the public search
    assert all(x["id"] != p.trip_id for x in server.get("/api/trips?from=Casablanca").json()["trips"])


def test_cancel_and_withdraw(server):
    s = sender("ec4@test.ma", "+212600030021", money=0)
    t = make_verified_traveler("ec4t@test.ma", "+212600030022")
    rid = s.post("/api/ecom/requests", json=body()).json()["request"]["id"]
    oid = offer(t, rid, 80).json()["request"]["myOffer"]["id"]
    assert s.post(f"/api/ecom/offers/{oid}/accept", json={"payment": "wallet"}).json()["detail"] == "insufficient_balance"
    assert t.post(f"/api/ecom/offers/{oid}/withdraw").json()["request"]["myOffer"]["status"] == "withdrawn"
    assert s.get(f"/api/ecom/requests/{rid}").json()["request"]["offers"] == []
    oid = offer(t, rid, 80).json()["request"]["myOffer"]["id"]
    assert s.post(f"/api/ecom/requests/{rid}/cancel").json()["request"]["status"] == "cancelled"
    assert offer(t, rid, 70).json()["detail"] == "request_not_open"
    assert s.post(f"/api/ecom/requests/{rid}/cancel").json()["detail"] == "request_not_open"


def test_validation(server):
    s = sender("ec5@test.ma", "+212600030031", money=0)
    assert s.post("/api/ecom/requests", json=body(acceptRules=False)).json()["detail"] == "prohibited_items_not_confirmed"
    assert s.post("/api/ecom/requests", json=body(date="2020-01-01")).json()["detail"] == "date_in_past"
    assert s.post("/api/ecom/requests", json=body(market="local")).json()["detail"] == "local_same_city"
    u = register("Pas vérifié", "ec5u@test.ma", "+212600030032")
    rid = s.post("/api/ecom/requests", json=body()).json()["request"]["id"]
    assert offer(u, rid, 50).json()["detail"] == "traveler_not_verified"


# ---------- Neighbourhood distance, photos and proof of delivery, commission per market ----------

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 200


def test_local_distance_from_neighbourhoods(server):
    from backend.app.routers.ecom import district_km
    km = district_km("Casablanca", "Maarif", "Aïn Diab")  # accents and case do not matter
    assert 5 <= km <= 6.5, km
    assert district_km("Casablanca", "Maârif", "Quartier inconnu") is None
    q = server.post("/api/ecom/quote", json={"market": "local", "from": "Casablanca", "to": "Casablanca", "weight": 2,
                                             "pickupArea": "Maârif", "dropoffArea": "Aïn Diab", "distanceKm": 40}).json()["quote"]
    assert q["kmComputed"] and q["km"] == km  # the typed 40 km is ignored when both neighbourhoods are known
    q = server.post("/api/ecom/quote", json={"market": "local", "from": "Casablanca", "to": "Casablanca", "weight": 2,
                                             "pickupArea": "Chez moi", "distanceKm": 12}).json()["quote"]
    assert not q["kmComputed"] and q["km"] == 12
    assert "Maârif" in server.get("/api/ecom/config").json()["districts"]["Casablanca"]


def test_districts_table_is_the_same_in_the_website():
    import json
    import re
    from pathlib import Path
    from backend.app.routers.ecom import DISTRICTS
    js = (Path(__file__).resolve().parents[2] / "dist/js/ecom.js").read_text(encoding="utf-8")
    block = re.search(r"/\* districts:start \*/(.*?)/\* districts:end \*/", js, re.S).group(1)
    assert json.loads(block) == DISTRICTS


def test_photos_and_delivery_proof(server, monkeypatch):
    monkeypatch.setattr(settings, "ecom_photo_proof_min_value_cents", 1000_00)
    s = sender("ec6@test.ma", "+212600030041")
    t = make_verified_traveler("ec6t@test.ma", "+212600030042")
    other = register("Curieux", "ec6o@test.ma", "+212600030043")
    rid = s.post("/api/ecom/requests", json=body(category="fragile")).json()["request"]["id"]
    up = lambda c, kind, data=PNG: c.post(f"/api/ecom/requests/{rid}/photos", data={"kind": kind},  # noqa: E731
                                          files={"file": ("p.png", data, "image/png")})
    assert up(t, "parcel").json()["detail"] == "not_your_request"
    assert up(s, "parcel", b"%PDF-1.4 nope").status_code == 415
    r = up(s, "parcel").json()["request"]
    assert len(r["photos"]) == 1 and r["photoRequired"]
    url = r["photos"][0]["url"]
    assert other.get(url).status_code == 200  # parcel photo visible to travellers while open
    assert up(t, "delivery").json()["detail"] == "not_selected"
    oid = offer(t, rid, 100).json()["request"]["myOffer"]["id"]
    req = s.post(f"/api/ecom/offers/{oid}/accept", json={"payment": "wallet"}).json()["request"]
    assert other.get(url).status_code == 403  # booked: only the people involved
    assert up(t, "delivery").json()["detail"] == "wrong_step"
    assert up(t, "pickup").status_code == 200
    assert t.post(f"/api/ecom/requests/{rid}/pickup", json={"code": req["pickupCode"]}).status_code == 200
    pid = req["parcel"]["id"]
    code = req["parcel"]["deliveryCode"]
    assert t.post(f"/api/parcels/{pid}/deliver", json={"code": code}).json()["detail"] == "delivery_photo_required"
    assert up(t, "delivery").status_code == 200
    assert t.post(f"/api/parcels/{pid}/deliver", json={"code": code}).status_code == 200
    proof = s.get(f"/api/ecom/requests/{rid}").json()["request"]["proofPhotos"]
    assert [p["kind"] for p in proof] == ["pickup", "delivery"] and s.get(proof[1]["url"]).status_code == 200
    assert other.get(proof[1]["url"]).status_code == 403


def test_commission_per_market(server, monkeypatch):
    monkeypatch.setattr(settings, "ecom_release_hours", 0)  # 0 = the traveller is paid at delivery
    monkeypatch.setattr(settings, "commission_rate", 0.10)
    monkeypatch.setattr(settings, "ecom_commission_local", 0.05)
    monkeypatch.setattr(settings, "ecom_commission_national", None)  # falls back to the common 10 %
    s = sender("ec7@test.ma", "+212600030051")
    t = make_verified_traveler("ec7t@test.ma", "+212600030052")
    rid = s.post("/api/ecom/requests", json=body(market="local", to="Casablanca")).json()["request"]["id"]
    job = offer(t, rid, 50).json()["request"]
    assert job["commissionRate"] == 0.05 and job["net"] == 47.5
    req = s.post(f"/api/ecom/offers/{job['myOffer']['id']}/accept", json={"payment": "wallet"}).json()["request"]
    assert t.post(f"/api/ecom/requests/{rid}/pickup", json={"code": req["pickupCode"]}).status_code == 200
    before = balance(t)
    assert t.post(f"/api/parcels/{req['parcel']['id']}/deliver", json={"code": req["parcel"]["deliveryCode"]}).status_code == 200
    assert balance(t) == before + 47.5
    assert server.get("/api/ecom/config").json()["scale"]["commissionRates"] == {"local": 0.05, "national": 0.10}


def test_signature_is_accepted_as_delivery_proof(server, monkeypatch):
    monkeypatch.setattr(settings, "ecom_photo_proof_min_value_cents", 0)  # proof always required
    s = sender("ec8@test.ma", "+212600030061")
    t = make_verified_traveler("ec8t@test.ma", "+212600030062")
    rid = s.post("/api/ecom/requests", json=body()).json()["request"]["id"]
    req = s.post(f"/api/ecom/offers/{offer(t, rid, 80).json()['request']['myOffer']['id']}/accept",
                 json={"payment": "wallet"}).json()["request"]
    sign = lambda: t.post(f"/api/ecom/requests/{rid}/photos", data={"kind": "signature"},  # noqa: E731
                          files={"file": ("sign.png", PNG, "image/png")})
    assert sign().json()["detail"] == "wrong_step"  # only once the parcel is on its way
    assert t.post(f"/api/ecom/requests/{rid}/pickup", json={"code": req["pickupCode"]}).status_code == 200
    pid, code = req["parcel"]["id"], req["parcel"]["deliveryCode"]
    assert t.post(f"/api/parcels/{pid}/deliver", json={"code": code}).json()["detail"] == "delivery_photo_required"
    assert sign().status_code == 200
    assert t.post(f"/api/parcels/{pid}/deliver", json={"code": code}).status_code == 200
    assert [p["kind"] for p in s.get(f"/api/ecom/requests/{rid}").json()["request"]["proofPhotos"]] == ["signature"]


# ---------- Complaint period, capacity, filters, reliability, moderation, settings ----------

def booked_and_delivered(s, t, **kw):
    """A request booked by s with t, collected and delivered. Returns (request id, parcel id)."""
    rid = s.post("/api/ecom/requests", json=body(**kw)).json()["request"]["id"]
    req = s.post(f"/api/ecom/offers/{offer(t, rid, 80).json()['request']['myOffer']['id']}/accept",
                 json={"payment": "wallet"}).json()["request"]
    assert t.post(f"/api/ecom/requests/{rid}/pickup", json={"code": req["pickupCode"]}).status_code == 200
    pid = req["parcel"]["id"]
    assert t.post(f"/api/parcels/{pid}/deliver", json={"code": req["parcel"]["deliveryCode"]}).status_code == 200
    return rid, pid


def age_delivery(pid, hours):
    with SessionLocal() as db:
        p = db.get(Parcel, pid)
        p.delivered_at -= timedelta(hours=hours)
        db.commit()


def test_complaint_after_delivery_freezes_then_refunds(server):
    s = sender("ec9@test.ma", "+212600030071")
    t = make_verified_traveler("ec9t@test.ma", "+212600030072")
    before_s, before_t = balance(s), balance(t)
    rid, pid = booked_and_delivered(s, t)
    # damaged parcel: the client complains inside the complaint period, the money is frozen
    assert s.post(f"/api/parcels/{pid}/dispute", json={"reason": "Le colis est arrivé cassé."}).status_code == 200
    assert s.get(f"/api/ecom/requests/{rid}").json()["request"]["stage"] == "dispute"
    age_delivery(pid, 100)
    assert s.get(f"/api/ecom/requests/{rid}").json()["request"]["parcel"]["escrow"] == "frozen"  # not paid out
    assert balance(t) == before_t
    a = admin()
    d = next(x for x in a.get("/api/admin/disputes").json()["disputes"] if x["parcelId"] == pid)
    assert a.post(f"/api/admin/disputes/{d['id']}/resolve", json={"resolution": "refund_sender", "note": "photo"}).status_code == 200
    assert s.get(f"/api/ecom/requests/{rid}").json()["request"]["stage"] == "refunded"
    assert balance(s) == before_s and balance(t) == before_t
    assert a.get("/api/admin/ecom").json()["kpis"]["all"]["refundRate"] > 0


def test_capacity_counts_in_matching(server):
    s = sender("ec10@test.ma", "+212600030081")
    t = make_verified_traveler("ec10t@test.ma", "+212600030082")
    small = publish(t, **{"from": "Casablanca", "to": "Marrakech", "seats": 1, "weight": 2})  # 2 kg per parcel
    rid = s.post("/api/ecom/requests", json=body(weight=3)).json()["request"]["id"]
    assert t.get("/api/ecom/feed").json()["requests"] == []  # too heavy for the trip
    assert offer(t, rid, 80, tripId=small["id"]).json()["detail"] == "trip_does_not_fit"
    light = s.post("/api/ecom/requests", json=body(weight=1.5)).json()["request"]["id"]
    assert [x["id"] for x in t.get("/api/ecom/feed").json()["requests"]] == [light]


def test_feed_filters(server):
    s = sender("ec11@test.ma", "+212600030091", money=0)
    t = make_verified_traveler("ec11t@test.ma", "+212600030092")
    docs = s.post("/api/ecom/requests", json=body(category="documents", weight=0.5)).json()["request"]["id"]
    big = s.post("/api/ecom/requests", json=body(category="large", weight=15, length=80, width=40, height=40,
                                                 flexDays=2)).json()["request"]["id"]
    ids = lambda q: [x["id"] for x in t.get("/api/ecom/feed?scope=all&" + q).json()["requests"]]  # noqa: E731
    assert docs in ids("category=documents") and big not in ids("category=documents")
    assert docs in ids("maxWeight=5") and big not in ids("maxWeight=5")
    assert docs in ids("maxSide=60") and big not in ids("maxSide=60")
    later = (date.fromisoformat(TOMORROW) + timedelta(days=2)).isoformat()
    assert big in ids("day=" + later) and docs not in ids("day=" + later)  # only big is flexible by 2 days
    assert t.get("/api/ecom/feed?day=nope").json()["detail"] == "invalid_date"


def test_reliability_needs_three_jobs(server):
    from backend.app.models import User
    from backend.app.services import reliability_of
    s = sender("ec12@test.ma", "+212600030101", money=1000)
    t = make_verified_traveler("ec12t@test.ma", "+212600030102")
    for _ in range(2):
        booked_and_delivered(s, t)
    rid = s.post("/api/ecom/requests", json=body()).json()["request"]["id"]
    card = offer(t, rid, 80).json()["request"]["myOffer"]["traveler"]
    assert card["deliveries"] == 2 and card["reliability"] is None  # too few jobs to judge
    booked_and_delivered(s, t)
    with SessionLocal() as db:
        uid = db.scalar(select(User.id).where(User.email == "ec12t@test.ma"))
        assert reliability_of(db, uid) == 1.0


def test_report_duplicate_and_moderation(server):
    s = sender("ec13@test.ma", "+212600030111", money=0)
    t = make_verified_traveler("ec13t@test.ma", "+212600030112")
    rid = s.post("/api/ecom/requests", json=body(content="Colis suspect")).json()["request"]["id"]
    dup = s.post("/api/ecom/requests", json=body(content="colis suspect")).json()["request"]["id"]
    assert offer(t, rid, 80).status_code == 200
    assert s.post(f"/api/ecom/requests/{rid}/report", json={"reason": "Mon propre colis"}).json()["detail"] == "own_request"
    assert t.post(f"/api/ecom/requests/{rid}/report", json={"reason": "Objet interdit visible sur la photo"}
                  ).json()["request"]["reported"]
    a = admin()
    rows = {r["id"]: r for r in a.get("/api/admin/ecom").json()["requests"]}
    assert rows[rid]["reports"] == 1 and rows[rid]["openReports"] == 1
    assert rows[rid]["duplicate"] and rows[dup]["duplicate"]
    assert any(x["topic"] == "ecom_report" for x in a.get("/api/admin/tickets").json()["tickets"])
    assert a.post(f"/api/admin/ecom/requests/{rid}/remove", json={"note": "x"}).status_code == 422  # a reason is needed
    assert a.post(f"/api/admin/ecom/requests/{rid}/remove", json={"note": "Objet interdit"}).status_code == 200
    assert s.get(f"/api/ecom/requests/{rid}").json()["request"]["stage"] == "removed"
    assert t.get(f"/api/ecom/requests/{rid}").json()["request"]["myOffer"]["status"] == "rejected"
    assert any(n["key"] == "ecomRemoved" for n in s.get("/api/me/bootstrap").json()["notifications"])
    rows = {r["id"]: r for r in a.get("/api/admin/ecom").json()["requests"]}
    assert rows[rid]["openReports"] == 0 and not rows[dup]["duplicate"]
    assert a.post(f"/api/admin/ecom/requests/{rid}/remove", json={"note": "encore"}).json()["detail"] == "request_not_open"
    assert t.post(f"/api/admin/ecom/requests/{dup}/remove", json={"note": "pas admin"}).status_code in (401, 403)


def test_tracking_qr_confirms_delivery(server):
    s = sender("ec14@test.ma", "+212600030121")
    t = make_verified_traveler("ec14t@test.ma", "+212600030122")
    other = make_verified_traveler("ec14o@test.ma", "+212600030123")
    rid = s.post("/api/ecom/requests", json=body()).json()["request"]["id"]
    assert s.get(f"/api/ecom/requests/{rid}").json()["request"]["tracking"] is None  # not booked yet: no QR
    offer(other, rid, 85)
    req = s.post(f"/api/ecom/offers/{offer(t, rid, 80).json()['request']['myOffer']['id']}/accept",
                 json={"payment": "wallet"}).json()["request"]
    # Booked = validated: the QR is generated and only the client gets it
    qr = req["tracking"]
    assert qr["token"] and qr["url"].endswith("#track/" + qr["token"]) and qr["scannedAt"] is None
    job = t.get(f"/api/ecom/requests/{rid}")
    assert "tracking" not in job.json()["request"] and qr["token"] not in job.text
    # Public tracking page: no account needed, no address, phone or contents
    page = server.get(f"/api/ecom/track/{qr['token']}")
    assert page.status_code == 200 and page.json()["tracking"]["stage"] == "pickupPlanned"
    assert page.json()["tracking"]["awaitingHandoff"] and page.json()["tracking"]["traveler"]["name"]
    assert "12 rue" not in page.text and "Livres" not in page.text and "0600000301" not in page.text
    assert server.get("/api/ecom/track/not-a-real-token").status_code == 404
    # Scanning confirms the delivery only once the parcel is collected, only by the chosen traveller, only the right QR
    scan = lambda c, text: c.post(f"/api/ecom/requests/{rid}/deliver-qr", json={"qr": text})  # noqa: E731
    assert scan(t, qr["url"]).json()["detail"] == "not_picked_up"
    assert t.post(f"/api/ecom/requests/{rid}/pickup", json={"code": req["pickupCode"]}).status_code == 200
    assert scan(other, qr["url"]).status_code == 403
    assert scan(t, "https://gotrajet.ma/#track/AAAAAAAAAAAAAAAAAAAAAAAA").json()["detail"] == "wrong_qr"
    r = scan(t, qr["url"])
    assert r.status_code == 200, r.text
    assert r.json()["request"]["parcelStatus"] == "delivered" and r.json()["request"]["stage"] == "delivered"
    assert s.get(f"/api/ecom/requests/{rid}").json()["request"]["tracking"]["scannedAt"]
    after = server.get(f"/api/ecom/track/{qr['token']}").json()["tracking"]
    assert after["stage"] == "delivered" and not after["awaitingHandoff"] and after["timeline"]["delivered"]
    assert scan(t, qr["token"]).json()["detail"] == "not_picked_up"  # a QR confirms one delivery only


def test_tracking_qr_respects_photo_proof_and_attempts(server, monkeypatch):
    monkeypatch.setattr(settings, "ecom_photo_proof_min_value_cents", 0)  # proof always required
    s = sender("ec15@test.ma", "+212600030131")
    t = make_verified_traveler("ec15t@test.ma", "+212600030132")
    rid = s.post("/api/ecom/requests", json=body()).json()["request"]["id"]
    req = s.post(f"/api/ecom/offers/{offer(t, rid, 80).json()['request']['myOffer']['id']}/accept",
                 json={"payment": "wallet"}).json()["request"]
    assert t.post(f"/api/ecom/requests/{rid}/pickup", json={"code": req["pickupCode"]}).status_code == 200
    scan = lambda text: t.post(f"/api/ecom/requests/{rid}/deliver-qr", json={"qr": text})  # noqa: E731
    assert scan(req["tracking"]["url"]).json()["detail"] == "delivery_photo_required"  # same rule as the code
    assert t.post(f"/api/ecom/requests/{rid}/photos", data={"kind": "signature"},
                  files={"file": ("s.png", PNG, "image/png")}).status_code == 200
    for _ in range(5):
        assert scan("#track/WRONGWRONGWRONGWRONG").json()["detail"] == "wrong_qr"
    assert scan(req["tracking"]["url"]).json()["detail"] == "too_many_attempts"  # shared with the 4-digit code


def test_admin_changes_the_scale(server):
    a = admin()
    quote = lambda: server.post("/api/ecom/quote", json={"market": "national", "from": "Casablanca",  # noqa: E731
                                                         "to": "Marrakech", "weight": 3}).json()["quote"]["cap"]
    assert quote() == 115
    items = {x["key"]: x for x in a.get("/api/admin/ecom/settings").json()["settings"]}
    assert items["ECOM_NATIONAL_BASE_MAD"]["value"] == 40 and not items["ECOM_NATIONAL_BASE_MAD"]["saved"]
    assert items["ECOM_RELEASE_HOURS"]["value"] == 48
    try:
        r = a.post("/api/admin/ecom/settings", json={"values": {"ECOM_NATIONAL_BASE_MAD": 50, "ECOM_CATEGORY_SMALL": 1.2}})
        assert r.status_code == 200 and sorted(r.json()["changed"]) == ["ECOM_CATEGORY_SMALL", "ECOM_NATIONAL_BASE_MAD"]
        assert quote() == 150  # (50 + 72) × 1.2 = 146.4 → 150
        assert server.get("/api/ecom/config").json()["scale"]["national"]["base"] == 50  # the website follows
        assert a.post("/api/admin/ecom/settings", json={"values": {"ECOM_COMMISSION_LOCAL": 0.9}}).json()["detail"].startswith("out_of_range")
        assert a.post("/api/admin/ecom/settings", json={"values": {"SECRET_KEY": 1}}).json()["detail"].startswith("unknown_setting")
        assert any(e["action"] == "setting_set" for e in a.get("/api/admin/audit").json()["entries"])
    finally:
        r = a.post("/api/admin/ecom/settings", json={"values": {"ECOM_NATIONAL_BASE_MAD": None, "ECOM_CATEGORY_SMALL": None}})
    assert r.status_code == 200 and quote() == 115


def test_commercial_categories_and_weight(server):
    # goods ×2.0 and pallet ×3.0 on the national cap; 300 kg adds (300 − 5) × 2 = 590 MAD
    assert ecom_cap("national", "Casablanca", "Marrakech", "goods", 3)["cap"] == 225_00  # 112 × 2 = 224
    assert ecom_cap("national", "Casablanca", "Marrakech", "pallet", 300)["cap"] == 2110_00  # (112 + 590) × 3 = 2106 → rounded up to 5
    s = sender("pro1@test.ma", "+212600039001")
    # a heavy load needs a commercial category
    assert s.post("/api/ecom/requests", json=body(weight=300)).status_code == 422
    r = s.post("/api/ecom/requests", json=body(category="pallet", weight=300))
    assert r.status_code == 200, r.text
    assert r.json()["request"]["category"] == "pallet"
    assert s.post("/api/ecom/requests", json=body(category="pallet", weight=1200)).status_code == 422


def test_carriers_for_the_commercial_space(server):
    s = sender("pro2@test.ma", "+212600039002", money=0)
    t1 = make_verified_traveler("pro2t@test.ma", "+212600039003")
    publish(t1, **{"from": "Tanger", "to": "Agadir", "seats": 3, "weight": 20, "price": 90})  # passes Casa → Marrakech
    publish(t1, **{"from": "Casablanca", "to": "Marrakech", "seats": 1, "weight": 20, "price": 70})  # same traveller
    r = s.get("/api/ecom/carriers?from=Casablanca&to=Marrakech")
    assert r.status_code == 200, r.text
    mine = lambda q: [c for c in s.get("/api/ecom/carriers?" + q).json()["carriers"] if c["name"] == "Trav pro2"]  # noqa: E731
    cs = mine("from=Casablanca&to=Marrakech")
    assert len(cs) == 1  # one card per traveller, on the soonest fitting trip
    c = cs[0]
    assert c["kind"] in ("direct", "along") and c["price"] in (70, 90) and c["etaMinutes"] >= 30 and c["verified"]
    assert mine("from=Marrakech&to=Casablanca") == []  # wrong direction
    assert len(mine("from=Casablanca")) == 1  # local: the trip leaves from the city
    assert s.get("/api/ecom/carriers?from=Nowhere&to=Rabat").status_code == 422
