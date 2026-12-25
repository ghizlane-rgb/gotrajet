"""Demo data (backend/app/demo.py), its admin switch and the public reviews (routers/community.py).
The demo data is removed at the end, so the other test files see the same database as before.
Run: python -m pytest backend/tests -q"""
from datetime import timedelta

from .test_api import admin, client, register, server  # noqa: F401  (first: sets the test environment)

from sqlalchemy import func, select  # noqa: E402

from backend.app import demo  # noqa: E402
from backend.app.config import settings  # noqa: E402
from backend.app.db import SessionLocal  # noqa: E402
from backend.app.models import AppSetting, LedgerEntry, Message, Parcel, Review, Trip, User, now  # noqa: E402
from backend.app.services import balance_cents  # noqa: E402


def login(email):
    c = client()
    r = c.post("/api/auth/login", json={"email": email, "password": demo.DEMO_PASSWORD})
    assert r.status_code == 200, r.text
    return c


def test_demo_data_load_use_and_remove(server):  # noqa: F811
    team, anyone = admin(), client()
    outsider = register("Vrai Membre", "vrai.membre@test.ma", "+212600009301")
    assert outsider.get("/api/admin/demo-data").status_code == 403
    assert anyone.get("/api/reviews/recent").json()["reviews"] == []
    real_users = {u for u in SessionLocal().scalars(select(User.id))}
    try:
        st = team.post("/api/admin/demo-data").json()
        assert st["loaded"] and st["users"] == 50 and st["trips"] > 80 and st["parcels"] > 100
        assert st["messages"] > 150 and st["reviews"] > 60 and len(st["accounts"]) == 6
        # Loading twice changes nothing
        assert team.post("/api/admin/demo-data").json()["users"] == 50

        with SessionLocal() as db:
            n = now()
            demo_ids = [u for u in db.scalars(select(User.id).where(User.id.like("U0%")))]
            assert all(u.startswith(demo.ID_PREFIX) for u in demo_ids) and not set(demo_ids) & real_users
            assert all(balance_cents(db, u) >= 0 for u in demo_ids)
            assert not db.scalar(select(func.count(Message.id)).where(Message.created_at > n))
            assert not db.scalar(select(func.count(Parcel.id)).where(Parcel.created_at > n))
            # every review is about a delivered parcel the two people shared
            for r in db.scalars(select(Review)):
                p = db.get(Parcel, r.parcel_id)
                assert p.status == "delivered" and {r.author_id, r.target_id} == {p.sender_id, p.trip.traveler_id}

        # The market is alive for visitors: trips to book, real reviews on the home page and on a traveller
        trips = anyone.get("/api/trips").json()["trips"]
        assert len(trips) >= 20 and all(t["verified"] for t in trips if t["travelerId"].startswith("U0"))
        recent = anyone.get("/api/reviews/recent").json()["reviews"]
        assert 3 <= len(recent) <= 6 and all(x["rating"] >= 4 and x["comment"] and "@" not in x["name"] for x in recent)
        rated = next(t for t in trips if t["reviews"])
        rv = anyone.get(f"/api/trips/{rated['id']}/reviews").json()
        assert rv["traveler"]["name"] == rated["name"] and rv["reviews"] and rv["traveler"]["reviews"] >= len(rv["reviews"])
        assert anyone.get("/api/trips/NOPE/reviews").status_code == 404

        # Each kind of member can log in and finds their own history
        sender = login(st["accounts"][0]["email"])
        b = sender.get("/api/me/bootstrap").json()
        assert b["parcels"] and b["wallet"]["transactions"] and b["notifications"]
        assert any(c["messages"] for c in sender.get("/api/me/conversations").json()["conversations"])
        traveler = login(next(a["email"] for a in st["accounts"] if a["kind"] == "traveler"))
        b = traveler.get("/api/me/bootstrap").json()
        assert b["myTrips"] and b["incoming"] and b["reviews"]["received"] and b["verifiedTraveler"]
        assert traveler.get("/api/ecom/feed?scope=all").json()["requests"]
        merchant = login(next(a["email"] for a in st["accounts"] if a["kind"] == "merchant"))
        shop = merchant.get("/api/me/shop").json()
        assert shop["shop"] and shop["orders"]
        courier = login(next(a["email"] for a in st["accounts"] if a["kind"] == "courier"))
        assert courier.get("/api/me/courier").json()["courier"]
        carrier = login(next(a["email"] for a in st["accounts"] if a["kind"] == "carrier"))
        assert carrier.get("/api/me/logistics").json()["vehicles"]
        assert anyone.get("/api/logistics/freight").json()["freight"]

        # A real member books a demo trip: removing the demo data takes that booking (and its payment) away too
        outsider.post("/api/wallet/card-topup", json={"amount": 500})
        trip = next(t for t in trips if t["travelerId"].startswith("U0") and t["freeSeats"] and t["weight"] >= 3)
        r = outsider.post("/api/parcels", json={"tripId": trip["id"], "weight": 2, "recipient": "Ali", "recipientPhone": "0612345678",
                                                "acceptRules": True, "payment": "wallet"})
        assert r.status_code == 200, r.text
    finally:
        out = team.delete("/api/admin/demo-data").json()
    assert not out["loaded"] and out["removed"] and out["users"] == 0
    with SessionLocal() as db:
        assert not db.scalar(select(func.count(User.id)).where(User.id.like("U0%")))
        assert not db.scalar(select(func.count(Trip.id)).where(Trip.traveler_id.like("U0%")))
        assert not db.scalar(select(func.count(LedgerEntry.id)).where(LedgerEntry.ref.like("%U0D%")))
        assert {u for u in db.scalars(select(User.id))} == real_users  # nobody real was deleted
    assert outsider.get("/api/me/bootstrap").json()["wallet"]["balance"] == 500
    assert anyone.get("/api/reviews/recent").json()["reviews"] == []
    actions = [a["action"] for a in team.get("/api/admin/audit").json()["entries"]]
    assert "demo_data_load" in actions and "demo_data_remove" in actions


def test_demo_start_up_rules(server, monkeypatch):  # noqa: F811
    with SessionLocal() as db:
        # Removed by the team: not loaded again by itself at start-up
        assert demo.was_removed(db) and demo.ensure(db) is False and not demo.is_loaded(db)
        db.delete(db.get(AppSetting, demo.FLAG))
        db.commit()
        # Off by default outside Vercel, on by default on a Vercel test server, never in production
        monkeypatch.delenv("SEED_DEMO_DATA", raising=False)
        assert demo.auto_enabled() is False
        monkeypatch.setattr(settings, "on_vercel", True)
        assert demo.auto_enabled() is True
        monkeypatch.setattr(settings, "is_prod", True)
        assert demo.auto_enabled() is False and demo.status(db)["allowed"] is False
        monkeypatch.setattr(settings, "is_prod", False)
        try:
            assert demo.ensure(db) is True and demo.is_loaded(db)
            # A week later: upcoming demo trips that went by move forward, so the market never looks empty
            t = db.scalar(select(Trip).where(Trip.traveler_id.like("U0%"), Trip.status == "upcoming"))
            t.date = (now() - timedelta(days=3)).date().isoformat()
            db.commit()
            demo.roll_dates(db)
            db.refresh(t)
            assert t.date > now().date().isoformat()
        finally:
            demo.remove(db)
