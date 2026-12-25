"""What members say, shown to everyone, and the demo data switch of the admin panel.

- Public reviews: the latest good reviews of travellers (home page) and all the reviews of one traveller (the
  "Avis du voyageur" page of a trip). Only reviews written by senders about the traveller who carried their parcel;
  authors are shown by first name and initial, never with a contact detail.
- Demo data (app/demo.py): see whether it is loaded, load it or remove it. Never loaded in production."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import demo
from ..db import get_db
from ..models import Parcel, Review, Trip, User
from ..security import admin_user
from ..services import iso
from .admin import audit

router = APIRouter(prefix="/api", tags=["community"])


def public_name(u: User | None) -> str:
    """"Amina El Idrissi" → "Amina E."; names already short stay as they are."""
    if not u:
        return ""
    parts = u.name.split()
    if len(parts) < 2 or (len(parts[-1]) <= 2 and parts[-1].endswith(".")):
        return u.name
    return f"{' '.join(parts[:-1])} {parts[-1][0].upper()}."


def _traveler_reviews():
    """Reviews of a traveller by the sender of the parcel they carried."""
    return (select(Review, Parcel, Trip).join(Parcel, Parcel.id == Review.parcel_id).join(Trip, Trip.id == Parcel.trip_id)
            .where(Review.author_id == Parcel.sender_id, Review.target_id == Trip.traveler_id))


def _out(db: Session, r: Review, t: Trip, authors: dict[str, User]) -> dict:
    return {"id": r.id, "name": public_name(authors.get(r.author_id)), "rating": r.rating, "comment": r.comment,
            "route": t.from_city if t.from_city == t.to_city else f"{t.from_city} → {t.to_city}", "date": iso(r.created_at)}


def _authors(db: Session, ids) -> dict[str, User]:
    ids = list(set(ids))
    return {u.id: u for u in db.scalars(select(User).where(User.id.in_(ids)))} if ids else {}


@router.get("/reviews/recent")
def recent_reviews(limit: int = Query(default=6, ge=1, le=12), db: Session = Depends(get_db)):
    latest = db.execute(_traveler_reviews().where(Review.rating >= 4, func.length(Review.comment) >= 20)
                        .order_by(Review.created_at.desc()).limit(60)).all()
    rows, seen = [], set()
    for row in latest:  # one review per traveller and per author, so the home page shows several people
        if row[2].traveler_id not in seen and row[0].author_id not in seen:
            seen.update((row[2].traveler_id, row[0].author_id))
            rows.append(row)
    rows = (rows + [x for x in latest if x not in rows])[:limit]
    authors = _authors(db, [r.author_id for r, _, _ in rows] + [t.traveler_id for _, _, t in rows])
    return {"reviews": [{**_out(db, r, t, authors), "traveler": public_name(authors.get(t.traveler_id))} for r, _, t in rows]}


@router.get("/trips/{trip_id}/reviews")
def trip_reviews(trip_id: str, db: Session = Depends(get_db)):
    trip = db.get(Trip, trip_id)
    if not trip:
        raise HTTPException(404, "trip_not_found")
    q = _traveler_reviews().where(Trip.traveler_id == trip.traveler_id)
    rows = db.execute(q.order_by(Review.created_at.desc()).limit(50)).all()
    stats = db.execute(select(func.avg(Review.rating), func.count(Review.id)).where(Review.target_id == trip.traveler_id)).one()
    authors = _authors(db, [r.author_id for r, _, _ in rows])
    return {"traveler": {"id": trip.traveler_id, "name": public_name(trip.traveler),
                         "rating": round(float(stats[0]), 1) if stats[0] else 0, "reviews": int(stats[1] or 0)},
            "reviews": [_out(db, r, t, authors) for r, _, t in rows]}


# ---------- Demo data (admin) ----------

@router.get("/admin/demo-data")
def demo_status(admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    return demo.status(db)


@router.post("/admin/demo-data")
def demo_load(admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    if not demo.status(db)["allowed"]:
        raise HTTPException(403, "demo_not_in_production")
    out = demo.load(db, admin.id)
    audit(db, admin, "demo_data_load", "demo", f"{out['users']} comptes")
    db.commit()
    return out


@router.delete("/admin/demo-data")
def demo_remove(admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    out = demo.remove(db, admin.id)
    audit(db, admin, "demo_data_remove", "demo")
    db.commit()
    return out
