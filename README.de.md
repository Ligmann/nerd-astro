# Nerd Astro · Plugins für Siril

[English](README.md) · [Polski](README.pl.md) · **Deutsch**

🌐 Website: http://ekluuuv.cluster121.hosting.ovh.net/nerd-astro/de/ (Download, Plugin-Seiten, Ideenformular; Quellcode in [`nerd-astro-website/`](nerd-astro-website/))

**Ein kostenloses Open-Source-Projekt für Astrofotografie-Fans, die ihre Bilder in [Siril](https://siril.org) bearbeiten.**

Nerd Astro ist eine Sammlung von Python-Skripten für Siril ≥ 1.4 unter **macOS, Windows und Linux**. Sie ergänzen, was Siril-Nutzern im Alltag fehlt: einen KI-Assistenten, eine angenehmere Bedienung und Werkzeuge, die eine Aufgabe richtig gut erledigen. Jedes Plugin funktioniert eigenständig, mit eigenem Fenster und Konsolenmodus. Die Oberfläche gibt es auf **Englisch und Polnisch**.

| Plugin | Was es macht |
|---|---|
| [**nerd-astro-clodeAI**](nerd-astro-clodeAI/) | KI-Assistent (Claude) mit Zugriff auf Siril: bewertet Bilder, führt durch die Bearbeitung, überwacht das Stacking, erklärt die Werkzeuge, arbeitet auf ein Vorbild hin. Funktioniert mit einem Claude.ai-Abo oder einem API-Schlüssel. Räumt temporäre Dateien selbst auf |
| [**nerd-astro-cockpit**](nerd-astro-cockpit/) | UX-Overlay für Siril: Navigator zum Verschieben eines vergrößerten Bildes, schneller Zoom und Anzeigemodi, Befehlssuche, letzte Ordner, Spickzettel für Tastenkürzel |
| [**nerd-astro-hotpixels**](nerd-astro-hotpixels/) | Entfernt Hot- (und optional Cold-)Pixel, ohne Sterne anzutasten, auch für CFA-Daten und ganze Sequenzen |
| [**nerd-astro-background**](nerd-astro-background/) | Entfernt Gradienten, Lichtverschmutzung und Vignettierung und schützt dabei Nebel, mit Vorschau vorher / Modell / nachher |
| [**nerd-astro-planets**](nerd-astro-planets/) | Planetenbearbeitung aus einem SER- / AVI-Video: Bildbewertung, Auswahl der besten Bilder, Ausrichtung, Stacking, Korrektur der RGB-Dispersion und Wavelets wie in Registax mit Live-Vorschau |

Gemeinsam (außer beim Planeten-Plugin, das seine Ergebnisse in `planets/` schreibt): Jede Änderung am Bild wird als eigener, nummerierter Schritt in `process-nerd-astro-code/` im Arbeitsverzeichnis gespeichert (`001_hotpixels.fit`, `002_gradient.fit`, …), zusammen mit einer lesbaren `history.md` und `steps.ssf`, einem Skript, das die ganze Bearbeitung an einem anderen Bild wiederholt.

## Installation

Benötigt wird Siril 1.4 oder neuer mit Python-Unterstützung. Die Pakete (numpy, opencv, scipy, PyQt6) installiert Siril beim ersten Start selbst.

**Herunterladen** ([ZIP](https://github.com/Ligmann/nerd-astro/archive/refs/heads/main.zip)) oder klonen:
```sh
git clone https://github.com/Ligmann/nerd-astro.git
```

| System | Ausführen |
|---|---|
| macOS / Linux | `sh install.sh` |
| Windows | Doppelklick auf `install.bat` |

Danach in Siril: **Scripts → Reload scripts**. Die Plugins erscheinen im Menü **Scripts**. Falls nicht, den vom Installer angezeigten Ordner unter *Einstellungen → Skripte* hinzufügen.

## Mitmachen 🔭

Das Projekt stammt von einem Astrofotografen für Astrofotografen, und Hilfe ist sehr willkommen:

- **Ideen und Fehler** in den [Issues](https://github.com/Ligmann/nerd-astro/issues/new/choose): Es gibt Formulare für eine *neue Plugin-Idee*, eine *Verbesserung* eines bestehenden Plugins und einen *Fehlerbericht*. Gerne auch auf Deutsch.
- **Pull Requests**: Korrekturen, neue Plugins, Übersetzungen (eine deutsche Oberfläche wird gesucht!), Tests unter Windows und Linux.
- **Zeig deine Ergebnisse**: Wenn du deine Bilder mit Nerd Astro bearbeitest, teile sie. Das ist die beste Motivation.

## Lizenz

[GPL-3.0-or-later](LICENSE), wie Siril. Du darfst die Software nutzen, ändern und weitergeben, solange deine Änderungen ebenfalls offen bleiben.

Nicht mit dem Siril-Team verbunden. Siril ist eine Marke seiner Autoren.
