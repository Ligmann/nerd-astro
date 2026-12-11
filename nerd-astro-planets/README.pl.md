# Nerd Astro · obróbka planet (plugin do Siril)

[English](README.md) · **Polski**

Skrypt Pythona do Siril ≥ 1.4, który z nagrania planety robi ostre zdjęcie bez wychodzenia z Siril. Nagranie może być wczytane w Siril albo dodane bezpośrednio w oknie pluginu (SER, AVI, MP4, MOV, MKV albo folder klatek FITS / TIFF / PNG). Kilka nagrań przerobi jedno po drugim z tymi samymi ustawieniami.

Kolejność jak w „lucky imaging”:

1. **Źródło**: zakres klatek (od, do, co n-ta), wzór Bayera (`auto` czyta go z pliku), kolejność bajtów 16-bitowych SER (`auto` sama wybiera), opcjonalny dark (nagranie albo FITS, do 64 klatek uśrednionych i odjętych przed debayeringiem).
2. **Ocena**: ostrość każdej klatki: Laplasjan, gradient albo kontrast lokalny, niezależnie od jasności. Do wyboru oceniany obszar, odrzucanie klatek z planetą przy krawędzi i prześwietlonych. Okno pokazuje posortowaną krzywą jakości.
3. **Wybór**: najlepsze N % albo najlepsze N klatek. *Zaznacz je w Siril* zostawia w sekwencji Siril tylko te klatki.
4. **Wyrównanie**: środek tarczy, potem korelacja fazowa z dokładnością do ułamka piksela. Opcjonalnie lokalne punkty wyrównania (siatka 3×3, 5×5, 8×8) dla Księżyca, Słońca i dużych planet w słabym seeingu.
5. **Stack**: średnia albo średnia z odrzucaniem sigma (kappa do ustawienia), opcjonalnie ważenie jakością, wyrównanie jasności (chmury), powiększenie 1,5× / 2× (jak drizzle), kadr wokół planety.
6. **Kolor**: R i B dosuwane do G (dyspersja atmosferyczna), punkt czerni.
7. **Falki**: à trous, 6 warstw jak w Registaxie, z odszumianiem każdej warstwy, na luminancji albo na każdym kanale, z ochroną przed ringingiem na brzegu tarczy (siła do ustawienia). Podgląd na żywo i gotowe ustawienia.
8. **Wykończenie i zapis**: nasycenie, gamma, odszumianie koloru. Zawsze `<nazwa>_stack.fit` (liniowy) i `<nazwa>_final.fit` (z falkami), do tego opcjonalnie TIFF 16-bit, PNG i dziennik jakości CSV (ocena, użycie, środek i przesunięcie każdej klatki). Folder zapisu do wyboru, domyślnie `<katalog roboczy>/planets/`.

Ustawienia są zapamiętywane między uruchomieniami (*Przywróć domyślne opcje* je czyści).

## Typowe zastosowania

- **Jowisz z kamery kolorowej**: dodaj SER, zostaw CFA na auto, zostaw najlepsze 20–30 %, wybierz ustawienie falek „Planeta” i kliknij *Zrób wszystko*. Czerwone i niebieskie obwódki znikną same.
- **Cała noc planet**: dodaj wszystkie nagrania naraz, ustaw opcje raz i kliknij *Zrób wszystko*. Każde nagranie dostaje własny stack, gotowy obraz i PNG.
- **Zbliżenie Księżyca albo Słońca**: cel „powierzchnia”, miara „kontrast lokalny”, punkty wyrównania 5×5, odrzucanie sigma, potem ustawienie „Księżyc / Słońce”.
- **Tylko wyostrzanie**: masz już stack z AutoStakkert! albo Siril? Otwórz go w Siril, ustaw falki w zakładce 4 i kliknij *Zastosuj do obrazu w Siril*; Undo cofa zmianę.
- **Szybka próba długiego nagrania**: „co n-ta” = 5 w zakładce 1, żeby w minutę sprawdzić ustawienia, potem z powrotem 1.

## Testy

Na syntetycznym nagraniu Jowisza (120 klatek 320×240, drgania ±18 px, rozmycie σ 0,6–3,2 px, dyspersja R/B ±1 px, szum, hot pixele, kamera kolorowa RGGB) zapisanym jako SER 16-bit (little i big endian), AVI i folder PNG: wszystkie źródła czytają się poprawnie, wzór Bayera i kolejność bajtów są wykrywane same, dyspersja zmierzona na ±1,0 px. Dark usuwa hot pixele (błąd względem oryginału 0,46 → 0,24), punkty wyrównania 5×5 dają najlepszy wynik (0,18 po falkach wobec 0,22 bez nich), odrzucanie sigma usuwa ok. 0,8 % pikseli. Zapis FITS / TIFF / PNG / CSV sprawdzony, okno wyrenderowane po polsku i angielsku.

**Jeszcze nie testowany w samym Siril na prawdziwym nagraniu.** Jeśli coś nie zadziała, daj znać, co pokazała konsola Siril.

## Instalacja

Z głównego katalogu repozytorium: `sh install.sh` (macOS / Linux) albo `install.bat` (Windows), potem w Siril **Skrypty → Przeładuj skrypty**.

## Użycie

**Skrypty → `nerd_planets`**, potem zakładki od 1 do 5 albo od razu **▶ Zrób wszystko**:
- *1 Źródło*: sekwencja wczytana w Siril albo *+ Nagranie…* / *+ Folder klatek…*. Ocena i stack biorą zaznaczone nagranie, *Zrób wszystko* wszystkie po kolei.
- *2 Ocena*: cel (planeta albo powierzchnia), miara, odrzucanie; potem ile klatek zostawić.
- *3 Stack*: punkty wyrównania, powiększenie, metoda, kolor.
- *4 Falki*: suwaki albo gotowe ustawienie, wykończenie; *Porównaj* pokazuje sam stack. *Zastosuj do obrazu w Siril* działa na obrazie otwartym teraz (np. stack z AutoStakkert!), Undo cofa zmianę.
- *5 Zapis*: folder i formaty.

**Konsola Siril:**
```
pyscript nerd_planets.py -stack                                   # sekwencja wczytana w Siril
pyscript nerd_planets.py -stack -file=/ścieżka/jowisz.ser -file=/ścieżka/saturn.avi
pyscript nerd_planets.py -stack -best=20 -metric=gradient -cfa=RGGB
pyscript nerd_planets.py -stack -target=surface -aps=5 -method=sigma -kappa=2.5
pyscript nerd_planets.py -stack -count=300 -up=1.5 -weight -tif -csv
pyscript nerd_planets.py -stack -dark=/ścieżka/dark.ser -start=100 -end=2000 -step=2
pyscript nerd_planets.py -sharpen -w=2.2,1.6,1.1 -dn=0.3,0.15     # falki na bieżącym obrazie
pyscript nerd_planets.py -lang=pl                                 # komunikaty po polsku (zapamiętane)
```
Inne flagi: `-norgb`, `-noblack`, `-nonorm`, `-keepedge`, `-rejectclip`, `-noantiring`, `-margin=`, `-sat=`, `-gamma=`, `-nopng`, `-noopen`, `-out=`, `-endian=`. `-w` to siła warstw falek (1 = bez zmian), `-dn` odszumianie warstw, od najdrobniejszej (1 px) w górę.
