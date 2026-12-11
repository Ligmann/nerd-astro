# Nerd Astro clodeAI · asystent Claude dla Siril

[English](README.md) · **Polski**

Plugin (skrypt Python, Siril ≥ 1.4), dzięki któremu Claude ma pełny dostęp do działającego Siril: uruchamia komendy, czyta statystyki, nagłówki FITS i dane sekwencji, mierzy gwiazdy i tło, ogląda podgląd obrazu, a w razie potrzeby wykonuje kod Pythona przez `sirilpy`. Pomaga w obróbce i ocenianiu zdjęć.

## Instalacja

Z głównego folderu repozytorium: `sh install.sh` (macOS / Linux) albo dwuklik na `install.bat` (Windows). Przy pierwszym uruchomieniu Siril sam doinstaluje pakiet `anthropic` do swojego venv.
Potem w Siril użyj **Scripts → Reload scripts** (albo uruchom Siril ponownie).

## Logowanie: subskrypcja Claude.ai (bez klucza API)

Jeśli masz zainstalowany i zalogowany **Claude Code** (`claude`), plugin z niego korzysta, więc działa na Twojej subskrypcji Claude.ai. Klucz API nie jest wtedy potrzebny.
Narzędzia Siril trafiają do Claude Code przez lokalny serwer MCP (127.0.0.1, zabezpieczony tokenem), a rozmowa jest kontynuowana między kolejnymi pytaniami.
Wybór połączenia: lista **Połączenie** na górze okna (Zalogowany / Klucz API / Automatycznie), w Ustawieniach albo `pyscript claude.py -backend auto|claude_code|api`. Domyślne `auto` używa klucza API, jeśli jest ustawiony, a w przeciwnym razie Claude Code.

## Klucz API (opcjonalnie)

Wybierz jedną z opcji:
- w oknie: **Ustawienia → Klucz API**,
- w konsoli Siril: `pyscript claude.py -key sk-ant-...` (uwaga: komenda zostanie w logu Siril),
- zmienna `ANTHROPIC_API_KEY` albo `ant auth login`. Działa to tylko wtedy, gdy Siril widzi środowisko: aplikacja uruchomiona z Findera zwykle go nie widzi.

Klucz jest zapisywany w `…/org.siril.Siril/siril/claude-assistant/config.json` z uprawnieniami 600.

## Użycie

**Okno czatu:** Scripts → `claude`. Masz w nim przyciski „Oceń obraz”, „Oceń sekwencję” i „Zaplanuj obróbkę”, a także Stop i Nową rozmowę.

**Konsola Siril:**
```
pyscript claude.py oceń wczytany stack i zaproponuj dalszą obróbkę
pyscript claude.py które klatki z tej sekwencji odrzucić?
pyscript claude.py zrób ekstrakcję tła i kalibrację kolorów SPCC
pyscript claude.py -new                 # nowa rozmowa
pyscript claude.py -gui                 # otwórz okno
pyscript claude.py -model claude-opus-5-5   -effort high
pyscript claude.py -confirm on          # okno pyta przed każdą komendą
pyscript claude.py -python off          # wyłącz wykonywanie kodu Python
pyscript claude.py -cleanup off         # zostaw pliki tymczasowe
pyscript claude.py -lang=pl             # polski interfejs (zapamiętywany)
pyscript claude.py -status
```
Odpowiedzi i wykonywane komendy pojawiają się w logu Siril. Konsola i okno korzystają z **tej samej rozmowy**.

## Okno: zakładki i funkcje

- **Ocena**: ocena zdjęcia, gwiazd i optyki, tła i gradientów, szumu i SNR, sekwencji.
- **Obróbka**: *Nadzoruj stackowanie* (od surowych klatek do stacka, z kontrolą każdego etapu i odrzucaniem słabych klatek), usuwanie gradientu, kalibracja kolorów, odszumianie, rozciąganie, pełna obróbka.
- **Nauka**: lekcje o narzędziach na Twoich danych oraz *Tryb nauki*, w którym Claude tłumaczy każdy krok przed wykonaniem.
- **Cel 🎯**:
  - *Doprowadź do wzoru*: wklej link albo wybierz zdjęcie, które Ci się podoba, i opisz efekt. Claude pracuje runda po rundzie, porównując wynik z wzorem, aż dojdzie do celu. Jeśli czegoś nie da się osiągnąć z Twoich danych, mówi to wprost i próbuje innej drogi.
  - *Doprowadź do najlepszego rezultatu*: bez wzoru. Claude ocenia obraz w skali 0–100 i poprawia go, dopóki kolejne rundy coś zmieniają. Na końcu zapisuje `best_final`.
  - *Tylko porównaj*: ocena podobieństwa do wzoru i plan, bez zmian w obrazie.
- **Pisanie w trakcie pracy**: gdy Claude pracuje, przycisk zmienia się na *Dopisz*. Twoja wiadomość trafia do Claude po bieżącym kroku, a w czacie pojawia się potwierdzenie „✓ Claude dostał Twoją wiadomość”.
- **Postęp i pozostały czas**: przy komendach na sekwencjach (kalibracja, rejestracja, konwersja…) pasek pokazuje procent, czas, który minął, i szacowany czas do końca. Szacunek opiera się na liczbie zapisanych klatek. Przy stackowaniu pokazywany jest tylko czas, który minął.
- **Błędy**: wszystkie błędy (komend Siril, narzędzi, połączenia) trafiają do pliku `…/org.siril.Siril/siril/claude-assistant/errors.log`. Otwierasz go przyciskiem *Błędy* albo przez `pyscript claude.py -errors`.

- **Historia kroków i przed/po**: każda zmiana obrazu zapisuje się jako osobny plik w folderze `process-nerd-astro-code` w katalogu roboczym Siril: `000_start.fit`, `001_crop.fit`, `002_subsky.fit`… Plik z poprzedniego kroku to stan *przed*. W tym samym folderze powstają:
  - `history.md`: co Claude zrobił i dlaczego, z komendą oraz plikami przed i po,
  - `steps.ssf`: skrypt Siril, którym powtórzysz te same kroki na innym obrazie,
  - `previews/`: miniatury kroków.

  W oknie przycisk **🖼 Przed/Po** pokazuje porównanie. Strzałkami ◀ ▶ przechodzisz między krokami, *Wczytaj w Siril* wraca do wybranego kroku, a *Folder* i *Historia* otwierają pliki. Zapis kroków wyłączysz w Ustawieniach.

## Miejsce na dysku: automatyczne sprzątanie

- Po zakończeniu zadania plugin usuwa **sekwencje pośrednie utworzone w tym zadaniu** (`pp_`, `r_`, `bkg_`, przekonwertowane klatki…). Oryginały, wyniki stackowania, mastery i obrazy zapisane jako pojedyncze pliki zostają. Sekwencja nadal wczytana w Siril też zostaje.
- Historia kroków trzyma pełne pliki FITS tylko dla obrazu startowego i **5 ostatnich kroków**; starsze kroki zachowują podgląd.
- Poniżej 5 GB wolnego miejsca Claude dostaje ostrzeżenie, a historia przestaje zapisywać nowe pliki FITS.

Wyłączysz to w Ustawieniach albo opcją `-cleanup off`. Język interfejsu zmienisz w Ustawieniach (Language / Język).

W konsoli działają też: `-goal <link|plik> opis`, `-best [życzenia]` i `-learn pytanie`.

## Narzędzia, których używa Claude

| narzędzie | co robi |
|---|---|
| `siril_command` | dowolna komenda Siril; Claude dostaje jej wynik z logu |
| `siril_status` | katalog roboczy, wczytany obraz lub sekwencja, lista plików |
| `image_stats` | statystyki kanałów, szum tła, obcięte piksele |
| `image_header` | nagłówek FITS i historia obróbki |
| `analyze_stars` | FWHM (px i ″), okrągłość, nasycenie, mapa 3×3 pola (tilt, koma) |
| `analyze_background` | siatka median tła: gradienty i zafarb |
| `view_image` | podgląd z autostretchem albo z rzeczywistymi wartościami pikseli, cały obraz albo wycinek 1:1 |
| `view_reference` | zdjęcie wzorcowe z pliku albo linku, z metrykami wyglądu do porównania |
| `sequence_info` | FWHM, wFWHM, okrągłość, tło i liczba gwiazd dla każdej klatki oraz podejrzane klatki |
| `list_files`, `read_log` | pliki i log |
| `run_python` | kod Python z pełnym `sirilpy` (można wyłączyć) |

## Bezpieczeństwo

Claude ma pełny dostęp, więc może zmieniać obraz i zapisywać pliki. Prompt każe mu nie nadpisywać i nie kasować oryginałów, ale jeśli chcesz zatwierdzać każdy krok, włącz w Ustawieniach „Pytaj przed każdą komendą” (działa w oknie). Zmiany obrazu cofniesz przez Undo w Siril.
