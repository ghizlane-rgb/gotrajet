"""Zones, rates and reports for the GOTRAJET team (GOTRAJET CARGO spec, admin "zones et tarifs" and "statistiques").

- Price rules: a default rule and rules for some routes. The website reads them (public, no personal data) to
  suggest a price from the road distance; travellers still choose their own price.
- Reports: shipments and money by route over a period, and CSV exports (shipments, money movements, routes)
  for the accounting and the team. Every change of a rule is written to the audit log."""
import csv
import io
from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import LedgerEntry, Parcel, PriceRule, User
from ..security import admin_user
from ..services import cents, iso, mad
from .admin import audit

router = APIRouter(prefix="/api", tags=["tariffs"])

CITY_MAX = 60


def rule_out(r: PriceRule) -> dict:
    return {"id": r.id, "from": r.from_city, "to": r.to_city, "base": mad(r.base_cents), "perKm": mad(r.per_km_cents),
            "min": mad(r.min_cents), "max": mad(r.max_cents), "updatedAt": iso(r.updated_at)}


@router.get("/pricing/rules")
def public_rules(db: Session = Depends(get_db)):
    return {"rules": [rule_out(r) for r in db.scalars(select(PriceRule).order_by(PriceRule.id)).all()]}


class RuleIn(BaseModel):
    from_: str = Field(default="", alias="from", max_length=CITY_MAX)
    to: str = Field(default="", max_length=CITY_MAX)
    base: float = Field(ge=0, le=5000)
    perKm: float = Field(ge=0, le=50)
    min: float = Field(default=10, ge=0, le=5000)
    max: float = Field(default=2000, ge=1, le=20000)


@router.get("/admin/price-rules")
def admin_rules(admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    return public_rules(db)


@router.post("/admin/price-rules")
def save_rule(data: RuleIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    a, b = data.from_.strip(), data.to.strip()
    if bool(a) != bool(b) or (a and a == b):
        raise HTTPException(422, "invalid_route")
    if data.min > data.max:
        raise HTTPException(422, "min_above_max")
    # One rule per route, in either direction: saving again changes it
    r = db.scalar(select(PriceRule).where(
        ((PriceRule.from_city == a) & (PriceRule.to_city == b)) | ((PriceRule.from_city == b) & (PriceRule.to_city == a))))
    if not r:
        r = PriceRule(from_city=a, to_city=b)
        db.add(r)
    r.base_cents, r.per_km_cents = cents(data.base), cents(data.perKm)
    r.min_cents, r.max_cents = cents(data.min), cents(data.max)
    db.flush()
    audit(db, admin, "price_rule_saved", f"{a or '*'} - {b or '*'}",
          f"base {data.base} · {data.perKm}/km · {data.min}-{data.max}")
    db.commit()
    return {"rule": rule_out(r)}


@router.delete("/admin/price-rules/{rule_id}")
def delete_rule(rule_id: int, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    r = db.get(PriceRule, rule_id)
    if not r:
        raise HTTPException(404, "rule_not_found")
    audit(db, admin, "price_rule_deleted", f"{r.from_city or '*'} - {r.to_city or '*'}")
    db.delete(r)
    db.commit()
    return {"ok": True}


# ---------- Reports ----------

def _period(start: date | None, end: date | None) -> tuple[datetime, datetime]:
    end = end or date.today()
    start = start or end - timedelta(days=29)
    if start > end or (end - start).days > 366:
        raise HTTPException(422, "invalid_period")
    return datetime.combine(start, time.min), datetime.combine(end + timedelta(days=1), time.min)


def _parcels(db: Session, a: datetime, b: datetime) -> list[Parcel]:
    return db.scalars(select(Parcel).where(Parcel.created_at >= a, Parcel.created_at < b)
                      .order_by(Parcel.created_at.desc())).all()


def _routes(parcels: list[Parcel]) -> list[dict]:
    out: dict[str, dict] = {}
    for p in parcels:
        key = f"{p.trip.from_city} → {p.trip.to_city}"
        r = out.setdefault(key, {"route": key, "shipments": 0, "delivered": 0, "cancelled": 0, "amount": 0})
        r["shipments"] += 1
        r["delivered"] += p.status == "delivered"
        r["cancelled"] += p.status in ("cancelled", "declined")
        r["amount"] += p.price_cents if p.status not in ("cancelled", "declined") else 0
    rows = sorted(out.values(), key=lambda r: (-r["shipments"], r["route"]))
    for r in rows:
        r["amount"] = mad(r["amount"])
    return rows


@router.get("/admin/reports")
def reports(start: date | None = Query(default=None, alias="from"), end: date | None = Query(default=None, alias="to"),
            admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    a, b = _period(start, end)
    ps = _parcels(db, a, b)
    commission = db.scalars(select(LedgerEntry).where(LedgerEntry.user_id.is_(None), LedgerEntry.created_at >= a,
                                                       LedgerEntry.created_at < b)).all()
    days: dict[str, int] = {}
    for p in ps:
        k = p.created_at.date().isoformat()
        days[k] = days.get(k, 0) + 1
    return {
        "from": a.date().isoformat(), "to": (b - timedelta(days=1)).date().isoformat(),
        "shipments": len(ps),
        "delivered": sum(p.status == "delivered" for p in ps),
        "cancelled": sum(p.status in ("cancelled", "declined") for p in ps),
        "amount": mad(sum(p.price_cents for p in ps if p.status not in ("cancelled", "declined"))),
        "platformRevenue": mad(sum(e.amount_cents for e in commission)),
        "routes": _routes(ps)[:50],
        "days": [{"day": k, "shipments": v} for k, v in sorted(days.items())],
    }


def _csv(name: str, head: list[str], rows: list[list]) -> Response:
    buf = io.StringIO()
    w = csv.writer(buf, delimiter=";")
    w.writerow(head)
    for row in rows:
        # A cell starting with = + - @ would run as a formula in a spreadsheet: neutralise it
        w.writerow([("'" + c) if isinstance(c, str) and c[:1] in ("=", "+", "-", "@") else c for c in row])
    return Response("\ufeff" + buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{name}"', "Cache-Control": "no-store"})


@router.get("/admin/export/{kind}.csv")
def export(kind: str, start: date | None = Query(default=None, alias="from"), end: date | None = Query(default=None, alias="to"),
           admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    a, b = _period(start, end)
    tag = f"{a.date().isoformat()}_{(b - timedelta(days=1)).date().isoformat()}"
    if kind == "parcels":
        rows = [[p.id, p.created_at.strftime("%Y-%m-%d %H:%M"), p.trip.from_city, p.trip.to_city, p.trip.date,
                 p.sender.name, p.trip.traveler.name, p.status, p.escrow, p.quantity, p.weight_kg,
                 f"{mad(p.price_cents):.2f}", f"{mad(p.declared_value_cents):.2f}", "oui" if p.insurance else "non",
                 p.payment] for p in _parcels(db, a, b)]
        audit(db, admin, "export", "parcels.csv", tag)
        db.commit()
        return _csv(f"gotrajet-expeditions-{tag}.csv",
                    ["id", "cree_le", "depart", "arrivee", "date_trajet", "expediteur", "transporteur", "statut",
                     "sequestre", "colis", "poids_kg", "prix_mad", "valeur_declaree_mad", "assurance", "paiement"], rows)
    if kind == "ledger":
        es = db.scalars(select(LedgerEntry).where(LedgerEntry.created_at >= a, LedgerEntry.created_at < b)
                        .order_by(LedgerEntry.created_at.desc())).all()
        names = {u.id: u.name for u in db.scalars(select(User).where(User.id.in_({e.user_id for e in es if e.user_id}))).all()}
        rows = [[e.id, e.created_at.strftime("%Y-%m-%d %H:%M"), names.get(e.user_id, "GOTRAJET") if e.user_id else "GOTRAJET",
                 e.kind, f"{mad(e.amount_cents):.2f}", e.parcel_id or "", e.ref] for e in es]
        audit(db, admin, "export", "ledger.csv", tag)
        db.commit()
        return _csv(f"gotrajet-mouvements-{tag}.csv", ["id", "date", "compte", "type", "montant_mad", "colis", "reference"], rows)
    if kind == "routes":
        rows = [[r["route"], r["shipments"], r["delivered"], r["cancelled"], f"{r['amount']:.2f}"] for r in _routes(_parcels(db, a, b))]
        audit(db, admin, "export", "routes.csv", tag)
        db.commit()
        return _csv(f"gotrajet-trajets-{tag}.csv", ["trajet", "expeditions", "livrees", "annulees", "montant_mad"], rows)
    raise HTTPException(404, "unknown_export")
