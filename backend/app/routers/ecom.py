"""E-COM: collaborative parcel transport with bids under a GOTRAJET price cap.

1. The client publishes a request in one of two markets: "local" (same city, door to door) or "national"
   (between two cities). GOTRAJET computes the cap (plafond) from distance, weight, size, category and urgency.
2. Travellers who already make a compatible trip propose a price; an offer above the cap is refused.
3. The client compares the offers and picks one: the price is paid and held (escrow), the request becomes a normal
   Parcel on the traveller's trip (their published trip, or one created for this delivery).
4. The traveller enters the sender's pickup code at collection, may signal arrival, and enters the recipient's
   delivery code at the door. The client then has ECOM_RELEASE_HOURS to report a problem (a dispute freezes the
   money); after that the traveller is paid, minus the GOTRAJET commission (services.settle_ecom_escrows).
Disputes, reviews, cancellations and earnings then use the existing parcel routes (routers/market.py).
The back office can withdraw a request, read the reports travellers send about it, and change the scale
(overrides.py). Keep the cap formula in sync with ECOM_SCALE / ecomCap() in dist/js/ecom.js."""
import json
import math
import secrets
import unicodedata
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import overrides
from ..config import settings
from ..db import get_db
from ..models import (
    Dispute, EcomOffer, EcomPhoto, EcomRequest, EcomTracking, LedgerEntry, Parcel, Review, SupportTicket, Trip, User,
    now,
)
from ..security import admin_user, client_ip, current_user, limiter
from ..services import (
    CITIES, SENDER_STATUS_OUT, balance_cents, cents, delivered_count, ecom_commission, ecom_release_at,
    ensure_subscription, iso, is_verified_traveler, ledger, mad, normalize_phone, notify, rating_of,
    reliability_of, road_path, settle_ecom_escrows, trip_load, trip_serves,
)
from .account import MAGIC, MAX_UPLOAD
from .admin import audit
from .market import check_deliverable, do_pickup, finish_delivery, morocco_today, wrong_proof

router = APIRouter(prefix="/api", tags=["ecom"])

MARKETS = ("local", "national")
CATEGORIES = settings.ecom_categories  # coefficient per category, editable in the admin panel (overrides.py)
REPORT_TOPIC = "ecom_report"  # a traveller's report about a request, kept as a support ticket for the team
SLOTS = ("any", "morning", "afternoon", "evening")
VEHICLES = ("car", "moto", "van", "bus", "train", "bike")
LOCAL_DEFAULT_KM, LOCAL_MAX_KM = 8.0, 60.0
MAX_OPEN_REQUESTS = 20
# Commercial (B2B) categories, published from the Espace Commercial: heavier loads, carried by vans and trucks.
PRO_CATEGORIES = ("goods", "pallet")
MAX_KG, MAX_PRO_KG = 100, 1000


# ---------- Neighbourhoods: the local distance is computed from them ----------
# Approximate centre of the main neighbourhoods of each city; no address is sent to any outside service.
# The same table is embedded in dist/js/ecom.js (backend/tests/test_ecom.py checks they match).
DISTRICTS: dict[str, dict[str, list[float]]] = json.loads(
    (Path(__file__).resolve().parents[1] / "ecom_districts.json").read_text(encoding="utf-8"))
ROAD_FACTOR = 1.3  # streets are longer than a straight line


def _fold(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", (s or "").strip().lower()) if unicodedata.category(c) != "Mn")


def district_point(city: str, area: str) -> list[float] | None:
    key = _fold(area)
    return next((pt for name, pt in DISTRICTS.get(city, {}).items() if _fold(name) == key), None) if key else None


def district_km(city: str, a: str, b: str) -> float | None:
    """Street distance between two known neighbourhoods of a city (at least 1 km), None if one is unknown."""
    pa, pb = district_point(city, a), district_point(city, b)
    if not pa or not pb:
        return None
    r = math.radians
    h = math.sin(r(pb[0] - pa[0]) / 2) ** 2 + math.cos(r(pa[0])) * math.cos(r(pb[0])) * math.sin(r(pb[1] - pa[1]) / 2) ** 2
    return max(1.0, round(2 * 6371 * math.asin(math.sqrt(h)) * ROAD_FACTOR, 1))


# ---------- Price cap ----------

def billable_kg(weight: float, length: float | None, width: float | None, height: float | None) -> float:
    """The heavier of the real weight and the volumetric weight (L × W × H / 5000)."""
    vol = (length or 0) * (width or 0) * (height or 0) / 5000
    return max(float(weight), vol)


def ecom_cap(market: str, from_city: str, to_city: str, category: str, weight: float, quantity: int = 1,
             urgent: bool = False, distance_km: float | None = None, dims=(None, None, None)) -> dict:
    """GOTRAJET's maximum price for a request, with the parts it is made of (all in centimes)."""
    if market == "local":
        km = min(LOCAL_MAX_KM, max(1.0, float(distance_km or LOCAL_DEFAULT_KM)))
        base, per_km = settings.ecom_local_base_cents, settings.ecom_local_cents_per_km
    else:
        _, km = road_path(from_city, to_city)
        base, per_km = settings.ecom_national_base_cents, settings.ecom_national_cents_per_km
    distance = int(round(per_km * km))
    kg = billable_kg(weight, *dims)
    weight_part = int(round(max(0.0, kg - settings.ecom_free_kg) * settings.ecom_cents_per_extra_kg))
    one = (base + distance + weight_part) * CATEGORIES.get(category, 1.0)
    total = one * (1 + 0.5 * (max(1, quantity) - 1))
    if urgent:
        total *= 1 + settings.ecom_urgent_rate
    cap = max(500, int(math.ceil(total / 500) * 500))  # rounded up to 5 MAD
    return {"cap": cap, "km": round(km, 1), "base": base, "distance": distance, "weight": weight_part,
            "billableKg": round(kg, 1), "categoryFactor": CATEGORIES.get(category, 1.0),
            "quantity": max(1, quantity), "urgent": urgent}


def scale_out() -> dict:
    return {
        "local": {"base": mad(settings.ecom_local_base_cents), "perKm": mad(settings.ecom_local_cents_per_km),
                  "defaultKm": LOCAL_DEFAULT_KM, "maxKm": LOCAL_MAX_KM},
        "national": {"base": mad(settings.ecom_national_base_cents), "perKm": mad(settings.ecom_national_cents_per_km)},
        "freeKg": settings.ecom_free_kg, "perExtraKg": mad(settings.ecom_cents_per_extra_kg),
        "urgentRate": settings.ecom_urgent_rate, "categories": CATEGORIES,
        "commissionRate": settings.commission_rate, "maxDetourKm": settings.ecom_max_detour_km,
        "commissionRates": {"local": ecom_commission("local"), "national": ecom_commission("national")},
        "photoProofMinValue": mad(settings.ecom_photo_proof_min_value_cents),
        "releaseHours": settings.ecom_release_hours,
    }


@router.get("/ecom/config")
def config():
    return {"scale": scale_out(), "cities": CITIES, "markets": MARKETS, "slots": SLOTS,
            "districts": {c: list(d) for c, d in DISTRICTS.items()}}


class QuoteIn(BaseModel):
    market: str = Field(pattern="^(local|national)$")
    from_: str = Field(alias="from")
    to: str
    category: str = Field(default="small", pattern="^(documents|small|medium|large|fragile|goods|pallet)$")
    weight: float = Field(gt=0, le=MAX_PRO_KG)
    quantity: int = Field(default=1, ge=1, le=20)
    urgent: bool = False
    distanceKm: float | None = Field(default=None, ge=0, le=LOCAL_MAX_KM)
    length: float | None = Field(default=None, ge=0, le=300)
    width: float | None = Field(default=None, ge=0, le=300)
    height: float | None = Field(default=None, ge=0, le=300)
    pickupArea: str = Field(default="", max_length=80)
    dropoffArea: str = Field(default="", max_length=80)

    @model_validator(mode="after")
    def _weight_for_category(self):
        if self.category not in PRO_CATEGORIES and self.weight > MAX_KG:
            raise ValueError(f"weight above {MAX_KG} kg: choose goods or pallet")
        return self


def _check_market(market: str, a: str, b: str) -> None:
    if a not in CITIES or b not in CITIES:
        raise HTTPException(422, "invalid_cities")
    if market == "local" and a != b:
        raise HTTPException(422, "local_same_city")
    if market == "national":
        if a == b:
            raise HTTPException(422, "national_two_cities")
        if not road_path(a, b)[1]:
            raise HTTPException(422, "no_road")


def _cap_of(d) -> dict:
    """Local distance: computed from the two neighbourhoods when both are known, else the client's estimate."""
    km = district_km(d.from_, d.pickupArea, d.dropoffArea) if d.market == "local" else None
    c = ecom_cap(d.market, d.from_, d.to, d.category, d.weight, d.quantity, d.urgent,
                 km if km is not None else d.distanceKm, (d.length, d.width, d.height))
    c["kmComputed"] = km is not None
    return c


def _cap_out(c: dict) -> dict:
    return {**c, "cap": mad(c["cap"]), "base": mad(c["base"]), "distance": mad(c["distance"]), "weight": mad(c["weight"])}


@router.post("/ecom/quote")
def quote(data: QuoteIn):
    _check_market(data.market, data.from_, data.to)
    return {"quote": _cap_out(_cap_of(data))}


# ---------- Output ----------

def _today() -> date:
    return date.fromisoformat(morocco_today())


def _last_day(r: EcomRequest) -> str:
    return (date.fromisoformat(r.date) + timedelta(days=r.flex_days)).isoformat()


def expire_requests(db: Session) -> None:
    """Open requests whose last acceptable day has passed are closed, with their pending offers."""
    today = morocco_today()
    for r in db.scalars(select(EcomRequest).where(EcomRequest.status == "open", EcomRequest.date < today)):
        if _last_day(r) < today:
            r.status = "expired"
            for o in db.scalars(select(EcomOffer).where(EcomOffer.request_id == r.id, EcomOffer.status == "pending")):
                o.status = "rejected"


def _parcel(db: Session, r: EcomRequest) -> Parcel | None:
    return db.get(Parcel, r.parcel_id) if r.parcel_id else None


def stage_of(db: Session, r: EcomRequest, p: Parcel | None = None, offers: int | None = None) -> str:
    """Where the request stands (section 11 of the E-COM specification). "delivered" = delivered, the client can
    still report a problem; "closed" = the traveller is paid; "removed" = withdrawn by the moderation team."""
    if r.status in ("cancelled", "expired", "removed"):
        return r.status
    if r.status == "open":
        if offers is None:
            offers = db.scalar(select(func.count(EcomOffer.id)).where(
                EcomOffer.request_id == r.id, EcomOffer.status == "pending")) or 0
        return "offersReceived" if offers else "published"
    p = p or _parcel(db, r)
    if not p:
        return "published"
    if db.scalar(select(Dispute.id).where(Dispute.parcel_id == p.id, Dispute.status == "open")):
        return "dispute"
    if p.status == "delivered" and p.escrow == "refunded":  # complaint upheld by the team after delivery
        return "refunded"
    if p.status in ("declined", "cancelled"):
        return "cancelled"
    if p.status == "accepted":
        return "pickupPlanned"
    if p.status == "picked_up":
        return "arriving" if r.arrived_at else "inTransit"
    if p.status == "delivered":
        return "closed" if p.escrow == "released" else "delivered"
    return "published"


def traveler_card(db: Session, u: User, ratings: dict | None = None) -> dict:
    rating, reviews = (ratings or {}).get(u.id) or rating_of(db, u.id)
    return {"id": u.id, "name": u.name, "rating": rating, "reviews": reviews, "verified": is_verified_traveler(db, u),
            "deliveries": delivered_count(db, u.id), "reliability": reliability_of(db, u.id),
            "memberSince": iso(u.created_at)}


def offer_out(db: Session, o: EcomOffer, ratings: dict | None = None) -> dict:
    return {"id": o.id, "requestId": o.request_id, "price": mad(o.price_cents), "departTime": o.depart_time,
            "eta": o.eta, "vehicle": o.vehicle, "detourKm": o.detour_km, "message": o.message, "status": o.status,
            "tripId": o.trip_id, "createdAt": iso(o.created_at), "traveler": traveler_card(db, o.traveler, ratings)}


def _timeline(db: Session, r: EcomRequest, p: Parcel | None) -> dict:
    first = db.scalar(select(func.min(EcomOffer.created_at)).where(EcomOffer.request_id == r.id))
    paid = db.scalar(select(func.min(LedgerEntry.created_at)).where(
        LedgerEntry.parcel_id == p.id, LedgerEntry.kind == "earning")) if p else None
    return {"published": iso(r.created_at), "offersReceived": iso(first),
            "selected": iso(p.accepted_at) if p else None, "pickedUp": iso(p.picked_at) if p else None,
            "arriving": iso(r.arrived_at), "delivered": iso(p.delivered_at) if p else None, "paid": iso(paid)}


def _hold(p: Parcel) -> dict:
    """While the client can report a problem: when the traveller will be paid."""
    held = p.status == "delivered" and p.escrow == "held"
    return {"releaseAt": iso(ecom_release_at(p)) if held else None, "releaseHours": settings.ecom_release_hours}


def track_url(token: str) -> str:
    return f"{settings.public_url.rstrip('/')}/#track/{token}"


def ensure_tracking(db: Session, r: EcomRequest) -> EcomTracking | None:
    """The tracking QR of a booked request, created once (caller commits). None before booking."""
    if not r.parcel_id:
        return None
    tr = db.get(EcomTracking, r.id)
    if not tr:
        tr = EcomTracking(request_id=r.id, token=secrets.token_urlsafe(18))
        db.add(tr)
        db.flush()
    return tr


def _tracking_out(db: Session, r: EcomRequest, p: Parcel | None) -> dict | None:
    """Only for the client (and through them the recipient): the QR confirms the delivery, so the traveller never
    receives it from the API. Hidden once the parcel is cancelled."""
    tr = db.get(EcomTracking, r.id) if p else None
    if not tr or p.status in ("cancelled", "declined"):
        return None
    return {"token": tr.token, "url": track_url(tr.token), "scannedAt": iso(tr.scanned_at)}


def _rated(db: Session, p: Parcel | None, user_id: str) -> int | None:
    return db.scalar(select(Review.rating).where(Review.parcel_id == p.id, Review.author_id == user_id)) if p else None


def photos_of(db: Session, r: EcomRequest, kinds: tuple[str, ...]) -> list[dict]:
    ps = db.scalars(select(EcomPhoto).where(EcomPhoto.request_id == r.id, EcomPhoto.kind.in_(kinds))
                    .order_by(EcomPhoto.created_at)).all()
    return [{"id": p.id, "kind": p.kind, "url": f"/api/ecom/photos/{p.id}", "at": iso(p.created_at)} for p in ps]


def photo_required(r: EcomRequest) -> bool:
    """Delivery proof needs a photo as well as the code for fragile or valuable parcels."""
    limit = settings.ecom_photo_proof_min_value_cents
    return limit >= 0 and (r.category == "fragile" or r.value_cents >= limit)


def has_delivery_photo(db: Session, r: EcomRequest) -> bool:
    # A handoff photo or the recipient's signature (drawn on the traveller's screen) proves the delivery.
    return bool(db.scalar(select(EcomPhoto.id).where(EcomPhoto.request_id == r.id, EcomPhoto.kind.in_(("delivery", "signature")))))


def _base_out(db: Session, r: EcomRequest) -> dict:
    return {
        "id": r.id, "market": r.market, "from": r.from_city, "to": r.to_city,
        "pickupArea": r.pickup_area, "dropoffArea": r.dropoff_area, "category": r.category, "content": r.content,
        "weight": r.weight_kg, "length": r.length_cm or "", "width": r.width_cm or "", "height": r.height_cm or "",
        "quantity": r.quantity, "value": mad(r.value_cents), "date": r.date, "flexDays": r.flex_days,
        "lastDay": _last_day(r), "slot": r.slot, "urgent": r.urgent, "distanceKm": r.distance_km,
        "cap": mad(r.cap_cents), "status": r.status, "createdAt": iso(r.created_at),
        "commissionRate": ecom_commission(r.market), "photoRequired": photo_required(r),
        "photos": photos_of(db, r, ("parcel",)),
        "sender": {"id": r.sender_id, "name": r.sender.name, "rating": rating_of(db, r.sender_id)[0]},
    }


def request_for_sender(db: Session, r: EcomRequest) -> dict:
    offers = db.scalars(select(EcomOffer).where(EcomOffer.request_id == r.id).order_by(EcomOffer.price_cents)).all()
    p = _parcel(db, r)
    chosen = next((o for o in offers if o.id == r.offer_id), None)
    out = {
        **_base_out(db, r), "role": "sender",
        "pickupAddress": r.pickup_address, "dropoffAddress": r.dropoff_address, "accessNotes": r.access_notes,
        "recipient": r.recipient, "recipientPhone": r.recipient_phone,
        "pickupCode": r.pickup_code if not p or p.status == "accepted" else None,
        "offers": [offer_out(db, o) for o in offers if o.status in ("pending", "accepted")],
        "offersCount": sum(1 for o in offers if o.status == "pending"),
        "stage": stage_of(db, r, p, sum(1 for o in offers if o.status == "pending")),
        "timeline": _timeline(db, r, p), "chosen": offer_out(db, chosen) if chosen else None,
        "proofPhotos": photos_of(db, r, ("pickup", "delivery", "signature")),
        "rated": _rated(db, p, r.sender_id),
        "tracking": _tracking_out(db, r, p),
    }
    if p:
        out["parcel"] = {
            "id": p.id, "status": SENDER_STATUS_OUT[p.status], "escrow": p.escrow, "price": mad(p.price_cents),
            "deliveryCode": p.handoff_code, "travelerPhone": p.trip.traveler.phone if p.status in ("accepted", "picked_up") else "",
            **_hold(p),
        }
    return out


def request_for_traveler(db: Session, r: EcomRequest, user: User) -> dict:
    mine = db.scalar(select(EcomOffer).where(EcomOffer.request_id == r.id, EcomOffer.traveler_id == user.id)
                     .order_by(EcomOffer.created_at.desc()))
    selected = bool(mine and mine.status == "accepted")
    p = _parcel(db, r) if selected else None
    contact = selected and p and p.status in ("accepted", "picked_up")
    out = {
        **_base_out(db, r), "role": "traveler", "selected": selected,
        "offersCount": db.scalar(select(func.count(EcomOffer.id)).where(
            EcomOffer.request_id == r.id, EcomOffer.status == "pending")) or 0,
        "myOffer": offer_out(db, mine) if mine else None,
        "net": mad(int(round(mine.price_cents * (1 - ecom_commission(r.market))))) if mine else None,
        "match": compat(db, r, user),
        "reported": bool(db.scalar(select(SupportTicket.id).where(
            SupportTicket.user_id == user.id, SupportTicket.topic == REPORT_TOPIC, SupportTicket.subject == _report_subject(r)))),
    }
    if selected and p:
        out.update({
            "pickupAddress": r.pickup_address, "dropoffAddress": r.dropoff_address, "accessNotes": r.access_notes,
            "recipient": r.recipient, "recipientPhone": r.recipient_phone if contact else "",
            "senderPhone": r.sender.phone if contact else "", "parcelId": p.id,
            "parcelStatus": p.status, "arrived": bool(r.arrived_at),
            "stage": stage_of(db, r, p), "timeline": _timeline(db, r, p),
            "proofPhotos": photos_of(db, r, ("pickup", "delivery", "signature")),
            "escrow": p.escrow, "rated": _rated(db, p, user.id), **_hold(p),
        })
    return out


def _report_subject(r: EcomRequest) -> str:
    return f"E-COM #{r.id}"


# ---------- Compatibility: which of the traveller's trips can carry the request ----------

def _in_window(r: EcomRequest, d: str) -> bool:
    return r.date <= d <= _last_day(r)


def has_room(db: Session, r: EcomRequest, t: Trip) -> bool:
    """The trip can still take this parcel: weight under the trip's limit per parcel, and a free parcel slot."""
    used, _ = trip_load(db, t)
    return r.weight_kg <= t.max_weight_kg and r.quantity <= t.seats - used


def trip_fits(r: EcomRequest, t: Trip) -> str | None:
    """'direct' / 'along' for a national request served by the trip, 'local' when the traveller is in the
    request's city that day (leaving from it or arriving in it). None when the trip does not fit."""
    if t.status != "upcoming" or not _in_window(r, t.date):
        return None
    if r.market == "national":
        return trip_serves(t.from_city, t.to_city, r.from_city, r.to_city)
    return "local" if r.from_city in (t.from_city, t.to_city) else None


def compat(db: Session, r: EcomRequest, user: User) -> dict | None:
    trips = db.scalars(select(Trip).where(Trip.traveler_id == user.id, Trip.status == "upcoming",
                                          Trip.date >= morocco_today())).all()
    for t in trips:
        kind = trip_fits(r, t)
        if kind and has_room(db, r, t):
            return {"tripId": t.id, "kind": kind, "date": t.date, "time": t.time, "from": t.from_city, "to": t.to_city}
    return None


# ---------- Client: publish, follow, choose ----------

class RequestIn(QuoteIn):
    pickupAddress: str = Field(min_length=4, max_length=200)
    dropoffAddress: str = Field(min_length=4, max_length=200)
    accessNotes: str = Field(default="", max_length=1000)
    content: str = Field(min_length=2, max_length=200)
    value: float = Field(default=0, ge=0, le=100000)
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    flexDays: int = Field(default=0, ge=0, le=3)
    slot: str = Field(default="any", pattern="^(any|morning|afternoon|evening)$")
    recipient: str = Field(min_length=2, max_length=80)
    recipientPhone: str = Field(min_length=8, max_length=30)
    acceptRules: bool = False


def _req(db: Session, rid: str) -> EcomRequest:
    r = db.get(EcomRequest, rid)
    if not r:
        raise HTTPException(404, "request_not_found")
    return r


@router.post("/ecom/requests")
def publish_request(data: RequestIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not data.acceptRules:
        raise HTTPException(422, "prohibited_items_not_confirmed")
    _check_market(data.market, data.from_, data.to)
    if data.date < morocco_today():
        raise HTTPException(422, "date_in_past")
    limiter.check("ecom-req:" + user.id, 30, 86400)
    if (db.scalar(select(func.count(EcomRequest.id)).where(
            EcomRequest.sender_id == user.id, EcomRequest.status == "open")) or 0) >= MAX_OPEN_REQUESTS:
        raise HTTPException(409, "too_many_open_requests")
    c = _cap_of(data)
    r = EcomRequest(
        sender_id=user.id, market=data.market, from_city=data.from_, to_city=data.to,
        pickup_area=data.pickupArea.strip(), pickup_address=data.pickupAddress.strip(),
        dropoff_area=data.dropoffArea.strip(), dropoff_address=data.dropoffAddress.strip(),
        access_notes=data.accessNotes.strip(), category=data.category, content=data.content.strip(),
        weight_kg=data.weight, length_cm=data.length or None, width_cm=data.width or None, height_cm=data.height or None,
        quantity=data.quantity, value_cents=cents(data.value), date=data.date, flex_days=data.flexDays, slot=data.slot,
        urgent=data.urgent, distance_km=c["km"], recipient=data.recipient.strip(),
        recipient_phone=normalize_phone(data.recipientPhone), cap_cents=c["cap"],
        pickup_code=f"{secrets.randbelow(9000) + 1000}",
    )
    db.add(r)
    db.flush()
    # Travellers whose upcoming trip fits are told right away.
    told = set()
    for t in db.scalars(select(Trip).where(Trip.status == "upcoming", Trip.date >= data.date,
                                           Trip.date <= _last_day(r), Trip.traveler_id != user.id).limit(300)):
        if t.traveler_id not in told and trip_fits(r, t) and has_room(db, r, t):
            told.add(t.traveler_id)
            notify(db, t.traveler, "ecomNewRequest", f"{r.from_city} → {r.to_city} · {mad(r.cap_cents):g} MAD max",
                   f"ecom-job/{r.id}")
    db.commit()
    return {"request": request_for_sender(db, r)}


@router.get("/me/ecom/requests")
def my_requests(user: User = Depends(current_user), db: Session = Depends(get_db)):
    expire_requests(db)
    settle_ecom_escrows(db)
    db.commit()
    rs = db.scalars(select(EcomRequest).where(EcomRequest.sender_id == user.id)
                    .order_by(EcomRequest.created_at.desc()).limit(200)).all()
    for r in rs:
        ensure_tracking(db, r)  # requests booked before the QR existed get one too
    db.commit()
    return {"requests": [request_for_sender(db, r) for r in rs]}


@router.get("/ecom/requests/{rid}")
def get_request(rid: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    settle_ecom_escrows(db)
    db.commit()
    r = _req(db, rid)
    if r.sender_id == user.id:
        if ensure_tracking(db, r):
            db.commit()
        return {"request": request_for_sender(db, r)}
    return {"request": request_for_traveler(db, r, user)}


@router.post("/ecom/requests/{rid}/cancel")
def cancel_request(rid: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Cancels a request nobody has been chosen for. After the choice, the parcel's own cancellation applies."""
    r = _req(db, rid)
    if r.sender_id != user.id:
        raise HTTPException(403, "not_your_request")
    if r.status != "open":
        raise HTTPException(409, "request_not_open")
    r.status = "cancelled"
    for o in db.scalars(select(EcomOffer).where(EcomOffer.request_id == r.id, EcomOffer.status == "pending")):
        o.status = "rejected"
        notify(db, o.traveler, "ecomRequestCancelled", f"{r.from_city} → {r.to_city} · #{r.id}", f"ecom-job/{r.id}")
    db.commit()
    return {"request": request_for_sender(db, r)}


class ChooseIn(BaseModel):
    payment: str = Field(default="wallet", pattern="^(wallet|card)$")


@router.post("/ecom/offers/{oid}/accept")
def choose_offer(oid: str, data: ChooseIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    o = db.get(EcomOffer, oid)
    if not o:
        raise HTTPException(404, "offer_not_found")
    r = _req(db, o.request_id)
    if r.sender_id != user.id:
        raise HTTPException(403, "not_your_request")
    expire_requests(db)
    if r.status != "open":
        raise HTTPException(409, "request_not_open")
    if o.status != "pending":
        raise HTTPException(409, "offer_not_pending")
    if o.price_cents > r.cap_cents:  # the cap is checked again, even though the offer was checked on creation
        raise HTTPException(409, "offer_above_cap")
    price = o.price_cents
    if data.payment == "card":
        if not settings.sandbox:
            raise HTTPException(501, "card_provider_not_configured")
        ledger(db, user.id, "topup", price, None, "Carte bancaire (sandbox)")
    elif balance_cents(db, user.id) < price:
        raise HTTPException(402, "insufficient_balance")
    # The parcel goes on the traveller's published trip when they offered one that still has room,
    # otherwise on a trip created for this delivery (full, so it never shows in the public search).
    trip = db.get(Trip, o.trip_id) if o.trip_id else None
    if trip:
        used, _ = trip_load(db, trip)
        if (trip.traveler_id != o.traveler_id or not trip_fits(r, trip) or r.quantity > trip.seats - used
                or r.weight_kg > trip.max_weight_kg):
            trip = None
    if not trip:
        trip = Trip(traveler_id=o.traveler_id, from_city=r.from_city, to_city=r.to_city,
                    date=max(r.date, morocco_today()), time=o.depart_time, price_cents=price, seats=r.quantity,
                    max_weight_kg=max(r.weight_kg, 0.1), vehicle=o.vehicle, pickup=r.pickup_area,
                    dropoff=r.dropoff_area, notes=f"E-COM #{r.id}")
        db.add(trip)
        db.flush()
    p = Parcel(
        trip_id=trip.id, sender_id=user.id, type={"fragile": "medium", "goods": "large", "pallet": "large"}.get(r.category, r.category),
        content=r.content, declared_value_cents=r.value_cents, weight_kg=r.weight_kg, length_cm=r.length_cm,
        width_cm=r.width_cm, height_cm=r.height_cm, quantity=r.quantity, recipient=r.recipient,
        recipient_phone=r.recipient_phone, pickup=f"{r.pickup_address}, {r.from_city}",
        dropoff=f"{r.dropoff_address}, {r.to_city}",
        notes=" · ".join(x for x in (f"E-COM #{r.id}", r.access_notes) if x),
        insurance=False, payment=data.payment, price_cents=price, handoff_code=f"{secrets.randbelow(9000) + 1000}",
        status="accepted", accepted_at=now(),
    )
    db.add(p)
    db.flush()
    ledger(db, user.id, "payment", -price, p.id, f"E-COM {r.from_city} → {r.to_city}")
    r.status, r.offer_id, r.parcel_id = "booked", o.id, p.id
    o.status = "accepted"
    ensure_tracking(db, r)  # the parcel is validated: its tracking QR is generated now
    notify(db, o.traveler, "ecomOfferAccepted", f"{user.name} · {r.from_city} → {r.to_city} · {mad(price):g} MAD",
           f"ecom-job/{r.id}", sms=True)
    db.flush()
    for other in db.scalars(select(EcomOffer).where(EcomOffer.request_id == r.id, EcomOffer.id != o.id,
                                                    EcomOffer.status == "pending")):
        other.status = "rejected"
        notify(db, other.traveler, "ecomOfferRejected", f"{r.from_city} → {r.to_city} · #{r.id}", f"ecom-job/{r.id}")
    notify(db, user, "ecomBooked", f"{o.traveler.name} · {r.from_city} → {r.to_city}", f"ecom-request/{r.id}")
    db.commit()
    return {"request": request_for_sender(db, r)}


# ---------- Traveller: compatible requests, offers, collection, arrival ----------

@router.get("/ecom/feed")
def feed(market: str | None = None, scope: str = "compatible", category: str | None = None,
         maxWeight: float | None = None, maxSide: float | None = None, day: str | None = None,
         user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Open requests a traveller can bid on. scope=compatible keeps those that fit one of their upcoming trips
    (route, date and room left). Filters (spec §6): category, maximum weight (kg), maximum longest side (cm) and
    a day the traveller is available (YYYY-MM-DD, inside the request's flexibility window)."""
    expire_requests(db)
    db.commit()
    q = select(EcomRequest).where(EcomRequest.status == "open", EcomRequest.sender_id != user.id)
    if market in MARKETS:
        q = q.where(EcomRequest.market == market)
    if category in CATEGORIES:
        q = q.where(EcomRequest.category == category)
    if maxWeight:
        q = q.where(EcomRequest.weight_kg <= maxWeight)
    if day:
        try:
            day = date.fromisoformat(day).isoformat()
        except ValueError:
            raise HTTPException(422, "invalid_date")
        q = q.where(EcomRequest.date <= day)
    rs = db.scalars(q.order_by(EcomRequest.date, EcomRequest.created_at.desc()).limit(300)).all()
    out = []
    for r in rs:
        if day and _last_day(r) < day:
            continue
        if maxSide and max(r.length_cm or 0, r.width_cm or 0, r.height_cm or 0) > maxSide:
            continue
        item = request_for_traveler(db, r, user)
        if scope == "compatible" and not item["match"]:
            continue
        out.append(item)
        if len(out) >= 100:
            break
    return {"requests": out}


@router.get("/ecom/carriers")
def carriers(from_: str = Query(alias="from"), to: str = "", days: int = Query(default=14, ge=1, le=30),
             user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Espace Commercial, "Transporteurs disponibles": verified travellers whose upcoming trip (next `days` days)
    serves the route. Two cities: the trip goes from → to, directly or along the way. One city (local): the trip
    leaves from it or arrives in it. One card per traveller, on their soonest fitting trip, with rating, deliveries,
    reliability, vehicle, departure, estimated arrival and their price per parcel ("à partir de"). The client then
    publishes a request: these travellers are told because their trip fits, and their offer stays under the cap."""
    to = to or from_
    if from_ not in CITIES or to not in CITIES:
        raise HTTPException(422, "invalid_cities")
    km = road_path(from_, to)[1] if from_ != to else 0
    if from_ != to and not km:
        raise HTTPException(422, "no_road")
    limiter.check("ecom-carriers:" + user.id, 120, 3600)
    start = morocco_today()
    end = (date.fromisoformat(start) + timedelta(days=days)).isoformat()
    trips = db.scalars(select(Trip).where(Trip.status == "upcoming", Trip.date >= start, Trip.date <= end,
                                          Trip.traveler_id != user.id, _own_trips())
                       .order_by(Trip.date, Trip.time).limit(500)).all()
    out, seen = [], set()
    for t in trips:
        if t.traveler_id in seen:
            continue
        kind = (trip_serves(t.from_city, t.to_city, from_, to) if from_ != to
                else "local" if from_ in (t.from_city, t.to_city) else None)
        if not kind or not is_verified_traveler(db, t.traveler):
            continue
        used, _ = trip_load(db, t)
        if t.seats - used <= 0:
            continue
        seen.add(t.traveler_id)
        minutes = max(30, round(km / 80 * 60 / 5) * 5) if km else 60
        out.append({**traveler_card(db, t.traveler), "tripId": t.id, "kind": kind, "from": t.from_city, "to": t.to_city,
                    "date": t.date, "time": t.time, "vehicle": t.vehicle, "vehicleModel": t.vehicle_model,
                    "maxWeight": t.max_weight_kg, "freeSlots": t.seats - used, "price": mad(t.price_cents),
                    "etaMinutes": minutes})
        if len(out) >= 50:
            break
    return {"carriers": out, "km": km}


@router.get("/me/ecom/offers")
def my_offers(user: User = Depends(current_user), db: Session = Depends(get_db)):
    expire_requests(db)
    settle_ecom_escrows(db)
    db.commit()
    rids = db.scalars(select(EcomOffer.request_id).where(EcomOffer.traveler_id == user.id)
                      .order_by(EcomOffer.created_at.desc()).limit(200)).all()
    seen, out = set(), []
    for rid in rids:
        if rid not in seen:
            seen.add(rid)
            out.append(request_for_traveler(db, _req(db, rid), user))
    return {"requests": out}


class OfferIn(BaseModel):
    price: float = Field(gt=0, le=10000)
    departTime: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    eta: str = Field(default="", pattern=r"^(([01]\d|2[0-3]):[0-5]\d)?$")
    vehicle: str = Field(default="car", pattern="^(car|moto|van|bus|train|bike)$")
    detourKm: float = Field(default=0, ge=0, le=500)
    tripId: str | None = Field(default=None, max_length=20)
    message: str = Field(default="", max_length=500)


@router.post("/ecom/requests/{rid}/offers")
def make_offer(rid: str, data: OfferIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    r = _req(db, rid)
    if r.sender_id == user.id:
        raise HTTPException(409, "own_request")
    expire_requests(db)
    if r.status != "open":
        raise HTTPException(409, "request_not_open")
    price = cents(data.price)
    if price > r.cap_cents:
        raise HTTPException(422, "offer_above_cap")
    if price < 500:
        raise HTTPException(422, "offer_too_low")
    if data.detourKm > settings.ecom_max_detour_km:
        raise HTTPException(422, "detour_too_long")
    if settings.require_verified_traveler and not is_verified_traveler(db, user):
        raise HTTPException(403, "traveler_not_verified")
    if data.tripId:
        t = db.get(Trip, data.tripId)
        if not t or t.traveler_id != user.id or not trip_fits(r, t) or not has_room(db, r, t):
            raise HTTPException(422, "trip_does_not_fit")
    limiter.check("ecom-offer:" + user.id, 60, 3600)
    ensure_subscription(db, user)  # same monthly traveller fee as publishing a trip
    o = db.scalar(select(EcomOffer).where(EcomOffer.request_id == r.id, EcomOffer.traveler_id == user.id,
                                          EcomOffer.status == "pending"))
    first = o is None
    if first:
        o = EcomOffer(request_id=r.id, traveler_id=user.id, price_cents=price, depart_time=data.departTime)
        db.add(o)
    o.price_cents, o.depart_time, o.eta, o.vehicle = price, data.departTime, data.eta, data.vehicle
    o.detour_km, o.trip_id, o.message = data.detourKm, data.tripId or None, data.message.strip()
    db.flush()
    notify(db, r.sender, "ecomNewOffer" if first else "ecomOfferUpdated",
           f"{user.name} · {mad(price):g} MAD · {r.from_city} → {r.to_city}", f"ecom-request/{r.id}", sms=first)
    db.commit()
    return {"request": request_for_traveler(db, r, user)}


@router.post("/ecom/offers/{oid}/withdraw")
def withdraw_offer(oid: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    o = db.get(EcomOffer, oid)
    if not o or o.traveler_id != user.id:
        raise HTTPException(404, "offer_not_found")
    if o.status != "pending":
        raise HTTPException(409, "offer_not_pending")
    o.status = "withdrawn"
    db.commit()
    return {"request": request_for_traveler(db, _req(db, o.request_id), user)}


class ReportIn(BaseModel):
    reason: str = Field(min_length=5, max_length=1000)


@router.post("/ecom/requests/{rid}/report")
def report_request(rid: str, data: ReportIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """A traveller reports a request (prohibited item, duplicate, suspicious…). The team sees it in the support
    tickets and next to the request in the E-COM tab, where it can withdraw the request (spec §14)."""
    r = _req(db, rid)
    if r.sender_id == user.id:
        raise HTTPException(409, "own_request")
    limiter.check("ecom-report:" + user.id, 10, 86400)
    subject = _report_subject(r)
    if not db.scalar(select(SupportTicket.id).where(SupportTicket.user_id == user.id,
                                                    SupportTicket.topic == REPORT_TOPIC, SupportTicket.subject == subject)):
        db.add(SupportTicket(user_id=user.id, topic=REPORT_TOPIC, subject=subject, message=data.reason.strip()))
        db.commit()
    return {"request": request_for_traveler(db, r, user)}


def _selected(db: Session, rid: str, user: User) -> tuple[EcomRequest, Parcel]:
    r = _req(db, rid)
    o = db.get(EcomOffer, r.offer_id) if r.offer_id else None
    if not o or o.traveler_id != user.id:
        raise HTTPException(403, "not_selected")
    p = _parcel(db, r)
    if not p:
        raise HTTPException(409, "request_not_booked")
    return r, p


class CodeIn(BaseModel):
    code: str = Field(pattern=r"^\d{4}$")


@router.post("/ecom/requests/{rid}/pickup")
def pickup(rid: str, data: CodeIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Collection: the traveller enters the code the sender shows them (proof of pickup)."""
    r, p = _selected(db, rid, user)
    if p.status != "accepted":
        raise HTTPException(409, "not_accepted")
    limiter.check("ecom-pickup:" + r.id, 5, 3600)
    if not secrets.compare_digest(data.code, r.pickup_code):
        raise HTTPException(400, "wrong_code")
    do_pickup(db, p, user)
    # The recipient also gets the tracking link: the page follows the parcel and shows the QR to present at the door.
    tr = ensure_tracking(db, r)
    from .. import messaging
    messaging.send_sms(
        r.recipient_phone,
        f"GOTRAJET : suivez votre colis et, à la livraison, montrez ce code QR au voyageur : {track_url(tr.token)}",
        "gotrajet_tracking", [track_url(tr.token)],
    )
    db.commit()
    return {"request": request_for_traveler(db, r, user)}


# ---------- Tracking QR: public follow-up page, and delivery confirmed by scanning it ----------

@router.get("/ecom/track/{token}")
def track(token: str, request: Request, db: Session = Depends(get_db)):
    """Public tracking page (no account: the recipient opens it from the SMS or by scanning the QR). Shows where
    the parcel is, never an address, a phone number or the contents."""
    limiter.check("track:" + client_ip(request), 300, 3600)
    tr = db.scalar(select(EcomTracking).where(EcomTracking.token == token)) if 10 <= len(token) <= 60 else None
    if not tr:
        raise HTTPException(404, "tracking_not_found")
    settle_ecom_escrows(db)
    db.commit()
    r = _req(db, tr.request_id)
    p = _parcel(db, r)
    o = db.get(EcomOffer, r.offer_id) if r.offer_id else None
    stage = stage_of(db, r, p)
    return {"tracking": {
        "id": r.id, "market": r.market, "from": r.from_city, "to": r.to_city, "date": r.date, "slot": r.slot,
        "stage": stage, "timeline": _timeline(db, r, p), "scannedAt": iso(tr.scanned_at),
        "traveler": {"name": o.traveler.name.split()[0], "departTime": o.depart_time, "eta": o.eta, "vehicle": o.vehicle} if o else None,
        # the QR is still needed at the door until the parcel is delivered
        "awaitingHandoff": bool(p and p.status in ("accepted", "picked_up")),
    }}


class QrIn(BaseModel):
    qr: str = Field(min_length=10, max_length=400)  # what the camera read: the tracking link (or just its token)


def qr_token(text: str) -> str:
    """The token inside a scanned tracking link (…/#track/<token>), or the text itself."""
    return text.strip().rsplit("track/", 1)[-1].split("?")[0].strip("/ ")


@router.post("/ecom/requests/{rid}/deliver-qr")
def deliver_by_qr(rid: str, data: QrIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """The chosen traveller scans the recipient's tracking QR at the door: that confirms the delivery, with the same
    rules as the 4-digit code (parcel collected, photo or signature when required, 5 wrong tries at most)."""
    r, p = _selected(db, rid, user)
    check_deliverable(db, p)
    tr = db.get(EcomTracking, r.id)
    if not tr or not secrets.compare_digest(qr_token(data.qr).encode(), tr.token.encode()):
        wrong_proof(db, p, "wrong_qr")
    tr.scanned_at = now()
    finish_delivery(db, p)
    db.commit()
    return {"request": request_for_traveler(db, r, user)}


@router.post("/ecom/requests/{rid}/arrived")
def arrived(rid: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """"Arrived / out for delivery": the sender and the recipient are told the handoff is coming."""
    r, p = _selected(db, rid, user)
    if p.status != "picked_up":
        raise HTTPException(409, "not_picked_up")
    if not r.arrived_at:
        r.arrived_at = now()
        notify(db, r.sender, "ecomArriving", f"{r.to_city} · #{r.id}", f"ecom-request/{r.id}", sms=True)
        from .. import messaging
        messaging.send_sms(
            r.recipient_phone,
            f"GOTRAJET : {user.name} arrive bientôt avec votre colis. Préparez le code reçu par SMS.",
            "gotrajet_arriving", [user.name],
        )
    db.commit()
    return {"request": request_for_traveler(db, r, user)}


# ---------- Photos: the parcel before offers, proof of pickup and delivery ----------

MAX_PHOTOS = 3


@router.post("/ecom/requests/{rid}/photos")
async def add_photo(rid: str, kind: str = Form(...), file: UploadFile = File(...),
                    user: User = Depends(current_user), db: Session = Depends(get_db)):
    r = _req(db, rid)
    if kind == "parcel":
        if r.sender_id != user.id:
            raise HTTPException(403, "not_your_request")
        if r.status != "open":
            raise HTTPException(409, "request_not_open")
    elif kind in ("pickup", "delivery", "signature"):
        _, p = _selected(db, rid, user)
        if p.status not in (("accepted", "picked_up") if kind == "pickup" else ("picked_up",) if kind == "signature" else ("picked_up", "delivered")):
            raise HTTPException(409, "wrong_step")
    else:
        raise HTTPException(422, "unknown_photo_kind")
    if (db.scalar(select(func.count(EcomPhoto.id)).where(EcomPhoto.request_id == r.id, EcomPhoto.kind == kind)) or 0) >= MAX_PHOTOS:
        raise HTTPException(409, "too_many_photos")
    limiter.check("ecom-photo:" + user.id, 40, 86400)
    data = await file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "file_too_large")
    info = next((v for k, v in MAGIC.items() if data.startswith(k)), None)
    if not info or info[0] == "application/pdf" or (info[0] == "image/webp" and data[8:12] != b"WEBP"):
        raise HTTPException(415, "unsupported_file")  # images only: JPEG, PNG, WebP
    stored = secrets.token_hex(16) + info[1]
    (settings.upload_dir / stored).write_bytes(data)
    db.add(EcomPhoto(request_id=r.id, kind=kind, stored_name=stored, content_type=info[0], uploaded_by=user.id))
    db.commit()
    return {"request": request_for_sender(db, r) if r.sender_id == user.id else request_for_traveler(db, r, user)}


@router.get("/ecom/photos/{pid}")
def get_photo(pid: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Parcel photos: anyone signed in while the request is open (travellers judge the parcel before offering),
    then only the people involved. Pickup and delivery proof: the sender, the chosen traveller and the team."""
    ph = db.get(EcomPhoto, pid)
    if not ph:
        raise HTTPException(404, "photo_not_found")
    r = _req(db, ph.request_id)
    chosen = db.get(EcomOffer, r.offer_id) if r.offer_id else None
    involved = user.is_admin or user.id == r.sender_id or bool(chosen and chosen.traveler_id == user.id)
    if not involved and not (ph.kind == "parcel" and r.status == "open"):
        raise HTTPException(403, "not_allowed")
    path = settings.upload_dir / ph.stored_name
    if not path.exists():
        raise HTTPException(404, "photo_not_found")
    return FileResponse(path, media_type=ph.content_type,
                        headers={"Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff"})


# ---------- Back office (spec §14 and §16) ----------

def _rate(part: int, whole: int) -> float:
    return round(part / whole, 3) if whole else 0


def _own_trips():
    """Trips travellers published themselves (not the ones created for a single E-COM delivery)."""
    return ~Trip.notes.like("E-COM #%")


@router.get("/admin/ecom")
def admin_ecom(admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    """Steering indicators (§16) per market, activity per city, travellers and trips, late deliveries, reported
    and duplicate requests, and the latest requests (§14)."""
    expire_requests(db)
    settle_ecom_escrows(db)
    db.commit()
    today = morocco_today()
    rs = db.scalars(select(EcomRequest).order_by(EcomRequest.created_at.desc()).limit(1000)).all()
    offers = db.scalars(select(EcomOffer)).all()
    by_req: dict[str, list[EcomOffer]] = {}
    for o in offers:
        by_req.setdefault(o.request_id, []).append(o)
    parcels = {p.id: p for p in db.scalars(select(Parcel).where(Parcel.id.in_([r.parcel_id for r in rs if r.parcel_id])))}
    # The client's rating of the traveller (satisfaction), one per delivered parcel.
    sender_rating = {rv.parcel_id: rv.rating for rv in db.scalars(select(Review).where(Review.parcel_id.in_(list(parcels))))
                     if rv.author_id == parcels[rv.parcel_id].sender_id} if parcels else {}
    reports = Counter(db.scalars(select(SupportTicket.subject).where(SupportTicket.topic == REPORT_TOPIC)))
    open_reports = Counter(db.scalars(select(SupportTicket.subject).where(
        SupportTicket.topic == REPORT_TOPIC, SupportTicket.status == "open")))

    def dup_key(r: EcomRequest) -> tuple:
        return r.sender_id, r.market, r.from_city, r.to_city, r.date, _fold(r.content)

    open_keys = Counter(dup_key(r) for r in rs if r.status == "open")

    def parcel(r: EcomRequest) -> Parcel | None:
        return parcels.get(r.parcel_id) if r.parcel_id else None

    def late(r: EcomRequest) -> bool:
        p = parcel(r)
        return bool(p and p.status in ("accepted", "picked_up") and _last_day(r) < today)

    def stats(market: str | None) -> dict:
        sel = [r for r in rs if market in (None, r.market)]
        with_offer = [r for r in sel if by_req.get(r.id)]
        booked = [r for r in sel if parcel(r)]
        delivered = [r for r in booked if parcel(r).status == "delivered"]
        closed = [r for r in delivered if parcel(r).escrow == "released"]
        held = [r for r in delivered if parcel(r).escrow in ("held", "frozen")]
        refunded = [r for r in booked if parcel(r).escrow == "refunded"]
        cancelled = [r for r in sel if r.status in ("cancelled", "expired", "removed")
                     or (parcel(r) and parcel(r).status in ("cancelled", "declined"))]
        delays = [(min(o.created_at for o in by_req[r.id]) - r.created_at).total_seconds() / 3600 for r in with_offer]
        ratings = [sender_rating[r.parcel_id] for r in delivered if r.parcel_id in sender_rating]
        senders = Counter(r.sender_id for r in sel)
        n = len(sel)
        return {
            "requests": n, "open": sum(1 for r in sel if r.status == "open"),
            "withOfferRate": _rate(len(with_offer), n),
            "conversionRate": _rate(len(booked), len(with_offer)),
            "avgHoursToFirstOffer": round(sum(delays) / len(delays), 1) if delays else None,
            "delivered": len(delivered), "deliveryRate": _rate(len(delivered), len(booked)),
            "late": sum(1 for r in booked if late(r)),
            "cancelRate": _rate(len(cancelled), n), "refundRate": _rate(len(refunded), len(booked)),
            "volume": mad(sum(parcel(r).price_cents for r in delivered)),
            "heldAfterDelivery": mad(sum(parcel(r).price_cents for r in held)),
            # recorded when the transaction closes (the traveller is paid)
            "commission": mad(sum(int(round(parcel(r).price_cents * ecom_commission(r.market))) for r in closed)),
            "avgOffersPerRequest": round(sum(len(by_req.get(r.id, [])) for r in sel) / n, 1) if n else 0,
            "avgRating": round(sum(ratings) / len(ratings), 2) if ratings else None, "ratings": len(ratings),
            "reuseRate": _rate(sum(1 for k in senders.values() if k >= 2), len(senders)),
        }

    def trips_count(local: bool, active: bool) -> int:
        same = Trip.from_city == Trip.to_city
        q = select(func.count(Trip.id)).where(_own_trips(), same if local else ~same)
        if active:
            q = q.where(Trip.status.in_(("upcoming", "in_progress")))
        return db.scalar(q) or 0

    traveler_ids = set(db.scalars(select(Trip.traveler_id).where(_own_trips()))) | {o.traveler_id for o in offers}
    travelers = db.scalars(select(User).where(User.id.in_(traveler_ids))).all() if traveler_ids else []
    cities = []
    for c in CITIES:
        sel = [r for r in rs if r.from_city == c]
        if sel:
            dl = [r for r in sel if parcel(r) and parcel(r).status == "delivered"]
            cities.append({"city": c, "requests": len(sel), "local": sum(1 for r in sel if r.market == "local"),
                           "national": sum(1 for r in sel if r.market == "national"), "delivered": len(dl),
                           "volume": mad(sum(parcel(r).price_cents for r in dl))})
    active = {"local": trips_count(True, True), "national": trips_count(False, True)}
    return {
        "kpis": {"all": stats(None), "local": stats("local"), "national": stats("national")},
        "trips": {"published": {"local": trips_count(True, False), "national": trips_count(False, False)}, "active": active},
        "activeTrips": active,
        "travelers": {"registered": len(travelers), "verified": sum(1 for u in travelers if is_verified_traveler(db, u))},
        "cities": cities,
        "scale": scale_out(),
        "requests": [{
            **_base_out(db, r), "offers": len(by_req.get(r.id, [])),
            "stage": stage_of(db, r, parcel(r), sum(1 for o in by_req.get(r.id, []) if o.status == "pending")),
            "parcelId": r.parcel_id, "late": late(r),
            "reports": reports[_report_subject(r)], "openReports": open_reports[_report_subject(r)],
            "duplicate": r.status == "open" and open_keys[dup_key(r)] > 1,
        } for r in rs[:100]],
    }


class RemoveIn(BaseModel):
    note: str = Field(min_length=3, max_length=500)


@router.post("/admin/ecom/requests/{rid}/remove")
def admin_remove_request(rid: str, data: RemoveIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    """Moderation (§14): withdraws an open request (prohibited content, duplicate, report). Nothing has been paid;
    the client and the travellers who offered are told, and the reports about it are closed. A booked request
    goes through the dispute process instead."""
    r = _req(db, rid)
    if r.status != "open":
        raise HTTPException(409, "request_not_open")
    r.status = "removed"
    for o in db.scalars(select(EcomOffer).where(EcomOffer.request_id == r.id, EcomOffer.status == "pending")):
        o.status = "rejected"
        notify(db, o.traveler, "ecomRequestCancelled", f"{r.from_city} → {r.to_city} · #{r.id}", f"ecom-job/{r.id}")
    notify(db, r.sender, "ecomRemoved", f"#{r.id} · {data.note.strip()}", f"ecom-request/{r.id}")
    for t in db.scalars(select(SupportTicket).where(SupportTicket.topic == REPORT_TOPIC,
                                                    SupportTicket.subject == _report_subject(r), SupportTicket.status == "open")):
        t.status = "closed"
    audit(db, admin, "ecom_remove", r.id, data.note.strip())
    db.commit()
    return {"ok": True}


@router.get("/admin/ecom/settings")
def admin_settings(admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    """§14 Paramétrage: the E-COM values in effect, their environment default, and whether the team changed them."""
    return {"settings": overrides.listing(db)}


class SettingsIn(BaseModel):
    values: dict[str, float | None]  # None puts the environment value back


@router.post("/admin/ecom/settings")
def admin_save_settings(data: SettingsIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    try:
        changed = overrides.save(db, data.values, admin.id)
    except ValueError as e:
        raise HTTPException(422, str(e))
    for key in changed:
        v = data.values[key]
        audit(db, admin, "setting_reset" if v is None else "setting_set", key, "" if v is None else f"{v:g}")
    db.commit()
    return {"settings": overrides.listing(db), "changed": changed}
