# Nerd Astro · usuwanie hot pixeli (plugin Siril)

[English](README.md) · **Polski**

Skrypt Pythona dla Siril ≥ 1.4. Wykrywa pojedyncze, odizolowane gorące piksele (opcjonalnie także zimne, czyli martwe) i zastępuje je medianą sąsiadów. Gwiazd nie rusza.

## Jak wykrywa

Piksel uznawany jest za hot pixel, gdy spełnia jednocześnie trzy warunki:
1. jest jaśniejszy od mediany 3×3 o więcej niż **k × szum** (szum liczony odpornie z różnic sąsiednich pikseli);
2. jest wyraźnie jaśniejszy od swojego **najjaśniejszego sąsiada** (parametr *izolacja*);
3. jego bezpośredni sąsiedzi **nie są rozjaśnieni**. Gwiazda, nawet bardzo ostra, zawsze podnosi sąsiednie piksele, a hot pixel nie.

Przy surowych klatkach z matrycą Bayera (**CFA**) porównywane są tylko piksele tego samego koloru. Tryb `auto` rozpoznaje CFA po nagłówku `BAYERPAT`.

Test na sztucznym obrazie 3000×2000 (400 gwiazd, 1500 hot pixeli): wykryło 99–99,9% hot pixeli, pomyliło się na 3–11 pikselach z 6 milionów i nie dotknęło żadnej gwiazdy. Czas: ok. 0,2 s.
Ograniczenie: skupiska 2 lub więcej sąsiadujących gorących pikseli zostają celowo nietknięte, żeby chronić gwiazdy.

## Instalacja

Z głównego folderu repozytorium: `sh install.sh` (macOS / Linux) albo `install.bat` (Windows).
Potem w Siril wybierz **Scripts → Reload scripts**.

## Użycie

**Okno:** Scripts → `nerd_hotpixels`
- *Wykryj (podgląd)*: liczba wykrytych pikseli i kafelki najsilniejszych z nich, przed i po.
- *Pokaż w Siril*: czerwone kwadraty na obrazie w Siril.
- *Usuń hot pixele*: zmienia obraz; można to cofnąć przez Undo w Siril.
- *Cała sekwencja*: każda klatka jest przetwarzana i zapisywana jako nowa sekwencja `hp_<nazwa>`, z paskiem postępu i pozostałym czasem.

**Konsola Siril:**
```
pyscript nerd_hotpixels.py -run                          # aktualny obraz
pyscript nerd_hotpixels.py -run -sigma=6 -iso=0.5 -cold -cfa=auto
pyscript nerd_hotpixels.py -seq                          # cała sekwencja -> hp_<nazwa>
```

## Historia kroków

Przy pojedynczym obrazie zapisuje krok w `<katalog roboczy>/process-nerd-astro-code`, tak samo jak plugin *Claude dla Siril*: plik `NNN_hotpixels.fit`, podgląd, wpis w `history.md` i komendę w `steps.ssf`. Panel Przed/Po w oknie Claude pokazuje te kroki. Zapis wyłączysz checkboxem w oknie albo opcją `-nojournal`.
