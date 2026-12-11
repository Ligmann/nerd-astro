# Nerd Astro · planetary processing (Siril plugin)

**English** · [Polski](README.pl.md)

A Python script for Siril ≥ 1.4 that turns a planetary video into a sharp image without leaving Siril. The video can be loaded in Siril or added straight in the plugin window (SER, AVI, MP4, MOV, MKV, or a folder of FITS / TIFF / PNG frames). Several videos are processed one after another with the same settings.

The usual lucky-imaging order:

1. **Source**: frame range (from, to, every n-th), Bayer pattern (`auto` reads it from the file), byte order of 16-bit SER (`auto` picks it), optional dark (video or FITS, up to 64 frames averaged and subtracted before demosaicing).
2. **Grade**: sharpness of every frame: Laplacian, gradient or local contrast, independent of brightness. Adjustable graded area, rejection of frames where the planet touches the edge and of overexposed frames. The window shows the sorted quality curve.
3. **Select**: best N % or best N frames. *Mark them in Siril* keeps only those frames in the Siril sequence.
4. **Align**: centre of the disc, then sub-pixel phase correlation. Optional local alignment points (3×3, 5×5, 8×8 grid) for the Moon, the Sun and large planets in poor seeing.
5. **Stack**: mean or sigma-clipped mean (adjustable kappa), optional quality weighting, brightness normalisation (clouds), 1.5× / 2× upsampling (drizzle-like), crop around the planet.
6. **Colour**: R and B aligned to G (atmospheric dispersion), black point.
7. **Wavelets**: à trous, 6 layers like Registax, per-layer denoise, on luminance or per channel, with anti-ringing at the limb (adjustable). Live preview and presets.
8. **Finish and save**: saturation, gamma, colour denoise. Always `<name>_stack.fit` (linear) and `<name>_final.fit` (with wavelets), plus optional 16-bit TIFF, PNG and a CSV quality log (score, used or not, centre and shift of every frame). Output folder of your choice, `<working dir>/planets/` by default.

Settings are remembered between runs (*Restore default options* clears them).

## Typical sessions

- **Jupiter from a colour camera**: add the SER, leave CFA on auto, keep the best 20–30 %, choose the “Planet” wavelet preset and click *Process everything*. Red and blue fringes disappear on their own.
- **A whole planetary night**: add all the videos at once, set the options one time and click *Process everything*. Each video gets its own stack, final image and PNG.
- **Moon or Sun close-up**: target “surface”, measure “local contrast”, 5×5 alignment points, sigma clipping, then the “Moon / Sun” preset.
- **Only the sharpening**: already stacked in AutoStakkert! or Siril? Open it in Siril, set the wavelets in tab 4 and click *Apply to the image in Siril*; Undo reverts it.
- **Quick test on a long video**: “every n-th” = 5 in tab 1 to check the settings in a minute, then back to 1.

## Tests

On a synthetic Jupiter video (120 frames 320×240, ±18 px jitter, σ 0.6–3.2 px seeing blur, ±1 px R/B dispersion, noise, hot pixels, RGGB colour camera) written as 16-bit SER (little and big endian), AVI and a PNG folder: every source reads correctly, the Bayer pattern and byte order are detected on their own, dispersion measured at ±1.0 px. The dark removes the hot pixels (error against the original 0.46 → 0.24), 5×5 alignment points give the best result (0.18 after wavelets against 0.22 without), sigma clipping rejects about 0.8 % of pixels. FITS / TIFF / PNG / CSV output checked, window rendered in English and Polish.

**Not yet tested inside Siril on a real video.** If something fails, please report what the Siril console showed.

## Install

From the repository root: `sh install.sh` (macOS / Linux) or `install.bat` (Windows), then in Siril **Scripts → Reload scripts**.

## Use

**Scripts → `nerd_planets`**, then tabs 1 to 5, or **▶ Process everything** straight away:
- *1 Source*: the sequence loaded in Siril, or *+ Video…* / *+ Folder of frames…*. Grade and stack use the selected video, *Process everything* all of them in turn.
- *2 Grade*: target (planet or surface), measure, rejection; then how many frames to keep.
- *3 Stack*: alignment points, upsampling, method, colour.
- *4 Wavelets*: sliders or a preset, finish; *Compare* shows the plain stack. *Apply to the image in Siril* works on the image open now (e.g. a stack from AutoStakkert!), Undo reverts it.
- *5 Save*: folder and formats.

**Siril console:**
```
pyscript nerd_planets.py -stack                                   # sequence loaded in Siril
pyscript nerd_planets.py -stack -file=/path/jupiter.ser -file=/path/saturn.avi
pyscript nerd_planets.py -stack -best=20 -metric=gradient -cfa=RGGB
pyscript nerd_planets.py -stack -target=surface -aps=5 -method=sigma -kappa=2.5
pyscript nerd_planets.py -stack -count=300 -up=1.5 -weight -tif -csv
pyscript nerd_planets.py -stack -dark=/path/dark.ser -start=100 -end=2000 -step=2
pyscript nerd_planets.py -sharpen -w=2.2,1.6,1.1 -dn=0.3,0.15     # wavelets on the current image
pyscript nerd_planets.py -lang=en                                 # interface language (remembered)
```
Other flags: `-norgb`, `-noblack`, `-nonorm`, `-keepedge`, `-rejectclip`, `-noantiring`, `-margin=`, `-sat=`, `-gamma=`, `-nopng`, `-noopen`, `-out=`, `-endian=`. `-w` is the amount per wavelet layer (1 = unchanged), `-dn` the per-layer denoise, from the finest (1 px) up.
