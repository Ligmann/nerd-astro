# Nerd Astro · pluginy do Siril

**Darmowy projekt open source dla fanów astrofotografii, którzy obrabiają zdjęcia w [Siril](https://siril.org).**

Nerd Astro to zestaw skryptów Pythona do Siril ≥ 1.4. Dodają to, czego na co dzień w Siril brakuje: asystenta AI, wygodniejszą obsługę i narzędzia, które robią jedną rzecz porządnie. Każdy plugin działa samodzielnie, z własnym okienkiem i trybem konsolowym.

| Plugin | Co robi |
|---|---|
| [**nerd-astro-clodeAI**](nerd-astro-clodeAI/) | Asystent AI (Claude) z dostępem do Siril: ocenia zdjęcia, prowadzi obróbkę, nadzoruje stackowanie, uczy narzędzi, dąży do wybranego wzoru. Działa z subskrypcją Claude.ai albo kluczem API |
| [**nerd-astro-cockpit**](nerd-astro-cockpit/) | Nakładka UX na Siril: nawigator do przesuwania powiększonego obrazu, szybkie powiększenia i tryby podglądu, wyszukiwarka komend, ostatnie katalogi, ściąga skrótów |
| [**nerd-astro-hotpixels**](nerd-astro-hotpixels/) | Usuwanie hot pixeli (i opcjonalnie zimnych) bez ruszania gwiazd, także w danych CFA i całych sekwencjach |
| [**nerd-astro-background**](nerd-astro-background/) | Usuwanie gradientu, łuny i winietowania z ochroną mgławic, z podglądem przed / model / po |

Wspólna cecha: każda zmiana obrazu zapisuje się jako osobny, numerowany krok w `process-nerd-astro-code/` w katalogu roboczym (`001_hotpixels.fit`, `002_gradient.fit`, …). Do tego dochodzi czytelna `historia.md` i `kroki.ssf`, którym można powtórzyć całą obróbkę na innym zdjęciu.

## Instalacja

Wymagany jest Siril 1.4 lub nowszy z włączoną obsługą Pythona. Pakiety (numpy, opencv, scipy, PyQt6) Siril doinstaluje sam przy pierwszym uruchomieniu.

```sh
git clone git@github.com:Ligmann/nerd-astro.git
cd nerd-astro
for d in nerd-astro-*; do sh "$d/install.sh"; done
```

Potem w Siril wybierz **Scripts → Reload scripts**. Pluginy pojawią się w menu **Scripts**. Szczegóły i opcje konsolowe znajdziesz w README każdego folderu.

Skrypty instalują się na macOS do `~/Library/Application Support/org.siril.Siril/scripts`, a na Linuksie do `~/.local/share/siril/scripts`. Na Windowsie skopiuj pliki `.py` do folderu skryptów ustawionego w Siril (Preferencje → Skrypty).

## Zapraszam do rozwoju 🔭

To projekt robiony przez astrofotografa dla astrofotografów i chętnie przyjmę pomoc:

- **Zgłaszaj błędy i pomysły** w [Issues](https://github.com/Ligmann/nerd-astro/issues). Najbardziej przydaje się wersja Siril, system, plik `.fit` (albo jego wycinek) i to, co pokazał log.
- **Pull requesty** są mile widziane: poprawki, nowe pluginy, tłumaczenia, testy na Windows i Linux.
- **Pokaż wyniki**: jeśli obrabiasz Nerd Astro swoje zdjęcia, podziel się nimi. To najlepsza motywacja.

Kilka zasad dla kodu:
- jeden plugin to jeden plik `.py` w swoim folderze, z `install.sh` i `README.md`;
- tylko API `sirilpy`, bez modyfikowania Siril;
- zmiany obrazu z możliwością Undo i z zapisem kroku w `process-nerd-astro-code`;
- interfejs po polsku (tłumaczenia mile widziane).

Pomysły na dalszy rozwój: redukcja gwiazd, maski, wsparcie dla Windows w instalatorze, angielska wersja interfejsu.

## Licencja

[GPL-3.0-or-later](LICENSE), czyli tak samo jak Siril. Możesz używać, zmieniać i rozpowszechniać, pod warunkiem że zmiany też pozostaną otwarte.

Projekt nie jest powiązany z zespołem Siril. Siril to znak należący do jego autorów.
