"""Password, sessions and limits of login attempts. Everything except the password hash lives in memory."""
import base64
import hashlib
import hmac
import ipaddress
import os
import secrets
import socket
import threading
import time
import unicodedata

SESSION_IDLE = 12 * 3600
SESSION_MAX = 7 * 86400


# --- password: "scrypt$N$r$p$salt$hash" (base64), only this hash is stored ---

def make_hash(password: str) -> str:
    salt, n, r, p = secrets.token_bytes(16), 2 ** 15, 8, 3
    return '$'.join(['scrypt', str(n), str(r), str(p), base64.b64encode(salt).decode(),
                     base64.b64encode(derive(password, salt, n, r, p)).decode()])


def derive(password: str, salt: bytes, n: int, r: int, p: int) -> bytes:
    # NFC: the same letters typed on a phone and on a Mac give the same bytes
    data = unicodedata.normalize('NFC', password).encode('utf-8', 'surrogatepass')
    return hashlib.scrypt(data, salt=salt, n=n, r=r, p=p, maxmem=64 * 1024 * 1024, dklen=32)


def parse_hash(text: str):
    """The parts of a strong enough hash, or None: then nobody can log in."""
    try:
        kind, n, r, p, salt, key = text.strip().split('$')
        n, r, p = int(n), int(r), int(p)
        salt, key = base64.b64decode(salt, validate=True), base64.b64decode(key, validate=True)
    except ValueError:
        return None
    if kind != 'scrypt' or n != 2 ** 15 or r != 8 or not 3 <= p <= 8 or len(salt) < 16 or len(key) != 32:
        return None
    return salt, n, r, p, key


class Password:
    """Reads the hash at every use, so a changed password works at once."""

    def __init__(self, path: str):
        self.path = path
        self.one = threading.Semaphore(1)  # 32 MB per check: one at a time

    def stored(self) -> str:
        try:
            with open(self.path, encoding='ascii') as f:
                text = f.read(1000).strip()
        except (OSError, ValueError):
            return ''
        return text if parse_hash(text) else ''

    def check(self, password: str):
        """The id of the matching password, or None. Raises TimeoutError when too many wait."""
        text = self.stored()
        if not text or not password or len(password) > 200:
            return None
        salt, n, r, p, key = parse_hash(text)
        if not self.one.acquire(timeout=5):
            raise TimeoutError
        try:
            return fingerprint(text) if hmac.compare_digest(derive(password, salt, n, r, p), key) else None
        finally:
            self.one.release()


def fingerprint(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


# --- sessions ---

class Sessions:
    def __init__(self):
        self.all, self.lock = {}, threading.Lock()

    @staticmethod
    def key(token: str) -> str:
        return hashlib.sha256(token.encode('utf-8', 'surrogatepass')).hexdigest()

    def start(self, password_id: str) -> str:
        token, t = secrets.token_urlsafe(32), time.time()
        with self.lock:
            self.all = dict(list(self.all.items())[-19:])
            self.all[self.key(token)] = {'csrf': secrets.token_urlsafe(32), 'start': t, 'seen': t, 'password': password_id}
        return token

    def get(self, token: str, password_id: str):
        t = time.time()
        with self.lock:
            s = self.all.get(self.key(token))
            if not s:
                return None
            # a changed or removed password ends all sessions
            if t - s['seen'] > SESSION_IDLE or t - s['start'] > SESSION_MAX or s['password'] != password_id:
                del self.all[self.key(token)]
                return None
            s['seen'] = t
            return s

    def end(self, token: str):
        with self.lock:
            self.all.pop(self.key(token), None)


# --- who asks, and how often ---

class Proxy:
    """The visitor's address. X-Forwarded-For counts only when the connection comes from the proxy."""

    def __init__(self, names: str):
        self.nets, self.hosts = [], []
        for n in names.replace(',', ' ').split():
            try:
                self.nets.append(ipaddress.ip_network(n))
            except ValueError:
                self.hosts.append(n)
        self.known, self.asked = set(), None

    def trusted(self, ip) -> bool:
        if any(ip in n for n in self.nets if n.version == ip.version):
            return True
        # the name is asked again every minute, or after 5 seconds for an unknown address (Caddy restarted)
        age = time.monotonic() - self.asked if self.asked is not None else 1e9
        if self.hosts and age > (60 if ip in self.known else 5):
            found = set()
            for h in self.hosts:
                try:
                    found |= {address(a[4][0]) for a in socket.getaddrinfo(h, None, type=socket.SOCK_STREAM)}
                except OSError:
                    pass
            self.known, self.asked = found, time.monotonic()
        return ip in self.known

    def visitor(self, peer: str, forwarded: str):
        ip = address(peer)
        if ip is not None and forwarded and self.trusted(ip):
            # the last address is the one that the proxy added
            return address(forwarded.split(',')[-1].strip()) or ip
        return ip


def address(text: str):
    try:
        ip = ipaddress.ip_address(text.split('%')[0])
    except ValueError:
        return None
    return getattr(ip, 'ipv4_mapped', None) or ip


class Attempts:
    """
    Failed logins in 15 minutes: 5 for one IPv4 address or IPv6 /64 (one home has the whole /64),
    20 for an IPv6 /48 (one customer of a hosting company can have all of it).
    """
    WINDOW = 15 * 60
    KEYS = 20000

    def __init__(self):
        self.all, self.lock = {}, threading.Lock()

    @staticmethod
    def keys(ip) -> list:
        if ip is None:
            return [('?', 5)]
        if ip.version == 4:
            return [(str(ip), 5)]
        return [(str(ipaddress.ip_network((ip, 64), strict=False)), 5), (str(ipaddress.ip_network((ip, 48), strict=False)), 20)]

    def take(self, ip) -> bool:
        """Counts an attempt before the password is checked, so parallel ones do not slip through."""
        t = time.monotonic()
        with self.lock:
            if len(self.all) > self.KEYS:
                self.all = dict(sorted(self.all.items(), key=lambda x: x[1][-1])[-self.KEYS // 2:])
            keys = [(k, n, [x for x in self.all.get(k, []) if x > t - self.WINDOW]) for k, n in self.keys(ip)]
            if any(len(x) >= n for _, n, x in keys):
                return False
            for k, _, x in keys:
                self.all[k] = x + [t]
            return True

    def give_back(self, ip):
        """The last attempt does not count."""
        with self.lock:
            for k, _ in self.keys(ip):
                self.all[k] = self.all.get(k, [])[:-1]
                if not self.all[k]:
                    del self.all[k]

    def forget(self, ip):
        """A finished login: this visitor starts from zero."""
        with self.lock:
            for k, _ in self.keys(ip):
                self.all.pop(k, None)


if __name__ == '__main__':
    # Makes the hash for the secret file: the password comes on standard input, only the hash is printed.
    import sys
    given = sys.stdin.read().rstrip('\r\n')
    if len(given) < 14:
        sys.exit('Hasło musi mieć co najmniej 14 znaków.')
    print(make_hash(given))
