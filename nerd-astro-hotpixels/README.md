# Nerd Astro · hot pixel removal (Siril plugin)

**English** · [Polski](README.pl.md)

A Python script for Siril ≥ 1.4. It finds single, isolated hot pixels (optionally also cold, i.e. dead, pixels) and replaces them with the median of their neighbours. Stars are left alone.

## How it detects

A pixel counts as hot only when all three conditions hold:
1. it is brighter than the 3×3 median by more than **k × noise** (noise estimated robustly from neighbour differences);
2. it is clearly brighter than its **brightest neighbour** (the *isolation* parameter);
3. its direct neighbours are **not raised**. A star, however sharp, always lifts the neighbouring pixels; a hot pixel does not.

For raw Bayer frames (**CFA**) only pixels of the same colour are compared. `auto` mode recognises CFA from the `BAYERPAT` header.

Test on a synthetic 3000×2000 image (400 stars, 1500 hot pixels): 99–99.9 % of hot pixels found, 3–11 false positives out of 6 million pixels, no star touched, about 0.2 s. In real Siril 1.4.5 on a stacked M42 image: 4–50 pixels removed, star statistics unchanged.
Limitation: clusters of 2+ adjacent hot pixels are left on purpose, to protect stars.

## Install

From the repository root: `sh install.sh` (macOS / Linux) or `install.bat` (Windows), then **Scripts → Reload scripts** in Siril.

## Use

**Window:** Scripts → `nerd_hotpixels`
- *Detect (preview)*: number of detected pixels and before/after tiles of the strongest ones.
- *Show in Siril*: red squares on the image in Siril.
- *Remove hot pixels*: changes the image; Siril's Undo reverts it.
- *Whole sequence*: every frame is processed into a new sequence `hp_<name>`, with progress and time left.
- *Language / Język*: English or Polski.

**Siril console:**
```
pyscript nerd_hotpixels.py -run                          # current image
pyscript nerd_hotpixels.py -run -sigma=6 -iso=0.5 -cold -cfa=auto
pyscript nerd_hotpixels.py -seq                          # whole sequence -> hp_<name>
pyscript nerd_hotpixels.py -run -lang=pl                 # Polish messages (remembered)
```

## Step history

On a single image it records a step in `<working dir>/process-nerd-astro-code`, like the clodeAI plugin: `NNN_hotpixels.fit`, a preview, an entry in `history.md` and the command in `steps.ssf`. Turn it off with the checkbox or `-nojournal`.
