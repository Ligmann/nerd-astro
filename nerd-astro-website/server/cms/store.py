"""
Spots data shared with server/spots/api.php (PHP). Plain JSON files, one lock:

  data/spots.json       published spots only: [...]
  data/moderation.json  all the others and the history: {"items": [...], "history": [...]}
  photos/, data/photos/ photos of published spots / of all the others (ID.jpg, ID_t.jpg)
  data/.lock            flock held during every change, by PHP and by this program

A spot moves between the two JSON files. Both new files are written completely before either is
replaced, so a full disk changes nothing. Each change raises "rev"; if the machine stops between the
two replacements, the spot is in both files and the higher "rev" wins at the next start or request.
Fields that this program does not know stay as they are.
"""
import contextlib
import fcntl
import json
import logging
import math
import os
import re
import time
from datetime import datetime, timedelta, timezone

log = logging.getLogger('cms')

ID = re.compile(r'[a-f0-9]{12}')
PHOTO_FILE = re.compile(r'([a-f0-9]{12})(_t)?\.jpg')
STATES = ('waiting', 'published', 'rejected', 'bin')
PLACES = 3                              # decimals of a position, about 100 m
BOX = (48.5, 55.3, 13.5, 24.7)          # lat min/max, lng min/max, the same as in api.php
LIMITS = {'name': 40, 'place': 60, 'target': 60, 'note': 300}
BIN_DAYS = 30
HISTORY_MAX = 1000


class StoreError(Exception):
    """Nothing was changed. str(e) is a message for the owner."""


class Damaged(StoreError):
    pass


class Unfinished(StoreError):
    """One of the two files was replaced, the other was not. repair() finishes it at the next request."""


def now() -> str:
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S+00:00')


def clean(value, limit: int) -> str:
    s = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ud800-\udfff]', '', str(value or ''))
    return re.sub(r'\s+', ' ', s).strip()[:limit].strip()


def about(value) -> float:
    """About 100 m. Halves go up, as in PHP and in the browser."""
    k = 10 ** PLACES
    return math.floor(float(value) * k + 0.5) / k


def rev(spot: dict) -> int:
    r = spot.get('rev')
    return r if type(r) is int else 0


def read(path: str, kind: type):
    """The file's content, or None when there is no file. A damaged file stops everything: it must never be overwritten."""
    name = os.path.basename(path)
    try:
        with open(path, encoding='utf-8') as f:
            data = json.load(f)
    except FileNotFoundError:
        return None
    except (OSError, ValueError, RecursionError) as e:
        log.error('cannot read %s: %s', name, type(e).__name__)
        raise Damaged(f'Nie da się odczytać pliku {name}. Niczego nie zmieniam, żeby nie stracić danych.') from e
    if type(data) is not kind:
        raise Damaged(f'Plik {name} ma złą zawartość. Niczego nie zmieniam, żeby nie stracić danych.')
    return data


def check(spots, name: str) -> list:
    if type(spots) is not list or not all(type(s) is dict and ID.fullmatch(str(s.get('id'))) for s in spots):
        raise Damaged(f'Plik {name} ma złą zawartość. Niczego nie zmieniam, żeby nie stracić danych.')
    return spots


def sync_dir(path: str):
    fd = os.open(path, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


class Db:
    """Content of both files, valid while the lock is held."""

    def __init__(self, store):
        self.store = store
        self.spots = check(read(store.spots_file, list) or [], 'spots.json')
        mod = read(store.mod_file, dict) or {}
        self.mod = mod
        mod.setdefault('items', [])
        mod.setdefault('history', [])
        self.items = check(mod['items'], 'moderation.json')
        if type(mod['history']) is not list:
            raise Damaged('Plik moderation.json ma złą zawartość. Niczego nie zmieniam, żeby nie stracić danych.')
        self.history = mod['history']

    def state(self, spot: dict) -> str:
        if any(s is spot for s in self.spots):
            return 'published'
        return spot.get('status') if spot.get('status') in STATES[2:] else 'waiting'

    def find(self, spot_id: str):
        return next((s for s in self.spots + self.items if s['id'] == spot_id), None)

    def listing(self, state: str) -> list:
        found = self.spots if state == 'published' else [s for s in self.items if self.state(s) == state]
        return sorted(found, key=lambda s: str(s.get('created') or ''), reverse=True)

    def counts(self) -> dict:
        return {st: len(self.listing(st)) for st in STATES}

    def note(self, spot: dict, action: str, changes=()):
        label = str(spot.get('place') or spot.get('name') or '')[:60]
        self.history.append({'when': now(), 'id': spot['id'], 'action': action, 'label': label, 'changes': list(changes)})
        del self.history[:-HISTORY_MAX]


class Store:
    def __init__(self, data: str, photos: str):
        self.data, self.photos = data, photos
        self.hidden = os.path.join(data, 'photos')
        self.spots_file = os.path.join(data, 'spots.json')
        self.mod_file = os.path.join(data, 'moderation.json')

    # --- lock and files ---

    @contextlib.contextmanager
    def open(self, wait: float = 15):
        """Takes the lock and reads the data."""
        try:
            # read only is enough for flock and works on a file made by PHP
            fd = os.open(os.path.join(self.data, '.lock'), os.O_RDONLY | os.O_CREAT | os.O_CLOEXEC, 0o660)
        except OSError as e:
            raise StoreError('Brak dostępu do katalogu danych.') from e
        try:
            end = time.monotonic() + wait
            while True:
                try:
                    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    break
                except BlockingIOError:
                    if time.monotonic() > end:
                        raise StoreError('Dane są teraz zajęte, spróbuj za chwilę.') from None
                    time.sleep(0.05)
            db = Db(self)
            self.repair(db)
            yield db
        finally:
            os.close(fd)

    def prepare(self, path: str, data) -> str:
        """Writes the new version next to the old one."""
        tmp = path + '.cms.tmp'
        body = json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()
        self.write(tmp, body, 0o640)
        return tmp

    @staticmethod
    def write(path: str, body: bytes, mode: int):
        with contextlib.suppress(FileNotFoundError):
            os.unlink(path)
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        try:
            with open(fd, 'wb') as f:
                f.write(body)
                f.flush()
                os.fchmod(f.fileno(), mode)
                os.fsync(f.fileno())
        except OSError:
            with contextlib.suppress(OSError):
                os.unlink(path)
            raise

    def commit(self, db: Db, first: str = 'spots'):
        """
        Saves both files. "first" is the file that receives the spot: replaced first, so a spot is
        never in neither of them.
        """
        new = {}
        try:
            new['spots'] = (self.prepare(self.spots_file, db.spots), self.spots_file)
            new['mod'] = (self.prepare(self.mod_file, db.mod), self.mod_file)
        except (OSError, ValueError) as e:
            for tmp, _ in new.values():
                with contextlib.suppress(OSError):
                    os.unlink(tmp)
            log.error('cannot write data: %s', e)
            raise StoreError('Nie udało się zapisać (dysk pełny albo brak uprawnień). Nic nie zostało zmienione.') from e
        done = 0
        try:
            for key in sorted(new, key=lambda k: k != first):
                os.replace(*new[key])
                done += 1
                sync_dir(self.data)
        except OSError as e:
            for tmp, _ in new.values():
                with contextlib.suppress(OSError):
                    os.unlink(tmp)
            log.error('cannot replace data files: %s', e)
            if done:
                raise Unfinished('Zmiana zapisała się tylko częściowo. Odśwież stronę, żeby ją dokończyć.') from e
            raise StoreError('Nie udało się zapisać (brak uprawnień do katalogu danych). Nic nie zostało zmienione.') from e

    # --- photos: names are built from a checked id, never taken from the data ---

    def photo_path(self, folder: str, spot_id: str, small: bool) -> str:
        if not ID.fullmatch(spot_id):
            raise ValueError('id')
        return os.path.join(folder, spot_id + ('_t' if small else '') + '.jpg')

    def read_photo(self, spot_id: str, small: bool):
        for folder in (self.hidden, self.photos):
            with contextlib.suppress(OSError):
                fd = os.open(self.photo_path(folder, spot_id, small), os.O_RDONLY | os.O_NOFOLLOW)
                with open(fd, 'rb') as f:
                    return f.read()
        return None

    def copy_photos(self, spot_id: str, src: str, dst: str):
        if dst == self.hidden and not os.path.isdir(dst):
            os.mkdir(dst)
            os.chmod(dst, 0o2770)
        for small in (False, True):
            target = self.photo_path(dst, spot_id, small)
            try:
                with open(self.photo_path(src, spot_id, small), 'rb') as f:
                    body = f.read()
            except FileNotFoundError:
                continue
            tmp = os.path.join(dst, f'.{spot_id}.cms.tmp')
            self.write(tmp, body, 0o644 if dst == self.photos else 0o640)
            os.replace(tmp, target)
        sync_dir(dst)

    def drop_photos(self, spot_id: str, folder: str):
        for small in (False, True):
            with contextlib.suppress(FileNotFoundError):
                os.unlink(self.photo_path(folder, spot_id, small))

    def older(self, spot_id: str, days: int) -> bool:
        times = [os.stat(p).st_mtime for p in (self.photo_path(self.hidden, spot_id, t) for t in (False, True)) if os.path.exists(p)]
        return bool(times) and max(times) < time.time() - days * 86400

    def repair(self, db: Db):
        """Finishes a change that was cut half way. Normally finds nothing to do."""
        try:
            public = {s['id']: s for s in db.spots}
            double = {s['id'] for s in db.items if s['id'] in public}
            if double:
                newer = {s['id'] for s in db.items if s['id'] in double and rev(s) >= rev(public[s['id']])}
                db.spots[:] = [s for s in db.spots if s['id'] not in newer]
                db.items[:] = [s for s in db.items if s['id'] not in double - newer]
                log.warning('finishing an interrupted change of %d spot(s)', len(double))
                self.commit(db)
            files = {d: {m[1] for m in map(PHOTO_FILE.fullmatch, os.listdir(d)) if m} if os.path.isdir(d) else set()
                     for d in (self.photos, self.hidden)}
            public, items = {s['id'] for s in db.spots}, {s['id'] for s in db.items}
            for i in items & files[self.photos]:        # not public: the photo must not be either
                self.copy_photos(i, self.photos, self.hidden)
                self.drop_photos(i, self.photos)
            for i in files[self.hidden] - items:
                if i in public and i not in files[self.photos]:
                    self.copy_photos(i, self.hidden, self.photos)
                if i in public or self.older(i, 7):     # published, or left by an upload that was cut
                    self.drop_photos(i, self.hidden)
        except (OSError, StoreError) as e:
            log.error('repair: %s', e)

    # --- changes ---

    def move(self, db: Db, spot: dict, state: str, action: str):
        old = db.state(spot)
        if old == state:
            return
        spot_id, was_public = spot['id'], old == 'published'
        changed = {**spot, 'rev': rev(spot) + 1, 'changed': now()}
        changed.pop('status', None)
        db.spots[:] = [s for s in db.spots if s is not spot]
        db.items[:] = [s for s in db.items if s is not spot]
        if state == 'published':
            db.spots.append(changed)
        else:
            db.items.append({**changed, 'status': state})
        db.note(spot, action)
        src, dst = (self.photos, self.hidden) if was_public else (self.hidden, self.photos)
        crosses = was_public or state == 'published'
        try:
            if crosses:
                self.copy_photos(spot_id, src, dst)
            self.commit(db, 'spots' if state == 'published' else 'mod')
        except Unfinished:
            raise
        except (OSError, StoreError) as e:
            if crosses:
                with contextlib.suppress(OSError):
                    self.drop_photos(spot_id, dst)
            if isinstance(e, StoreError):
                raise
            log.error('cannot copy photos: %s', e)
            raise StoreError('Nie udało się przenieść zdjęcia (dysk pełny albo brak uprawnień). Nic nie zostało zmienione.') from e
        if crosses:
            try:
                self.drop_photos(spot_id, src)
            except OSError as e:
                log.error('cannot remove photos: %s', e)  # repair() tries again
                if was_public:
                    raise StoreError('Wpis zniknął z mapy, ale pliku zdjęcia nie udało się usunąć. Odśwież stronę, żeby spróbować ponownie.') from e

    def edit(self, db: Db, spot: dict, values: dict):
        changes = [[k, spot.get(k), v] for k, v in values.items() if spot.get(k) != v]
        if not changes:
            return False
        spot.update(values)
        spot['rev'] = rev(spot) + 1
        spot['changed'] = now()
        db.note(spot, 'edit', changes)
        self.commit(db)
        return True

    def purge(self, db: Db, ids: set, action: str = 'purge'):
        """Removes spots from the bin for good, with their texts in the history."""
        gone = [s for s in db.items if s['id'] in ids and db.state(s) == 'bin']
        if not gone:
            return
        ids = {s['id'] for s in gone}
        db.items[:] = [s for s in db.items if s['id'] not in ids]
        for h in db.history:
            if type(h) is dict and h.get('id') in ids:
                h['label'], h['changes'] = '', []
        for s in gone:
            db.note({'id': s['id']}, action)
        self.commit(db)
        for i in ids:
            self.drop_photos(i, self.hidden)

    def empty_old_bin(self, db: Db):
        limit = (datetime.now(timezone.utc) - timedelta(days=BIN_DAYS)).strftime('%Y-%m-%dT%H:%M:%S+00:00')
        self.purge(db, {s['id'] for s in db.listing('bin') if str(s.get('changed') or '9') < limit}, 'expired')

    def round_positions(self):
        """
        One time migration: positions stored before the CMS had 4 decimals (about 10 m). Makes a copy
        of spots.json first and checks the result. Returns (number of changed spots, name of the copy).
        """
        with self.open() as db:
            before = json.loads(json.dumps(db.spots))
            for s in db.spots:
                try:
                    s['lat'], s['lng'] = about(s['lat']), about(s['lng'])
                except (KeyError, TypeError, ValueError, OverflowError) as e:
                    raise StoreError(f'Wpis {s["id"]} nie ma poprawnej pozycji. Nic nie zostało zmienione.') from e
            changed = sum(a != b for a, b in zip(before, db.spots))
            if not changed:
                return 0, None
            with open(self.spots_file, 'rb') as f:
                original = f.read()
            copy = os.path.join(self.data, f'spots-przed-zaokragleniem-{datetime.now(timezone.utc):%Y%m%d-%H%M%S}.json')
            try:
                self.write(copy, original, 0o600)
                with open(copy, 'rb') as f:
                    if f.read() != original:
                        raise OSError('copy differs')
            except OSError as e:
                raise StoreError('Nie udało się zrobić kopii. Nic nie zostało zmienione.') from e
            try:
                self.commit(db)
            except Unfinished:
                pass  # spots.json is replaced first, and it is checked below
            except StoreError:
                os.unlink(copy)
                raise
            after = read(self.spots_file, list)
            rest = [{k: v for k, v in s.items() if k not in ('lat', 'lng')} for s in before]
            good = rest == [{k: v for k, v in s.items() if k not in ('lat', 'lng')} for s in after] and all(
                abs(float(a[k]) - float(b[k])) <= 0.000501 for a, b in zip(before, after) for k in ('lat', 'lng'))
            if not good:
                tmp = self.spots_file + '.cms.tmp'
                self.write(tmp, original, 0o640)
                os.replace(tmp, self.spots_file)
                raise StoreError('Wynik się nie zgadza, przywrócono poprzedni plik.')
            return changed, os.path.basename(copy)
