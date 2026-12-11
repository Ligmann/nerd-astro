# Nerd Astro Cockpit · UX overlay for Siril

**English** · [Polski](README.pl.md)

A floating panel that stays on top next to the Siril window. It fixes what bothers Siril users most, without changing Siril itself.

## What Siril users complain about

| Problem | Source | What Cockpit does |
|---|---|---|
| Panning a zoomed image is hidden: middle button or **Cmd + drag** on a Mac, which the docs do not mention | [Siril docs](https://siril.readthedocs.io/en/latest/GUI/main-interface.html), [pixls.us: Pan on macOS](https://discuss.pixls.us/t/pan-image-on-macos-ctrl-drag-doesnt-work/42464) | **Navigator**: drag the rectangle on the thumbnail (a "hand" tool), wheel to zoom; 25–400 % buttons and a shortcut cheat sheet |
| "More a toolbox than an interface", many steps for simple things | [Cloudy Nights: Siril nightmare](https://www.cloudynights.com/forums/topic/996739-siril-nightmare/) | **Command palette**: search every command with its help text, run with Enter |
| Confusing file loading and working directories | [pixls.us: GUI ideas](https://discuss.pixls.us/t/graphic-user-interface-ideas/23494) | **Recent folders**: switch with one click, open in the file manager |
| Hard stretch and display tools | [Cloudy Nights](https://www.cloudynights.com/forums/topic/996739-siril-nightmare/page/2/) | **One-click display mode** (linear, autostretch, asinh, log, histeq) and linked channels |
| macOS: GTK widgets, windows, file dialogs | [Cloudy Nights: Siril macOS mini review](https://www.cloudynights.com/forums/topic/958950-siril-macos-version-troublesome-for-me-mini-review/) | a native Qt window that stays on top |
| Steep learning curve | [Space.com review](https://www.space.com/stargazing/skywatching-kit/siril-astrophotography-software-review) | **Plugins** tab: Claude (assistant with a learning mode), hot pixels, gradient |

## Install

From the repository root: `sh install.sh` (macOS / Linux) or `install.bat` (Windows), then **Scripts → Reload scripts** and **Scripts → nerd_cockpit** in Siril.

## How the navigator works

Siril gives scripts the view offset and zoom (`get/set_siril_panzoom`), but not the window size. Cockpit measures it briefly: it switches the view to "fit", reads the values and restores your view. It does this for every new image and when you click **⟳ Refresh**, so click Refresh after resizing the Siril window.

If the rectangle moves the wrong way or does not match what you see, run `pyscript nerd_cockpit.py -selftest` in the Siril console (with an image loaded and no other script working) and attach the report from Siril's config folder (`nerd-astro-cockpit/selftest.txt`) to an issue.

## Limitations

Python scripts cannot change mouse handling inside the Siril window (GTK, written in C), so plain left-dragging in Siril itself still needs Cmd/Ctrl. Cockpit gives you the same in the navigator.
