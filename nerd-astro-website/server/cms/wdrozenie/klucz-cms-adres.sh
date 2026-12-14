#!/bin/sh
# Ustawia adres, na ktory CMS miejscowek wysyla kody logowania. Drugi krok dziala, gdy jest tez haslo skrzynki (./klucz-poczta.sh).
set -eu
. "$(dirname "$0")/narzedzia/klucz.sh"
zapytaj "adres e-mail na kody logowania do CMS"
printf %s "$odpowiedz" | grep -Eqx '[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+' || { echo "To nie wyglada na adres e-mail. Niczego nie zapisano."; exit 1; }
printf %s "$odpowiedz" | zaszyfruj vault_cms_adres cms-adres.yml
unset odpowiedz
wdroz cms
koniec "Gotowe. Jesli jest tez haslo skrzynki, CMS wymaga teraz kodu z maila."
