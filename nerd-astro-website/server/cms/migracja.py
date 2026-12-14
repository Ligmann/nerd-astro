"""
Positions of the spots published before 2026-12-14. They were rounded once; the map shows exact ones again.
  python migracja.py przywroc     gives the exact positions back from the copy. A second run changes nothing.
  python migracja.py usun-kopie   removes the copy, after that nothing can be given back
"""
import glob
import os
import sys

from store import Store, StoreError

os.umask(0o007)
store = Store(os.environ.get('CMS_DATA', '/data/data'), os.environ.get('CMS_PHOTOS', '/data/photos'))
if sys.argv[1:] == ['przywroc']:
    try:
        n = store.restore_positions()
    except StoreError as e:
        sys.exit(f'BŁĄD: {e}')
    print(f'Przywrócono dokładne pozycje: {n["restored"]}. Bez zmian: już dokładne {n["exact"]}, '
          f'przesunięte później {n["moved"]}, usunięte {n["gone"]}. Kopia zostaje.')
elif sys.argv[1:] == ['usun-kopie']:
    copies = glob.glob(os.path.join(glob.escape(store.data), 'spots-przed-zaokragleniem-*.json'))
    for c in copies:
        os.unlink(c)
    print(f'Usunięto kopie: {len(copies)}')
else:
    sys.exit(__doc__)
