"""Moving & logistics: vehicles in the directory, freight trips (empty returns), load requests with phones
exchanged on acceptance, paid contacts (one contact or monthly Pro pass), admin blocking.
Run: python -m pytest backend/tests -q"""
from datetime import date, timedelta

from backend.app.config import settings

from .test_api import admin, balance, client, make_verified_traveler, register, server  # noqa: F401

IN_3_DAYS = (date.today() + timedelta(days=3)).isoformat()
IN_4_DAYS = (date.today() + timedelta(days=4)).isoformat()
IN_6_DAYS = (date.today() + timedelta(days=6)).isoformat()


def vehicle_body(**kw):
    body = {"type": "truck", "model": "Isuzu NPR", "capacityKg": 5000, "volumeM3": 30, "baseCity": "Tanger",
            "zones": ["Tanger", "Rabat", "Casablanca"], "helpers": True, "phone": "0611223344",
            "dayRate": 1000, "kmRate": 8, "description": "Camion bâché", "acceptProRate": True}
    body.update(kw)
    return body


def test_vehicle_freight_and_requests(server):  # noqa: F811
    carrier = make_verified_traveler("logi.carrier@test.ma", "+212600009001")

    # Unverified users cannot list a vehicle; the Pro discount must be accepted
    newbie = register("New Carrier", "logi.newbie@test.ma", "+212600009002")
    assert newbie.post("/api/logistics/vehicles", json=vehicle_body()).json()["detail"] == "traveler_not_verified"
    r = carrier.post("/api/logistics/vehicles", json=vehicle_body(acceptProRate=False))
    assert r.status_code == 422 and r.json()["detail"] == "pro_rate_not_accepted"
    assert carrier.post("/api/logistics/vehicles", json=vehicle_body(baseCity="Paris")).status_code == 422

    v = carrier.post("/api/logistics/vehicles", json=vehicle_body()).json()["vehicle"]
    assert v["mine"] and v["phone"] == "+212611223344" and v["proRates"]["day"] == 900 and v["proRates"]["km"] == 7.2

    # Freight trip: an empty return Tanger → Casablanca, flexible by 1 day
    body = {"vehicleId": v["id"], "kind": "empty", "from": "Tanger", "to": "Casablanca", "date": IN_3_DAYS,
            "time": "14:00", "flexDays": 1, "freeKg": 4000, "price": 1200}
    assert carrier.post("/api/logistics/freight", json={**body, "freeKg": 9000}).json()["detail"] == "over_capacity"
    assert carrier.post("/api/logistics/freight", json={**body, "date": "2020-01-01"}).status_code == 422
    f = carrier.post("/api/logistics/freight", json=body).json()["freight"]
    assert f["status"] == "open" and f["leftKg"] == 4000

    # Public search: exact route, along the way (Rabat → Casablanca is on Tanger → Casablanca), flexible date
    anon = client()
    found = anon.get("/api/logistics/freight", params={"from": "Tanger", "to": "Casablanca"}).json()["freight"]
    assert [x["id"] for x in found] == [f["id"]] and found[0]["match"] == "direct"
    along = anon.get("/api/logistics/freight", params={"from": "Rabat", "to": "Casablanca"}).json()["freight"]
    assert along and along[0]["match"] == "along"
    assert anon.get("/api/logistics/freight", params={"from": "Casablanca", "to": "Tanger"}).json()["freight"] == []
    assert anon.get("/api/logistics/freight", params={"date": IN_4_DAYS}).json()["freight"]  # within flex days
    assert not anon.get("/api/logistics/freight", params={"date": IN_6_DAYS}).json()["freight"]
    assert anon.get("/api/logistics/freight", params={"type": "van"}).json()["freight"] == []

    # A customer asks to load 1.5 t; no phones are visible before acceptance
    client_c = register("Shop Owner", "logi.client@test.ma", "+212600009003")
    req = {"goods": "Cartons de marchandise", "weight": 1500, "pickup": "Tanger Med", "dropoff": "Derb Omar", "offer": 700}
    assert carrier.post(f"/api/logistics/freight/{f['id']}/requests", json=req).json()["detail"] == "own_trip"
    assert client_c.post(f"/api/logistics/freight/{f['id']}/requests", json={**req, "weight": 5000}).json()["detail"] == "not_enough_capacity"
    rq = client_c.post(f"/api/logistics/freight/{f['id']}/requests", json=req).json()["request"]
    assert rq["status"] == "pending" and rq["carrierPhone"] == "" and rq["offer"] == 700
    assert client_c.post(f"/api/logistics/freight/{f['id']}/requests", json=req).json()["detail"] == "already_requested"

    mine = carrier.get("/api/me/logistics").json()
    assert mine["incoming"][0]["id"] == rq["id"] and mine["incoming"][0]["clientPhone"] == ""
    assert mine["freight"][0]["pending"] == 1
    assert any(n["key"] == "freightRequest" for n in carrier.get("/api/me/bootstrap").json()["notifications"])

    # Only the carrier can accept; then both see each other's phone and the free space goes down
    assert client_c.post(f"/api/logistics/requests/{rq['id']}/accept").status_code == 403
    acc = carrier.post(f"/api/logistics/requests/{rq['id']}/accept").json()["request"]
    assert acc["status"] == "accepted" and acc["clientPhone"] == "+212600009003"
    sent = client_c.get("/api/me/logistics").json()["sent"][0]
    assert sent["carrierPhone"] == "+212611223344" and sent["clientPhone"] == ""
    assert anon.get(f"/api/logistics/freight/{f['id']}").json()["freight"]["leftKg"] == 2500

    # A second customer is declined, then the carrier marks the trip full: no more requests
    other = register("Other Client", "logi.other@test.ma", "+212600009004")
    rq2 = other.post(f"/api/logistics/freight/{f['id']}/requests", json={**req, "weight": 100}).json()["request"]
    assert carrier.post(f"/api/logistics/requests/{rq2['id']}/decline").json()["request"]["status"] == "declined"
    assert carrier.post(f"/api/logistics/freight/{f['id']}/full").json()["freight"]["status"] == "full"
    assert other.post(f"/api/logistics/freight/{f['id']}/requests", json={**req, "weight": 100}).json()["detail"] == "freight_not_open"
    assert anon.get("/api/logistics/freight", params={"from": "Tanger", "to": "Casablanca"}).json()["freight"] == []
    assert other.post(f"/api/logistics/freight/{f['id']}/complete").status_code == 403
    assert carrier.post(f"/api/logistics/freight/{f['id']}/complete").json()["freight"]["status"] == "completed"
    assert carrier.post(f"/api/logistics/freight/{f['id']}/reopen").json()["detail"] == "freight_closed"

    # Cancelling a trip declines its open requests
    f2 = carrier.post("/api/logistics/freight", json={**body, "from": "Rabat", "to": "Fès"}).json()["freight"]
    rq3 = other.post(f"/api/logistics/freight/{f2['id']}/requests", json={**req, "weight": 100}).json()["request"]
    carrier.post(f"/api/logistics/freight/{f2['id']}/cancel")
    assert other.get("/api/me/logistics").json()["sent"][0]["status"] == "declined"
    assert rq3["id"] == other.get("/api/me/logistics").json()["sent"][0]["id"]


def test_directory_contacts_and_pro_pass(server):  # noqa: F811
    carrier = make_verified_traveler("logi.dir@test.ma", "+212600009101")
    v = carrier.post("/api/logistics/vehicles", json=vehicle_body(type="honda", baseCity="Rabat", zones=[],
                                                                  phone="0622334455", dayRate=400, kmRate=0)).json()["vehicle"]
    van = carrier.post("/api/logistics/vehicles", json=vehicle_body(type="van", baseCity="Agadir", zones=["Agadir"],
                                                                    phone="0622334456")).json()["vehicle"]

    # Browsing is free, contacts are hidden; filters by type and city (no zones = all of Morocco)
    anon = client()
    listed = anon.get("/api/logistics/vehicles", params={"type": "honda"}).json()["vehicles"]
    entry = next(x for x in listed if x["id"] == v["id"])
    assert entry["phone"] == "" and entry["contactName"] == "" and not entry["unlocked"] and entry["verified"]
    assert v["id"] in [x["id"] for x in anon.get("/api/logistics/vehicles", params={"city": "Oujda"}).json()["vehicles"]]
    assert van["id"] not in [x["id"] for x in anon.get("/api/logistics/vehicles", params={"city": "Oujda"}).json()["vehicles"]]
    assert anon.post(f"/api/logistics/vehicles/{v['id']}/unlock").status_code == 401

    # One contact: 15 MAD from the balance, once
    shop = register("Merchant", "logi.shop@test.ma", "+212600009102")
    assert shop.post(f"/api/logistics/vehicles/{v['id']}/unlock").json()["detail"] == "insufficient_balance"
    shop.post("/api/wallet/card-topup", json={"amount": 300})
    r = shop.post(f"/api/logistics/vehicles/{v['id']}/unlock").json()
    assert r["charged"] == 15 and r["vehicle"]["phone"] == "+212622334455"
    assert shop.post(f"/api/logistics/vehicles/{v['id']}/unlock").json()["charged"] == 0
    assert balance(shop) == 285
    assert shop.get("/api/logistics/vehicles", params={"type": "honda"}).json()["vehicles"][0]["unlocked"]
    keys = [t["key"] for t in shop.get("/api/me/wallet").json()["transactions"]]
    assert "contactUnlockFee" in keys

    # Pro pass (companies and merchants): 199 MAD for 30 days, then every contact is free
    assert shop.post("/api/logistics/pro", json={"company": "Shop SARL", "ice": "123"}).status_code == 422
    p = shop.post("/api/logistics/pro", json={"company": "Shop SARL", "activity": "merchant", "ice": "001234567000089"}).json()["pass"]
    assert p["proActive"] and p["company"] == "Shop SARL" and balance(shop) == 86
    first_end = p["proUntil"]
    r = shop.post(f"/api/logistics/vehicles/{van['id']}/unlock").json()
    assert r["charged"] == 0 and r["vehicle"]["phone"] == "+212622334456" and r["vehicle"]["proViewer"]
    assert balance(shop) == 86
    # Renewing early adds 30 days to the running pass (needs the balance)
    assert shop.post("/api/logistics/pro", json={"company": "Shop SARL"}).json()["detail"] == "insufficient_balance"
    shop.post("/api/wallet/card-topup", json={"amount": 199})
    renewed = shop.post("/api/logistics/pro", json={"company": "Shop SARL"}).json()["pass"]
    assert renewed["proUntil"] > first_end

    # The carrier sees how many contacts were opened; pausing hides the vehicle
    mine = carrier.get("/api/me/logistics").json()["vehicles"]
    assert {x["id"]: x["views"] for x in mine} == {v["id"]: 1, van["id"]: 1}
    assert carrier.post(f"/api/logistics/vehicles/{van['id']}/pause").json()["status"] == "paused"
    assert van["id"] not in [x["id"] for x in anon.get("/api/logistics/vehicles").json()["vehicles"]]
    assert shop.post(f"/api/logistics/vehicles/{van['id']}/pause").status_code == 404
    upd = carrier.put(f"/api/logistics/vehicles/{v['id']}", json=vehicle_body(type="honda", baseCity="Rabat", dayRate=500)).json()
    assert upd["vehicle"]["rates"]["day"] == 500

    # Admin: stats and blocking a vehicle (hidden from the directory, its trips not bookable)
    a = admin()
    stats = a.get("/api/admin/stats").json()
    assert stats["vehicles"] >= 1 and stats["activePro"] >= 1 and stats["logisticsRevenue"] >= 15 + 199 * 2
    overview = a.get("/api/admin/logistics").json()
    assert any(x["id"] == v["id"] for x in overview["vehicles"]) and overview["passes"]
    f = carrier.post("/api/logistics/freight", json={"vehicleId": v["id"], "from": "Rabat", "to": "Meknès",
                                                     "date": IN_3_DAYS, "freeKg": 500, "price": 300}).json()["freight"]
    assert a.post(f"/api/admin/vehicles/{v['id']}/block", json={"note": "test"}).status_code == 200
    assert v["id"] not in [x["id"] for x in anon.get("/api/logistics/vehicles").json()["vehicles"]]
    assert anon.get("/api/logistics/freight", params={"from": "Rabat", "to": "Meknès"}).json()["freight"] == []
    assert shop.post(f"/api/logistics/freight/{f['id']}/requests", json={"goods": "x" * 5, "weight": 10}).json()["detail"] == "freight_not_open"
    assert carrier.post(f"/api/logistics/vehicles/{v['id']}/activate").json()["detail"] == "vehicle_blocked"
    assert a.post(f"/api/admin/vehicles/{v['id']}/activate", json={}).status_code == 200


def test_pricing_settings(server, monkeypatch):  # noqa: F811
    monkeypatch.setattr(settings, "logistics_pro_monthly_cents", 0)
    u = register("Free Pro", "logi.free@test.ma", "+212600009201")
    cfg = client().get("/api/logistics/config").json()
    assert cfg["vehicleTypes"] == ["truck", "honda", "van"] and cfg["pass"]["proActive"] is False
    assert u.post("/api/logistics/pro", json={"company": "Test Co"}).json()["pass"]["proActive"]
    assert u.get("/api/logistics/config").json()["pass"]["proActive"]
