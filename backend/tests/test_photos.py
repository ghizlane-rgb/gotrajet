"""Parcel photos (proof of pickup / delivery, signature) and photos in the messages (GOTRAJET CARGO spec § 4.3, § 7).
Run: python -m pytest backend/tests -q"""
from .test_api import JPEG, admin, book, client, make_verified_traveler, publish, register, server  # noqa: F401

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 100


def test_parcel_and_message_photos(server):  # noqa: F811
    trav = make_verified_traveler("photo@test.ma", "+212600009001")
    sender = register("Sofia Photos", "sofia.photo@test.ma", "+212600009002")
    stranger = register("Nora Autre", "nora.photo@test.ma", "+212600009003")
    sender.post("/api/wallet/card-topup", json={"amount": 200})
    trip = publish(trav)
    pid = book(sender, trip["id"]).json()["parcel"]["id"]
    up = lambda c, kind, data=JPEG, name="p.jpg": c.post(f"/api/parcels/{pid}/photos", data={"kind": kind}, files={"file": (name, data, "image/jpeg")})  # noqa: E731

    # The sender adds photos of the parcel; not the traveller, not a stranger; images only
    r = up(sender, "parcel")
    assert r.status_code == 200 and r.json()["photo"]["kind"] == "parcel"
    assert up(trav, "parcel").status_code == 403
    assert up(stranger, "parcel").status_code == 403
    assert up(sender, "parcel", b"%PDF-1.4 nope", "x.pdf").status_code == 415
    assert up(sender, "parcel", b"hello").status_code == 415
    assert up(sender, "selfie").status_code == 422
    # Proof of pickup / delivery comes from the traveller, at the right step
    assert up(sender, "pickup").status_code == 403
    assert up(trav, "pickup").status_code == 409  # not accepted yet
    assert trav.post(f"/api/parcels/{pid}/accept").status_code == 200
    assert up(trav, "pickup", PNG, "p.png").status_code == 200
    assert up(trav, "delivery").status_code == 409  # not picked up yet
    assert trav.post(f"/api/parcels/{pid}/pickup").status_code == 200
    assert up(trav, "delivery").status_code == 200
    assert up(trav, "signature", PNG, "s.png").status_code == 200
    for _ in range(2):
        assert up(sender, "parcel").status_code in (200, 409)  # parcel photos only while awaiting / accepted
    # Both sides see the list; the files go to the people involved and the team only
    kinds = [p["kind"] for p in next(x for x in sender.get("/api/me/bootstrap").json()["parcels"] if x["id"] == pid)["photos"]]
    assert kinds == ["parcel", "pickup", "delivery", "signature"]
    tr_photos = next(x for x in trav.get("/api/me/bootstrap").json()["incoming"] if x["id"] == pid)["photos"]
    assert len(tr_photos) == 4
    ph = tr_photos[0]["id"]
    assert sender.get(f"/api/parcels/photos/{ph}").content == JPEG
    assert trav.get(f"/api/parcels/photos/{ph}").status_code == 200
    assert admin().get(f"/api/parcels/photos/{ph}").status_code == 200
    assert stranger.get(f"/api/parcels/photos/{ph}").status_code == 403
    assert client().get(f"/api/parcels/photos/{ph}").status_code == 401
    # Three photos at most per kind
    assert up(trav, "delivery").status_code == 200 and up(trav, "delivery").status_code == 200
    assert up(trav, "delivery").status_code == 409

    # Message photos: only between contacts, seen by the two people and the team
    me_trav = trav.get("/api/me/bootstrap").json()["user"]["id"]
    r = sender.post("/api/messages/photo", data={"to": me_trav, "caption": "Le carton"}, files={"file": ("m.jpg", JPEG, "image/jpeg")})
    assert r.status_code == 200, r.text
    msg = r.json()["message"]
    assert msg["photo"] == msg["id"] and msg["text"] == "Le carton"
    assert stranger.post("/api/messages/photo", data={"to": me_trav}, files={"file": ("m.jpg", JPEG, "image/jpeg")}).status_code == 403
    assert sender.post("/api/messages/photo", data={"to": me_trav}, files={"file": ("m.pdf", b"%PDF-1", "application/pdf")}).status_code == 415
    conv = next(c for c in trav.get("/api/me/conversations").json()["conversations"] if c["name"] == "Sofia Photos")
    last = conv["messages"][-1]
    assert last["photo"] == msg["id"] and not last["mine"]
    assert trav.get(f"/api/messages/photos/{msg['id']}").content == JPEG
    assert admin().get(f"/api/messages/photos/{msg['id']}").status_code == 200
    assert stranger.get(f"/api/messages/photos/{msg['id']}").status_code == 403
    # A plain text message has no photo
    sender.post("/api/messages", json={"to": me_trav, "body": "Merci"})
    conv = next(c for c in trav.get("/api/me/conversations").json()["conversations"] if c["name"] == "Sofia Photos")
    assert conv["messages"][-1]["photo"] is None
