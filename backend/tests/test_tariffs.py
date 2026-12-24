"""Admin zones and rates, reports and CSV exports, and editing a request not accepted yet (GOTRAJET CARGO spec).
Run: python -m pytest backend/tests -q"""
from .test_api import admin, book, client, make_verified_traveler, publish, register, server  # noqa: F401


def test_price_rules_reports_and_exports(server):  # noqa: F811
    team = admin()
    anyone = client()
    user = register("Rita Tarifs", "rita.tarif@test.ma", "+212600009101")
    # Only the team changes the rates; everyone reads them
    assert user.post("/api/admin/price-rules", json={"base": 20, "perKm": 0.3}).status_code == 403
    r = team.post("/api/admin/price-rules", json={"base": 20, "perKm": 0.3, "min": 15, "max": 900})
    assert r.status_code == 200 and r.json()["rule"]["from"] == ""
    r = team.post("/api/admin/price-rules", json={"from": "Casablanca", "to": "Rabat", "base": 30, "perKm": 0.25})
    rid = r.json()["rule"]["id"]
    # Same route the other way round: the rule is changed, not doubled
    r = team.post("/api/admin/price-rules", json={"from": "Rabat", "to": "Casablanca", "base": 35, "perKm": 0.25})
    assert r.json()["rule"]["id"] == rid and r.json()["rule"]["base"] == 35
    assert team.post("/api/admin/price-rules", json={"from": "Rabat", "base": 1, "perKm": 1}).status_code == 422
    assert team.post("/api/admin/price-rules", json={"from": "Fès", "to": "Fès", "base": 1, "perKm": 1}).status_code == 422
    assert team.post("/api/admin/price-rules", json={"base": 1, "perKm": 1, "min": 50, "max": 10}).status_code == 422
    rules = anyone.get("/api/pricing/rules").json()["rules"]
    assert len(rules) == 2 and {x["base"] for x in rules} == {20, 35}
    assert team.delete(f"/api/admin/price-rules/{rid}").status_code == 200
    assert len(anyone.get("/api/pricing/rules").json()["rules"]) == 1
    assert any(a["action"] == "price_rule_deleted" for a in team.get("/api/admin/audit").json()["entries"])

    # Reports and exports: team only; formulas in cells are neutralised
    trav = make_verified_traveler("tarif@test.ma", "+212600009102")
    sender = register("=HYPERLINK(1)", "tarif.sender@test.ma", "+212600009103")
    sender.post("/api/wallet/card-topup", json={"amount": 300})
    trip = publish(trav, **{"from": "Casablanca", "to": "Marrakech"})
    assert book(sender, trip["id"]).status_code == 200
    assert user.get("/api/admin/reports").status_code == 403
    rep = team.get("/api/admin/reports").json()
    assert rep["shipments"] >= 1 and any(x["route"] == "Casablanca → Marrakech" for x in rep["routes"])
    assert team.get("/api/admin/reports?from=2026-05-01&to=2026-01-01").status_code == 422
    for kind in ("parcels", "ledger", "routes"):
        r = team.get(f"/api/admin/export/{kind}.csv")
        assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv"), kind
        assert "attachment" in r.headers["content-disposition"]
    body = team.get("/api/admin/export/parcels.csv").text
    assert "'=HYPERLINK(1)" in body and "Casablanca;Marrakech" in body
    assert user.get("/api/admin/export/parcels.csv").status_code == 403
    assert team.get("/api/admin/export/secrets.csv").status_code == 404


def test_edit_request_before_acceptance(server):  # noqa: F811
    trav = make_verified_traveler("edit@test.ma", "+212600009201")
    sender = register("Edith Modif", "edith@test.ma", "+212600009202")
    other = register("Omar Autre", "omar.edit@test.ma", "+212600009203")
    sender.post("/api/wallet/card-topup", json={"amount": 300})
    trip = publish(trav)
    p = book(sender, trip["id"], content="Livres").json()["parcel"]
    before = sender.get("/api/me/wallet").json()["balance"]
    r = sender.patch(f"/api/parcels/{p['id']}", json={"content": " Vêtements ", "weight": 6, "recipient": "Hind B.",
                                                       "recipientPhone": "0611111111", "notes": "Fragile", "value": 300})
    assert r.status_code == 200, r.text
    q = r.json()["parcel"]
    assert (q["content"], q["weight"], q["recipient"], q["recipientPhone"], q["notes"], q["value"]) == (
        "Vêtements", 6, "Hind B.", "+212611111111", "Fragile", 300)
    assert q["price"] == p["price"] and sender.get("/api/me/wallet").json()["balance"] == before  # same amount paid
    assert sender.patch(f"/api/parcels/{p['id']}", json={"weight": 99}).status_code == 409  # over the trip's limit
    assert sender.patch(f"/api/parcels/{p['id']}", json={"recipientPhone": "12"}).status_code == 422
    assert other.patch(f"/api/parcels/{p['id']}", json={"content": "x"}).status_code == 403
    assert trav.patch(f"/api/parcels/{p['id']}", json={"content": "x"}).status_code == 403
    # The traveller is told, then once accepted it cannot change any more
    assert any(n["key"] == "requestUpdated" for n in trav.get("/api/me/bootstrap").json()["notifications"])
    assert trav.post(f"/api/parcels/{p['id']}/accept").status_code == 200
    assert sender.patch(f"/api/parcels/{p['id']}", json={"content": "x"}).status_code == 409
