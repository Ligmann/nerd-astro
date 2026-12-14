# SkyNightStar: analiza planetariów i decyzje

Stan na 14 grudnia 2026. Podstawa: strony producentów, instrukcje, opisy w App Store i recenzje użytkowników (lista na końcu). Nie kopiujemy grafik, ikon, tekstów, plików danych ani układu ekranów z żadnej z tych aplikacji.

## Co jest na rynku

| | SkySafari 8 | Stellarium 26 | Telescopius | Sky Guide |
|---|---|---|---|---|
| Gdzie | iOS, Android, Mac | komputer, WWW, telefon | WWW, telefon | iOS |
| Cena | Basic, Plus, Pro (35–50 USD) i osobny abonament Premium | komputer i WWW za darmo, telefon z dopłatą | za darmo | dopłata |
| Gwiazdy | 120 tys. / 2,5 mln / 29 mln (z dodatkiem 109 mln) | ponad 600 tys., w mobilnej Plus 1,8 mld | brak mapy planetarium | wybór |
| Obiekty mgławicowe | 222 / 32,5 tys. / 784 tys. | ponad 80 tys., mobilna Plus 2,3 mln | duży katalog | wybór |
| Mocna strona | planowanie, czas, listy, sterowanie teleskopem | realizm, prostota, wtyczki | dobór celu, kadr, mozaika | wygląd, działa bez sieci |

## SkySafari: funkcje i przebieg pracy

- **Szukanie i informacje**: kategorie obiektów, karta obiektu z danymi, wykres wysokości, „Center”, orbita z bliska.
- **Czas**: panel z przewijaniem, jednostką, mnożnikiem i powrotem do teraz. Użytkownicy uważają go za najlepszy na rynku.
- **Dziś i planowanie**: Tonight at a Glance, kalendarz, Event Finder (zakres dat, typ, widoczność), Planner (typ, jasność, gwiazdozbiór).
- **Listy**: podświetlanie na mapie, sortowanie według górowania, „następny obiekt”, notatki i sesje obserwacyjne.
- **Sprzęt**: teleskopy, okulary, kamery, obracana ramka pola, sterowanie montażem.
- **Telefon w niebo**: kompas z ręczną poprawką; producent sam ostrzega, że błąd kompasu może przekraczać 10°.
- **Premium**: warunki obserwacyjne, mapa zanieczyszczenia światłem, artykuły, wspólne sesje.

**Za co chwalą**: pewność obliczeń, wielkość bazy, sterowanie czasem, planowanie.

**Na co narzekają**:
1. abonament obok jednorazowego zakupu,
2. ustawienia schowane głęboko i trudne do znalezienia,
3. szukanie nie zna części nazw zwyczajowych (na przykład „Jellyfish” dla IC 443),
4. długie wyszukiwanie zjawisk,
5. kompas, który „walczy” z przesuwaniem palcem, i błędy przy obrocie ekranu,
6. małe zmiany między płatnymi wersjami.

## Pozostałe

- **Stellarium**: chwalone za prostotę i wygląd nieba, darmowe. Wady: na komputerze opis obiektu jest nakładany na obraz i słabo czytelny, wersja WWW nie działa bez sieci i wymaga konta do dziennika, wersja mobilna często zachęca do dopłaty.
- **Telescopius**: najlepszy dobór celu do zdjęcia (wysokość, Księżyc, kadr), ale bez płynnej mapy nieba; użytkownicy zgłaszają kłopoty z logowaniem.
- **Sky Guide**: najładniejszy dla początkujących, kalendarz zjawisk; odległych zjawisk nie da się zapisać.

## Co bierzemy jako pomysł i co robimy lepiej

| Potrzeba | Nasze rozwiązanie |
|---|---|
| Zmiana czasu bez panelu z mnożnikami | **Wstęga nocy**: od południa do południa, z kolorami dnia, zmierzchu i ciemności oraz krzywą wysokości wybranego obiektu. Przeciągasz i od razu widzisz, kiedy obiekt jest wysoko i czy jest ciemno. Panel ze skokami i tempem jest pod zegarem |
| „Czy ja to zobaczę?” | Pierwsza linia karty: gołe oko, lornetka lub teleskop od ilu milimetrów, policzone dla klasy Bortle miejsca |
| Szukanie | Polskie, angielskie i niemieckie nazwy naraz, bez ogonków, z literówkami; nazwy zwyczajowe, M, NGC, IC, Caldwell, HIP, HD, współrzędne. Przy każdym wyniku wysokość i kierunek teraz |
| Ukryte ustawienia | Pięć przycisków na dole, każdy z podpisem. Wszystkie warstwy na jednym ekranie |
| Zjawiska | Rok zjawisk dla miejsca liczony w kilka sekund w tle; „tylko to, co stąd widać” włączone od razu |
| Kompas a palec | W trybie kompasu przesunięcie palcem nie wyłącza trybu, tylko poprawia kierunek |
| Dzisiejsza noc | Jedna strona: ciemność bez Księżyca, planety, najlepsze obiekty dla sprzętu i horyzontu, przeloty ISS, 30 najbliższych nocy |
| Konto, abonament, reklamy | Brak. Miejsce, listy i sprzęt zostają w przeglądarce, z eksportem do pliku |
| Dostępność | Lista „Widać teraz” zastępuje obraz, całość działa z klawiatury, tryb czerwony obejmuje cały ekran |

## Czego strona WWW nie może albo czego świadomie nie ma

- Sterowania montażem (Bluetooth, Wi-Fi, port szeregowy): przeglądarki telefonów na to nie pozwalają.
- Pewnego kompasu: zależy od telefonu i przeglądarki, na komputerze go nie ma.
- Powiadomień przy zamkniętej stronie bez serwera. Zamiast nich pliki kalendarza z przypomnieniem.
- Baz na miliardy gwiazd bez sieci. Mamy 870 tys. gwiazd do 11 mag i 13,4 tys. obiektów NGC/IC, dobierane przy przybliżaniu.
- Zdjęć nieba w kadrze: wymagałyby zapytań do cudzych serwerów; do rozważenia w następnym etapie, za zgodą użytkownika.

## Decyzje techniczne

- Własny, mały silnik WebGL 2 zamiast biblioteki 3D: mniej kodu do pobrania, cała geometria w karcie graficznej.
- Obliczenia: `astronomy-engine`, wspólny dla wszystkich stron o niebie. Komety i planetoidy z elementów orbit, księżyce planet z dopasowanych elips do danych JPL.
- Dane o zmiennej wielkości dopiero na żądanie. Adres udostępnianego widoku zawiera obiekt, czas i pole, nigdy miejsce; część po `#` nie trafia też na serwer.
- Pogoda tylko po włączeniu, z Open-Meteo, ze współrzędnymi zaokrąglonymi do około 10 km i z informacją o tym przed pierwszym zapytaniem.

## Źródła

- SkySafari: instrukcja (userguide.skysafariastronomy.com), porównanie wydań (skysafariastronomy.com/pages/comparison-chart), karty i opinie w App Store (id6752672420, id1567658979)
- Stellarium: stellarium.org, stellarium.com/products, stellarium-web.org, grupa stellarium w Google Groups, recenzja digitalcameraworld.com
- Telescopius: telescopius.com, App Store id6479415751
- Sky Guide: strona producenta i opinie w App Store
