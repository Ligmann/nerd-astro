# Nerd Astro · usuwanie gradientu (plugin Siril)

[English](README.md) · **Polski**

Skrypt Pythona dla Siril ≥ 1.4. Modeluje tło (łuna miasta, Księżyc, winietowanie) z próbek i usuwa gradient. Działa na danych liniowych, czyli po stacku, a przed rozciągnięciem.

## Jak działa

1. **Próbki**: obraz jest dzielony na siatkę. W każdym polu gwiazdy odcina sigma-clipping, a wartość tła to mediana tego, co zostanie.
2. **Odrzucanie obiektów**: model jest dopasowywany kilka razy. Próbki jaśniejsze od modelu o więcej niż *tolerancja × σ* (mgławice, galaktyki) wypadają. Obszary możesz też wykluczyć ręcznie zaznaczeniem w Siril.
3. **Model**: *RBF* (thin-plate spline z regulowaną gładkością; elastyczny, dobry na łuny w rogach) albo *wielomian* stopnia 1–4 (prosty gradient, winietowanie).
4. **Korekcja**: *odejmowanie* dla gradientów od światła albo *dzielenie* dla winietowania. Poziom tła zostaje zachowany, a opcjonalnie tło dostaje neutralny kolor.

Test na sztucznym obrazie 2400×1600 z gradientem, łuną w rogu, dużą mgławicą i 600 gwiazdami: rozpiętość tła spadła z 6,9% do ok. 1,5%, a mgławica zachowała ok. 90% kontrastu. Czas: ok. 0,5 s.

## Instalacja

Z głównego folderu repozytorium: `sh install.sh` (macOS / Linux) albo `install.bat` (Windows).
Potem w Siril wybierz **Scripts → Reload scripts**.

## Użycie

**Okno:** Scripts → `nerd_background`
- *Analizuj (podgląd)*: pokazuje obraz przed, model tła i obraz po, z gradientem w % przed i po. Niczego nie zmienia.
- *Pokaż próbki w Siril*: zielone próbki są użyte, czerwone odrzucone (obiekty), a pomarańczowe pola to wykluczenia.
- *+ Wyklucz zaznaczenie z Siril*: zaznacz myszą mgławicę lub galaktykę w Siril i kliknij przycisk.
- *Usuń gradient*: zmienia obraz; można to cofnąć przez Undo w Siril.
- *Cała sekwencja*: każda klatka jest przetwarzana do nowej sekwencji `nbg_<nazwa>`, z paskiem postępu i pozostałym czasem.

**Konsola Siril:**
```
pyscript nerd_background.py -run
pyscript nerd_background.py -run -method=rbf -smooth=0.5 -grid=16 -tol=2 -mode=sub -neutral
pyscript nerd_background.py -run -method=poly -degree=2 -mode=div
pyscript nerd_background.py -seq
```

## Wskazówki

- Jeśli mgławica „znika”, zwiększ *gładkość*, zmniejsz *tolerancję* albo wyklucz ją zaznaczeniem.
- Jeśli w rogach zostaje łuna, zwiększ *siatkę* i zmniejsz *gładkość*.
- Na winietowanie, gdy brak flatów, wybierz *dzielenie* i wielomian stopnia 2–3.

## Historia kroków

Każde usunięcie zapisuje krok w `<katalog roboczy>/process-nerd-astro-code` (`NNN_gradient.fit`, podgląd, `history.md`, `steps.ssf`), tak samo jak pozostałe pluginy Nerd Astro. Widać to też w panelu Przed/Po w oknie Claude.
