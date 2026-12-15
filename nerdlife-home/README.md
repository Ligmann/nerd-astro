# nerdlife-home

Strona główna https://nerdlife.pl/: zwykłe pliki statyczne w `public/`, bez frameworka.

## Budowanie

Teksty są w `src/text.mjs` (PL, EN, DE), szablon w `src/build.mjs`. Po zmianie:

    node src/build.mjs

Skrypt zapisuje `public/index.html`, `public/en/`, `public/de/` i `sitemap.xml`. Wynik jest w repozytorium, więc serwer tylko kopiuje `public/`.

Gdy w Nerd Astro powstanie Księżyc, SkyNightStar albo archiwum startów od 1957, w `src/build.mjs` zmień `READY` na `true`: napis "Wkrótce" zamieni się w link.

## Dane na żywo

Strona czyta pliki z tej samej domeny:

- `/sirilapp/nerd-astro-orbit/home.json` i `dots.bin`: robi je `server/make-home-data.mjs <folder>`, uruchamiany po `fetch-orbit-data.mjs` (co 6 godzin, 1 zapytanie do Launch Library 2). Bez nich strona bierze `catalog.json.gz` i dołączony `data/home.json`.
- `/sirilapp/nerd-astro-orbit/catalog.json.gz`, `telescopes.json.gz`
- `/sirilapp/nerd-astro/orbit/places-v1.json`

Słońce, Księżyc, planety i satelity liczy przeglądarka (`public/js/astro.js`, sprawdzone przez `tools/check-astro.mjs` z astronomy-engine i satellite.js).

## Serwer

- Pliki z `?v=` w adresie mogą mieć `Cache-Control: public, max-age=31536000, immutable`; reszta (HTML, `/js/astro.js`, `/js/globe.js`) `no-cache`.
- Content-Security-Policy:

      default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'

## Narzędzia (tylko przy zmianie danych)

- `tools/make-textures.py`: Ziemia, światła miast, Księżyc, Droga Mleczna (numpy, Pillow)
- `tools/make-data.mjs`: gwiazdy i gwiazdozbiory

Źródła i licencje: `public/licenses.txt`.
