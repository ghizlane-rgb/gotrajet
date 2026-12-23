"""Listing management from the GOTRAJET CARGO spec (screen 09): estimated arrival, volume, detour, stops,
pause / resume and edit.  Run: python -m pytest backend/tests -q"""
from .test_api import TOMORROW, book, client, make_verified_traveler, publish, register, server  # noqa: F401


def test_trip_options_pause_and_edit(server):  # noqa: F811
    trav = make_verified_traveler("opts@test.ma", "+212600008001")
    other = make_verified_traveler("opts2@test.ma", "+212600008003")
    sender = register("Sami Options", "sami.opts@test.ma", "+212600008002")
    sender.post("/api/wallet/card-topup", json={"amount": 300})

    # Options given at publication come back on the trip; bad stops and an arrival before departure are refused
    assert trav.post("/api/trips", json={"from": "Casablanca", "to": "Agadir", "date": TOMORROW, "time": "08:00", "price": 90,
                                         "seats": 2, "weight": 10, "stops": ["Paris"]}).status_code == 422
    assert trav.post("/api/trips", json={"from": "Casablanca", "to": "Agadir", "date": TOMORROW, "time": "08:00", "price": 90,
                                         "seats": 2, "weight": 10, "arrival": f"{TOMORROW}T07:00"}).status_code == 422
    trip = publish(trav, **{"from": "Casablanca", "to": "Agadir", "time": "08:00", "arrival": f"{TOMORROW}T14:30",
                            "volume": 120, "detour": 10, "stops": ["Marrakech"]})
    assert (trip["arrival"], trip["volume"], trip["detour"], trip["stops"], trip["paused"]) == (f"{TOMORROW}T14:30", 120, 10, ["Marrakech"], False)
    plain = publish(trav)
    assert (plain["arrival"], plain["volume"], plain["detour"], plain["stops"], plain["paused"]) == ("", 0, 0, [], False)

    # Options can be changed later, by the owner only
    r = trav.put(f"/api/trips/{plain['id']}/options", json={"volume": 60, "detour": 5, "stops": [], "arrival": ""})
    assert r.status_code == 200 and r.json()["trip"]["volume"] == 60
    assert other.put(f"/api/trips/{plain['id']}/options", json={"volume": 1}).status_code == 403
    assert trav.put(f"/api/trips/{plain['id']}/options", json={"stops": ["Casablanca"]}).status_code == 422  # a trip end

    # Pause: hidden from search and not bookable; resume shows it again
    ids = lambda: [t["id"] for t in client().get("/api/trips", params={"from": "Casablanca", "to": "Rabat"}).json()["trips"]]  # noqa: E731
    assert plain["id"] in ids()
    assert other.post(f"/api/trips/{plain['id']}/pause").status_code == 403
    assert trav.post(f"/api/trips/{plain['id']}/pause").json()["trip"]["paused"] is True
    assert plain["id"] not in ids()
    r = book(sender, plain["id"])
    assert r.status_code == 409 and r.json()["detail"] == "trip_paused"
    assert trav.post(f"/api/trips/{plain['id']}/resume").json()["trip"]["paused"] is False
    assert plain["id"] in ids()

    # Edit while nobody is booked; refused once a sender is waiting on the trip
    r = trav.patch(f"/api/trips/{plain['id']}", json={"time": "10:15", "price": 55, "seats": 3, "notes": " Coffre vide "})
    assert r.status_code == 200, r.text
    t = r.json()["trip"]
    assert (t["time"], t["price"], t["seats"], t["notes"]) == ("10:15", 55, 3, "Coffre vide")
    assert trav.patch(f"/api/trips/{plain['id']}", json={"date": "2020-01-01"}).status_code == 422
    assert other.patch(f"/api/trips/{plain['id']}", json={"price": 10}).status_code == 403
    assert book(sender, plain["id"]).status_code == 200
    r = trav.patch(f"/api/trips/{plain['id']}", json={"price": 80})
    assert r.status_code == 409 and r.json()["detail"] == "trip_has_requests"
    # Pausing stays possible: it only stops new requests
    assert trav.post(f"/api/trips/{plain['id']}/pause").status_code == 200
