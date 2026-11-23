"""Local e-commerce delivery: merchants send goods to their clients with nearby drivers.

- A merchant opens a shop, creates an order and picks a driver from the list of drivers ranked by distance
  (with travel time and availability: a busy driver says when they will be free again).
- Every driver is verified (phone, ID, selfie) and locks a guarantee from their balance: they can only carry
  parcels whose value (or cash to collect) that guarantee still covers.
- Modes: instant (pickup at the shop), warehouse (pickup at the GOTRAJET warehouse of the city), relay (another
  city: shop → city exit → destination city entrance → client, one driver per leg, each handoff confirmed by code).
- Money: the merchant pays the delivery fee when ordering (refunded if cancelled before the first pickup); each
  driver earns their leg's fee minus the GOTRAJET commission when their leg is done; cash collected from the client
  is paid to the merchant SHOP_PAYOUT_HOURS (24 h) after delivery.
Keep CITY_POINTS, the speeds and the fee formula in sync with dist/js/shop.js.
"""
import math
import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import messaging
from ..config import settings
from ..db import get_db
from ..models import Courier, ShopLeg, ShopOrder, Shop, User, now
from ..security import client_ip, current_user, limiter
from ..services import (
    CITIES, balance_cents, cents, iso, is_verified_traveler, ledger, mad, normalize_phone, notify,
    rating_of, road_path,
)

router = APIRouter(prefix="/api", tags=["shop"])

# City centre, relay point (motorway exit / entrance, where drivers hand over intercity parcels) and the
# GOTRAJET warehouse of each served city. Approximate coordinates (WGS84).
CITY_POINTS = {
    "Casablanca": {"center": (33.5731, -7.5898), "relay": ("Péage de Bouskoura · autoroute A7", 33.4489, -7.6486),
                   "warehouse": ("Entrepôt GOTRAJET · Aïn Sebaâ", 33.6061, -7.5317)},
    "Rabat": {"center": (34.0209, -6.8416), "relay": ("Péage de Rabat-Sud · autoroute A1", 33.9561, -6.8770),
              "warehouse": ("Entrepôt GOTRAJET · Technopolis", 34.0347, -6.7536)},
    "Marrakech": {"center": (31.6295, -7.9811), "relay": ("Entrée nord · péage autoroute A7", 31.7017, -7.9858),
                  "warehouse": ("Entrepôt GOTRAJET · Sidi Ghanem", 31.6635, -8.0333)},
    "Agadir": {"center": (30.4278, -9.5981), "relay": ("Péage d'Agadir · autoroute A7", 30.4049, -9.4950),
               "warehouse": ("Entrepôt GOTRAJET · Tassila", 30.3967, -9.5303)},
    "Fès": {"center": (34.0181, -5.0078), "relay": ("Entrée ouest · péage de Fès, autoroute A2", 34.0236, -5.0756),
            "warehouse": ("Entrepôt GOTRAJET · Sidi Brahim", 34.0480, -4.9822)},
    "Tanger": {"center": (35.7595, -5.8340), "relay": ("Péage de Tanger · autoroute A1", 35.7226, -5.8601),
               "warehouse": ("Entrepôt GOTRAJET · Gzenaya", 35.7208, -5.9005)},
    "Oujda": {"center": (34.6814, -1.9086), "relay": ("Entrée ouest · autoroute A2", 34.6646, -1.9707),
              "warehouse": ("Entrepôt GOTRAJET · zone industrielle", 34.7013, -1.9311)},
    "Meknès": {"center": (33.8935, -5.5473), "relay": ("Péage de Meknès-Ouest · autoroute A2", 33.9093, -5.6050),
               "warehouse": ("Entrepôt GOTRAJET · Mejjat", 33.8619, -5.5839)},
}
SPEED_KMH = {"bike": 12, "moto": 25, "car": 20, "van": 18}  # average city speeds
ROAD_FACTOR = 1.3  # straight line → streets
VEHICLES = tuple(SPEED_KMH)
ACTIVE_LEG = ("requested", "accepted", "picked_up")


# ---------- Geometry and pricing ----------

def km_between(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Approximate street distance in km (great-circle distance × ROAD_FACTOR)."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a)) * ROAD_FACTOR


def round5(c: float) -> int:
    """Rounds to 5 MAD, halves up (same as Math.round in shop.js), at least 5 MAD."""
    return max(500, int(c / 500 + 0.5) * 500)


def leg_fees(mode: str, from_city: str, to_city: str) -> list[int]:
    if mode == "instant":
        return [settings.shop_local_fee_cents]
    if mode == "warehouse":
        return [settings.shop_warehouse_fee_cents]
    _, km = road_path(from_city, to_city)
    return [settings.shop_local_fee_cents, round5(km * settings.shop_intercity_cents_per_km),
            settings.shop_local_fee_cents]


def pricing_out() -> dict:
    return {"commissionRate": settings.shop_commission_rate, "localFee": mad(settings.shop_local_fee_cents),
            "warehouseFee": mad(settings.shop_warehouse_fee_cents),
            "intercityPerKm": mad(settings.shop_intercity_cents_per_km), "payoutHours": settings.shop_payout_hours}


def net_of(fee: int) -> int:
    return int(round(fee * (1 - settings.shop_commission_rate)))


def code4() -> str:
    return f"{secrets.randbelow(10000):04d}"


def in_morocco(lat: float | None, lng: float | None) -> bool:
    return lat is not None and lng is not None and 20.5 <= lat <= 36.1 and -17.2 <= lng <= -0.9


# ---------- Drivers ----------

def effective_status(c: Courier) -> str:
    if c.status == "busy" and (not c.busy_until or c.busy_until <= now()):
        return "available"
    return c.status


def busy_minutes(c: Courier) -> int:
    if effective_status(c) != "busy" or not c.busy_until:
        return 0
    return max(1, math.ceil((c.busy_until - now()).total_seconds() / 60))


def risk_of(o: ShopOrder) -> int:
    """What a driver answers for while carrying the parcel: the goods, or the cash collected if higher."""
    return max(o.value_cents, o.cod_cents)


def committed_cents(db: Session, courier_id: str) -> int:
    legs = db.scalars(select(ShopLeg).where(ShopLeg.courier_id == courier_id, ShopLeg.status.in_(ACTIVE_LEG))).all()
    return sum(risk_of(leg.order) for leg in legs)


def courier_out(db: Session, c: Courier) -> dict:
    committed = committed_cents(db, c.user_id)
    return {
        "city": c.city, "vehicle": c.vehicle, "lat": c.lat, "lng": c.lng, "status": effective_status(c),
        "busyMinutes": busy_minutes(c), "guarantee": mad(c.guarantee_cents), "guaranteeUsed": mad(committed),
        "guaranteeFree": mad(max(0, c.guarantee_cents - committed)),
    }


def short_name(u: User) -> str:
    parts = (u.name or "").split()
    return parts[0] + (f" {parts[1][0]}." if len(parts) > 1 and parts[1] else "") if parts else "—"


def candidates(db: Session, o: ShopOrder, leg: ShopLeg, viewer: User) -> list[dict]:
    """Drivers of the leg's city, nearest first (fastest first for urgent orders). Offline drivers are hidden;
    the ones whose free guarantee is too low are listed but cannot be chosen."""
    risk = risk_of(o)
    out = []
    for c in db.scalars(select(Courier).where(Courier.city == leg.city, Courier.status != "offline")).all():
        if c.user_id == viewer.id or c.user.status != "active":
            continue
        if settings.require_verified_traveler and not is_verified_traveler(db, c.user):
            continue
        km = km_between(leg.start_lat, leg.start_lng, c.lat, c.lng)
        wait = busy_minutes(c)
        eta = wait + max(1, math.ceil(km / SPEED_KMH.get(c.vehicle, 20) * 60))
        free = c.guarantee_cents - committed_cents(db, c.user_id)
        rating, reviews = rating_of(db, c.user_id)
        out.append({
            "id": c.user_id, "name": short_name(c.user), "vehicle": c.vehicle, "status": effective_status(c),
            "busyMinutes": wait, "km": round(km, 2), "etaMinutes": eta, "lat": c.lat, "lng": c.lng,
            "guaranteeOk": free >= risk, "verified": True, "rating": rating, "reviews": reviews,
            "deliveries": db.scalar(select(func.count(ShopLeg.id)).where(ShopLeg.courier_id == c.user_id,
                                                                         ShopLeg.status == "done")) or 0,
        })
    key = (lambda x: (x["etaMinutes"], x["km"])) if o.urgent else (lambda x: (x["km"], x["etaMinutes"]))
    return sorted(out, key=key)[:25]


# ---------- Orders and legs ----------

def legs_of(db: Session, o: ShopOrder) -> list[ShopLeg]:
    return db.scalars(select(ShopLeg).where(ShopLeg.order_id == o.id).order_by(ShopLeg.seq)).all()


def leg_courier(leg: ShopLeg) -> dict | None:
    if not leg.courier:
        return None
    c = {"id": leg.courier.id, "name": short_name(leg.courier)}
    if leg.status in ("accepted", "picked_up", "done"):
        c["phone"] = leg.courier.phone
    return c


def order_for_merchant(db: Session, o: ShopOrder) -> dict:
    legs = legs_of(db, o)
    vehicles = {c.user_id: c.vehicle for c in db.scalars(
        select(Courier).where(Courier.user_id.in_([x.courier_id for x in legs if x.courier_id]))).all()}
    return {
        "id": o.id, "mode": o.mode, "fromCity": o.from_city, "toCity": o.to_city, "clientName": o.client_name,
        "clientPhone": o.client_phone, "clientAddress": o.client_address, "content": o.content,
        "value": mad(o.value_cents), "cod": mad(o.cod_cents), "fee": mad(o.fee_cents), "urgent": o.urgent,
        "status": o.status, "payoutStatus": o.payout_status, "payoutDueAt": iso(o.payout_due_at),
        "paidAt": iso(o.paid_at), "createdAt": iso(o.created_at), "deliveredAt": iso(o.delivered_at),
        "trackToken": o.track_token,
        "legs": [{
            "id": x.id, "seq": x.seq, "kind": x.kind, "city": x.city, "start": x.start_label, "end": x.end_label,
            "startLat": x.start_lat, "startLng": x.start_lng, "fee": mad(x.fee_cents), "status": x.status,
            "courier": ({**leg_courier(x), "vehicle": vehicles.get(x.courier_id, "")} if x.courier else None),
            # The merchant hands the parcel to the first driver (or tells the warehouse this code).
            "pickupCode": x.pickup_code if x.seq == 1 and x.status in ("requested", "accepted") else None,
        } for x in legs],
    }


def job_for_courier(db: Session, leg: ShopLeg) -> dict:
    o = leg.order
    legs = legs_of(db, o)
    last = leg.seq == len(legs)
    nxt = next((x for x in legs if x.seq == leg.seq + 1), None)
    shop = db.get(Shop, o.merchant_id)
    job = {
        "id": leg.id, "orderId": o.id, "seq": leg.seq, "legs": len(legs), "kind": leg.kind, "mode": o.mode,
        "city": leg.city, "start": leg.start_label, "end": leg.end_label, "startLat": leg.start_lat,
        "startLng": leg.start_lng, "status": leg.status, "content": o.content, "value": mad(o.value_cents),
        "urgent": o.urgent, "earn": mad(net_of(leg.fee_cents)), "fee": mad(leg.fee_cents), "isLast": last,
        "shopName": shop.name if shop else o.merchant.name, "shopPhone": (shop.phone if shop else "") or o.merchant.phone,
        "requestedAt": iso(leg.requested_at), "doneAt": iso(leg.done_at), "orderStatus": o.status,
    }
    if last:
        job.update({"clientName": o.client_name, "clientPhone": o.client_phone, "clientAddress": o.client_address,
                    "cod": mad(o.cod_cents)})
    # While carrying the parcel, a relay driver gives this code to the next driver at the handoff point.
    if nxt and leg.status == "picked_up":
        job["handoffCode"] = nxt.pickup_code
        job["nextCourier"] = leg_courier(nxt) if nxt.status in ("accepted",) else None
    return job


def settle_payouts(db: Session, merchant_id: str | None = None) -> None:
    """Pays merchants the cash collected for them once SHOP_PAYOUT_HOURS have passed since delivery."""
    q = select(ShopOrder).where(ShopOrder.payout_status == "pending", ShopOrder.payout_due_at <= now())
    if merchant_id:
        q = q.where(ShopOrder.merchant_id == merchant_id)
    for o in db.scalars(q).all():
        ledger(db, o.merchant_id, "shop_payout", o.cod_cents, None, f"Encaissement #{o.id} · {o.client_name}")
        o.payout_status, o.paid_at = "paid", now()
        notify(db, o.merchant, "shopPayout", f"{mad(o.cod_cents):g} MAD · #{o.id}", f"shop-order/{o.id}")


def pay_leg(db: Session, leg: ShopLeg) -> None:
    net = net_of(leg.fee_cents)
    ledger(db, leg.courier_id, "earning", net, None, f"Livraison #{leg.order_id} · étape {leg.seq}")
    ledger(db, None, "commission", leg.fee_cents - net, None, f"Commission livraison #{leg.order_id}")


def _shop(db: Session, user: User) -> Shop:
    s = db.get(Shop, user.id)
    if not s:
        raise HTTPException(409, "shop_required")
    return s


def _my_order(db: Session, order_id: str, user: User) -> ShopOrder:
    o = db.get(ShopOrder, order_id)
    if not o or o.merchant_id != user.id:
        raise HTTPException(404, "order_not_found")
    return o


def _leg(db: Session, o: ShopOrder, seq: int) -> ShopLeg:
    leg = db.scalar(select(ShopLeg).where(ShopLeg.order_id == o.id, ShopLeg.seq == seq))
    if not leg:
        raise HTTPException(404, "leg_not_found")
    return leg


def _my_job(db: Session, leg_id: str, user: User) -> ShopLeg:
    leg = db.get(ShopLeg, leg_id)
    if not leg or leg.courier_id != user.id:
        raise HTTPException(404, "job_not_found")
    if leg.order.status in ("cancelled", "delivered"):
        raise HTTPException(409, "order_closed")
    return leg


def _courier(db: Session, user: User) -> Courier:
    c = db.get(Courier, user.id)
    if not c:
        raise HTTPException(409, "courier_required")
    return c


def _require_verified(db: Session, user: User) -> None:
    if settings.require_verified_traveler and not is_verified_traveler(db, user):
        raise HTTPException(403, "courier_not_verified")


# ---------- Merchant ----------

class ShopIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    city: str
    address: str = Field(default="", max_length=200)
    phone: str = Field(default="", max_length=30)
    lat: float | None = None
    lng: float | None = None


def shop_out(s: Shop | None) -> dict | None:
    if not s:
        return None
    return {"name": s.name, "city": s.city, "address": s.address, "phone": s.phone, "lat": s.lat, "lng": s.lng}


@router.get("/me/shop")
def my_shop(user: User = Depends(current_user), db: Session = Depends(get_db)):
    settle_payouts(db, user.id)
    db.commit()
    orders = db.scalars(select(ShopOrder).where(ShopOrder.merchant_id == user.id)
                        .order_by(ShopOrder.created_at.desc()).limit(100)).all()
    return {"shop": shop_out(db.get(Shop, user.id)), "orders": [order_for_merchant(db, o) for o in orders],
            "pricing": pricing_out()}


@router.put("/me/shop")
def save_shop(data: ShopIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if data.city not in CITIES:
        raise HTTPException(422, "invalid_city")
    lat, lng = (data.lat, data.lng) if in_morocco(data.lat, data.lng) else CITY_POINTS[data.city]["center"]
    s = db.get(Shop, user.id) or Shop(user_id=user.id)
    s.name, s.city, s.address, s.lat, s.lng = data.name.strip(), data.city, data.address.strip(), lat, lng
    s.phone = normalize_phone(data.phone) if data.phone.strip() else ""
    db.add(s)
    db.commit()
    return {"shop": shop_out(s)}


class OrderIn(BaseModel):
    clientName: str = Field(min_length=2, max_length=80)
    clientPhone: str = Field(min_length=6, max_length=30)
    clientAddress: str = Field(min_length=3, max_length=200)
    toCity: str
    content: str = Field(min_length=2, max_length=200)
    value: float = Field(ge=0, le=50000)
    cod: float = Field(default=0, ge=0, le=50000)
    mode: str = "instant"  # instant | warehouse; another city is always relay
    urgent: bool = False


@router.post("/shop/orders")
def create_order(data: OrderIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    s = _shop(db, user)
    if data.toCity not in CITIES:
        raise HTTPException(422, "invalid_city")
    if data.toCity != s.city:
        mode = "relay"
        if not road_path(s.city, data.toCity)[0]:
            raise HTTPException(422, "no_road")
    elif data.mode in ("instant", "warehouse"):
        mode = data.mode
    else:
        raise HTTPException(422, "invalid_mode")
    fees = leg_fees(mode, s.city, data.toCity)
    fee = sum(fees)
    if balance_cents(db, user.id) < fee:
        raise HTTPException(402, "insufficient_balance")
    o = ShopOrder(merchant_id=user.id, mode=mode, from_city=s.city, to_city=data.toCity,
                  client_name=data.clientName.strip(), client_phone=normalize_phone(data.clientPhone),
                  client_address=data.clientAddress.strip(), content=data.content.strip(),
                  value_cents=cents(data.value), cod_cents=cents(data.cod), fee_cents=fee, urgent=data.urgent,
                  client_code=code4(), track_token=secrets.token_urlsafe(12))
    db.add(o)
    db.flush()
    origin, dest = CITY_POINTS[s.city], CITY_POINTS[data.toCity]
    shop_label = f"{s.name} · {s.address}" if s.address else s.name
    client_label = f"{o.client_address}, {data.toCity}"
    if mode == "instant":
        plan = [("local", s.city, shop_label, client_label, s.lat, s.lng)]
    elif mode == "warehouse":
        w = origin["warehouse"]
        plan = [("local", s.city, w[0], client_label, w[1], w[2])]
    else:
        a, b = origin["relay"], dest["relay"]
        plan = [("local", s.city, shop_label, f"{a[0]}, {s.city}", s.lat, s.lng),
                ("intercity", s.city, f"{a[0]}, {s.city}", f"{b[0]}, {data.toCity}", a[1], a[2]),
                ("local", data.toCity, f"{b[0]}, {data.toCity}", client_label, b[1], b[2])]
    for i, (kind, city, start, end, lat, lng) in enumerate(plan, start=1):
        db.add(ShopLeg(order_id=o.id, seq=i, kind=kind, city=city, start_label=start[:200], end_label=end[:200],
                       start_lat=lat, start_lng=lng, fee_cents=fees[i - 1], pickup_code=code4()))
    ledger(db, user.id, "shop_fee", -fee, None, f"Livraison #{o.id} · {o.client_name}")
    link = f"{settings.public_url.rstrip('/')}/#suivi/{o.track_token}"
    cod_text = f" À payer à la livraison : {mad(o.cod_cents):g} MAD." if o.cod_cents else ""
    messaging.send_sms(o.client_phone, f"GOTRAJET : votre commande {s.name} (#{o.id}) est en préparation.{cod_text} "
                       f"Code à donner au livreur : {o.client_code}. Suivi : {link}",
                       "gotrajet_shop_client", [s.name, o.id, o.client_code, link])
    db.commit()
    return {"order": order_for_merchant(db, o)}


@router.get("/shop/orders/{order_id}")
def get_order(order_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    settle_payouts(db, user.id)
    db.commit()
    return {"order": order_for_merchant(db, _my_order(db, order_id, user))}


@router.get("/shop/orders/{order_id}/legs/{seq}/couriers")
def leg_candidates(order_id: str, seq: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    o = _my_order(db, order_id, user)
    return {"couriers": candidates(db, o, _leg(db, o, seq), user)}


class PickIn(BaseModel):
    courierId: str = Field(min_length=1, max_length=20)


@router.post("/shop/orders/{order_id}/legs/{seq}/request")
def request_courier(order_id: str, seq: int, data: PickIn, user: User = Depends(current_user),
                    db: Session = Depends(get_db)):
    o = _my_order(db, order_id, user)
    if o.status in ("cancelled", "delivered"):
        raise HTTPException(409, "order_closed")
    leg = _leg(db, o, seq)
    if leg.status != "open":
        raise HTTPException(409, "leg_not_open")
    pick = next((c for c in candidates(db, o, leg, user) if c["id"] == data.courierId), None)
    if not pick:
        raise HTTPException(404, "courier_not_available")
    if not pick["guaranteeOk"]:
        raise HTTPException(409, "guarantee_too_low")
    leg.courier_id, leg.status, leg.requested_at = data.courierId, "requested", now()
    notify(db, db.get(User, data.courierId), "shopJobRequest",
           f"{leg.start_label} → {leg.end_label} · {mad(net_of(leg.fee_cents)):g} MAD", f"courier-job/{leg.id}", sms=True)
    db.commit()
    return {"order": order_for_merchant(db, o)}


@router.post("/shop/orders/{order_id}/legs/{seq}/withdraw")
def withdraw_request(order_id: str, seq: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """The merchant takes the job back from a driver who has not picked the parcel up (e.g. urgent, driver late)."""
    o = _my_order(db, order_id, user)
    leg = _leg(db, o, seq)
    if leg.status not in ("requested", "accepted"):
        raise HTTPException(409, "cannot_withdraw")
    notify(db, leg.courier, "shopJobWithdrawn", f"#{o.id} · {leg.start_label}", "space-courier")
    leg.courier_id, leg.status, leg.requested_at, leg.accepted_at = None, "open", None, None
    db.commit()
    return {"order": order_for_merchant(db, o)}


@router.post("/shop/orders/{order_id}/cancel")
def cancel_order(order_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    o = _my_order(db, order_id, user)
    legs = legs_of(db, o)
    if o.status in ("cancelled", "delivered") or any(x.status in ("picked_up", "done") for x in legs):
        raise HTTPException(409, "cannot_cancel")
    for x in legs:
        if x.status in ("requested", "accepted"):
            notify(db, x.courier, "shopJobWithdrawn", f"#{o.id} · {x.start_label}", "space-courier")
        x.status = "cancelled"
    o.status = "cancelled"
    ledger(db, user.id, "shop_refund", o.fee_cents, None, f"Livraison annulée #{o.id}")
    db.commit()
    return {"order": order_for_merchant(db, o)}


# ---------- Driver ----------

class CourierIn(BaseModel):
    city: str
    vehicle: str = "moto"
    lat: float | None = None
    lng: float | None = None


@router.get("/me/courier")
def my_courier(user: User = Depends(current_user), db: Session = Depends(get_db)):
    c = db.get(Courier, user.id)
    legs = db.scalars(select(ShopLeg).where(ShopLeg.courier_id == user.id)
                      .order_by(ShopLeg.requested_at.desc()).limit(100)).all() if c else []
    done = [x for x in legs if x.status == "done"]
    month = now().date().isoformat()[:7]
    return {
        "courier": courier_out(db, c) if c else None,
        "verified": is_verified_traveler(db, user) or not settings.require_verified_traveler,
        "jobs": [job_for_courier(db, x) for x in legs if x.order.status != "cancelled" or x.status == "done"],
        "earnings": {"total": mad(sum(net_of(x.fee_cents) for x in done)),
                     "month": mad(sum(net_of(x.fee_cents) for x in done if iso(x.done_at)[:7] == month)),
                     "count": len(done)},
        "pricing": pricing_out(),
    }


@router.put("/me/courier")
def save_courier(data: CourierIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if data.city not in CITIES:
        raise HTTPException(422, "invalid_city")
    if data.vehicle not in VEHICLES:
        raise HTTPException(422, "invalid_vehicle")
    c = db.get(Courier, user.id)
    if c and c.city != data.city and committed_cents(db, user.id):
        raise HTTPException(409, "jobs_in_progress")
    lat, lng = (data.lat, data.lng) if in_morocco(data.lat, data.lng) else CITY_POINTS[data.city]["center"]
    c = c or Courier(user_id=user.id, guarantee_cents=0, status="offline")
    c.city, c.vehicle, c.lat, c.lng, c.updated_at = data.city, data.vehicle, lat, lng, now()
    db.add(c)
    db.commit()
    return {"courier": courier_out(db, c)}


class StatusIn(BaseModel):
    status: str
    minutes: int = Field(default=0, ge=0, le=480)


@router.post("/me/courier/status")
def set_status(data: StatusIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """available, busy ("back in N minutes": the merchant sees when the driver will be free) or offline (hidden)."""
    c = _courier(db, user)
    if data.status not in ("available", "busy", "offline"):
        raise HTTPException(422, "invalid_status")
    if data.status != "offline":
        _require_verified(db, user)
    if data.status == "busy" and not 5 <= data.minutes <= 480:
        raise HTTPException(422, "invalid_minutes")
    c.status = data.status
    c.busy_until = now() + timedelta(minutes=data.minutes) if data.status == "busy" else None
    c.updated_at = now()
    db.commit()
    return {"courier": courier_out(db, c)}


class PositionIn(BaseModel):
    lat: float
    lng: float


@router.post("/me/courier/position")
def set_position(data: PositionIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    c = _courier(db, user)
    if not in_morocco(data.lat, data.lng):
        raise HTTPException(422, "invalid_position")
    c.lat, c.lng, c.updated_at = data.lat, data.lng, now()
    db.commit()
    return {"courier": courier_out(db, c)}


class AmountIn(BaseModel):
    amount: float = Field(gt=0, le=100000)


@router.post("/me/courier/guarantee")
def lock_guarantee(data: AmountIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    c = _courier(db, user)
    amount = cents(data.amount)
    if balance_cents(db, user.id) < amount:
        raise HTTPException(402, "insufficient_balance")
    ledger(db, user.id, "guarantee_lock", -amount, None, "Garantie livreur")
    c.guarantee_cents += amount
    db.commit()
    return {"courier": courier_out(db, c)}


@router.post("/me/courier/guarantee/release")
def release_guarantee(data: AmountIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    c = _courier(db, user)
    amount = cents(data.amount)
    if amount > c.guarantee_cents - committed_cents(db, user.id):
        raise HTTPException(409, "guarantee_in_use")
    ledger(db, user.id, "guarantee_release", amount, None, "Garantie livreur rendue")
    c.guarantee_cents -= amount
    db.commit()
    return {"courier": courier_out(db, c)}


@router.post("/courier/legs/{leg_id}/accept")
def accept_job(leg_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    leg = _my_job(db, leg_id, user)
    if leg.status != "requested":
        raise HTTPException(409, "not_requested")
    _require_verified(db, user)
    c = _courier(db, user)
    if committed_cents(db, user.id) > c.guarantee_cents:  # includes this job
        raise HTTPException(409, "guarantee_too_low")
    leg.status, leg.accepted_at = "accepted", now()
    notify(db, leg.order.merchant, "shopJobAccepted", f"{user.name} · #{leg.order_id}", f"shop-order/{leg.order_id}")
    db.commit()
    return {"job": job_for_courier(db, leg)}


@router.post("/courier/legs/{leg_id}/decline")
def decline_job(leg_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    leg = _my_job(db, leg_id, user)
    if leg.status not in ("requested", "accepted"):
        raise HTTPException(409, "cannot_decline")
    notify(db, leg.order.merchant, "shopJobDeclined", f"{user.name} · #{leg.order_id}", f"shop-order/{leg.order_id}")
    leg.courier_id, leg.status, leg.requested_at, leg.accepted_at = None, "open", None, None
    db.commit()
    return {"ok": True}


class CodeIn(BaseModel):
    code: str = Field(pattern=r"^\d{4}$")


def _check_code(db: Session, leg: ShopLeg, expected: str, given: str) -> None:
    if leg.code_attempts >= 5:
        raise HTTPException(429, "too_many_attempts")
    if not secrets.compare_digest(given, expected):
        leg.code_attempts += 1
        db.commit()
        raise HTTPException(400, "wrong_code")


@router.post("/courier/legs/{leg_id}/pickup")
def pickup_job(leg_id: str, data: CodeIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """The driver takes the parcel and types the code the giver shows them (merchant, warehouse or previous
    driver). This closes the previous leg, whose driver is then paid."""
    leg = _my_job(db, leg_id, user)
    if leg.status != "accepted":
        raise HTTPException(409, "not_accepted")
    prev = db.scalar(select(ShopLeg).where(ShopLeg.order_id == leg.order_id, ShopLeg.seq == leg.seq - 1))
    if prev and prev.status != "picked_up":
        raise HTTPException(409, "previous_leg_not_ready")
    _check_code(db, leg, leg.pickup_code, data.code)
    leg.status, leg.picked_at, leg.code_attempts = "picked_up", now(), 0
    if prev:
        prev.status, prev.done_at = "done", now()
        pay_leg(db, prev)
    o = leg.order
    o.status = "in_progress"
    notify(db, o.merchant, "shopPickedUp", f"{user.name} · {leg.start_label}", f"shop-order/{o.id}")
    if leg.seq == len(legs_of(db, o)):
        messaging.send_sms(o.client_phone, f"GOTRAJET : votre commande #{o.id} est en route avec {short_name(user)}. "
                           f"Code à lui donner : {o.client_code}.", "gotrajet_shop_onroute", [o.id, short_name(user)])
    db.commit()
    return {"job": job_for_courier(db, leg)}


@router.post("/courier/legs/{leg_id}/deliver")
def deliver_job(leg_id: str, data: CodeIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Last leg: the client gives their code. The driver is paid; the cash collected is taken from the driver's
    balance (they hold it) and paid to the merchant SHOP_PAYOUT_HOURS later."""
    leg = _my_job(db, leg_id, user)
    o = leg.order
    if leg.seq != len(legs_of(db, o)):
        raise HTTPException(409, "not_last_leg")
    if leg.status != "picked_up":
        raise HTTPException(409, "not_picked_up")
    _check_code(db, leg, o.client_code, data.code)
    leg.status, leg.done_at = "done", now()
    pay_leg(db, leg)
    o.status, o.delivered_at = "delivered", now()
    if o.cod_cents:
        ledger(db, user.id, "cod_collected", -o.cod_cents, None, f"Encaissé pour #{o.id}")
        o.payout_status, o.payout_due_at = "pending", now() + timedelta(hours=settings.shop_payout_hours)
    notify(db, o.merchant, "shopDelivered", f"#{o.id} · {o.client_name}", f"shop-order/{o.id}", sms=True)
    db.commit()
    return {"job": job_for_courier(db, leg)}


@router.get("/courier/legs/{leg_id}")
def get_job(leg_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    leg = db.get(ShopLeg, leg_id)
    if not leg or leg.courier_id != user.id:
        raise HTTPException(404, "job_not_found")
    return {"job": job_for_courier(db, leg)}


# ---------- Client (no account: the link sent by SMS) ----------

@router.get("/track/{token}")
def track(token: str, request: Request, db: Session = Depends(get_db)):
    limiter.check("track:" + client_ip(request), 120, 600)
    o = db.scalar(select(ShopOrder).where(ShopOrder.track_token == token))
    if not o:
        raise HTTPException(404, "order_not_found")
    shop = db.get(Shop, o.merchant_id)
    legs = legs_of(db, o)
    vehicles = {c.user_id: c.vehicle for c in db.scalars(
        select(Courier).where(Courier.user_id.in_([x.courier_id for x in legs if x.courier_id]))).all()}
    return {"order": {
        "id": o.id, "shopName": shop.name if shop else "", "mode": o.mode, "fromCity": o.from_city,
        "toCity": o.to_city, "clientName": o.client_name.split()[0] if o.client_name else "", "status": o.status,
        "code": o.client_code if o.status != "delivered" else None, "cod": mad(o.cod_cents),
        "createdAt": iso(o.created_at), "deliveredAt": iso(o.delivered_at),
        "legs": [{"seq": x.seq, "kind": x.kind, "start": x.start_label, "end": x.end_label, "status": x.status,
                  "courier": ({"name": short_name(x.courier), "vehicle": vehicles.get(x.courier_id, "")}
                              if x.courier and x.status in ("accepted", "picked_up", "done") else None)}
                 for x in legs],
    }}


def seed_couriers(db: Session) -> None:
    """Dev seed: two verified test travellers also work as drivers in Casablanca."""
    for uid, vehicle, lat, lng in (("UYOUSSEF", "moto", 33.5890, -7.6110), ("USALMA", "car", 33.5650, -7.6300)):
        if db.get(User, uid) and not db.get(Courier, uid):
            db.add(Courier(user_id=uid, city="Casablanca", vehicle=vehicle, lat=lat, lng=lng, status="available",
                           guarantee_cents=2000_00))
            ledger(db, uid, "topup", 2000_00, None, "Solde de test")
            ledger(db, uid, "guarantee_lock", -2000_00, None, "Garantie livreur")
    db.commit()

