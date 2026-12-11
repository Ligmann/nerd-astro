# Nerd Astro · pluginy do Siril

[English](README.md) · **Polski** · [Deutsch](README.de.md)

🌐 Strona: http://ekluuuv.cluster121.hosting.ovh.net/nerd-astro/pl/ (pobieranie, opisy pluginów, formularz pomysłów; kod w [`nerd-astro-website/`](nerd-astro-website/))

**Darmowy projekt open source dla fanów astrofotografii, którzy obrabiają zdjęcia w [Siril](https://siril.org).**

Nerd Astro to zestaw skryptów Pythona do Siril ≥ 1.4 na **macOS, Windows i Linux**, z interfejsem **po angielsku lub po polsku**. Dodają to, czego na co dzień w Siril brakuje: asystenta AI, wygodniejszą obsługę i narzędzia, które robią jedną rzecz porządnie. Każdy plugin działa samodzielnie, z własnym okienkiem i trybem konsolowym.

| Plugin | Co robi |
|---|---|
| [**nerd-astro-clodeAI**](nerd-astro-clodeAI/) | Asystent AI (Claude) z dostępem do Siril: ocenia zdjęcia, prowadzi obróbkę, nadzoruje stackowanie, uczy narzędzi, dąży do wybranego wzoru. Działa z subskrypcją Claude.ai albo kluczem API |
| [**nerd-astro-cockpit**](nerd-astro-cockpit/) | Nakładka UX na Siril: nawigator do przesuwania powiększonego obrazu, szybkie powiększenia i tryby podglądu, wyszukiwarka komend, ostatnie katalogi, ściąga skrótów |
| [**nerd-astro-hotpixels**](nerd-astro-hotpixels/) | Usuwanie hot pixeli (i opcjonalnie zimnych) bez ruszania gwiazd, także w danych CFA i całych sekwencjach |
| [**nerd-astro-background**](nerd-astro-background/) | Usuwanie gradientu, łuny i winietowania z ochroną mgławic, z podglądem przed / model / po |
| [**nerd-astro-planets**](nerd-astro-planets/) | Obróbka planet z nagrania SER / AVI: ocena klatek, wybór najlepszych, wyrównanie, stack, korekta dyspersji RGB i falki jak w Registaxie z podglądem na żywo |

Wspólna cecha (poza pluginem do planet, który zapisuje wyniki w `planets/`): każda zmiana obrazu zapisuje się jako osobny, numerowany krok w `process-nerd-astro-code/` w katalogu roboczym (`001_hotpixels.fit`, `002_gradient.fit`, …). Do tego dochodzi czytelna `history.md` i `steps.ssf`, którym można powtórzyć całą obróbkę na innym zdjęciu.

## Instalacja

Wymagany jest Siril 1.4 lub nowszy z włączoną obsługą Pythona. Pakiety (numpy, opencv, scipy, PyQt6) Siril doinstaluje sam przy pierwszym uruchomieniu.

Pobierz repozytorium ([ZIP](https://github.com/Ligmann/nerd-astro/archive/refs/heads/main.zip)) albo sklonuj je:
```sh
git clone https://github.com/Ligmann/nerd-astro.git
```

| System | Uruchom |
|---|---|
| macOS / Linux | `sh install.sh` |
| Windows | dwuklik na `install.bat` |

**Język:** domyślnie angielski. Zmienisz go w oknie każdego pluginu (*Language / Język*) albo w konsoli Siril: `pyscript nerd_cockpit.py -lang=pl`.

Potem w Siril wybierz **Scripts → Reload scripts**. Pluginy pojawią się w menu **Scripts**. Szczegóły i opcje konsolowe znajdziesz w README każdego folderu.


## Zapraszam do rozwoju 🔭

To projekt robiony przez astrofotografa dla astrofotografów i chętnie przyjmę pomoc:

- **Zgłaszaj błędy i pomysły** w [Issues](https://github.com/Ligmann/nerd-astro/issues/new/choose): są formularze na *pomysł na nowy plugin*, *ulepszenie* istniejącego i *zgłoszenie błędu*. Najbardziej przydaje się wersja Siril, system, plik `.fit` (albo jego wycinek) i to, co pokazał log.
- **Pull requesty** są mile widziane: poprawki, nowe pluginy, tłumaczenia, testy na Windows i Linux.
- **Pokaż wyniki**: jeśli obrabiasz Nerd Astro swoje zdjęcia, podziel się nimi. To najlepsza motywacja.

Kilka zasad dla kodu:
- jeden plugin to jeden plik `.py` w folderze `nerd-astro-<nazwa>/`, z `README.md` (po angielsku) i `README.pl.md`;
- tylko API `sirilpy`, bez modyfikowania Siril;
- zmiany obrazu z możliwością Undo i z zapisem kroku w `process-nerd-astro-code`;
- każdy tekst interfejsu przez `_t("English", "Polski")` (tłumaczenie niemieckie mile widziane).

Pomysły na dalszy rozwój: redukcja gwiazd, maski, niemiecka wersja interfejsu, automatyczne raporty jakości nieba.

## Licencja

[GPL-3.0-or-later](LICENSE), czyli tak samo jak Siril. Możesz używać, zmieniać i rozpowszechniać, pod warunkiem że zmiany też pozostaną otwarte.

Projekt nie jest powiązany z zespołem Siril. Siril to znak należący do jego autorów.
