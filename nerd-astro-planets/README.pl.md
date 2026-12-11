# Nerd Astro · obróbka planet (plugin do Siril)

[English](README.md) · **Polski**

Skrypt Pythona do Siril ≥ 1.4, który z nagrania planety (SER, AVI albo sekwencji FITS) robi ostre zdjęcie bez wychodzenia z Siril. Działa w typowej kolejności „lucky imaging”:

1. **Ocena**: każda klatka dostaje ocenę ostrości (energia Laplasjanu wokół planety, niezależna od jasności). Okno pokazuje posortowaną krzywą jakości.
2. **Wybór**: zostaje najlepsze N % (dobry seeing 30–50 %, słaby 5–15 %).
3. **Wyrównanie**: środek tarczy planety, potem korelacja fazowa z dokładnością do ułamka piksela względem wzorca z najlepszych klatek.
4. **Stack**: średnia z wyrównanych klatek.
5. **RGB**: czerwony i niebieski są dosuwane do zielonego (dyspersja atmosferyczna), a przesunięcie widać w pikselach.
6. **Wyostrzanie**: falki à trous, 6 warstw jak w Registaxie, z odszumianiem na każdej warstwie i podglądem na żywo. Działają na luminancji, więc nie wzmacniają szumu kolorowego. Do tego ochrona przed ringingiem, żeby wokół brzegu tarczy nie powstała ciemna obwódka.

Cele: **planeta** śledzi tarczę (Jowisz, Saturn, Mars, Wenus…), **powierzchnia** bierze całą klatkę (zbliżenia Księżyca albo Słońca). Kamery kolorowe: wzór Bayera jest czytany z pliku (`auto`) albo wybierany ręcznie.

Test na syntetycznym nagraniu (160 klatek 320×240, losowe drgania ±18 px, rozmycie seeingu σ 0,6–3,2 px, dyspersja R/B ±1 px, szum): ranking klatek pokrył się dokładnie z prawdziwą ostrością, dyspersja zmierzona na +1,0 / −1,0 px, a błąd względem oryginału spadł z 0,257 (najlepsza pojedyncza klatka) do 0,113 (stack) i 0,100 (stack + domyślne falki). Szum tła spadł około 6×. Jeszcze nie testowany w samym Siril na prawdziwym pliku SER.

Ograniczenie: wyrównanie jest globalne (jeden punkt). Do planet wystarcza. Przy dużych polach Księżyca albo Słońca, gdzie seeing różnie zniekształca różne części klatki, lepszy będzie stacker wielopunktowy (AutoStakkert!, PSS). Taki stack nadal wyostrzysz tutaj przyciskiem *Zastosuj do obrazu w Siril*.

## Instalacja

Z głównego katalogu repozytorium: `sh install.sh` (macOS / Linux) albo `install.bat` (Windows), potem w Siril **Skrypty → Przeładuj skrypty**.

## Użycie

Otwórz nagranie w Siril (Plik → Otwórz albo przeciągnij SER / AVI), tak żeby wczytało się jako sekwencja. Potem **Skrypty → `nerd_planets`**:
- *1 · Oceń klatki*: wybierz cel i tryb koloru, potem oceń. Duże nagrania trochę trwają; jest pasek postępu z pozostałym czasem.
- *2 · Wybierz i zestackuj*: ustaw, jaki odsetek klatek zostawić. *Zaznacz je w Siril* zostawia w sekwencji Siril tylko te klatki, więc możesz je zestackować też samym Siril.
- *3 · Wyostrz*: gotowe ustawienia (delikatnie, planeta, mocno, Księżyc / Słońce) albo suwaki dla każdej warstwy; *Porównaj* pokazuje stack bez falek.
- *Zapisz i otwórz w Siril*: zapisuje `<katalog roboczy>/planets/<nazwa>_stack.fit` (stack liniowy) i `<nazwa>_sharp.fit` (wyostrzony), 32-bit float, i otwiera wyostrzony.
- *Zastosuj do obrazu w Siril*: falki na obrazie otwartym teraz (np. stack z AutoStakkert!). Undo w Siril cofa zmianę.

**Konsola Siril:**
```
pyscript nerd_planets.py -stack                                # ocena, najlepsze 25 %, stack, falki, zapis, otwarcie
pyscript nerd_planets.py -stack -best=15 -target=planet -cfa=auto -norgb
pyscript nerd_planets.py -stack -target=surface -w=1.6,1.8,1.4,1.1
pyscript nerd_planets.py -sharpen -w=2.2,1.6,1.1 -dn=0.3,0.15  # falki na bieżącym obrazie
pyscript nerd_planets.py -lang=pl                              # komunikaty po polsku (zapamiętane)
```
`-w` to siła każdej warstwy falek (1 = bez zmian), `-dn` odszumianie każdej warstwy, obie od najdrobniejszej (1 px) w górę.
