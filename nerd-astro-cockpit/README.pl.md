# Nerd Astro Cockpit · nakładka UX dla Siril

[English](README.md) · **Polski**

Pływający panel, który zawsze jest na wierzchu obok okna Siril. Poprawia to, co w Siril najbardziej przeszkadza, bez zmiany samego programu.

## Na co narzekają użytkownicy Siril (analiza)

| Problem | Źródło | Co robi Cockpit |
|---|---|---|
| Przesuwanie powiększonego obrazu jest ukryte: środkowy przycisk albo **Cmd + przeciąganie** na Macu, czego nie ma w dokumentacji | [Siril docs](https://siril.readthedocs.io/en/latest/GUI/main-interface.html), [pixls.us: Pan on macOS](https://discuss.pixls.us/t/pan-image-on-macos-ctrl-drag-doesnt-work/42464) | **Nawigator**: przeciągasz prostokąt na miniaturze („łapka”), kółkiem zmieniasz powiększenie; do tego przyciski 25–400% i ściąga skrótów |
| „Bardziej skrzynka z narzędziami niż interfejs”, wiele kroków do prostych rzeczy | [Cloudy Nights: Siril nightmare](https://www.cloudynights.com/forums/topic/996739-siril-nightmare/) | **Paleta komend**: wyszukiwarka wszystkich komend z opisem i uruchamianie Enterem |
| Mylące wczytywanie plików i katalogi robocze | [pixls.us: GUI ideas](https://discuss.pixls.us/t/graphic-user-interface-ideas/23494) | **Ostatnie katalogi**: przejście jednym kliknięciem i otwieranie w menedżerze plików |
| Trudne narzędzia rozciągania i podglądu | [Cloudy Nights](https://www.cloudynights.com/forums/topic/996739-siril-nightmare/page/2/) | **Tryb podglądu jednym kliknięciem** (liniowy, autostretch, asinh, log, histeq) i łączenie kanałów |
| macOS: widżety GTK, okna, wybór plików | [Cloudy Nights: Siril macOS mini review](https://www.cloudynights.com/forums/topic/958950-siril-macos-version-troublesome-for-me-mini-review/) | natywne okno Qt, które zostaje na wierzchu |
| Stroma krzywa uczenia | [Space.com review](https://www.space.com/stargazing/skywatching-kit/siril-astrophotography-software-review) | zakładka **Pluginy**: Claude (asystent z trybem nauki), hot pixele, gradient |

## Instalacja

Z głównego folderu repozytorium: `sh install.sh` (macOS / Linux) albo `install.bat` (Windows).
Potem w Siril wybierz **Scripts → Reload scripts** i otwórz **Scripts → nerd_cockpit**.

## Nawigator: jak działa

Siril udostępnia skryptom przesunięcie i powiększenie widoku (`get/set_siril_panzoom`), ale nie rozmiar okna. Cockpit mierzy go na chwilę: przełącza widok na „dopasuj”, odczytuje wartości i przywraca poprzedni widok. Robi to przy każdym nowym obrazie i po kliknięciu **⟳ Odśwież**, więc po zmianie rozmiaru okna Siril kliknij Odśwież.

Jeśli prostokąt przesuwa się w złą stronę albo nie pokrywa się z tym, co widać w Siril, uruchom w konsoli `pyscript nerd_cockpit.py -probe` i wyślij wynik z logu. Zależności widoku zostały sprawdzone tylko na atrapie, nie w prawdziwym Siril.

## Ograniczenia

Skrypty Pythona nie mogą zmienić obsługi myszy w oknie Siril (to GTK w C), więc przeciąganie lewym przyciskiem w samym Siril nadal wymaga Cmd/Ctrl. Cockpit daje to samo w nawigatorze.
