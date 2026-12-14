"""
CMS of the spots map: one person approves, edits and removes spots. Server-rendered, in Polish.

Settings (environment):
  CMS_PATH           path of the CMS, for example /sirilapp/nerd-astro-cms
  CMS_ORIGIN         address in the browser, for example https://nerdlife.pl
  CMS_PROXY          name or network of the proxy whose X-Forwarded-For counts, for example caddy
  CMS_PASSWORD_FILE  file with the password hash (see security.py). Without it nobody can log in.
  CMS_MAIL_FILE      file that turns on the second step of the login (see second_step.py)
  CMS_SMTP_HOST      mail server with TLS, for example ssl0.ovh.net:465; CMS_SMTP_USER is the sender
  CMS_SMTP_RELAY     host:port where the connection goes instead: this container has no internet
  CMS_DATA, CMS_PHOTOS   data and photos of the spots service
  CMS_SITE           address of the public map
"""
import hmac
import logging
import math
import os
import random
import re
import secrets
from datetime import datetime
from functools import wraps
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from flask import Flask, Response, abort, g, redirect, render_template, request, url_for

import store as data
from second_step import Mail, SecondStep
from security import Attempts, Password, Proxy, Sessions, fingerprint

env = os.environ.get
PATH = '/' + env('CMS_PATH', '/sirilapp/nerd-astro-cms').strip('/')
ORIGIN = env('CMS_ORIGIN', 'https://nerdlife.pl').rstrip('/')
SITE = env('CMS_SITE', 'https://nerdlife.pl/sirilapp/nerd-astro/pl/map/')
COOKIE = '__Secure-miejscowki'  # browsers accept this name only over HTTPS
BROWSER = '__Secure-miejscowki-krok'  # ties the code to the browser that gave the password
TILES = 'https://tile.openstreetmap.org'
CSP = ("default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self' " + TILES +
       "; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")

log = logging.getLogger('cms')
app = Flask(__name__)
app.config.update(MAX_CONTENT_LENGTH=64 * 1024, MAX_FORM_PARTS=50)
app.jinja_env.trim_blocks = app.jinja_env.lstrip_blocks = True
spots = data.Store(env('CMS_DATA', '/data/data'), env('CMS_PHOTOS', '/data/photos'))
password = Password(env('CMS_PASSWORD_FILE', '/run/cms/haslo'))
mail = Mail(env('CMS_MAIL_FILE', '/run/cms/poczta'), env('CMS_SMTP_HOST', 'ssl0.ovh.net:465'), env('CMS_SMTP_USER', ''), env('CMS_SMTP_RELAY', ''))
second = SecondStep(mail)
sessions, attempts, proxy = Sessions(), Attempts(), Proxy(env('CMS_PROXY', ''))

STATE_NAMES = {'waiting': 'Czekają', 'published': 'Na mapie', 'rejected': 'Odrzucone', 'bin': 'Kosz'}
# action: (from which states, to which state, message)
ACTIONS = {
    'zatwierdz': (('waiting', 'rejected'), 'published', 'publish'),
    'odrzuc': (('waiting',), 'rejected', 'reject'),
    'wycofaj': (('published',), 'waiting', 'unpublish'),
    'do-czekajacych': (('rejected', 'bin'), 'waiting', 'restore'),
    'usun': (('waiting', 'published', 'rejected'), 'bin', 'bin'),
}
DONE = {
    'publish': 'Opublikowano na mapie', 'reject': 'Odrzucono', 'unpublish': 'Wycofano z mapy', 'edit': 'Zapisano zmiany',
    'restore': 'Przywrócono do czekających', 'bin': 'Przeniesiono do kosza', 'purge': 'Usunięto na zawsze',
    'expired': 'Usunięto z kosza po 30 dniach', 'same': 'Nic się nie zmieniło',
    'exact': 'Przywrócono dokładną pozycję',
}
FIELDS = {'name': 'Dodał(a)', 'place': 'Nazwa miejsca', 'target': 'Na zdjęciu', 'note': 'Notatka', 'bortle': 'Bortle', 'sqm': 'SQM',
          'lat': 'Szerokość', 'lng': 'Długość'}


# --- every request ---

def login_id(current: str) -> str:
    """Sessions and started logins hold only for this password and these rules: turning the second step on ends the old ones."""
    m = mail.settings()
    return fingerprint(f'{current}|{"off" if m is None else m[0] or "broken"}')


@app.before_request
def guard():
    g.session = None
    token, current = request.cookies.get(COOKIE, ''), password.stored()
    if token and current:
        g.session = sessions.get(token, login_id(current))
    if request.method not in ('GET', 'HEAD', 'OPTIONS'):
        if request.headers.get('Origin') != ORIGIN:
            return problem('Formularz przyszedł z innej strony. Otwórz CMS jeszcze raz.', 403)
        if g.session and request.endpoint not in ('login', 'code'):
            if not hmac.compare_digest(request.form.get('csrf', '').encode('utf-8', 'replace'), g.session['csrf'].encode()):
                return problem('Formularz stracił ważność. Wróć, odśwież stronę i spróbuj ponownie.', 403)


@app.after_request
def headers(r: Response):
    r.headers['Content-Security-Policy'] = CSP
    r.headers['X-Content-Type-Options'] = 'nosniff'
    r.headers['X-Frame-Options'] = 'DENY'
    r.headers['X-Robots-Tag'] = 'noindex, nofollow'
    # OpenStreetMap refuses tiles without a referrer; only the domain is sent, never the path
    r.headers['Referrer-Policy'] = 'strict-origin'
    r.headers['Cross-Origin-Opener-Policy'] = 'same-origin'
    r.headers['Cross-Origin-Resource-Policy'] = 'same-origin'
    r.headers['Permissions-Policy'] = 'camera=(), microphone=(), geolocation=()'
    r.headers['Cache-Control'] = 'no-cache' if request.endpoint == 'static' else 'no-store'
    return r


def private(view):
    @wraps(view)
    def inner(*a, **k):
        return view(*a, **k) if g.session else redirect(url_for('login'), 303)
    return inner


def problem(text: str, code: int):
    return render_template('problem.html', text=text), code


@app.errorhandler(data.StoreError)
def store_error(e):
    return problem(str(e), 503)


@app.errorhandler(404)
def not_found(_):
    return problem('Nie ma takiej strony albo wpis został już usunięty.', 404)


@app.errorhandler(400)
@app.errorhandler(405)
@app.errorhandler(413)
def bad_request(e):
    return problem('Nieprawidłowe zapytanie.', e.code)


@app.errorhandler(500)
def broken(_):
    return problem('Coś poszło nie tak. Szczegóły są w dzienniku serwera.', 500)


# --- helpers for templates ---

@app.template_filter('when')
def when(value) -> str:
    try:
        return datetime.fromisoformat(str(value)).astimezone(ZoneInfo('Europe/Warsaw')).strftime('%d.%m.%Y, %H:%M')
    except (ValueError, OverflowError):
        return 'brak daty'


def number(value):
    return float(value) if type(value) in (int, float) and math.isfinite(value) else None


@app.template_global()
def title(spot) -> str:
    return str(spot.get('place') or spot.get('name') or 'Bez nazwy')


@app.template_global()
def static_map(spot, zoom=13, width=720, height=400):
    """OpenStreetMap tiles around the spot, for an SVG without scripts and inline styles."""
    lat, lng = number(spot.get('lat')), number(spot.get('lng'))
    if lat is None or lng is None or abs(lat) > 85 or abs(lng) > 180:
        return None
    size = 256 * 2 ** zoom
    x = (lng + 180) / 360 * size
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * size
    left, top = x - width / 2, y - height / 2
    tiles = [{'url': f'{TILES}/{zoom}/{i}/{j}.png', 'x': round(i * 256 - left, 1), 'y': round(j * 256 - top, 1)}
             for i in range(int(left // 256), int((left + width) // 256) + 1)
             for j in range(int(top // 256), int((top + height) // 256) + 1)]
    return {'tiles': tiles, 'w': width, 'h': height, 'lat': lat, 'lng': lng, 'zoom': zoom}


@app.template_global()
def star_sky(spot_id: str) -> dict:
    """Numbers for a drawn sky of a spot without a photo: the same id gives the same stars."""
    rnd = random.Random(str(spot_id))
    a, b = rnd.randrange(130, 155), rnd.randrange(135, 160)
    return {'stars': [(rnd.randrange(320), rnd.randrange(150), rnd.randrange(5, 14) / 10) for _ in range(46)],
            'hill': f'M0 {a}Q80 {a - 28} 160 {b}T320 {a}V180H0z'}


@app.context_processor
def common():
    done = DONE.get(request.args.get('ok', ''))
    return {'csrf': g.session['csrf'] if g.get('session') else '', 'logged': bool(g.get('session')), 'done': done,
            'one_step': bool(g.get('session')) and mail.settings() is None, 'names': STATE_NAMES, 'actions': DONE, 'fields': FIELDS, 'site': SITE, 'bin_days': data.BIN_DAYS}


# --- login ---

def visitor():
    return proxy.visitor(request.remote_addr or '', request.headers.get('X-Forwarded-For', ''))


def login_page(error: str = '', code: int = 200):
    r = app.make_response(render_template('login.html', ready=bool(password.stored()), error=error))
    r.status_code = code
    if not browser_id():
        cookie(r, BROWSER, secrets.token_urlsafe(32), 3600)
    return r


def browser_id() -> str:
    """Given with the form already, so a double click on the button is one login and one mail."""
    b = request.cookies.get(BROWSER, '')
    return b if re.fullmatch(r'[A-Za-z0-9_-]{43}', b) else ''


def cookie(r: Response, name: str, value: str, age: int):
    r.set_cookie(name, value, max_age=age, path=PATH.rstrip('/') + '/', secure=True, httponly=True, samesite='Strict')


def let_in(ip, who: str) -> Response:
    attempts.forget(ip)
    sessions.end(request.cookies.get(COOKIE, ''))
    r = redirect(url_for('listing'), 303)
    cookie(r, COOKIE, sessions.start(who), 7 * 86400)
    r.delete_cookie(BROWSER, path=PATH.rstrip('/') + '/', secure=True, httponly=True, samesite='Strict')
    return r


@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method != 'POST':  # HEAD must not count as a login attempt
        return redirect(url_for('listing'), 303) if g.session else login_page()
    if not password.stored():
        return login_page(code=503)
    ip = visitor()
    if not attempts.take(ip):
        return login_page('Za dużo prób. Spróbuj ponownie za 15 minut.', 429)
    try:
        match = password.check(request.form.get('haslo', ''))
    except TimeoutError:
        return login_page('Serwer jest zajęty. Spróbuj za chwilę.', 503)
    if not match:
        log.warning('failed login from %s', attempts.keys(ip)[0][0])
        return login_page('Hasło się nie zgadza.', 403)
    who = login_id(password.stored())
    if mail.settings() is None:
        return let_in(ip, who)
    # only this attempt is given back: earlier mistakes, also wrong codes, still count until the code is right
    attempts.give_back(ip)
    browser = browser_id() or secrets.token_urlsafe(32)
    second.begin(browser, who, attempts.keys(ip)[0][0])
    r = redirect(url_for('code'), 303)
    cookie(r, BROWSER, browser, 3600)
    return r


# the address ends with /login on purpose: fail2ban counts requests sent to such addresses
@app.route('/kod/login', methods=['GET', 'POST'])
def code():
    browser, who = browser_id(), login_id(password.stored())
    state = second.state(browser, who) if browser else None
    if not state:
        return login_page('Zacznij od hasła, to logowanie już wygasło.', 403) if request.method == 'POST' else redirect(url_for('login'), 303)
    error, status = '', 200
    if request.method == 'POST':
        ip = visitor()
        if request.form.get('nowy'):
            second.send(browser, who, attempts.keys(ip)[0][0])
            return redirect(url_for('code'), 303)
        if not attempts.take(ip):
            error, status = 'Za dużo prób. Spróbuj ponownie za 15 minut.', 429
        elif second.check(browser, who, re.sub(r'\s', '', request.form.get('kod', ''))):
            return let_in(ip, who)
        else:
            log.warning('wrong login code from %s', attempts.keys(ip)[0][0])
            error, status = 'Kod się nie zgadza albo stracił ważność. Po 5 pomyłkach trzeba wysłać nowy.', 403
        state = second.state(browser, who) or state
    sent = datetime.fromtimestamp(state['sent'], ZoneInfo('Europe/Warsaw')).strftime('%H:%M') if state['sent'] else ''
    return render_template('code.html', address=mail.masked(), sent=sent, note=state['note'], error=error), status


@app.post('/wyloguj')
@private
def logout():
    sessions.end(request.cookies.get(COOKIE, ''))
    r = redirect(url_for('login'), 303)
    r.delete_cookie(COOKIE, path=PATH.rstrip('/') + '/', secure=True, httponly=True, samesite='Strict')
    return r


# --- pages ---

@app.get('/')
@private
def listing():
    state = request.args.get('stan', 'waiting')
    if state not in data.STATES:
        abort(404)
    with spots.open() as db:
        if state == 'bin':
            spots.empty_old_bin(db)
        return render_template('list.html', state=state, counts=db.counts(), spots=db.listing(state))


@app.get('/historia')
@private
def history():
    with spots.open() as db:
        rows = [h for h in reversed(db.history) if type(h) is dict][:200]
        return render_template('history.html', rows=rows, counts=db.counts(), known={s['id'] for s in db.spots + db.items})


def wanted(db, spot_id: str) -> dict:
    return db.find(spot_id) or abort(404)


@app.get('/wpis/<spot_id>')
@private
def show(spot_id):
    with spots.open() as db:
        spot = wanted(db, spot_id)
        rows = [h for h in reversed(db.history) if type(h) is dict and h.get('id') == spot_id]
        return render_template('spot.html', spot=spot, state=db.state(spot), rows=rows, counts=db.counts())


@app.get('/wpis/<spot_id>/<any(zdjecie, miniatura):size>.jpg')
@private
def photo(spot_id, size):
    body = spots.read_photo(spot_id, size == 'miniatura') if data.ID.fullmatch(spot_id) else None
    return Response(body, mimetype='image/jpeg') if body else abort(404)


@app.get('/wpis/<spot_id>/<any(usun, "usun-na-zawsze"):action>')
@private
def confirm(spot_id, action):
    with spots.open() as db:
        spot = wanted(db, spot_id)
        if (db.state(spot) == 'bin') != (action == 'usun-na-zawsze'):
            return redirect(url_for('show', spot_id=spot_id), 303)
        return render_template('confirm.html', spot=spot, state=db.state(spot), action=action)


@app.post('/wpis/<spot_id>/<action>')
@private
def act(spot_id, action):
    with spots.open() as db:
        spot = wanted(db, spot_id)
        state = db.state(spot)
        if action == 'usun-na-zawsze':
            if state != 'bin':
                return problem('Najpierw przenieś wpis do kosza.', 409)
            spots.purge(db, {spot_id})
            return redirect(url_for('listing', stan='bin', ok='purge'), 303)
        if action not in ACTIONS:
            abort(404)
        sources, target, name = ACTIONS[action]
        # the owner decides about what was on the screen, not about a version changed in another tab
        if state not in sources or request.form.get('rev') != str(data.rev(spot)):
            return problem('Ten wpis zmienił się w międzyczasie. Otwórz go jeszcze raz.', 409)
        spots.move(db, spot, target, name)
        return redirect(url_for('listing', stan=state, ok=name), 303)


def edited(form):
    """Values from the form, or the first mistake."""
    v = {k: data.clean(form.get(k), n) for k, n in data.LIMITS.items()}
    if len(v['name']) < 2:
        return v, 'Podaj imię lub pseudonim (min. 2 znaki).'
    for k in ('lat', 'lng', 'sqm'):
        text = form.get(k, '').strip().replace(',', '.')
        try:
            v[k] = float(text) if text or k != 'sqm' else None
        except ValueError:
            v[k] = math.nan
    low_lat, high_lat, low_lng, high_lng = data.BOX
    if not (low_lat <= v['lat'] <= high_lat and low_lng <= v['lng'] <= high_lng):
        return v, 'Pozycja musi być w Polsce, na przykład 52.285712 i 17.132504.'
    v['lat'], v['lng'] = round(v['lat'], data.PLACES), round(v['lng'], data.PLACES)
    if v['sqm'] is not None:
        if not 15 <= v['sqm'] <= 22.5:
            return v, 'SQM to liczba od 15 do 22,5. Pole może też być puste.'
        v['sqm'] = round(v['sqm'], 2)
    v['bortle'] = int(form.get('bortle')) if form.get('bortle') in tuple('123456789') else None
    return v, None


@app.route('/wpis/<spot_id>/edycja', methods=['GET', 'POST'])
@private
def edit(spot_id):
    with spots.open() as db:
        spot = wanted(db, spot_id)
        state = db.state(spot)
        if request.method == 'GET':
            return render_template('edit.html', spot=spot, state=state, form=spot, rev=data.rev(spot))
        if request.form.get('rev') != str(data.rev(spot)):
            return problem('Ten wpis zmienił się w międzyczasie. Otwórz go jeszcze raz.', 409)
        values, mistake = edited(request.form)
        if mistake:
            return render_template('edit.html', spot=spot, state=state, form=request.form, rev=data.rev(spot), error=mistake), 400
        done = spots.edit(db, spot, values)
        return redirect(url_for('show', spot_id=spot_id, ok='edit' if done else 'same'), 303)


@app.get('/zdrowie')
def health():
    """For Docker and monitoring: the data can be read, and both folders accept files. Says nothing more."""
    try:
        with spots.open(wait=3):
            pass
        ok = all(os.access(d, os.W_OK | os.X_OK) for d in (spots.data, spots.photos))
    except data.StoreError:
        ok = False
    return Response('ok\n' if ok else 'blad\n', 200 if ok else 503, mimetype='text/plain')


class UnderPath:
    """The proxy passes full paths. Everything outside CMS_PATH does not exist."""

    def __init__(self, inner, path: str):
        self.inner, self.path = inner, path.rstrip('/')

    def __call__(self, environ, start):
        p = environ.get('PATH_INFO', '')
        if not p.startswith(self.path + '/'):
            start('404 Not Found', [('Content-Type', 'text/plain')])
            return [b'404\n']
        environ['SCRIPT_NAME'], environ['PATH_INFO'] = self.path, p[len(self.path):]
        return self.inner(environ, start)


app.wsgi_app = UnderPath(app.wsgi_app, PATH)


def main():
    from waitress import serve
    logging.basicConfig(level=logging.INFO, format='%(levelname)s %(name)s: %(message)s')
    os.umask(0o007)  # the group is shared with PHP
    if not urlsplit(ORIGIN).scheme == 'https':
        raise SystemExit('CMS_ORIGIN must start with https://')
    if not password.stored():
        log.warning('no password is set: nobody can log in')
    if mail.settings() is None:
        log.warning('mail is not set: the second step of the login is off')
    elif not mail.settings()[0]:
        log.error('mail settings are broken: login works only with an emergency code')
    # one process: sessions and limits are in its memory. X-Forwarded-For is checked in security.Proxy.
    serve(app, host='0.0.0.0', port=8080, url_scheme='https', threads=6, ident=None, connection_limit=60, channel_timeout=30,
          max_request_body_size=64 * 1024, max_request_header_size=16 * 1024, clear_untrusted_proxy_headers=False)


if __name__ == '__main__':
    main()
