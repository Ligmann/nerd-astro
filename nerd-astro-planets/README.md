# Nerd Astro · planetary processing (Siril plugin)

**English** · [Polski](README.pl.md)

A Python script for Siril ≥ 1.4 that turns a planetary video (SER, AVI or a FITS sequence) into a sharp image, without leaving Siril. It follows the usual "lucky imaging" order:

1. **Grade**: every frame gets a sharpness score (Laplacian energy around the planet, normalised by brightness). The window shows the sorted quality curve.
2. **Select**: keep the best N % (good seeing 30–50 %, poor seeing 5–15 %).
3. **Align**: centre on the planet's disc, then sub-pixel phase correlation against a reference built from the best frames.
4. **Stack**: average of the aligned frames.
5. **RGB**: red and blue are re-aligned to green (atmospheric dispersion); the shift is shown in pixels.
6. **Sharpen**: à trous wavelets, 6 layers as in Registax, with per-layer denoise and a live preview. They work on luminance, so colour noise is not amplified, and an anti-ringing step keeps a dark ring from appearing around the limb.

Targets: **planet** follows the disc (Jupiter, Saturn, Mars, Venus…); **surface** uses the whole frame (close-ups of the Moon or the Sun). Colour cameras: the Bayer pattern is read from the file (`auto`) or chosen by hand.

Test on a synthetic video (160 frames, 320×240, random jitter ±18 px, seeing blur σ 0.6–3.2 px, R/B dispersion ±1 px, noise): the frame ranking matched the true sharpness exactly, the dispersion was measured at +1.0 / −1.0 px, and the error against the ground truth went from 0.257 (best single frame) to 0.113 (stack) and 0.100 (stack + default wavelets). Background noise dropped about 6×. Not yet tested inside Siril on a real SER file.

Limitation: alignment is global (one alignment point). That suits planets; for large lunar or solar fields, where seeing distorts different parts of the frame differently, a multi-point stacker (AutoStakkert!, PSS) gives better results. You can still sharpen such a stack here with *Apply to the image in Siril*.

## Install

From the repository root: `sh install.sh` (macOS / Linux) or `install.bat` (Windows), then **Scripts → Reload scripts** in Siril.

## Use

Open the video in Siril (File → Open, or drag the SER / AVI in) so that it is loaded as a sequence. Then **Scripts → `nerd_planets`**:
- *1 · Grade frames*: pick the target and the colour mode, then grade. Large videos take a while; there is a progress bar with the time left.
- *2 · Select and stack*: set the share of frames to keep. *Mark them in Siril* includes only those frames in the Siril sequence, so you can also stack them with Siril itself.
- *3 · Sharpen*: presets (gentle, planet, strong, Moon / Sun) or per-layer sliders; *Compare* shows the stack without wavelets.
- *Save and open in Siril*: writes `<working dir>/planets/<name>_stack.fit` (linear stack) and `<name>_sharp.fit` (sharpened), 32-bit float, and opens the sharpened one.
- *Apply to the image in Siril*: wavelets on the image that is open now (e.g. a stack from AutoStakkert!). Siril's Undo reverts it.

**Siril console:**
```
pyscript nerd_planets.py -stack                                # grade, best 25 %, stack, sharpen, save, open
pyscript nerd_planets.py -stack -best=15 -target=planet -cfa=auto -norgb
pyscript nerd_planets.py -stack -target=surface -w=1.6,1.8,1.4,1.1
pyscript nerd_planets.py -sharpen -w=2.2,1.6,1.1 -dn=0.3,0.15  # wavelets on the current image
pyscript nerd_planets.py -lang=pl                              # Polish messages (remembered)
```
`-w` is the amount per wavelet layer (1 = unchanged), `-dn` the denoise per layer, both from the finest layer (1 px) up.
