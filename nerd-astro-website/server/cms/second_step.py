"""
Second step of the login: a 6-digit code sent to the owner by e-mail.

The secret file CMS_MAIL_FILE turns it on: {"adres": "owner's address", "haslo": "password of the sender's mailbox"}.
  no file        the step is off, the password alone opens the CMS, and the CMS says so
  a good file    the step is required
  a broken file  the step is required and no mail can be sent: never a silent way around
Everything else lives in memory: a restart forgets the started logins, not the rule.

When mail does not work: "python awaria.py" in the container prints a code that replaces the one from the mail.
"""
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import smtplib
import socket
import ssl
import threading
import time
from base64 import b64encode
from datetime import datetime
from email.message import EmailMessage
from email.utils import format_datetime, make_msgid
from zoneinfo import ZoneInfo

log = logging.getLogger('cms')

CODE_LIFE = 10 * 60
TRIES = 5
PAUSE = 60               # seconds between two mails, for everybody together: there is one mailbox
PER_VISITOR = 5          # mails in an hour for one visitor
OVERALL = 10             # mails in an hour altogether
PENDING_LIFE = 30 * 60
SMTP_TIMEOUT = 8
EMERGENCY = os.path.join(os.environ.get('CMS_TMP', '/tmp'), 'awaria')


class MailError(Exception):
    """str(e) is a message for the owner, without the address and without the server's answer."""


class Mail:
    def __init__(self, path: str, host: str, user: str, relay: str):
        self.path, self.user = path, user
        self.host, _, self.port = host.partition(':')   # the name in the TLS certificate
        self.relay = relay                              # where the connection goes, when it is not the host itself

    def settings(self):
        """None when the second step is off, otherwise (address, password); ('', '') for a broken file."""
        if not os.path.lexists(self.path):
            return None
        try:
            with open(self.path, encoding='utf-8') as f:
                d = json.load(f)
            address, password = d['adres'], d['haslo']
            if self.user and re.fullmatch(r'[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+', address) and type(password) is str and password:
                return address, password
        except (OSError, ValueError, KeyError, TypeError):
            pass
        return '', ''

    def masked(self) -> str:
        address = (self.settings() or ('', ''))[0]
        return f'{address[0]}***@{address.split("@")[1]}' if address else ''

    def send_code(self, code: str):
        address, password = self.settings() or ('', '')
        if not address:
            raise MailError('ustawienia poczty na serwerze są uszkodzone')
        t = datetime.now(ZoneInfo('Europe/Warsaw'))
        m = EmailMessage()
        m['From'], m['To'] = f'CMS Nerd Astro <{self.user}>', address
        m['Subject'] = 'Kod logowania do CMS'
        m['Date'], m['Message-ID'] = format_datetime(t), make_msgid(domain=self.user.split('@')[-1])
        m['Auto-Submitted'] = 'auto-generated'
        m.set_content(
            f'Kod logowania do CMS miejscówek: {code}\n\n'
            f'Próba logowania: {t:%d.%m.%Y, %H:%M} (czas polski).\n'
            'Kod działa 10 minut i tylko w przeglądarce, w której podano hasło.\n\n'
            'To nie Ty? Nikomu nie podawaj kodu. Ktoś zna hasło do CMS, więc ustaw nowe skryptem klucz-cms.\n')
        try:
            # checks the certificate and the name of the mail server, so the relay sees only encrypted data
            with Connection(self.host, int(self.port or 465), self.relay) as s:
                s.ehlo_or_helo_if_needed()
                answer, _ = s.docmd('AUTH', 'PLAIN ' + b64encode(f'\0{self.user}\0{password}'.encode()).decode())
                if answer != 235:
                    raise smtplib.SMTPAuthenticationError(answer, b'')
                s.send_message(m)
        except ssl.SSLCertVerificationError as e:
            raise self.failed(e, 'certyfikat serwera poczty się nie zgadza') from None
        except smtplib.SMTPAuthenticationError as e:
            raise self.failed(e, 'serwer poczty nie przyjął hasła skrzynki') from None
        except (smtplib.SMTPResponseException, smtplib.SMTPRecipientsRefused) as e:
            raise self.failed(e, 'serwer poczty odmówił wysłania') from None
        except (OSError, smtplib.SMTPException, ValueError) as e:
            raise self.failed(e, 'nie ma połączenia z serwerem poczty') from None

    @staticmethod
    def failed(e, text: str) -> MailError:
        # the type only: the server's answer may hold the address
        log.error('login code not sent: %s %s', type(e).__name__, getattr(e, 'smtp_code', ''))
        return MailError(text)


class Connection(smtplib.SMTP_SSL):
    def __init__(self, host: str, port: int, relay: str):
        self.relay = relay.rsplit(':', 1) if relay else None
        super().__init__(host, port, timeout=SMTP_TIMEOUT, context=ssl.create_default_context(), local_hostname='cms')

    def _get_socket(self, host, port, timeout):
        target = (self.relay[0], int(self.relay[1])) if self.relay else (host, port)
        sock = socket.create_connection(target, timeout)
        try:
            return self.context.wrap_socket(sock, server_hostname=host)
        except BaseException:
            sock.close()
            raise


class SecondStep:
    """Logins that wait for the code. The key is the cookie of the browser that gave the password."""

    def __init__(self, mail: Mail):
        self.mail, self.lock, self.secret = mail, threading.Lock(), secrets.token_bytes(32)
        self.waiting, self.sent = {}, []    # sent: (when, visitor) of the last hour

    def mac(self, browser: str, code: str) -> bytes:
        return hmac.digest(self.secret, f'{browser}|{code}'.encode('utf-8', 'surrogatepass'), 'sha256')

    @staticmethod
    def key(browser: str) -> str:
        return hashlib.sha256(browser.encode('utf-8', 'surrogatepass')).hexdigest()

    def find(self, browser: str, login_id: str):
        """Called with the lock held."""
        p = self.waiting.get(self.key(browser))
        if p and (time.monotonic() - p['start'] > PENDING_LIFE or p['login'] != login_id):
            del self.waiting[self.key(browser)]
            p = None
        return p

    def begin(self, browser: str, login_id: str, visitor: str):
        """The password was right: waits for a code and sends one, unless this browser has a fresh one."""
        with self.lock:
            p = self.find(browser, login_id)
            if not p:
                self.waiting = dict(list(self.waiting.items())[-19:])
                p = self.waiting[self.key(browser)] = {'login': login_id, 'mac': None, 'until': 0, 'tries': 0, 'sent': None, 'note': ''}
            p['start'] = time.monotonic()
            fresh = p['mac'] and p['until'] - time.monotonic() > CODE_LIFE - PAUSE and p['tries'] < TRIES
        if not fresh:
            self.send(browser, login_id, visitor)

    def send(self, browser: str, login_id: str, visitor: str) -> bool:
        """Sends a new code; the old one stops working. The result is in state()."""
        t = time.monotonic()
        with self.lock:
            p = self.find(browser, login_id)
            if not p:
                return False
            self.sent = [x for x in self.sent if x[0] > t - 3600]
            if self.sent and self.sent[-1][0] > t - PAUSE:
                p['note'] = 'pause'
                return True
            if len(self.sent) >= OVERALL or sum(v == visitor for _, v in self.sent) >= PER_VISITOR:
                p['note'] = 'limit'
                return True
            self.sent.append((t, visitor))      # counted before sending, so parallel requests send one mail
            code = f'{secrets.randbelow(10 ** 6):06d}'
            p.update(mac=self.mac(browser, code), until=t + CODE_LIFE, tries=0, sent=time.time(), note='')
        try:
            self.mail.send_code(code)
        except MailError as e:
            with self.lock:
                p.update(mac=None, sent=None, note=str(e))
        return True

    def state(self, browser: str, login_id: str):
        """What the page may show, or None when this browser has not given the password."""
        with self.lock:
            p = self.find(browser, login_id)
            if not p:
                return None
            shown = {'sent': p['sent'] if p['mac'] else None, 'note': p['note']}
            if p['note'] == 'pause':
                p['note'] = ''  # true only now
            return shown

    def check(self, browser: str, login_id: str, code: str) -> bool:
        """True once for the right code. A wrong, old, used and overused code all look the same."""
        with self.lock:
            p = self.find(browser, login_id)
            if not p:
                return False
            p['tries'] += 1
            same = hmac.compare_digest(self.mac(browser, code), p['mac'] or bytes(32))
            good = same and p['tries'] <= TRIES and time.monotonic() < p['until']
            if not good and p['tries'] <= TRIES:
                good = take_emergency(code)
            if good:
                del self.waiting[self.key(browser)]
            return good


# --- emergency code: made by awaria.py in the same container, kept in its memory disk ---

def make_emergency() -> str:
    code, salt = f'{secrets.randbelow(10 ** 6):06d}', secrets.token_hex(32)
    tmp = EMERGENCY + '.new'
    if os.path.lexists(tmp):
        os.unlink(tmp)
    with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as f:
        json.dump({'salt': salt, 'mac': emergency_mac(salt, code), 'until': time.time() + CODE_LIFE, 'tries': 0}, f)
    os.replace(tmp, EMERGENCY)
    return code


def emergency_mac(salt: str, code: str) -> str:
    return hashlib.scrypt(code.encode('utf-8', 'surrogatepass'), salt=salt.encode(), n=2 ** 14, r=8, p=1).hex()


def take_emergency(code: str) -> bool:
    """Single use and 5 tries altogether. Called with the lock of SecondStep held."""
    try:
        with open(EMERGENCY, encoding='ascii') as f:
            d = json.load(f)
        os.unlink(EMERGENCY)    # first: whatever happens next, it does not work twice
        if time.time() > d['until']:
            return False
        if hmac.compare_digest(emergency_mac(d['salt'], code), d['mac']):
            log.warning('login with an emergency code')
            return True
        d['tries'] += 1
        if d['tries'] < TRIES:
            with open(os.open(EMERGENCY, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as f:
                json.dump(d, f)
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return False
