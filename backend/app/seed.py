"""Start-up data: the first admin (always) and, in dev only, test accounts with trips."""
import logging
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .models import FreightTrip, LedgerEntry, Trip, User, Vehicle, VerificationDoc
from .security import hash_password

log = logging.getLogger("gotrajet.seed")
TEST_PASSWORD = "test1234"


def ensure_admin(db: Session) -> None:
    if db.scalar(select(User.id).where(User.is_admin.is_(True))):
        return
    if not settings.admin_password:
        log.warning("No admin account: set ADMIN_EMAIL and ADMIN_PASSWORD")
        return
    db.add(User(id="UADMIN", name="Support GOTRAJET", email=settings.admin_email.lower(), phone="+212600000999",
                phone_verified=True, password_hash=hash_password(settings.admin_password), is_admin=True))
    db.commit()


def _verified(db: Session, user_id: str) -> None:
    for kind in ("id", "photo"):
        db.add(VerificationDoc(user_id=user_id, kind=kind, stored_name="seed-no-file", status="approved",
                               original_name="test seed", content_type="image/jpeg"))


def seed_test_data(db: Session) -> None:
    """Dev only, and only into an empty database."""
    if settings.is_prod or db.scalar(select(User.id).where(User.is_admin.is_(False))):
        return
    people = [
        ("UTSENDER", "Test Sender", "sender.test@example.com", "+212600000910", False),
        ("UTTRAVEL", "Test Traveler", "traveler.test@example.com", "+212600000911", True),
        ("UYOUSSEF", "Youssef B.", "youssef@example.com", "+212600000107", True),
        ("USALMA", "Salma E.", "salma@example.com", "+212600000105", True),
    ]
    for uid, name, email, phone, traveler in people:
        db.add(User(id=uid, name=name, email=email, phone=phone, phone_verified=True,
                    password_hash=hash_password(TEST_PASSWORD)))
        db.flush()
        if traveler:
            _verified(db, uid)
    db.add(LedgerEntry(user_id="UTSENDER", kind="topup", amount_cents=500_00, ref="Solde de test"))
    d = lambda n: (date.today() + timedelta(days=n)).isoformat()  # noqa: E731
    trips = [
        ("UTTRAVEL", "Casablanca", "Rabat", 1, "09:00", 50, 3, 15, "Dacia Sandero · blanc"),
        ("UTTRAVEL", "Rabat", "Tanger", 3, "07:30", 90, 2, 10, "Dacia Sandero · blanc"),
        ("UYOUSSEF", "Casablanca", "Rabat", 1, "10:30", 50, 3, 10, "Toyota Auris"),
        ("UYOUSSEF", "Casablanca", "Marrakech", 2, "08:00", 120, 3, 10, "Toyota Auris"),
        ("USALMA", "Marrakech", "Agadir", 1, "08:00", 80, 2, 5, "Renault Clio"),
        ("USALMA", "Casablanca", "Marrakech", 2, "09:30", 135, 2, 10, "Renault Clio"),
    ]
    for uid, f, t, days, time, price, seats, kg, model in trips:
        db.add(Trip(traveler_id=uid, from_city=f, to_city=t, date=d(days), time=time, price_cents=price * 100,
                    seats=seats, max_weight_kg=kg, vehicle="car", vehicle_model=model))
    db.commit()
    from .routers.shop import seed_couriers
    seed_couriers(db)
    log.warning("Dev test accounts created (password %s): sender.test@example.com, traveler.test@example.com", TEST_PASSWORD)


def seed_logistics(db: Session) -> None:
    """Dev only: a few vehicles and freight trips (empty returns) for the test carriers,
    also into a database seeded before the logistics section existed."""
    if settings.is_prod or db.scalar(select(Vehicle.id)):
        return
    if not db.get(User, "UTTRAVEL") or not db.get(User, "UYOUSSEF"):
        return
    d = lambda n: (date.today() + timedelta(days=n)).isoformat()  # noqa: E731
    vehicles = [
        # id, owner, type, model, kg, m3, base, zones, helpers, phone, day MAD, km MAD
        ("VTRUCK1", "UTTRAVEL", "truck", "Isuzu NPR · 7,5 t", 5000, 30, "Casablanca", "", True, "+212600000911", 1200, 9),
        ("VHONDA1", "UYOUSSEF", "honda", "Hyundai H100 plateau", 1500, 8, "Rabat", "Rabat,Casablanca,Meknès,Fès", True, "+212600000107", 450, 4),
        ("VVAN01", "USALMA", "van", "Renault Master L2H2", 1200, 11, "Marrakech", "Marrakech,Agadir,Casablanca", False, "+212600000105", 600, 4.5),
    ]
    for vid, owner, typ, model, kg, m3, base, zones, helpers, phone, day, km in vehicles:
        if not db.get(User, owner):
            continue
        db.add(Vehicle(id=vid, owner_id=owner, type=typ, model=model, capacity_kg=kg, volume_m3=m3, base_city=base,
                       zones=zones, helpers=helpers, contact_name=db.get(User, owner).name, contact_phone=phone,
                       day_rate_cents=day * 100, km_rate_cents=int(km * 100),
                       description="Véhicule de test (données de démonstration)."))
    db.flush()
    trips = [
        ("UTTRAVEL", "VTRUCK1", "empty", "Tanger", "Casablanca", 2, "14:00", 1, 5000, 30, 1400),
        ("UYOUSSEF", "VHONDA1", "partial", "Rabat", "Fès", 1, "07:00", 0, 700, 4, 350),
    ]
    for owner, vid, kind, f, t, days, time, flex, kg, m3, price in trips:
        if db.get(Vehicle, vid):
            db.add(FreightTrip(carrier_id=owner, vehicle_id=vid, kind=kind, from_city=f, to_city=t, date=d(days),
                               time=time, flex_days=flex, free_kg=kg, free_m3=m3, price_cents=price * 100,
                               notes="Trajet de test."))
    db.commit()
