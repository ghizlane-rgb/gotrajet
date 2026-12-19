"""Settings the team edits from the admin panel (E-COM spec §14 "Paramétrage"): price-cap scale, category
coefficients, commissions, proof of delivery and the payment hold after delivery.

A saved value (table app_settings) replaces the environment variable of the same name. Every server copy reloads
the table at most every RELOAD_SECONDS (main.py calls refresh() on API requests), so all copies use the same values.
Only keys that have, or had, a saved value are touched: without any, the environment values stay as they are."""
import time

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .models import AppSetting, now

RELOAD_SECONDS = 30

# key: (settings attribute or "category:<name>", unit, minimum, maximum, label shown in the admin panel)
# unit "mad" is stored on the settings object in centimes; "rate" is a fraction (0.10 = 10 %); "num" as is.
EDITABLE: dict[str, tuple[str, str, float, float, str]] = {
    "ECOM_LOCAL_BASE_MAD": ("ecom_local_base_cents", "mad", 0, 1000, "Local : prise en charge (MAD)"),
    "ECOM_LOCAL_MAD_PER_KM": ("ecom_local_cents_per_km", "mad", 0, 100, "Local : prix par km (MAD)"),
    "ECOM_NATIONAL_BASE_MAD": ("ecom_national_base_cents", "mad", 0, 1000, "National : prise en charge (MAD)"),
    "ECOM_NATIONAL_MAD_PER_KM": ("ecom_national_cents_per_km", "mad", 0, 100, "National : prix par km de route (MAD)"),
    "ECOM_FREE_KG": ("ecom_free_kg", "num", 0, 100, "Poids inclus (kg)"),
    "ECOM_MAD_PER_EXTRA_KG": ("ecom_cents_per_extra_kg", "mad", 0, 100, "Prix par kg supplémentaire (MAD)"),
    "ECOM_URGENT_RATE": ("ecom_urgent_rate", "rate", 0, 2, "Majoration urgence (0,20 = +20 %)"),
    "ECOM_CATEGORY_DOCUMENTS": ("category:documents", "num", 0.1, 5, "Coefficient : documents"),
    "ECOM_CATEGORY_SMALL": ("category:small", "num", 0.1, 5, "Coefficient : petit colis"),
    "ECOM_CATEGORY_MEDIUM": ("category:medium", "num", 0.1, 5, "Coefficient : colis moyen"),
    "ECOM_CATEGORY_LARGE": ("category:large", "num", 0.1, 5, "Coefficient : grand colis"),
    "ECOM_CATEGORY_FRAGILE": ("category:fragile", "num", 0.1, 5, "Coefficient : fragile"),
    "ECOM_CATEGORY_GOODS": ("category:goods", "num", 0.1, 10, "Coefficient : marchandises (espace commercial)"),
    "ECOM_CATEGORY_PALLET": ("category:pallet", "num", 0.1, 10, "Coefficient : palette (espace commercial)"),
    "ECOM_MAX_DETOUR_KM": ("ecom_max_detour_km", "num", 0, 500, "Détour maximal accepté (km)"),
    "ECOM_COMMISSION_LOCAL": ("ecom_commission_local", "rate", 0, 0.5, "Commission E-COM Local (0,10 = 10 %)"),
    "ECOM_COMMISSION_NATIONAL": ("ecom_commission_national", "rate", 0, 0.5, "Commission Transport national (0,05 = 5 %)"),
    "ECOM_PHOTO_PROOF_MIN_VALUE_MAD": ("ecom_photo_proof_min_value_cents", "mad", -1, 100000,
                                       "Photo ou signature exigée à partir de (MAD ; 0 = toujours, -1 = jamais)"),
    "ECOM_RELEASE_HOURS": ("ecom_release_hours", "num", 0, 720, "Délai de réclamation avant paiement du voyageur (heures)"),
}


def _read(attr: str):
    if attr.startswith("category:"):
        return settings.ecom_categories[attr.split(":", 1)[1]]
    return getattr(settings, attr)


def _write(attr: str, value) -> None:
    if attr.startswith("category:"):
        settings.ecom_categories[attr.split(":", 1)[1]] = value  # same dict object as ecom.CATEGORIES
    else:
        setattr(settings, attr, value)


# Environment values, to go back to when a saved value is removed.
DEFAULTS = {k: _read(attr) for k, (attr, *_) in EDITABLE.items()}
_applied: set[str] = set()
_loaded_at = 0.0


def to_setting(key: str, value: float):
    """Admin unit (MAD, fraction, number) → the value kept on the settings object."""
    _, unit, *_ = EDITABLE[key]
    return int(round(value * 100)) if unit == "mad" else float(value)


def shown(key: str) -> float | None:
    """The value in effect, in the admin unit. The Local commission falls back to COMMISSION_RATE when unset."""
    attr, unit, *_ = EDITABLE[key]
    v = _read(attr)
    if v is None and key == "ECOM_COMMISSION_LOCAL":
        v = settings.commission_rate
    return None if v is None else round(v / 100, 2) if unit == "mad" else v


def apply(db: Session) -> None:
    """Puts the saved values on the settings object, and the environment value back for keys no longer saved."""
    global _loaded_at
    rows = {s.key: s.value for s in db.scalars(select(AppSetting)) if s.key in EDITABLE}
    for key in _applied - set(rows):
        _write(EDITABLE[key][0], DEFAULTS[key])
    for key, value in rows.items():
        _write(EDITABLE[key][0], to_setting(key, value))
    _applied.clear()
    _applied.update(rows)
    _loaded_at = time.monotonic()


def refresh() -> None:
    """Reloads the saved values when the last load is older than RELOAD_SECONDS."""
    if time.monotonic() - _loaded_at < RELOAD_SECONDS:
        return
    from .db import SessionLocal
    with SessionLocal() as db:
        apply(db)


def listing(db: Session) -> list[dict]:
    saved = {s.key: s for s in db.scalars(select(AppSetting))}
    out = []
    for key, (attr, unit, lo, hi, label) in EDITABLE.items():
        d = DEFAULTS[key]
        default = (settings.commission_rate if d is None else round(d / 100, 2) if unit == "mad" else d)
        s = saved.get(key)
        out.append({"key": key, "label": label, "unit": unit, "min": lo, "max": hi, "value": shown(key),
                    "default": default, "saved": s is not None,
                    "updatedAt": s.updated_at.isoformat() + "Z" if s else None})
    return out


def save(db: Session, values: dict[str, float | None], admin_id: str) -> list[str]:
    """Saves (or, with None, removes) values; returns the keys changed. Raises ValueError on a bad key or value."""
    for key, value in values.items():
        if key not in EDITABLE:
            raise ValueError(f"unknown_setting:{key}")
        lo, hi = EDITABLE[key][2], EDITABLE[key][3]
        if value is not None and not (lo <= float(value) <= hi):
            raise ValueError(f"out_of_range:{key}")
    changed = []
    for key, value in values.items():
        row = db.get(AppSetting, key)
        if value is None:
            if row:
                db.delete(row)
                changed.append(key)
        elif not row or row.value != float(value):
            row = row or AppSetting(key=key)
            row.value, row.updated_by, row.updated_at = float(value), admin_id, now()
            db.add(row)
            changed.append(key)
    db.flush()
    apply(db)
    return changed
