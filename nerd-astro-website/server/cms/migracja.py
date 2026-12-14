"""
One time: rounds the positions saved before the CMS to about 100 m.
  python migracja.py              copy of spots.json, rounding, check. A second run changes nothing.
  python migracja.py usun-kopie   removes the copies (they still hold the old, more exact positions)
"""
import glob
import os
import sys

from store import Store, StoreError

os.umask(0o007)
store = Store(os.environ.get('CMS_DATA', '/data/data'), os.environ.get('CMS_PHOTOS', '/data/photos'))
if sys.argv[1:] == ['usun-kopie']:
    copies = glob.glob(os.path.join(glob.escape(store.data), 'spots-przed-zaokragleniem-*.json'))
    for c in copies:
        os.unlink(c)
    print(f'Usunięto kopie: {len(copies)}')
elif sys.argv[1:]:
    sys.exit(__doc__)
else:
    try:
        changed, copy = store.round_positions()
    except StoreError as e:
        sys.exit(f'BŁĄD: {e}')
    print(f'Zaokrąglono pozycje: {changed}, kopia: {copy}' if changed else 'Nic do zrobienia: pozycje są już zaokrąglone.')
