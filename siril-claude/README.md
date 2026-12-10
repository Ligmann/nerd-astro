# Claude Assistant dla Siril

Plugin (skrypt Python, Siril ≥ 1.4), dzięki któremu Claude ma pełny dostęp do działającego Siril: uruchamia komendy, czyta statystyki, nagłówki FITS i dane sekwencji, mierzy gwiazdy i tło, ogląda podgląd obrazu, a w razie potrzeby wykonuje kod Pythona przez `sirilpy`. Pomaga w obróbce i ocenianiu zdjęć.

## Instalacja

```sh
./install.sh
```

Skrypt trafia do `~/Library/Application Support/org.siril.Siril/scripts/claude.py`. Przy pierwszym uruchomieniu Siril sam doinstaluje pakiet `anthropic` do swojego venv.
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
pyscript claude.py -status
```
Odpowiedzi i wykonywane komendy pojawiają się w logu Siril. Konsola i okno korzystają z **tej samej rozmowy**.

## Narzędzia, których używa Claude

| narzędzie | co robi |
|---|---|
| `siril_command` | dowolna komenda Siril; Claude dostaje jej wynik z logu |
| `siril_status` | katalog roboczy, wczytany obraz lub sekwencja, lista plików |
| `image_stats` | statystyki kanałów, szum tła, obcięte piksele |
| `image_header` | nagłówek FITS i historia obróbki |
| `analyze_stars` | FWHM (px i ″), okrągłość, nasycenie, mapa 3×3 pola (tilt, koma) |
| `analyze_background` | siatka median tła: gradienty i zafarb |
| `view_image` | podgląd z autostretchem (cały obraz albo wycinek 1:1), który Claude ogląda |
| `sequence_info` | FWHM, wFWHM, okrągłość, tło i liczba gwiazd dla każdej klatki oraz podejrzane klatki |
| `list_files`, `read_log` | pliki i log |
| `run_python` | kod Python z pełnym `sirilpy` (można wyłączyć) |

## Bezpieczeństwo

Claude ma pełny dostęp, więc może zmieniać obraz i zapisywać pliki. Prompt każe mu nie nadpisywać i nie kasować oryginałów, ale jeśli chcesz zatwierdzać każdy krok, włącz w Ustawieniach „Pytaj przed każdą komendą” (działa w oknie). Zmiany obrazu cofniesz przez Undo w Siril.
