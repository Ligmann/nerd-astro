#!/bin/sh
# Ustawia haslo do CMS miejscowek (nerdlife.pl/sirilapp/nerd-astro-cms/). Zapisuje tylko zaszyfrowany skrot hasla.
set -eu
. "$(dirname "$0")/narzedzia/klucz.sh"
zapytaj "nowe haslo do CMS miejscowek (min. 14 znakow)"
pierwsze=$odpowiedz
zapytaj "to samo haslo jeszcze raz"
[ "$pierwsze" = "$odpowiedz" ] || { echo "Hasla sa rozne. Niczego nie zapisano."; exit 1; }
unset pierwsze
# Ten sam zapis, co w security.py w repo nerd-astro
skrot=$(printf %s "$odpowiedz" | ../.venv/bin/python -c '
import base64, hashlib, secrets, sys, unicodedata
h = unicodedata.normalize("NFC", sys.stdin.buffer.read().decode())
if not 14 <= len(h) <= 200: sys.exit(1)
s = secrets.token_bytes(16)
k = hashlib.scrypt(h.encode(), salt=s, n=2**15, r=8, p=3, maxmem=2**26, dklen=32)
print("scrypt$32768$8$3$" + base64.b64encode(s).decode() + "$" + base64.b64encode(k).decode())
') || { echo "Haslo musi miec od 14 do 200 znakow. Niczego nie zapisano."; exit 1; }
unset odpowiedz
printf %s "$skrot" | zaszyfruj vault_cms_haslo cms.yml
wdroz apps
koniec "Gotowe. Nowe haslo dziala od razu, a wszystkie wczesniejsze sesje sa wylogowane."
