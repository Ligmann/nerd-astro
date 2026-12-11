# Nerd Astro · gradient removal (Siril plugin)

**English** · [Polski](README.pl.md)

A Python script for Siril ≥ 1.4. It models the background (light pollution, the Moon, vignetting) from samples and removes the gradient. Works on linear data: after stacking, before stretching.

## How it works

1. **Samples**: the image is split into a grid. In every cell stars are removed by sigma clipping and the background value is the median of the rest.
2. **Object rejection**: the model is fitted several times. Samples brighter than the model by more than *tolerance × σ* (nebulae, galaxies) are dropped. You can also exclude areas with a selection in Siril.
3. **Model**: *RBF* (thin-plate spline with adjustable smoothness; flexible, good for glows in the corners) or a *polynomial* of degree 1–4 (simple gradient, vignetting).
4. **Correction**: *subtraction* for light gradients or *division* for vignetting. The background level is preserved; optionally the background colour is neutralised.

Synthetic test (2400×1600, gradient, corner glow, large nebula, 600 stars): background spread 6.9 % → about 1.5 %, the nebula keeps about 90 % of its contrast, about 0.5 s. In real Siril 1.4.5: 7.0 % → 0.1 % and 22.3 % → 4.0 % on stacked images.

## Install

From the repository root: `sh install.sh` (macOS / Linux) or `install.bat` (Windows), then **Scripts → Reload scripts** in Siril.

## Use

**Window:** Scripts → `nerd_background`
- *Analyse (preview)*: before, background model and after, with gradient % before and after. Changes nothing.
- *Show samples in Siril*: green = used, red = rejected (objects), orange = exclusions.
- *+ Exclude the Siril selection*: select a nebula or galaxy with the mouse in Siril and click.
- *Remove gradient*: changes the image; Siril's Undo reverts it.
- *Whole sequence*: every frame goes into a new sequence `nbg_<name>`, with progress and time left.
- *Language / Język*: English or Polski.

**Siril console:**
```
pyscript nerd_background.py -run
pyscript nerd_background.py -run -method=rbf -smooth=0.5 -grid=16 -tol=2 -mode=sub -neutral
pyscript nerd_background.py -run -method=poly -degree=2 -mode=div
pyscript nerd_background.py -seq
```

## Tips

- Nebula "disappears": raise *smoothness*, lower *tolerance* or exclude it with a selection.
- Glow remains in the corners: raise the *grid* and lower the *smoothness*.
- Vignetting without flats: *division* with a degree 2–3 polynomial.

## Step history

Every removal records a step in `<working dir>/process-nerd-astro-code` (`NNN_gradient.fit`, preview, `history.md`, `steps.ssf`), like the other Nerd Astro plugins.
