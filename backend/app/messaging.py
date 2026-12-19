"""Outgoing SMS / WhatsApp and e-mail.

SMS_PROVIDER:
console  prints to the server log (development; nothing is sent)
twilio   SMS through the Twilio REST API (needs an account and a sender number)
wati     WhatsApp through Wati (needs approved message templates in the Wati dashboard)

EMAIL_PROVIDER:
console  prints to the server log (development; nothing is sent)
smtp     any SMTP server, e.g. Gmail (smtp.gmail.com:587 with an app password), Brevo, Mailjet, SES
"""
import logging
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr, make_msgid, parseaddr

import httpx

from .config import settings

log = logging.getLogger("gotrajet.messaging")
outbox: list[dict] = []  # last messages, kept for tests and the dev console


def send_sms(phone: str, text: str, template: str = "", params: list[str] | None = None) -> bool:
    record = {"to": phone, "text": text, "provider": settings.sms_provider}
    outbox.append(record)
    del outbox[:-200]
    provider = settings.sms_provider
    try:
        if provider == "twilio":
            r = httpx.post(
                f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_sid}/Messages.json",
                data={"To": phone, "From": settings.twilio_from, "Body": text},
                auth=(settings.twilio_sid, settings.twilio_token),
                timeout=10,
            )
            r.raise_for_status()
        elif provider == "wati":
            # WhatsApp business messages must use a template approved by Meta.
            r = httpx.post(
                f"{settings.wati_endpoint}/api/v1/sendTemplateMessage",
                params={"whatsappNumber": phone.replace("+", "").replace(" ", "")},
                headers={"Authorization": f"Bearer {settings.wati_token}"},
                json={
                    "template_name": template or "gotrajet_update",
                    "broadcast_name": template or "gotrajet_update",
                    "parameters": [{"name": str(i + 1), "value": v} for i, v in enumerate(params or [text])],
                },
                timeout=10,
            )
            r.raise_for_status()
        else:
            log.warning("[SMS console] to %s: %s", phone, text)
        return True
    except httpx.HTTPError as exc:  # never break the user's action because an SMS failed
        log.error("SMS to %s failed via %s: %s", phone, provider, exc)
        return False


email_outbox: list[dict] = []  # last e-mails, kept for tests and the dev console


def send_email(to: str, subject: str, text: str, html: str | None = None) -> bool:
    """Send one e-mail. Never raises: a failed e-mail must not break the user's action (it is logged)."""
    record = {"to": to, "subject": subject, "text": text, "provider": settings.email_provider}
    email_outbox.append(record)
    del email_outbox[:-200]
    if settings.email_provider != "smtp":
        log.warning("[E-mail console] to %s: %s\n%s", to, subject, text)
        return True
    msg = EmailMessage()
    name, addr = parseaddr(settings.email_from)
    msg["From"] = formataddr((name or "GOTRAJET", addr or settings.smtp_user))
    msg["To"] = to
    msg["Subject"] = subject
    msg["Message-ID"] = make_msgid(domain=(addr or settings.smtp_user or "gotrajet.ma").split("@")[-1])
    msg.set_content(text)
    if html:
        msg.add_alternative(html, subtype="html")
    try:
        context = ssl.create_default_context()
        if settings.smtp_port == 465:
            server = smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=15, context=context)
        else:
            server = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15)
            server.starttls(context=context)
        with server:
            if settings.smtp_user:
                server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(msg)
        return True
    except (smtplib.SMTPException, OSError) as exc:
        log.error("E-mail to %s failed via SMTP %s: %s", to, settings.smtp_host, exc)
        return False
