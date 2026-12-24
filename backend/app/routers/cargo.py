"""Photos for parcels and messages (GOTRAJET CARGO spec, § 4.3 proof of delivery and § 7 messaging).

- Parcel photos: the sender adds photos of the parcel while it waits for the traveller or is accepted; the
  traveller adds proof of pickup, proof of delivery and the recipient's signature (drawn on the phone, sent as an
  image). Seen by the sender, the traveller and the team (in case of a claim).
- Message photos: a photo sent in a conversation, with an optional caption; seen by the two people and the team.
Images only (JPEG, PNG, WebP, 5 MB at most), checked by their first bytes, stored under a random name."""
import secrets

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import Message, MessagePhoto, Notification, Parcel, ParcelPhoto, User
from ..security import current_user, limiter
from ..services import cents, normalize_phone, notify, parcel_for_sender
from .account import MAGIC, MAX_UPLOAD, _contacts, _msg_out

router = APIRouter(prefix="/api", tags=["cargo"])

MAX_PER_KIND = 3
# Who adds each kind of photo, and at which steps of the parcel
KIND_STEPS = {
    "parcel": ("sender", ("awaiting", "accepted")),
    "pickup": ("traveler", ("accepted", "picked_up")),
    "delivery": ("traveler", ("picked_up", "delivered")),
    "signature": ("traveler", ("picked_up", "delivered")),
}
PRIVATE = {"Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff"}


async def _store_image(file: UploadFile) -> tuple[str, str]:
    data = await file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "file_too_large")
    info = next((v for k, v in MAGIC.items() if data.startswith(k)), None)
    if not info or info[0] == "application/pdf" or (info[0] == "image/webp" and data[8:12] != b"WEBP"):
        raise HTTPException(415, "unsupported_file")
    stored = secrets.token_hex(16) + info[1]
    (settings.upload_dir / stored).write_bytes(data)
    return stored, info[0]


def _send_file(stored_name: str, content_type: str) -> FileResponse:
    path = settings.upload_dir / stored_name
    if not path.exists():
        raise HTTPException(404, "photo_not_found")
    return FileResponse(path, media_type=content_type, headers=PRIVATE)


# ---------- Parcel photos ----------

@router.post("/parcels/{parcel_id}/photos")
async def add_parcel_photo(parcel_id: str, kind: str = Form(...), file: UploadFile = File(...),
                           user: User = Depends(current_user), db: Session = Depends(get_db)):
    p = db.get(Parcel, parcel_id)
    if not p:
        raise HTTPException(404, "parcel_not_found")
    if kind not in KIND_STEPS:
        raise HTTPException(422, "unknown_photo_kind")
    who, steps = KIND_STEPS[kind]
    if who == "sender" and p.sender_id != user.id:
        raise HTTPException(403, "not_your_parcel")
    if who == "traveler" and p.trip.traveler_id != user.id:
        raise HTTPException(403, "not_your_trip")
    if p.status not in steps:
        raise HTTPException(409, "wrong_step")
    if (db.scalar(select(func.count(ParcelPhoto.id)).where(ParcelPhoto.parcel_id == p.id, ParcelPhoto.kind == kind)) or 0) >= MAX_PER_KIND:
        raise HTTPException(409, "too_many_photos")
    limiter.check("parcel-photo:" + user.id, 40, 86400)
    stored, content_type = await _store_image(file)
    ph = ParcelPhoto(parcel_id=p.id, kind=kind, stored_name=stored, content_type=content_type, uploaded_by=user.id)
    db.add(ph)
    db.commit()
    return {"photo": {"id": ph.id, "kind": ph.kind}}


@router.get("/parcels/photos/{photo_id}")
def get_parcel_photo(photo_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    ph = db.get(ParcelPhoto, photo_id)
    if not ph:
        raise HTTPException(404, "photo_not_found")
    p = db.get(Parcel, ph.parcel_id)
    if not (user.is_admin or user.id == p.sender_id or user.id == p.trip.traveler_id):
        raise HTTPException(403, "not_allowed")
    return _send_file(ph.stored_name, ph.content_type)


# ---------- Message photos ----------

@router.post("/messages/photo")
async def send_message_photo(to: str = Form(...), caption: str = Form(default=""), file: UploadFile = File(...),
                             user: User = Depends(current_user), db: Session = Depends(get_db)):
    limiter.check("msg:" + user.id, 60, 600)
    contacts = _contacts(db, user)
    if to not in contacts:
        raise HTTPException(403, "not_a_contact")
    if len(caption) > 1000:
        raise HTTPException(422, "caption_too_long")
    stored, content_type = await _store_image(file)
    m = Message(sender_id=user.id, receiver_id=to, body=caption.strip() or "📷")
    db.add(m)
    db.flush()
    db.add(MessagePhoto(message_id=m.id, stored_name=stored, content_type=content_type))
    db.add(Notification(user_id=contacts[to][0].id, key="newMessage", body=user.name, target="messages"))
    db.commit()
    return {"message": {**_msg_out(m, user.id), "photo": m.id}}


@router.get("/messages/photos/{message_id}")
def get_message_photo(message_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    mp = db.get(MessagePhoto, message_id)
    m = db.get(Message, message_id)
    if not mp or not m:
        raise HTTPException(404, "photo_not_found")
    if not (user.is_admin or user.id in (m.sender_id, m.receiver_id)):
        raise HTTPException(403, "not_allowed")
    return _send_file(mp.stored_name, mp.content_type)


# ---------- Edit a request the traveller has not accepted yet (spec, screen 07) ----------

class ParcelEditIn(BaseModel):
    """Only what does not change the amount paid: the number of parcels, the insurance and the payment stay."""
    type: str | None = Field(default=None, pattern="^(documents|small|medium|large)$")
    content: str | None = Field(default=None, max_length=200)
    value: float | None = Field(default=None, ge=0, le=100000)
    weight: float | None = Field(default=None, gt=0, le=500)
    length: float | None = Field(default=None, ge=0, le=500)
    width: float | None = Field(default=None, ge=0, le=500)
    height: float | None = Field(default=None, ge=0, le=500)
    recipient: str | None = Field(default=None, min_length=2, max_length=80)
    recipientPhone: str | None = Field(default=None, min_length=8, max_length=30)
    pickup: str | None = Field(default=None, max_length=200)
    dropoff: str | None = Field(default=None, max_length=200)
    notes: str | None = Field(default=None, max_length=1000)


@router.patch("/parcels/{parcel_id}")
def edit_parcel(parcel_id: str, data: ParcelEditIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    p = db.get(Parcel, parcel_id)
    if not p:
        raise HTTPException(404, "parcel_not_found")
    if p.sender_id != user.id:
        raise HTTPException(403, "not_your_parcel")
    if p.status != "awaiting":
        raise HTTPException(409, "parcel_not_editable")
    d = data.model_dump(exclude_unset=True, exclude_none=True)
    if "weight" in d and d["weight"] > p.trip.max_weight_kg:
        raise HTTPException(409, "too_heavy")
    if "recipientPhone" in d:
        p.recipient_phone = normalize_phone(d["recipientPhone"])
    if "value" in d:
        p.declared_value_cents = cents(d["value"])
    for key, col in (("type", "type"), ("weight", "weight_kg"), ("length", "length_cm"), ("width", "width_cm"),
                     ("height", "height_cm")):
        if key in d:
            setattr(p, col, d[key])
    for key in ("content", "recipient", "pickup", "dropoff", "notes"):
        if key in d:
            setattr(p, key, d[key].strip())
    notify(db, p.trip.traveler, "requestUpdated", f"{user.name} · #{p.id}", f"request/{p.id}")
    db.commit()
    return {"parcel": parcel_for_sender(db, p)}
