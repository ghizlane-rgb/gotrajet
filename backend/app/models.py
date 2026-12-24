"""Database tables. Money is stored in centimes (integers) to avoid rounding errors."""
import secrets
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def now() -> datetime:
    """Naive UTC timestamp (stored the same way on SQLite and PostgreSQL)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def new_id(prefix: str, n: int = 8) -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return prefix + "".join(secrets.choice(alphabet) for _ in range(n))


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("U"))
    name: Mapped[str] = mapped_column(String(80))
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    phone: Mapped[str] = mapped_column(String(30), default="")
    phone_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20), default="individual")  # individual | carrier
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(20), default="active")  # active | suspended
    token_version: Mapped[int] = mapped_column(Integer, default=0)  # bump to log out everywhere
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class PhoneCode(Base):
    __tablename__ = "phone_codes"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    phone: Mapped[str] = mapped_column(String(30))
    code_hash: Mapped[str] = mapped_column(String(128))
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    used: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class TwoFactor(Base):
    """Authenticator-app (TOTP) secret. Separate table so existing databases need no migration."""
    __tablename__ = "two_factor"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    secret: Mapped[str] = mapped_column(String(64))
    enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    last_step: Mapped[int] = mapped_column(Integer, default=0)  # blocks reuse of the same code
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class PasswordReset(Base):
    __tablename__ = "password_resets"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(128), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    used: Mapped[bool] = mapped_column(Boolean, default=False)


class VerificationDoc(Base):
    __tablename__ = "verification_docs"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("D"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20))  # id | photo | license | vehicle
    stored_name: Mapped[str] = mapped_column(String(80))
    original_name: Mapped[str] = mapped_column(String(255), default="")
    content_type: Mapped[str] = mapped_column(String(80), default="")
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending | approved | rejected
    note: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    reviewed_by: Mapped[str | None] = mapped_column(String(20), nullable=True)


class Trip(Base):
    __tablename__ = "trips"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("TR", 6))
    traveler_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    from_city: Mapped[str] = mapped_column(String(60), index=True)
    to_city: Mapped[str] = mapped_column(String(60), index=True)
    date: Mapped[str] = mapped_column(String(10), index=True)  # YYYY-MM-DD (Morocco local date)
    time: Mapped[str] = mapped_column(String(5))  # HH:MM
    price_cents: Mapped[int] = mapped_column(Integer)
    seats: Mapped[int] = mapped_column(Integer)
    max_weight_kg: Mapped[float] = mapped_column(Float)
    vehicle: Mapped[str] = mapped_column(String(30), default="car")
    vehicle_model: Mapped[str] = mapped_column(String(80), default="")
    pickup: Mapped[str] = mapped_column(String(200), default="")
    dropoff: Mapped[str] = mapped_column(String(200), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="upcoming")  # upcoming | in_progress | completed | cancelled
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    traveler: Mapped[User] = relationship(lazy="joined")


class TripOption(Base):
    """Listing details of a trip from the GOTRAJET CARGO spec (screen 09) and its pause switch. A table of its own:
    the database is created with create_all (no migrations), so new data goes in new tables."""
    __tablename__ = "trip_options"
    trip_id: Mapped[str] = mapped_column(ForeignKey("trips.id"), primary_key=True)
    paused: Mapped[bool] = mapped_column(Boolean, default=False, index=True)  # hidden from search, no new requests
    arrival: Mapped[str] = mapped_column(String(16), default="")  # estimated arrival, YYYY-MM-DDTHH:MM ("" = computed)
    volume_l: Mapped[float] = mapped_column(Float, default=0)  # free volume in litres (0 = not given)
    detour_km: Mapped[int] = mapped_column(Integer, default=0)  # longest detour accepted for a pickup or drop-off
    stops: Mapped[str] = mapped_column(Text, default="")  # cities on the way, separated by "|"
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now, onupdate=now)


class Parcel(Base):
    __tablename__ = "parcels"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("GJ", 6))
    trip_id: Mapped[str] = mapped_column(ForeignKey("trips.id"), index=True)
    sender_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    type: Mapped[str] = mapped_column(String(20), default="small")  # documents | small | medium | large
    content: Mapped[str] = mapped_column(String(200), default="")
    declared_value_cents: Mapped[int] = mapped_column(Integer, default=0)
    weight_kg: Mapped[float] = mapped_column(Float)
    length_cm: Mapped[float | None] = mapped_column(Float, nullable=True)
    width_cm: Mapped[float | None] = mapped_column(Float, nullable=True)
    height_cm: Mapped[float | None] = mapped_column(Float, nullable=True)
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    recipient: Mapped[str] = mapped_column(String(80), default="")
    recipient_phone: Mapped[str] = mapped_column(String(30), default="")
    pickup: Mapped[str] = mapped_column(String(200), default="")
    dropoff: Mapped[str] = mapped_column(String(200), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    insurance: Mapped[bool] = mapped_column(Boolean, default=False)
    payment: Mapped[str] = mapped_column(String(20), default="wallet")  # wallet | card
    price_cents: Mapped[int] = mapped_column(Integer)
    handoff_code: Mapped[str] = mapped_column(String(6))  # shown to the sender only
    code_attempts: Mapped[int] = mapped_column(Integer, default=0)
    # awaiting | accepted | picked_up | delivered | declined | cancelled
    status: Mapped[str] = mapped_column(String(20), default="awaiting", index=True)
    escrow: Mapped[str] = mapped_column(String(20), default="held")  # held | released | refunded | frozen
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    picked_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    trip: Mapped[Trip] = relationship(lazy="joined")
    sender: Mapped[User] = relationship(lazy="joined")


class LedgerEntry(Base):
    """Every money movement. A user's balance is the sum of their entries.
    user_id NULL = the platform's own account (commission)."""
    __tablename__ = "ledger"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), index=True, nullable=True)
    # topup | payment | refund | earning | commission | payout | payout_reversal | adjustment
    kind: Mapped[str] = mapped_column(String(20))
    amount_cents: Mapped[int] = mapped_column(Integer)
    parcel_id: Mapped[str | None] = mapped_column(String(20), nullable=True)
    ref: Mapped[str] = mapped_column(String(200), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class CashTopup(Base):
    __tablename__ = "cash_topups"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("CT"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    network: Mapped[str] = mapped_column(String(30))
    reference: Mapped[str] = mapped_column(String(10), unique=True, index=True)
    amount_cents: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending | paid | expired | cancelled
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    agency_txn_id: Mapped[str] = mapped_column(String(80), default="")


class Payout(Base):
    __tablename__ = "payouts"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("PO"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    amount_cents: Mapped[int] = mapped_column(Integer)
    method: Mapped[str] = mapped_column(String(20), default="bank")  # bank | cash
    details: Mapped[str] = mapped_column(String(200), default="")
    status: Mapped[str] = mapped_column(String(20), default="requested")  # requested | paid | rejected
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    processed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    user: Mapped[User] = relationship(lazy="joined")


class Message(Base):
    __tablename__ = "messages"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    sender_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    receiver_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    body: Mapped[str] = mapped_column(Text)
    parcel_id: Mapped[str | None] = mapped_column(String(20), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    read_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    key: Mapped[str] = mapped_column(String(40))
    body: Mapped[str] = mapped_column(String(300), default="")
    target: Mapped[str] = mapped_column(String(100), default="")
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Review(Base):
    __tablename__ = "reviews"
    __table_args__ = (UniqueConstraint("parcel_id", "author_id"),)
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("RV"))
    parcel_id: Mapped[str] = mapped_column(ForeignKey("parcels.id"))
    author_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    target_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    rating: Mapped[int] = mapped_column(Integer)
    comment: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class Dispute(Base):
    __tablename__ = "disputes"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("DS"))
    parcel_id: Mapped[str] = mapped_column(ForeignKey("parcels.id"), index=True)
    opened_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    reason: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="open")  # open | resolved
    resolution: Mapped[str] = mapped_column(String(30), default="")  # refund_sender | release_traveler
    admin_note: Mapped[str] = mapped_column(Text, default="")
    escrow_before: Mapped[str] = mapped_column(String(20), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    parcel: Mapped[Parcel] = relationship(lazy="joined")


class SupportTicket(Base):
    __tablename__ = "support_tickets"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("SP"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    topic: Mapped[str] = mapped_column(String(60), default="")
    subject: Mapped[str] = mapped_column(String(200), default="")
    message: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="open")  # open | closed
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class AuditLog(Base):
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    admin_id: Mapped[str] = mapped_column(String(20))
    action: Mapped[str] = mapped_column(String(60))
    target: Mapped[str] = mapped_column(String(60))
    detail: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class TravelerCancellation(Base):
    """A traveller cancelled a parcel they had accepted: the sender is refunded in full and the traveller
    pays a fee. The traveller may file a claim; support refunds the fee or rejects the claim.
    New table, so existing databases need no migration."""
    __tablename__ = "traveler_cancellations"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("X"))
    parcel_id: Mapped[str] = mapped_column(ForeignKey("parcels.id", ondelete="CASCADE"), index=True)
    traveler_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    fee_cents: Mapped[int] = mapped_column(Integer, default=0)
    claim_status: Mapped[str] = mapped_column(String(20), default="none")  # none | pending | refunded | rejected
    claim_reason: Mapped[str] = mapped_column(Text, default="")
    claim_answer: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class RouteAlert(Base):
    """"Tell me when someone travels Fès → Tanger": a sender is notified when a matching trip is published
    (direct, or a longer trip that passes through both cities). New table, so existing databases need no migration."""
    __tablename__ = "route_alerts"
    __table_args__ = (UniqueConstraint("user_id", "from_city", "to_city"),)
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("A"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    from_city: Mapped[str] = mapped_column(String(40))
    to_city: Mapped[str] = mapped_column(String(40))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


# ---------- Local e-commerce delivery: merchants, drivers, orders split into legs ----------
# New tables, so existing databases need no migration.

class Shop(Base):
    """A merchant's shop: where local deliveries start (instant mode)."""
    __tablename__ = "shops"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    city: Mapped[str] = mapped_column(String(40))
    address: Mapped[str] = mapped_column(String(200), default="")
    phone: Mapped[str] = mapped_column(String(30), default="")
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    user: Mapped[User] = relationship(lazy="joined")


class Courier(Base):
    """A local delivery driver. guarantee_cents is money locked from their balance: they can only carry
    parcels whose value it covers (minus what they already carry)."""
    __tablename__ = "couriers"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    city: Mapped[str] = mapped_column(String(40), index=True)
    vehicle: Mapped[str] = mapped_column(String(20), default="moto")  # moto | car | bike | van
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(20), default="offline")  # available | busy | offline
    busy_until: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    guarantee_cents: Mapped[int] = mapped_column(Integer, default=0)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    user: Mapped[User] = relationship(lazy="joined")


class ShopOrder(Base):
    """A delivery from a merchant to a client. mode: instant (from the shop), warehouse (from the GOTRAJET
    warehouse), relay (another city: shop → city exit → destination entrance → client, one driver per leg)."""
    __tablename__ = "shop_orders"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("SO", 6))
    merchant_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    mode: Mapped[str] = mapped_column(String(20))
    from_city: Mapped[str] = mapped_column(String(40))
    to_city: Mapped[str] = mapped_column(String(40))
    client_name: Mapped[str] = mapped_column(String(80))
    client_phone: Mapped[str] = mapped_column(String(30))
    client_address: Mapped[str] = mapped_column(String(200))
    content: Mapped[str] = mapped_column(String(200), default="")
    value_cents: Mapped[int] = mapped_column(Integer, default=0)  # value of the goods
    cod_cents: Mapped[int] = mapped_column(Integer, default=0)  # cash collected from the client on delivery
    fee_cents: Mapped[int] = mapped_column(Integer)  # delivery price, paid by the merchant when ordering
    urgent: Mapped[bool] = mapped_column(Boolean, default=False)
    client_code: Mapped[str] = mapped_column(String(4))  # the client gives it to the last driver
    track_token: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    status: Mapped[str] = mapped_column(String(20), default="open", index=True)  # open | in_progress | delivered | cancelled
    payout_status: Mapped[str] = mapped_column(String(20), default="none")  # none | pending | paid
    payout_due_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    merchant: Mapped[User] = relationship(lazy="joined")


class ShopLeg(Base):
    """One driver's part of an order. The giver (merchant or previous driver) sees pickup_code; the driver
    enters it when they take the parcel, which also closes the previous leg."""
    __tablename__ = "shop_legs"
    __table_args__ = (UniqueConstraint("order_id", "seq"),)
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("SL"))
    order_id: Mapped[str] = mapped_column(ForeignKey("shop_orders.id", ondelete="CASCADE"), index=True)
    seq: Mapped[int] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(String(20), default="local")  # local | intercity
    city: Mapped[str] = mapped_column(String(40))  # where the leg starts: drivers are searched there
    start_label: Mapped[str] = mapped_column(String(200))
    end_label: Mapped[str] = mapped_column(String(200))
    start_lat: Mapped[float] = mapped_column(Float)
    start_lng: Mapped[float] = mapped_column(Float)
    fee_cents: Mapped[int] = mapped_column(Integer, default=0)
    courier_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), index=True, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="open")  # open | requested | accepted | picked_up | done | cancelled
    pickup_code: Mapped[str] = mapped_column(String(4))
    code_attempts: Mapped[int] = mapped_column(Integer, default=0)
    requested_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    picked_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    done_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    order: Mapped[ShopOrder] = relationship(lazy="joined")
    courier: Mapped[User | None] = relationship(lazy="joined")


# ---------- E-COM: the client publishes a parcel request, travellers bid under a GOTRAJET price cap ----------
# Two markets: "local" (same city, door to door) and "national" (between two cities). New tables, no migration.
# Once the client picks an offer, the request becomes a normal Parcel on the traveller's trip, so payment held in
# escrow, the recipient's delivery code, disputes, reviews and earnings all reuse the existing parcel flow.

class EcomRequest(Base):
    __tablename__ = "ecom_requests"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("EC", 6))
    sender_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    market: Mapped[str] = mapped_column(String(10), index=True)  # local | national
    from_city: Mapped[str] = mapped_column(String(40), index=True)
    to_city: Mapped[str] = mapped_column(String(40), index=True)
    pickup_area: Mapped[str] = mapped_column(String(80), default="")  # neighbourhood, shown before selection
    pickup_address: Mapped[str] = mapped_column(String(200))  # exact address, shown to the selected traveller only
    dropoff_area: Mapped[str] = mapped_column(String(80), default="")
    dropoff_address: Mapped[str] = mapped_column(String(200))
    access_notes: Mapped[str] = mapped_column(Text, default="")  # door code, floor, landmarks…
    category: Mapped[str] = mapped_column(String(20), default="small")  # documents | small | medium | large | fragile | goods | pallet
    content: Mapped[str] = mapped_column(String(200), default="")
    weight_kg: Mapped[float] = mapped_column(Float)
    length_cm: Mapped[float | None] = mapped_column(Float, nullable=True)
    width_cm: Mapped[float | None] = mapped_column(Float, nullable=True)
    height_cm: Mapped[float | None] = mapped_column(Float, nullable=True)
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    value_cents: Mapped[int] = mapped_column(Integer, default=0)
    date: Mapped[str] = mapped_column(String(10), index=True)  # wished date YYYY-MM-DD
    flex_days: Mapped[int] = mapped_column(Integer, default=0)  # 0..3 days later is fine too
    slot: Mapped[str] = mapped_column(String(12), default="any")  # morning | afternoon | evening | any
    urgent: Mapped[bool] = mapped_column(Boolean, default=False)
    distance_km: Mapped[float] = mapped_column(Float, default=0)
    recipient: Mapped[str] = mapped_column(String(80))
    recipient_phone: Mapped[str] = mapped_column(String(30))
    cap_cents: Mapped[int] = mapped_column(Integer)  # GOTRAJET maximum: no offer above it is accepted
    pickup_code: Mapped[str] = mapped_column(String(4))  # the sender gives it to the traveller at collection
    status: Mapped[str] = mapped_column(String(20), default="open", index=True)  # open | booked | cancelled | expired
    offer_id: Mapped[str | None] = mapped_column(String(20), nullable=True)
    parcel_id: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    arrived_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    sender: Mapped[User] = relationship(lazy="joined")


class EcomOffer(Base):
    __tablename__ = "ecom_offers"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("OF", 6))
    request_id: Mapped[str] = mapped_column(ForeignKey("ecom_requests.id", ondelete="CASCADE"), index=True)
    traveler_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    trip_id: Mapped[str | None] = mapped_column(String(20), nullable=True)  # the traveller's published trip, if any
    price_cents: Mapped[int] = mapped_column(Integer)
    depart_time: Mapped[str] = mapped_column(String(5))  # HH:MM, collection around this time
    eta: Mapped[str] = mapped_column(String(5), default="")  # HH:MM, estimated delivery
    vehicle: Mapped[str] = mapped_column(String(20), default="car")
    detour_km: Mapped[float] = mapped_column(Float, default=0)
    message: Mapped[str] = mapped_column(String(500), default="")
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)  # pending | accepted | rejected | withdrawn
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    traveler: Mapped[User] = relationship(lazy="joined")


class EcomTracking(Base):
    """Tracking QR code of a booked E-COM request. Generated when the client books a traveller; the QR holds the
    public tracking link (#track/<token>). The recipient shows it at the door and the chosen traveller scans it:
    that confirms the delivery, like the 4-digit code. New table, so existing databases need no migration."""
    __tablename__ = "ecom_tracking"
    request_id: Mapped[str] = mapped_column(ForeignKey("ecom_requests.id", ondelete="CASCADE"), primary_key=True)
    token: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    scanned_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)  # delivery confirmed by scan


class AppSetting(Base):
    """A value the team changed from the admin panel (E-COM scale, commissions, proofs, payment hold). It replaces
    the environment variable of the same name. New table, so existing databases need no migration."""
    __tablename__ = "app_settings"
    key: Mapped[str] = mapped_column(String(60), primary_key=True)
    value: Mapped[float] = mapped_column(Float)
    updated_by: Mapped[str] = mapped_column(String(20), default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class EcomPhoto(Base):
    """Photos of an E-COM request: the parcel (by the sender, before offers), and proof of pickup / delivery
    (by the chosen traveller). Files live in the upload folder, served only to the people involved."""
    __tablename__ = "ecom_photos"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("PH"))
    request_id: Mapped[str] = mapped_column(ForeignKey("ecom_requests.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(12))  # parcel | pickup | delivery | signature
    stored_name: Mapped[str] = mapped_column(String(80))
    content_type: Mapped[str] = mapped_column(String(40))
    uploaded_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


# ---------- Moving & logistics (new tables, so existing databases need no migration) ----------

class Vehicle(Base):
    """A carrier's truck, "Honda" (small flatbed truck) or van, listed in the logistics directory.
    The carrier gives their direct (public) rates and agrees to a lower rate for GOTRAJET Pro members."""
    __tablename__ = "vehicles"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("V", 6))
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    type: Mapped[str] = mapped_column(String(20), index=True)  # truck | honda | van
    model: Mapped[str] = mapped_column(String(80), default="")
    capacity_kg: Mapped[float] = mapped_column(Float)
    volume_m3: Mapped[float | None] = mapped_column(Float, nullable=True)
    base_city: Mapped[str] = mapped_column(String(40), index=True)
    zones: Mapped[str] = mapped_column(String(400), default="")  # comma-separated cities; "" = all of Morocco
    helpers: Mapped[bool] = mapped_column(Boolean, default=False)  # loading / moving help available
    contact_name: Mapped[str] = mapped_column(String(80), default="")
    contact_phone: Mapped[str] = mapped_column(String(30))
    day_rate_cents: Mapped[int] = mapped_column(Integer, default=0)  # direct rate, one day in town
    km_rate_cents: Mapped[int] = mapped_column(Integer, default=0)  # direct rate per km between cities
    description: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="active", index=True)  # active | paused | blocked | deleted
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    owner: Mapped[User] = relationship(lazy="joined")


class FreightTrip(Base):
    """A trip a carrier makes anyway: an empty return, or space left in the vehicle.
    Anyone can ask to load goods on it, for less than hiring a vehicle for the job."""
    __tablename__ = "freight_trips"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("FR", 6))
    carrier_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    vehicle_id: Mapped[str] = mapped_column(ForeignKey("vehicles.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20), default="empty")  # empty (empty return) | partial (space left)
    from_city: Mapped[str] = mapped_column(String(40), index=True)
    to_city: Mapped[str] = mapped_column(String(40), index=True)
    date: Mapped[str] = mapped_column(String(10), index=True)  # YYYY-MM-DD
    time: Mapped[str] = mapped_column(String(5), default="08:00")
    flex_days: Mapped[int] = mapped_column(Integer, default=0)  # can leave up to N days later
    free_kg: Mapped[float] = mapped_column(Float)
    free_m3: Mapped[float | None] = mapped_column(Float, nullable=True)
    price_cents: Mapped[int] = mapped_column(Integer)  # asking price for all the free space (negotiable)
    notes: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="open", index=True)  # open | full | completed | cancelled
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    carrier: Mapped[User] = relationship(lazy="joined")
    vehicle: Mapped[Vehicle] = relationship(lazy="joined")


class FreightRequest(Base):
    """A customer asks to load goods on a freight trip. Phone numbers are exchanged once the carrier accepts."""
    __tablename__ = "freight_requests"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("FQ", 6))
    freight_id: Mapped[str] = mapped_column(ForeignKey("freight_trips.id", ondelete="CASCADE"), index=True)
    client_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    goods: Mapped[str] = mapped_column(String(200))
    weight_kg: Mapped[float] = mapped_column(Float)
    volume_m3: Mapped[float | None] = mapped_column(Float, nullable=True)
    pickup: Mapped[str] = mapped_column(String(200), default="")
    dropoff: Mapped[str] = mapped_column(String(200), default="")
    offer_cents: Mapped[int] = mapped_column(Integer)
    message: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)  # pending | accepted | declined | cancelled
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    answered_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    freight: Mapped[FreightTrip] = relationship(lazy="joined")
    client: Mapped[User] = relationship(lazy="joined")


class LogisticsPass(Base):
    """Paid access to the directory's contacts for companies and merchants:
    kind 'pro' = monthly pass (all contacts + Pro rates), 'contact' = one carrier's contact,
    'view' = a contact opened with an active pass (free, counted for the carrier)."""
    __tablename__ = "logistics_passes"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("LP"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20))  # pro | contact | view
    vehicle_id: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    company: Mapped[str] = mapped_column(String(120), default="")
    ice: Mapped[str] = mapped_column(String(20), default="")  # Moroccan company identifier (optional)
    activity: Mapped[str] = mapped_column(String(20), default="")  # company | merchant
    amount_cents: Mapped[int] = mapped_column(Integer, default=0)
    starts_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class ParcelPhoto(Base):
    """Photos of a parcel (GOTRAJET CARGO spec, § 4.3 and screen 03): the parcel itself (by the sender), proof of
    pickup and delivery and the recipient's signature (by the traveller). Files live in the upload folder and are
    served only to the sender, the traveller and the team."""
    __tablename__ = "parcel_photos"
    id: Mapped[str] = mapped_column(String(20), primary_key=True, default=lambda: new_id("PP"))
    parcel_id: Mapped[str] = mapped_column(ForeignKey("parcels.id"), index=True)
    kind: Mapped[str] = mapped_column(String(12))  # parcel | pickup | delivery | signature
    stored_name: Mapped[str] = mapped_column(String(80))
    content_type: Mapped[str] = mapped_column(String(40))
    uploaded_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class MessagePhoto(Base):
    """A photo sent in the messages (GOTRAJET CARGO spec, § 7). The message keeps the caption as its text."""
    __tablename__ = "message_photos"
    message_id: Mapped[int] = mapped_column(ForeignKey("messages.id"), primary_key=True)
    stored_name: Mapped[str] = mapped_column(String(80))
    content_type: Mapped[str] = mapped_column(String(40))


class PriceRule(Base):
    """Rates set by the team (GOTRAJET CARGO spec, admin "zones et tarifs"). A rule for a route (either direction)
    wins over the default rule (from and to empty). The suggested price is base + per_km × road distance, kept
    between min and max; the price hints shown to travellers and senders use it. Travellers still choose their price."""
    __tablename__ = "price_rules"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    from_city: Mapped[str] = mapped_column(String(60), default="")
    to_city: Mapped[str] = mapped_column(String(60), default="")
    base_cents: Mapped[int] = mapped_column(Integer, default=2500)
    per_km_cents: Mapped[int] = mapped_column(Integer, default=22)
    min_cents: Mapped[int] = mapped_column(Integer, default=1000)
    max_cents: Mapped[int] = mapped_column(Integer, default=200000)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now, onupdate=now)
