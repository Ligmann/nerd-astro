# Nerd Astro · plugins for Siril

**English** · [Polski](README.pl.md) · [Deutsch](README.de.md)

🌐 Website: http://ekluuuv.cluster121.hosting.ovh.net/nerd-astro/en/ (download, plugin pages, idea form; source in [`nerd-astro-website/`](nerd-astro-website/))

**A free, open-source project for astrophotography fans who process their images in [Siril](https://siril.org).**

Nerd Astro is a set of Python scripts for Siril ≥ 1.4 on **macOS, Windows and Linux**. They add what Siril users miss every day: an AI assistant, a friendlier interface and tools that do one thing well. Each plugin works on its own, with its own window and a console mode, in **English or Polish**.

| Plugin | What it does |
|---|---|
| [**nerd-astro-clodeAI**](nerd-astro-clodeAI/) | AI assistant (Claude) with access to Siril: evaluates images, guides processing, supervises stacking, teaches the tools, works towards a reference picture. Works with a Claude.ai subscription or an API key. Cleans up its temporary files |
| [**nerd-astro-cockpit**](nerd-astro-cockpit/) | UX overlay for Siril: navigator to pan a zoomed image, quick zoom and display modes, command search, recent folders, shortcut cheat sheet |
| [**nerd-astro-hotpixels**](nerd-astro-hotpixels/) | Hot (and optionally cold) pixel removal that leaves stars alone, also for CFA data and whole sequences |
| [**nerd-astro-background**](nerd-astro-background/) | Gradient, light-pollution and vignetting removal that protects nebulae, with a before / model / after preview |
| [**nerd-astro-planets**](nerd-astro-planets/) | Planetary processing from a SER / AVI video: frame grading, best-frame selection, alignment, stacking, RGB dispersion fix and Registax-style wavelets with a live preview |

Shared feature (except the planets plugin, which writes its results to `planets/`): every change of the image is saved as a separate, numbered step in `process-nerd-astro-code/` in the working directory (`001_hotpixels.fit`, `002_gradient.fit`, …), with a readable `history.md` and `steps.ssf`, a script that repeats the whole processing on another image.

## Install

You need Siril 1.4 or newer with Python support. Siril installs the packages (numpy, opencv, scipy, PyQt6) by itself on first start.

**Download** the repository ([ZIP](https://github.com/Ligmann/nerd-astro/archive/refs/heads/main.zip)) or clone it:
```sh
git clone https://github.com/Ligmann/nerd-astro.git
```

| System | Run |
|---|---|
| macOS / Linux | `sh install.sh` |
| Windows | double-click `install.bat` |

Then in Siril: **Scripts → Reload scripts**. The plugins appear in the **Scripts** menu. If not, add the folder printed by the installer in *Preferences → Scripts*.

**Language:** English by default. Switch in any plugin window (*Language / Język*) or in the Siril console: `pyscript nerd_cockpit.py -lang=pl`.

## Contribute 🔭

This project is made by an astrophotographer for astrophotographers, and help is very welcome:

- **Ideas and bugs** in [Issues](https://github.com/Ligmann/nerd-astro/issues/new/choose): there are forms for a *new plugin idea*, an *improvement* of an existing one and a *bug report*. For bugs, the Siril version, OS, a `.fit` file (or a crop) and the log help most.
- **Pull requests**: fixes, new plugins, translations (German UI wanted!), testing on Windows and Linux.
- **Show your results**: if you process your pictures with Nerd Astro, share them. That is the best motivation.

Code rules:
- one plugin = one `.py` file in its own `nerd-astro-<name>/` folder, with `README.md` (English) and `README.pl.md`;
- only the `sirilpy` API, Siril itself is not modified;
- image changes support Undo and record a step in `process-nerd-astro-code`;
- every UI text goes through `_t("English", "Polski")`.

Ideas for the future: star reduction, masks, a German interface, automatic sky-quality reports.

## License

[GPL-3.0-or-later](LICENSE), the same as Siril. You may use, change and share it, as long as your changes stay open too.

Not affiliated with the Siril team. Siril is a trademark of its authors.
