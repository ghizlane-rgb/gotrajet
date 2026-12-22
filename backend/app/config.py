"""Settings read from environment variables (and backend/.env if present)."""
import hashlib
import os
import secrets
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]  # project root (gotrajet/)
load_dotenv(ROOT / "backend" / ".env")


def _bool(name: str, default: bool) -> bool:
    return os.getenv(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


class Settings:
    def __init__(self) -> None:
        self.env = os.getenv("ENV", "dev")
        self.is_prod = self.env == "prod"
        # Vercel runs the app as serverless functions: several short-lived copies, a read-only disk
        # (only /tmp is writable), so data must live in an online database (Neon, from Vercel → Storage).
        self.on_vercel = bool(os.getenv("VERCEL"))
        self.database_url = (os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL") or "").strip()
        if not self.database_url:
            if self.on_vercel:
                raise RuntimeError("No database: in Vercel, open Storage → create a Neon database → "
                                   "connect it to this project, then redeploy (it sets DATABASE_URL).")
            self.database_url = "sqlite:///backend/data/gotrajet.db"
        # Hosted PostgreSQL (Neon, Supabase…) gives "postgres://" or "postgresql://" URLs;
        # SQLAlchemy needs the driver named, and the installed driver is psycopg 3.
        for prefix in ("postgres://", "postgresql://"):
            if self.database_url.startswith(prefix):
                self.database_url = "postgresql+psycopg://" + self.database_url.removeprefix(prefix)
        self.secret_key = os.getenv("SECRET_KEY") or ""
        if not self.secret_key:
            if self.is_prod:
                raise RuntimeError("SECRET_KEY must be set when ENV=prod")
            if self.on_vercel:
                # Every copy of the function must sign logins with the same key. For the test server,
                # derive it from the database address, which is itself secret. Set SECRET_KEY to override.
                self.secret_key = hashlib.sha256(f"gotrajet-session:{self.database_url}".encode()).hexdigest()
            else:
                self.secret_key = secrets.token_urlsafe(48)  # dev only: sessions reset on restart
        if self.database_url.startswith("sqlite:///") and not self.database_url.startswith("sqlite:////"):
            rel = self.database_url.removeprefix("sqlite:///")
            if rel != ":memory:" and not Path(rel).is_absolute():
                path = ROOT / rel
                path.parent.mkdir(parents=True, exist_ok=True)
                self.database_url = "sqlite:///" + path.as_posix()
        # Vercel gives the project's main address without the scheme (gotrajet.vercel.app).
        vercel_host = os.getenv("VERCEL_PROJECT_PRODUCTION_URL", "")
        self.public_url = os.getenv("PUBLIC_URL") or (f"https://{vercel_host}" if vercel_host else "http://127.0.0.1:8000")
        self.admin_email = os.getenv("ADMIN_EMAIL", "admin@gotrajet.test")
        # Online (prod or Vercel) the admin password must be chosen, never the well-known dev default.
        public = self.is_prod or self.on_vercel
        self.admin_password = os.getenv("ADMIN_PASSWORD", "" if public else "admin-gotrajet")
        # Traveller pricing: commission on each delivered parcel, monthly subscription,
        # fee when the traveller cancels a parcel they accepted, and a monthly cap on those cancellations.
        self.commission_rate = float(os.getenv("COMMISSION_RATE", "0.10"))
        self.monthly_fee_cents = int(float(os.getenv("TRAVELER_MONTHLY_FEE_MAD", "100")) * 100)
        self.cancel_fee_rate = float(os.getenv("TRAVELER_CANCEL_FEE_RATE", "0.02"))
        self.max_cancels_per_month = int(os.getenv("TRAVELER_MAX_CANCELS_PER_MONTH", "30"))
        self.insurance_fee_cents = int(float(os.getenv("INSURANCE_FEE_MAD", "10")) * 100)
        # Local e-commerce delivery (merchants → drivers → clients). Keep in sync with SHOP_PRICING in dist/js/shop.js.
        self.shop_commission_rate = float(os.getenv("SHOP_COMMISSION_RATE", "0.10"))
        self.shop_local_fee_cents = int(float(os.getenv("SHOP_LOCAL_FEE_MAD", "25")) * 100)
        self.shop_warehouse_fee_cents = int(float(os.getenv("SHOP_WAREHOUSE_FEE_MAD", "20")) * 100)
        self.shop_intercity_cents_per_km = int(float(os.getenv("SHOP_INTERCITY_MAD_PER_KM", "0.30")) * 100)
        self.shop_payout_hours = int(os.getenv("SHOP_PAYOUT_HOURS", "24"))
        # E-COM price cap (plafond): GOTRAJET's maximum for a request; travellers bid at or below it.
        # Illustrative scale, to be validated by GOTRAJET. Keep in sync with ECOM_SCALE in dist/js/ecom.js.
        self.ecom_local_base_cents = int(float(os.getenv("ECOM_LOCAL_BASE_MAD", "30")) * 100)
        self.ecom_local_cents_per_km = int(float(os.getenv("ECOM_LOCAL_MAD_PER_KM", "3")) * 100)
        self.ecom_national_base_cents = int(float(os.getenv("ECOM_NATIONAL_BASE_MAD", "40")) * 100)
        self.ecom_national_cents_per_km = int(float(os.getenv("ECOM_NATIONAL_MAD_PER_KM", "0.30")) * 100)
        self.ecom_free_kg = float(os.getenv("ECOM_FREE_KG", "5"))
        self.ecom_cents_per_extra_kg = int(float(os.getenv("ECOM_MAD_PER_EXTRA_KG", "2")) * 100)
        self.ecom_urgent_rate = float(os.getenv("ECOM_URGENT_RATE", "0.20"))
        self.ecom_max_detour_km = float(os.getenv("ECOM_MAX_DETOUR_KM", "30"))
        # Commission per market (spec §17: one rate or one per market). Unset = COMMISSION_RATE.
        self.ecom_commission_local = float(os.environ["ECOM_COMMISSION_LOCAL"]) if os.getenv("ECOM_COMMISSION_LOCAL") else None
        # Transport national (between cities): 5 % by default, decided by GOTRAJET on 26 November 2026.
        self.ecom_commission_national = float(os.getenv("ECOM_COMMISSION_NATIONAL") or "0.05")
        # Proof of delivery (spec §11, §17): the delivery code always; a photo too for fragile parcels and
        # parcels declared at or above this value (0 = photo always required, negative = never).
        self.ecom_photo_proof_min_value_cents = int(float(os.getenv("ECOM_PHOTO_PROOF_MIN_VALUE_MAD", "1000")) * 100)
        # Spec §9: after delivery, the client has this long to report a problem before the traveller is paid
        # (a dispute freezes the money until the team decides). 0 = paid at once.
        self.ecom_release_hours = float(os.getenv("ECOM_RELEASE_HOURS", "48"))
        # Price-cap coefficient per parcel category (§8). Editable from the admin panel like the values above.
        self.ecom_categories = {"documents": 0.8, "small": 1.0, "medium": 1.3, "large": 1.7, "fragile": 1.4,
                                "goods": 2.0, "pallet": 3.0}  # goods and pallet: commercial (B2B) requests
        self.cash_ttl_hours = int(os.getenv("CASH_TOPUP_TTL_HOURS", "48"))
        # Moving & logistics: companies and merchants pay for the directory's contacts (monthly Pro pass,
        # or one contact at a time); carriers agree to give Pro members a lower rate than their direct rate.
        self.logistics_pro_monthly_cents = int(float(os.getenv("LOGISTICS_PRO_MONTHLY_MAD", "199")) * 100)
        self.logistics_contact_fee_cents = int(float(os.getenv("LOGISTICS_CONTACT_FEE_MAD", "15")) * 100)
        self.logistics_pro_discount = float(os.getenv("LOGISTICS_PRO_DISCOUNT", "0.10"))
        self.logistics_pro_days = int(os.getenv("LOGISTICS_PRO_DAYS", "30"))
        self.require_verified_traveler = _bool("REQUIRE_VERIFIED_TRAVELER", True)
        self.payment_mode = os.getenv("PAYMENT_MODE", "sandbox")
        if self.is_prod and self.payment_mode == "sandbox":
            raise RuntimeError("PAYMENT_MODE=sandbox is not allowed when ENV=prod")
        self.cash_webhook_secret = os.getenv("CASH_WEBHOOK_SECRET") or (
            "" if self.is_prod
            # online test server: not guessable, so nobody can fake an agency payment from outside
            else hashlib.sha256(f"gotrajet-webhook:{self.secret_key}".encode()).hexdigest() if self.on_vercel
            else "dev-webhook-secret")
        self.sms_provider = os.getenv("SMS_PROVIDER", "console")
        self.twilio_sid = os.getenv("TWILIO_ACCOUNT_SID", "")
        self.twilio_token = os.getenv("TWILIO_AUTH_TOKEN", "")
        self.twilio_from = os.getenv("TWILIO_FROM", "")
        self.wati_endpoint = os.getenv("WATI_API_ENDPOINT", "").rstrip("/")
        self.wati_token = os.getenv("WATI_API_TOKEN", "")
        # E-mail (password reset links): console (printed in the server log) or smtp. With Gmail: SMTP_HOST=smtp.gmail.com,
        # SMTP_PORT=587, SMTP_USER=the Gmail address, SMTP_PASSWORD=an app password (Google account → Security → App passwords).
        self.smtp_host = os.getenv("SMTP_HOST", "")
        self.smtp_port = int(os.getenv("SMTP_PORT") or "587")
        self.smtp_user = os.getenv("SMTP_USER", "")
        self.smtp_password = os.getenv("SMTP_PASSWORD", "")
        self.email_from = os.getenv("EMAIL_FROM") or (f"GOTRAJET <{self.smtp_user}>" if self.smtp_user else "GOTRAJET <no-reply@gotrajet.ma>")
        self.email_provider = os.getenv("EMAIL_PROVIDER") or ("smtp" if self.smtp_host else "console")
        # On Vercel only /tmp is writable (and it is wiped when a copy of the function stops).
        upload = Path(os.getenv("UPLOAD_DIR") or ("/tmp/gotrajet-uploads" if self.on_vercel else "backend/data/uploads"))
        self.upload_dir = upload if upload.is_absolute() else ROOT / upload
        self.upload_dir.mkdir(parents=True, exist_ok=True)
        # Cloudflare: read the visitor's IP from CF-Connecting-IP (only when the server is reachable
        # through Cloudflare alone, see docs/security.md), and Turnstile anti-robot check.
        self.trust_cloudflare = _bool("TRUST_CLOUDFLARE", False)
        self.turnstile_site_key = os.getenv("TURNSTILE_SITE_KEY", "")
        self.turnstile_secret = os.getenv("TURNSTILE_SECRET_KEY", "")
        # Admin protection
        self.admin_require_2fa = _bool("ADMIN_REQUIRE_2FA", self.is_prod)
        self.admin_allowed_ips = [ip.strip() for ip in os.getenv("ADMIN_ALLOWED_IPS", "").split(",") if ip.strip()]
        # Extra trusted origins for browser requests (the site's own address is always allowed)
        self.allowed_origins = {o.strip().rstrip("/") for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()}
        self.allowed_origins.add(self.public_url.rstrip("/"))
        self.max_body_bytes = 6 * 1024 * 1024
        self.site_dir = ROOT / "dist"
        self.admin_dir = ROOT / "backend" / "admin"
        self.session_days = 7

    @property
    def sandbox(self) -> bool:
        return self.payment_mode == "sandbox"


settings = Settings()
