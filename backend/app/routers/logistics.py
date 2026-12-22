"""Moving & logistics.

1. Freight trips ("retours à vide"): a carrier declares a trip they make anyway, an empty return or a vehicle
   with space left. Anyone can ask to load goods on it and pays less than hiring a vehicle for the job,
   because the carrier's trip is already paid for: whatever they earn on it is extra profit.
   Phone numbers are exchanged once the carrier accepts; payment is agreed between them.
2. Directory: trucks, "Honda" small trucks and vans with their carriers' contacts. Browsing is free; the
   contacts are paid for (monthly Pro pass for companies and merchants, or one contact at a time), and
   Pro members get the carrier's Pro rate, lower than calling the carrier directly.
"""
from datetime import date as Date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import FreightRequest, FreightTrip, LogisticsPass, User, Vehicle, now
from ..security import current_user, limiter, optional_user
from ..services import (
    CITIES, balance_cents, cents, iso, is_verified_traveler, ledger, mad, normalize_phone, notify, rating_of, trip_serves,
)
from .market import morocco_today

router = APIRouter(prefix="/api", tags=["logistics"])

VEHICLE_TYPES = ("truck", "honda", "van")
LISTED = ("active", "paused")  # a carrier's own vehicles that still exist


# ---------- Pass (Pro) and contact access ----------

def pro_pass(db: Session, user: User | None) -> LogisticsPass | None:
    """The user's Pro pass that ends last, if it is still running."""
    if not user:
        return None
    p = db.scalar(select(LogisticsPass).where(LogisticsPass.user_id == user.id, LogisticsPass.kind == "pro")
                  .order_by(LogisticsPass.ends_at.desc()))
    return p if p and p.ends_at and p.ends_at > now() else None


def unlocked_ids(db: Session, user: User | None) -> set[str]:
    if not user:
        return set()
    return set(db.scalars(select(LogisticsPass.vehicle_id).where(
        LogisticsPass.user_id == user.id, LogisticsPass.kind.in_(("contact", "view")),
        LogisticsPass.vehicle_id.is_not(None))).all())


def pro_rate(c: int) -> int:
    return int(round(c * (1 - settings.logistics_pro_discount)))


def pass_out(db: Session, user: User | None) -> dict:
    p = pro_pass(db, user)
    return {
        "proActive": bool(p), "proUntil": iso(p.ends_at) if p else None,
        "company": p.company if p else "", "activity": p.activity if p else "",
        "proFee": mad(settings.logistics_pro_monthly_cents), "contactFee": mad(settings.logistics_contact_fee_cents),
        "discount": settings.logistics_pro_discount, "proDays": settings.logistics_pro_days,
    }


def contact_views(db: Session, vehicle_id: str) -> int:
    return int(db.scalar(select(func.count(LogisticsPass.id)).where(
        LogisticsPass.vehicle_id == vehicle_id, LogisticsPass.kind.in_(("contact", "view")))) or 0)


# ---------- Output formats ----------

def vehicle_out(db: Session, v: Vehicle, viewer: User | None = None, unlocked: set[str] | None = None,
                pro: bool = False) -> dict:
    mine = bool(viewer and viewer.id == v.owner_id)
    is_unlocked = mine or (v.id in (unlocked or set()))
    rating, reviews = rating_of(db, v.owner_id)
    out = {
        "id": v.id, "ownerId": v.owner_id, "owner": v.owner.name, "verified": is_verified_traveler(db, v.owner),
        "rating": rating, "reviews": reviews, "memberSince": iso(v.owner.created_at),
        "type": v.type, "model": v.model, "capacityKg": v.capacity_kg, "volumeM3": v.volume_m3,
        "baseCity": v.base_city, "zones": [z for z in v.zones.split(",") if z], "helpers": v.helpers,
        "rates": {"day": mad(v.day_rate_cents), "km": mad(v.km_rate_cents)},
        "proRates": {"day": mad(pro_rate(v.day_rate_cents)), "km": mad(pro_rate(v.km_rate_cents))},
        "description": v.description, "status": v.status, "mine": mine,
        "unlocked": is_unlocked, "proViewer": pro,
        # The carrier's contact: only for the owner, or a viewer who paid for it
        "contactName": v.contact_name if is_unlocked else "",
        "phone": v.contact_phone if is_unlocked else "",
        "createdAt": iso(v.created_at),
    }
    if mine:
        out["views"] = contact_views(db, v.id)
    return out


def freight_out(db: Session, f: FreightTrip, viewer: User | None = None, match: str = "direct") -> dict:
    mine = bool(viewer and viewer.id == f.carrier_id)
    booked_kg = db.scalar(select(func.coalesce(func.sum(FreightRequest.weight_kg), 0.0)).where(
        FreightRequest.freight_id == f.id, FreightRequest.status == "accepted")) or 0.0
    rating, reviews = rating_of(db, f.carrier_id)
    out = {
        "id": f.id, "carrierId": f.carrier_id, "name": f.carrier.name, "verified": is_verified_traveler(db, f.carrier),
        "rating": rating, "reviews": reviews,
        "vehicleId": f.vehicle_id, "vehicleType": f.vehicle.type, "vehicleModel": f.vehicle.model,
        "capacityKg": f.vehicle.capacity_kg, "helpers": f.vehicle.helpers,
        "kind": f.kind, "from": f.from_city, "to": f.to_city, "date": f.date, "time": f.time, "flexDays": f.flex_days,
        "freeKg": f.free_kg, "freeM3": f.free_m3, "leftKg": max(0.0, round(f.free_kg - float(booked_kg), 1)),
        "price": mad(f.price_cents), "notes": f.notes, "status": f.status, "match": match, "mine": mine,
        "createdAt": iso(f.created_at),
    }
    if mine:
        out["pending"] = int(db.scalar(select(func.count(FreightRequest.id)).where(
            FreightRequest.freight_id == f.id, FreightRequest.status == "pending")) or 0)
    return out


def request_out(r: FreightRequest, viewer: User) -> dict:
    f = r.freight
    accepted = r.status == "accepted"
    as_carrier = viewer.id == f.carrier_id
    return {
        "id": r.id, "freightId": f.id, "from": f.from_city, "to": f.to_city, "date": f.date, "time": f.time,
        "vehicleType": f.vehicle.type, "vehicleModel": f.vehicle.model,
        "goods": r.goods, "weight": r.weight_kg, "volume": r.volume_m3, "pickup": r.pickup, "dropoff": r.dropoff,
        "offer": mad(r.offer_cents), "price": mad(f.price_cents), "message": r.message, "status": r.status,
        "clientName": r.client.name, "carrierName": f.carrier.name,
        # Phones are exchanged only once the carrier has accepted
        "clientPhone": r.client.phone if accepted and as_carrier else "",
        "carrierPhone": f.vehicle.contact_phone if accepted and not as_carrier else "",
        "role": "carrier" if as_carrier else "client",
        "createdAt": iso(r.created_at), "answeredAt": iso(r.answered_at),
    }


# ---------- Public: settings, freight trips, directory ----------

@router.get("/logistics/config")
def logistics_config(user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    return {"pass": pass_out(db, user), "vehicleTypes": list(VEHICLE_TYPES), "cities": CITIES}


@router.get("/logistics/freight")
def search_freight(
    from_: str | None = Query(default=None, alias="from"), to: str | None = None, date: str | None = None,
    type: str | None = None, user: User | None = Depends(optional_user), db: Session = Depends(get_db),
):
    q = select(FreightTrip).join(Vehicle).where(FreightTrip.status == "open", FreightTrip.date >= morocco_today(),
                                                Vehicle.status.not_in(("blocked", "deleted")))
    both = bool(from_ and to)
    if from_ and not both:
        q = q.where(FreightTrip.from_city == from_)
    if to and not both:
        q = q.where(FreightTrip.to_city == to)
    if date:  # trips leaving that day, or earlier but flexible up to that day, are shown
        q = q.where(FreightTrip.date <= date)
    if type in VEHICLE_TYPES:
        q = q.where(Vehicle.type == type)
    out = []
    for f in db.scalars(q.order_by(FreightTrip.date, FreightTrip.time).limit(500)):
        if date and (Date.fromisoformat(date) - Date.fromisoformat(f.date)).days > f.flex_days:
            continue
        match = trip_serves(f.from_city, f.to_city, from_, to) if both else "direct"
        if not match:
            continue
        o = freight_out(db, f, user, match)
        if o["leftKg"] > 0:
            out.append(o)
        if len(out) >= 200:
            break
    return {"freight": out}


@router.get("/logistics/freight/{freight_id}")
def get_freight(freight_id: str, user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    return {"freight": freight_out(db, _freight(db, freight_id), user)}


@router.get("/logistics/vehicles")
def directory(
    type: str | None = None, city: str | None = None, user: User | None = Depends(optional_user),
    db: Session = Depends(get_db),
):
    q = select(Vehicle).where(Vehicle.status == "active")
    if type in VEHICLE_TYPES:
        q = q.where(Vehicle.type == type)
    vehicles = db.scalars(q.order_by(Vehicle.created_at.desc()).limit(500)).all()
    if city:  # based in the city, or serving it (no zones = all of Morocco)
        vehicles = [v for v in vehicles if v.base_city == city or not v.zones or city in v.zones.split(",")]
    unlocked, pro = unlocked_ids(db, user), bool(pro_pass(db, user))
    return {"vehicles": [vehicle_out(db, v, user, unlocked, pro) for v in vehicles[:200]], "pass": pass_out(db, user)}


@router.get("/logistics/vehicles/{vehicle_id}")
def get_vehicle(vehicle_id: str, user: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    v = db.get(Vehicle, vehicle_id)
    if not v or (v.status not in ("active",) and not (user and user.id == v.owner_id)):
        raise HTTPException(404, "vehicle_not_found")
    return {"vehicle": vehicle_out(db, v, user, unlocked_ids(db, user), bool(pro_pass(db, user)))}


# ---------- My logistics (one call for the website) ----------

@router.get("/me/logistics")
def my_logistics(user: User = Depends(current_user), db: Session = Depends(get_db)):
    vehicles = db.scalars(select(Vehicle).where(Vehicle.owner_id == user.id, Vehicle.status.in_(LISTED + ("blocked",)))
                          .order_by(Vehicle.created_at.desc())).all()
    freight = db.scalars(select(FreightTrip).where(FreightTrip.carrier_id == user.id)
                         .order_by(FreightTrip.date.desc())).all()
    incoming = db.scalars(select(FreightRequest).join(FreightTrip).where(FreightTrip.carrier_id == user.id)
                          .order_by(FreightRequest.created_at.desc()).limit(200)).all()
    sent = db.scalars(select(FreightRequest).where(FreightRequest.client_id == user.id)
                      .order_by(FreightRequest.created_at.desc()).limit(200)).all()
    unlocked = unlocked_ids(db, user)
    return {
        "vehicles": [vehicle_out(db, v, user) for v in vehicles],
        "freight": [freight_out(db, f, user) for f in freight],
        "incoming": [request_out(r, user) for r in incoming],
        "sent": [request_out(r, user) for r in sent],
        "unlocked": sorted(unlocked),
        "pass": pass_out(db, user),
    }


# ---------- Vehicles (carriers) ----------

class VehicleIn(BaseModel):
    type: str = Field(pattern="^(truck|honda|van)$")
    model: str = Field(default="", max_length=80)
    capacityKg: float = Field(gt=0, le=40000)
    volumeM3: float | None = Field(default=None, ge=0, le=120)
    baseCity: str
    zones: list[str] = Field(default_factory=list, max_length=20)
    helpers: bool = False
    contactName: str = Field(default="", max_length=80)
    phone: str = Field(min_length=8, max_length=30)
    dayRate: float = Field(ge=0, le=50000)
    kmRate: float = Field(ge=0, le=200)
    description: str = Field(default="", max_length=1000)
    acceptProRate: bool = False  # the carrier agrees to the Pro discount for GOTRAJET members


def _check_carrier(db: Session, user: User) -> None:
    if settings.require_verified_traveler and not is_verified_traveler(db, user):
        raise HTTPException(403, "traveler_not_verified")


def _apply_vehicle(v: Vehicle, d: VehicleIn) -> None:
    if d.baseCity not in CITIES or any(z not in CITIES for z in d.zones):
        raise HTTPException(422, "invalid_cities")
    if not d.acceptProRate:
        raise HTTPException(422, "pro_rate_not_accepted")
    if d.dayRate <= 0 and d.kmRate <= 0:
        raise HTTPException(422, "rate_required")
    v.type, v.model, v.capacity_kg, v.volume_m3 = d.type, d.model.strip(), d.capacityKg, d.volumeM3
    v.base_city, v.zones, v.helpers = d.baseCity, ",".join(dict.fromkeys(d.zones)), d.helpers
    v.contact_name, v.contact_phone = d.contactName.strip(), normalize_phone(d.phone)
    v.day_rate_cents, v.km_rate_cents, v.description = cents(d.dayRate), cents(d.kmRate), d.description.strip()


@router.post("/logistics/vehicles")
def add_vehicle(data: VehicleIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    _check_carrier(db, user)
    limiter.check("vehicle:" + user.id, 10, 86400)
    if db.scalar(select(func.count(Vehicle.id)).where(Vehicle.owner_id == user.id, Vehicle.status.in_(LISTED))) >= 20:
        raise HTTPException(409, "too_many_vehicles")
    v = Vehicle(owner_id=user.id, contact_phone="")
    _apply_vehicle(v, data)
    if not v.contact_name:
        v.contact_name = user.name
    db.add(v)
    db.commit()
    return {"vehicle": vehicle_out(db, v, user)}


def _own_vehicle(db: Session, vehicle_id: str, user: User) -> Vehicle:
    v = db.get(Vehicle, vehicle_id)
    if not v or v.owner_id != user.id or v.status == "deleted":
        raise HTTPException(404, "vehicle_not_found")
    return v


@router.put("/logistics/vehicles/{vehicle_id}")
def edit_vehicle(vehicle_id: str, data: VehicleIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    v = _own_vehicle(db, vehicle_id, user)
    _apply_vehicle(v, data)
    db.commit()
    return {"vehicle": vehicle_out(db, v, user)}


@router.post("/logistics/vehicles/{vehicle_id}/{action}")
def vehicle_action(vehicle_id: str, action: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """pause / activate (shown in the directory or not), delete, unlock (see the contact: Pro pass or fee)."""
    if action == "unlock":
        return unlock_contact(vehicle_id, user, db)
    v = _own_vehicle(db, vehicle_id, user)
    if v.status == "blocked":
        raise HTTPException(409, "vehicle_blocked")
    if action == "pause":
        v.status = "paused"
    elif action == "activate":
        v.status = "active"
    elif action == "delete":
        open_trips = db.scalars(select(FreightTrip).where(FreightTrip.vehicle_id == v.id, FreightTrip.status.in_(("open", "full"))))
        for f in open_trips:
            _cancel_freight(db, f)
        v.status = "deleted"
    else:
        raise HTTPException(404, "unknown_action")
    db.commit()
    return {"ok": True, "status": v.status}


def unlock_contact(vehicle_id: str, user: User, db: Session) -> dict:
    v = db.get(Vehicle, vehicle_id)
    if not v or v.status != "active":
        raise HTTPException(404, "vehicle_not_found")
    if v.owner_id == user.id or v.id in unlocked_ids(db, user):
        return {"vehicle": vehicle_out(db, v, user, {v.id}, bool(pro_pass(db, user))), "charged": 0}
    p = pro_pass(db, user)
    fee = 0 if p else settings.logistics_contact_fee_cents
    if fee:
        if balance_cents(db, user.id) < fee:
            raise HTTPException(402, "insufficient_balance")
        ledger(db, user.id, "logistics_contact", -fee, None, f"Contact {v.id} · {v.base_city}")
        ledger(db, None, "commission", fee, None, f"Contact logistique {v.id} · {user.id}")
    db.add(LogisticsPass(user_id=user.id, kind="view" if p else "contact", vehicle_id=v.id, amount_cents=fee,
                         company=p.company if p else ""))
    notify(db, v.owner, "contactViewed", f"{(p.company if p and p.company else user.name)} · {v.model or v.type}", "logistics-mine")
    db.commit()
    return {"vehicle": vehicle_out(db, v, user, {v.id}, bool(p)), "charged": mad(fee)}


# ---------- Pro pass (companies and merchants) ----------

class ProIn(BaseModel):
    company: str = Field(min_length=2, max_length=120)
    activity: str = Field(default="company", pattern="^(company|merchant)$")
    ice: str = Field(default="", pattern=r"^(\d{15})?$")


@router.post("/logistics/pro")
def buy_pro(data: ProIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    fee = settings.logistics_pro_monthly_cents
    if balance_cents(db, user.id) < fee:
        raise HTTPException(402, "insufficient_balance")
    limiter.check("pro:" + user.id, 10, 86400)
    current = pro_pass(db, user)
    start = current.ends_at if current else now()  # renewing early adds the days to the running pass
    p = LogisticsPass(user_id=user.id, kind="pro", company=data.company.strip(), activity=data.activity,
                      ice=data.ice, amount_cents=fee, starts_at=start,
                      ends_at=start + timedelta(days=settings.logistics_pro_days))
    db.add(p)
    if fee:
        ledger(db, user.id, "logistics_pro", -fee, None, f"GOTRAJET Pro · {p.company}")
        ledger(db, None, "commission", fee, None, f"GOTRAJET Pro · {user.id}")
    notify(db, user, "logisticsProActive", f"{p.company} · {p.ends_at.date().isoformat()}", "fleet")
    db.commit()
    return {"pass": pass_out(db, user)}


# ---------- Freight trips (carriers) ----------

class FreightIn(BaseModel):
    vehicleId: str
    kind: str = Field(default="empty", pattern="^(empty|partial)$")
    from_: str = Field(alias="from")
    to: str
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str = Field(default="08:00", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    flexDays: int = Field(default=0, ge=0, le=7)
    freeKg: float = Field(gt=0, le=40000)
    freeM3: float | None = Field(default=None, ge=0, le=120)
    price: float = Field(gt=0, le=100000)
    notes: str = Field(default="", max_length=1000)


def _freight(db: Session, freight_id: str) -> FreightTrip:
    f = db.get(FreightTrip, freight_id)
    if not f:
        raise HTTPException(404, "freight_not_found")
    return f


@router.post("/logistics/freight")
def publish_freight(data: FreightIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    _check_carrier(db, user)
    if data.from_ not in CITIES or data.to not in CITIES or data.from_ == data.to:
        raise HTTPException(422, "invalid_cities")
    if data.date < morocco_today():
        raise HTTPException(422, "date_in_past")
    v = _own_vehicle(db, data.vehicleId, user)
    if v.status == "blocked":
        raise HTTPException(409, "vehicle_blocked")
    if data.freeKg > v.capacity_kg:
        raise HTTPException(422, "over_capacity")
    limiter.check("freight:" + user.id, 20, 86400)
    f = FreightTrip(carrier_id=user.id, vehicle_id=v.id, kind=data.kind, from_city=data.from_, to_city=data.to,
                    date=data.date, time=data.time, flex_days=data.flexDays, free_kg=data.freeKg,
                    free_m3=data.freeM3, price_cents=cents(data.price), notes=data.notes.strip())
    db.add(f)
    db.commit()
    return {"freight": freight_out(db, f, user)}


def _route(f: FreightTrip) -> str:
    return f"{f.from_city} → {f.to_city}"


def _cancel_freight(db: Session, f: FreightTrip) -> None:
    for r in db.scalars(select(FreightRequest).where(FreightRequest.freight_id == f.id,
                                                    FreightRequest.status.in_(("pending", "accepted")))):
        r.status, r.answered_at = "declined", now()
        notify(db, r.client, "freightDeclined", f"{_route(f)} · {f.date}", "logistics-mine", sms=True)
    f.status = "cancelled"


# ---------- Requests to load goods on a freight trip ----------

class FreightRequestIn(BaseModel):
    goods: str = Field(min_length=2, max_length=200)
    weight: float = Field(gt=0, le=40000)
    volume: float | None = Field(default=None, ge=0, le=120)
    pickup: str = Field(default="", max_length=200)
    dropoff: str = Field(default="", max_length=200)
    offer: float | None = Field(default=None, gt=0, le=100000)
    message: str = Field(default="", max_length=1000)


@router.post("/logistics/freight/{freight_id}/requests")
def request_freight(freight_id: str, data: FreightRequestIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    f = _freight(db, freight_id)
    if f.status != "open" or f.date < morocco_today() or f.vehicle.status == "blocked":
        raise HTTPException(409, "freight_not_open")
    if f.carrier_id == user.id:
        raise HTTPException(409, "own_trip")
    if not user.phone:
        raise HTTPException(422, "phone_required")
    if db.scalar(select(FreightRequest.id).where(FreightRequest.freight_id == f.id, FreightRequest.client_id == user.id,
                                                 FreightRequest.status.in_(("pending", "accepted")))):
        raise HTTPException(409, "already_requested")
    left = freight_out(db, f)["leftKg"]
    if data.weight > left:
        raise HTTPException(409, "not_enough_capacity")
    limiter.check("freightreq:" + user.id, 30, 3600)
    r = FreightRequest(freight_id=f.id, client_id=user.id, goods=data.goods.strip(), weight_kg=data.weight,
                       volume_m3=data.volume, pickup=data.pickup.strip(), dropoff=data.dropoff.strip(),
                       offer_cents=cents(data.offer) if data.offer else f.price_cents, message=data.message.strip())
    db.add(r)
    db.flush()
    notify(db, f.carrier, "freightRequest", f"{user.name} · {_route(f)} · {data.weight:g} kg", "logistics-mine", sms=True)
    db.commit()
    return {"request": request_out(r, user)}


# Declared after .../requests so that path is not taken for an action.
@router.post("/logistics/freight/{freight_id}/{action}")
def freight_action(freight_id: str, action: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """full (no more requests) / reopen / complete / cancel."""
    f = _freight(db, freight_id)
    if f.carrier_id != user.id:
        raise HTTPException(403, "not_your_trip")
    if f.status in ("completed", "cancelled"):
        raise HTTPException(409, "freight_closed")
    if action == "full":
        f.status = "full"
    elif action == "reopen":
        f.status = "open"
    elif action == "complete":
        f.status = "completed"
        for r in db.scalars(select(FreightRequest).where(FreightRequest.freight_id == f.id, FreightRequest.status == "pending")):
            r.status, r.answered_at = "declined", now()
    elif action == "cancel":
        _cancel_freight(db, f)
    else:
        raise HTTPException(404, "unknown_action")
    db.commit()
    return {"freight": freight_out(db, f, user)}


def _request(db: Session, request_id: str) -> FreightRequest:
    r = db.get(FreightRequest, request_id)
    if not r:
        raise HTTPException(404, "request_not_found")
    return r


@router.post("/logistics/requests/{request_id}/{action}")
def answer_request(request_id: str, action: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Carrier: accept / decline. Customer: cancel."""
    r = _request(db, request_id)
    f = r.freight
    if action in ("accept", "decline"):
        if f.carrier_id != user.id:
            raise HTTPException(403, "not_your_trip")
        if r.status != "pending":
            raise HTTPException(409, "not_pending")
        if action == "accept":
            if f.status not in ("open", "full"):
                raise HTTPException(409, "freight_not_open")
            if r.weight_kg > freight_out(db, f)["leftKg"]:
                raise HTTPException(409, "not_enough_capacity")
            r.status = "accepted"
            notify(db, r.client, "freightAccepted", f"{_route(f)} · {f.date} · {f.vehicle.contact_phone}", "logistics-mine", sms=True)
        else:
            r.status = "declined"
            notify(db, r.client, "freightDeclined", f"{_route(f)} · {f.date}", "logistics-mine", sms=True)
    elif action == "cancel":
        if r.client_id != user.id:
            raise HTTPException(403, "not_your_request")
        if r.status not in ("pending", "accepted"):
            raise HTTPException(409, "cannot_cancel")
        r.status = "cancelled"
        notify(db, f.carrier, "freightCancelled", f"{user.name} · {_route(f)}", "logistics-mine")
    else:
        raise HTTPException(404, "unknown_action")
    r.answered_at = now()
    db.commit()
    return {"request": request_out(r, user)}
