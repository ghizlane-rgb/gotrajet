"""Local e-commerce delivery: merchants, verified drivers with a guarantee, ranking by distance, instant and relay
orders with handoff codes, fees, commission, cancellation refund and the merchant payout 24 h after delivery.
Run: python -m pytest backend/tests -q"""
from datetime import timedelta

import pytest
from sqlalchemy import select

# test_api must be imported first: it points the app at a temporary database before the settings load.
from .test_api import balance, make_verified_traveler, register, server  # noqa: F401, I001

from backend.app.config import settings  # noqa: E402
from backend.app.db import SessionLocal  # noqa: E402
from backend.app.models import ShopOrder, now  # noqa: E402

CASA = (33.5731, -7.5898)


@pytest.fixture()
def shop_pricing(monkeypatch):
    monkeypatch.setattr(settings, "shop_commission_rate", 0.10)
    monkeypatch.setattr(settings, "shop_local_fee_cents", 25_00)
    monkeypatch.setattr(settings, "shop_warehouse_fee_cents", 20_00)
    monkeypatch.setattr(settings, "shop_intercity_cents_per_km", 30)
    monkeypatch.setattr(settings, "shop_payout_hours", 24)


def merchant(email, phone, city="Casablanca", money=500):
    m = register("Shop " + email[:4], email, phone)
    r = m.put("/api/me/shop", json={"name": "Boutique " + email[:4], "city": city, "address": "Rue 1",
                                    "lat": CASA[0], "lng": CASA[1]})
    assert r.status_code == 200, r.text
    if money:
        assert m.post("/api/wallet/card-topup", json={"amount": money}).status_code == 200
    return m


def courier(email, phone, city="Casablanca", lat=CASA[0], lng=CASA[1], guarantee=1000, vehicle="moto"):
    c = make_verified_traveler(email, phone)
    assert c.put("/api/me/courier", json={"city": city, "vehicle": vehicle, "lat": lat, "lng": lng}).status_code == 200
    if guarantee:
        c.post("/api/wallet/card-topup", json={"amount": guarantee})
        assert c.post("/api/me/courier/guarantee", json={"amount": guarantee}).status_code == 200
    assert c.post("/api/me/courier/status", json={"status": "available"}).status_code == 200
    return c


def order(m, **kw):
    body = {"clientName": "Client Test", "clientPhone": "+212600009999", "clientAddress": "12 rue des Fleurs",
            "toCity": "Casablanca", "content": "Robe et foulard", "value": 300, "cod": 350, "mode": "instant"}
    body.update(kw)
    return m.post("/api/shop/orders", json=body)


def uid(c):
    return c.get("/api/me/bootstrap").json()["user"]["id"]


def client_code(token):
    with SessionLocal() as db:
        return db.scalar(select(ShopOrder).where(ShopOrder.track_token == token)).client_code


def test_unverified_driver_cannot_go_online(server):  # noqa: F811
    u = register("Not Verified", "shop.unv@test.ma", "+212600007001")
    assert u.put("/api/me/courier", json={"city": "Casablanca", "vehicle": "moto"}).status_code == 200
    r = u.post("/api/me/courier/status", json={"status": "available"})
    assert r.status_code == 403 and r.json()["detail"] == "courier_not_verified"


def test_instant_order_ranking_guarantee_and_payout(server, shop_pricing):  # noqa: F811
    m = merchant("shop.m1@test.ma", "+212600007010")
    near = courier("shop.near@test.ma", "+212600007011", lat=CASA[0] + 0.002, lng=CASA[1])  # ≈ 0.3 km
    far = courier("shop.far@test.ma", "+212600007012", lat=CASA[0] + 0.02, lng=CASA[1])  # ≈ 2.9 km
    poor = courier("shop.poor@test.ma", "+212600007013", lat=CASA[0] + 0.001, lng=CASA[1], guarantee=100)
    busy = courier("shop.busy@test.ma", "+212600007014", lat=CASA[0] + 0.004, lng=CASA[1])
    assert busy.post("/api/me/courier/status", json={"status": "busy", "minutes": 30}).status_code == 200
    off = courier("shop.off@test.ma", "+212600007015", lat=CASA[0], lng=CASA[1])
    off.post("/api/me/courier/status", json={"status": "offline"})

    o = order(m).json()["order"]
    assert o["mode"] == "instant" and o["fee"] == 25 and len(o["legs"]) == 1
    assert balance(m) == 475  # fee taken when ordering

    cs = m.get(f"/api/shop/orders/{o['id']}/legs/1/couriers").json()["couriers"]
    mine = {uid(x): x for x in (near, far, poor, busy, off)}
    order_ids = [c["id"] for c in cs if c["id"] in mine]
    assert order_ids == [uid(poor), uid(near), uid(busy), uid(far)]  # nearest first; offline driver hidden
    cs = [c for c in cs if c["id"] in mine]
    poor_c, near_c, busy_c = cs[0], cs[1], cs[2]
    assert poor_c["guaranteeOk"] is False and near_c["guaranteeOk"] is True
    assert busy_c["status"] == "busy" and busy_c["busyMinutes"] >= 29 and busy_c["etaMinutes"] > near_c["etaMinutes"]
    assert near_c["km"] < 1 and cs[3]["km"] > 2

    # Guarantee too low → refused
    r = m.post(f"/api/shop/orders/{o['id']}/legs/1/request", json={"courierId": poor_c["id"]})
    assert r.status_code == 409 and r.json()["detail"] == "guarantee_too_low"
    assert m.post(f"/api/shop/orders/{o['id']}/legs/1/request", json={"courierId": near_c["id"]}).status_code == 200

    job = near.get("/api/me/courier").json()["jobs"][0]
    assert job["status"] == "requested" and job["earn"] == 22.5 and job["cod"] == 350
    # The 350 MAD now count against the driver's guarantee
    assert near.get("/api/me/courier").json()["courier"]["guaranteeFree"] == 650
    r = near.post("/api/me/courier/guarantee/release", json={"amount": 700})
    assert r.status_code == 409 and r.json()["detail"] == "guarantee_in_use"
    assert near.post(f"/api/courier/legs/{job['id']}/accept").status_code == 200

    detail = m.get(f"/api/shop/orders/{o['id']}").json()["order"]
    pickup_code = detail["legs"][0]["pickupCode"]
    assert detail["legs"][0]["courier"]["phone"]
    assert near.post(f"/api/courier/legs/{job['id']}/pickup", json={"code": "0000" if pickup_code != "0000" else "1111"}).status_code == 400
    assert near.post(f"/api/courier/legs/{job['id']}/pickup", json={"code": pickup_code}).status_code == 200
    assert m.post(f"/api/shop/orders/{o['id']}/cancel").status_code == 409  # already picked up

    before = balance(near)
    code = client_code(o["trackToken"])
    assert near.post(f"/api/courier/legs/{job['id']}/deliver", json={"code": code}).status_code == 200
    assert balance(near) == before + 22.5 - 350  # earned, and holds the 350 MAD cash collected
    d = m.get(f"/api/shop/orders/{o['id']}").json()["order"]
    assert d["status"] == "delivered" and d["payoutStatus"] == "pending"
    assert balance(m) == 475  # not yet: paid 24 h after delivery

    with SessionLocal() as db:
        row = db.get(ShopOrder, o["id"])
        row.payout_due_at = now() - timedelta(minutes=1)
        db.commit()
    assert m.get("/api/me/shop").json()["orders"][0]["payoutStatus"] == "paid"
    assert balance(m) == 475 + 350
    keys = [t["key"] for t in m.get("/api/me/wallet").json()["transactions"]]
    assert "shopFeeTx" in keys and "shopPayoutTx" in keys

    # The client follows the order with the link, without an account
    t = server.get(f"/api/track/{o['trackToken']}").json()["order"]
    assert t["status"] == "delivered" and t["code"] is None and t["legs"][0]["courier"]["name"].startswith("Trav")
    assert server.get("/api/track/not-a-token").status_code == 404


def test_relay_order_three_drivers_and_cancel_refund(server, shop_pricing):  # noqa: F811
    m = merchant("shop.m2@test.ma", "+212600007020")
    a = courier("shop.ra@test.ma", "+212600007021")
    b = courier("shop.rb@test.ma", "+212600007022", lat=33.45, lng=-7.65)
    mk = (31.7017, -7.9858)
    c = courier("shop.rc@test.ma", "+212600007023", city="Marrakech", lat=mk[0] + 0.003, lng=mk[1])

    o = order(m, toCity="Marrakech", value=800, cod=0).json()["order"]
    # 25 + 240 km × 0.30 = 72 → 70 (rounded to 5) + 25
    assert o["mode"] == "relay" and [x["fee"] for x in o["legs"]] == [25, 70, 25] and o["fee"] == 120
    assert [x["city"] for x in o["legs"]] == ["Casablanca", "Casablanca", "Marrakech"]
    assert "Marrakech" in o["legs"][1]["end"]

    # Destination drivers are searched in Marrakech, near the city entrance
    cs = m.get(f"/api/shop/orders/{o['id']}/legs/3/couriers").json()["couriers"]
    assert [x["id"] for x in cs] == [uid(c)]
    ids = {}
    for seq, drv in ((1, a), (2, b), (3, c)):
        r = m.post(f"/api/shop/orders/{o['id']}/legs/{seq}/request", json={"courierId": uid(drv)})
        assert r.status_code == 200, r.text
        job = drv.get("/api/me/courier").json()["jobs"][0]
        assert drv.post(f"/api/courier/legs/{job['id']}/accept").status_code == 200
        ids[seq] = job["id"]

    # Leg 2 cannot start before leg 1 holds the parcel
    r = b.post(f"/api/courier/legs/{ids[2]}/pickup", json={"code": "1234"})
    assert r.status_code == 409 and r.json()["detail"] == "previous_leg_not_ready"
    code1 = m.get(f"/api/shop/orders/{o['id']}").json()["order"]["legs"][0]["pickupCode"]
    assert a.post(f"/api/courier/legs/{ids[1]}/pickup", json={"code": code1}).status_code == 200

    # Driver A sees the code to give to driver B at the motorway exit; B's pickup closes and pays leg 1
    handoff = a.get(f"/api/courier/legs/{ids[1]}").json()["job"]["handoffCode"]
    a_before = balance(a)
    assert b.post(f"/api/courier/legs/{ids[2]}/pickup", json={"code": handoff}).status_code == 200
    assert balance(a) == a_before + 22.5
    handoff2 = b.get(f"/api/courier/legs/{ids[2]}").json()["job"]["handoffCode"]
    assert c.post(f"/api/courier/legs/{ids[3]}/pickup", json={"code": handoff2}).status_code == 200
    assert c.post(f"/api/courier/legs/{ids[3]}/deliver", json={"code": client_code(o["trackToken"])}).status_code == 200
    final = m.get(f"/api/shop/orders/{o['id']}").json()["order"]
    assert final["status"] == "delivered" and all(x["status"] == "done" for x in final["legs"])
    assert final["payoutStatus"] == "none"  # nothing collected

    # Cancelling before any pickup refunds the fee; the requested driver is told
    before = balance(m)
    o2 = order(m, value=100, cod=0).json()["order"]
    m.post(f"/api/shop/orders/{o2['id']}/legs/1/request", json={"courierId": uid(a)})
    assert balance(m) == before - 25
    assert m.post(f"/api/shop/orders/{o2['id']}/cancel").json()["order"]["status"] == "cancelled"
    assert balance(m) == before


def test_order_needs_shop_and_balance(server, shop_pricing):  # noqa: F811
    u = register("No Shop", "shop.none@test.ma", "+212600007030")
    assert order(u).json()["detail"] == "shop_required"
    m = merchant("shop.poorm@test.ma", "+212600007031", money=0)
    r = order(m)
    assert r.status_code == 402 and r.json()["detail"] == "insufficient_balance"
    m.post("/api/wallet/card-topup", json={"amount": 50})
    assert order(m, mode="warehouse").json()["order"]["fee"] == 20
