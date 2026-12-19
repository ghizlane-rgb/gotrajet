"""Forgotten password: the reset link is sent to the account's e-mail (Gmail or any SMTP provider).
Run: python -m pytest backend/tests -q"""
import re
import smtplib

# test_api must be imported first: it points the app at a temporary database before the settings load.
from .test_api import client, register, server  # noqa: F401, I001

from backend.app import messaging  # noqa: E402
from backend.app.config import settings  # noqa: E402
from backend.app.security import limiter  # noqa: E402


def last_mail_to(email):
    return next(m for m in reversed(messaging.email_outbox) if m["to"] == email)


def test_reset_link_by_email(server):
    register("Salma Idrissi", "salma.reset@gmail.com", "+212600071001")
    limiter.reset()
    sent = len(messaging.email_outbox)
    r = client().post("/api/auth/password/forgot", json={"email": "Salma.Reset@Gmail.com", "lang": "fr"})
    assert r.status_code == 200 and r.json()["ok"]
    mail = last_mail_to("salma.reset@gmail.com")
    assert len(messaging.email_outbox) == sent + 1
    assert "mot de passe" in mail["subject"] and "Bonjour Salma" in mail["text"]
    token = re.search(r"#reset/([\w-]+)", mail["text"]).group(1)
    # the link in the e-mail sets a new password, once
    assert client().post("/api/auth/password/reset", json={"token": token, "password": "Nouveau-mdp-2026"}).status_code == 200
    assert client().post("/api/auth/password/reset", json={"token": token, "password": "Encore-un-2026"}).json()["detail"] == "link_expired"
    c = client()
    assert c.post("/api/auth/login", json={"email": "salma.reset@gmail.com", "password": "Nouveau-mdp-2026"}).status_code == 200


def test_reset_email_language_and_privacy(server):
    register("Omar B", "omar.reset@gmail.com", "+212600071002")
    limiter.reset()
    client().post("/api/auth/password/forgot", json={"email": "omar.reset@gmail.com", "lang": "ar"})
    assert "كلمة مرور" in last_mail_to("omar.reset@gmail.com")["subject"]
    # unknown address: same answer, nothing sent
    sent = len(messaging.email_outbox)
    r = client().post("/api/auth/password/forgot", json={"email": "nobody@gmail.com"})
    assert r.status_code == 200 and r.json()["ok"] and "devToken" not in r.json()
    assert len(messaging.email_outbox) == sent
    # at most 3 e-mails per address and hour
    c = client()  # client() resets the limiter, so one client for the whole series
    for _ in range(3):
        assert c.post("/api/auth/password/forgot", json={"email": "omar.reset@gmail.com"}).status_code == 200
    assert c.post("/api/auth/password/forgot", json={"email": "omar.reset@gmail.com"}).status_code == 429
    limiter.reset()


class FakeSMTP:
    sent: list = []

    def __init__(self, host, port, timeout=None, **kw):
        self.host, self.port, self.log = host, port, []

    def starttls(self, context=None):
        self.log.append("starttls")

    def login(self, user, password):
        self.log.append(("login", user))

    def send_message(self, msg):
        FakeSMTP.sent.append((self.host, self.port, self.log, msg))

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def test_smtp_gmail(monkeypatch):
    for k, v in {"email_provider": "smtp", "smtp_host": "smtp.gmail.com", "smtp_port": 587,
                 "smtp_user": "gotrajet.app@gmail.com", "smtp_password": "app-password",
                 "email_from": "GOTRAJET <gotrajet.app@gmail.com>"}.items():
        monkeypatch.setattr(settings, k, v)
    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    FakeSMTP.sent.clear()
    assert messaging.send_email("client@gmail.com", "Sujet", "Texte", "<p>Texte</p>")
    host, port, log, msg = FakeSMTP.sent[0]
    assert (host, port) == ("smtp.gmail.com", 587) and log == ["starttls", ("login", "gotrajet.app@gmail.com")]
    assert msg["To"] == "client@gmail.com" and "gotrajet.app@gmail.com" in msg["From"]
    assert [p.get_content_type() for p in msg.iter_parts()] == ["text/plain", "text/html"]

    def broken(*a, **kw):
        raise smtplib.SMTPAuthenticationError(535, b"bad credentials")
    monkeypatch.setattr(smtplib, "SMTP", broken)
    assert messaging.send_email("client@gmail.com", "Sujet", "Texte") is False  # logged, never raises


def test_reset_link_never_shown_online(server, monkeypatch):
    register("Nadia K", "nadia.reset@gmail.com", "+212600071003")
    limiter.reset()
    assert "devToken" in client().post("/api/auth/password/forgot", json={"email": "nadia.reset@gmail.com"}).json()  # local
    monkeypatch.setattr(settings, "on_vercel", True)  # shared test server: only the e-mail carries the link
    r = client().post("/api/auth/password/forgot", json={"email": "nadia.reset@gmail.com"})
    assert r.status_code == 200 and "devToken" not in r.json()
    assert "#reset/" in last_mail_to("nadia.reset@gmail.com")["text"]
