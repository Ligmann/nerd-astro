#!/usr/bin/env python3
"""Nerd Astro, Moon section: textures of the globe from the NASA SVS "CGI Moon Kit" (https://svs.gsfc.nasa.gov/4720/).

    pip install numpy pillow tifffile imagecodecs scipy
    python scripts/moon/make_globe.py <folder with ldem_64_uint.tif and lroc_color_poles_16k.tif> public/moon

Writes:
  base-color-v1.webp            2048 x 1024, brightness and colour without shadows (LROC WAC, Hapke normalised)
  base-relief-1k-v1.webp        first step of the next file, 1024 x 512
  base-relief-v1.webp           slopes of the same size: the east slope above the north slope, grey
  t/c-<x>-<y>-v1.webp           8 x 4 tiles of an 8192 x 4096 colour map, each with a gutter of 8 pixels
  t/r-<x>-<y>-v1.webp           the same for the slopes
  height-v1.bin.gz              elevation grid, 1440 x 720, see pack()
Slopes are tan(angle), stored as 128 + 127 * sign(s) * sqrt(|s|), so flat ground stays clean after compression.
When a picture changes, change the version in its name: files are cached for a year.
"""
import gzip, sys
from pathlib import Path
import numpy as np
import tifffile
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
R = 1737400.0
GUT = 8


def mean_down(a, k):
    h, w = a.shape[0] // k, a.shape[1] // k
    return a[:h * k, :w * k].reshape(h, k, w, k, *a.shape[2:]).mean((1, 3), dtype=np.float64).astype(np.float32)


def slopes(h):
    """East and north slope of a global grid in metres (row 0 = north, column 0 = 180 W)."""
    n, m = h.shape
    lat = np.radians(90 - (np.arange(n) + .5) * 180 / n)
    dy = np.pi * R / n
    dx = 2 * np.pi * R / m * np.maximum(np.cos(lat), 1e-3)[:, None]
    e = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * dx)
    p = np.vstack([np.roll(h[:1], m // 2, 1), h, np.roll(h[-1:], m // 2, 1)])  # over the pole
    return e, (p[:-2] - p[2:]) / (2 * dy)


def grey(s):
    return np.clip(np.round(128 + 127 * np.sign(s) * np.sqrt(np.abs(np.clip(s, -1, 1)))), 0, 255).astype(np.uint8)


def pack(h, step):
    """16-bit grid: heights in `step` metres, difference from (left + up - up-left), low bytes then high bytes, gzip."""
    q = np.round(h / step).astype(np.int32)
    p = np.pad(q, ((1, 0), (1, 0)))
    d = (q - (p[1:, :-1] + p[:-1, 1:] - p[:-1, :-1])).astype(np.int64)
    z = np.where(d >= 0, 2 * d, -2 * d - 1).astype(np.uint16)
    return gzip.compress((z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes(), 9, mtime=0)


def tiles(img, kind, out, quality):
    h, w = img.shape[:2]
    wide = np.concatenate([img[:, -GUT:], img, img[:, :GUT]], 1)
    full = np.concatenate([wide[:1].repeat(GUT, 0), wide, wide[-1:].repeat(GUT, 0)], 0)
    for y in range(4):
        for x in range(8):
            t = full[y * 1024:y * 1024 + 1024 + 2 * GUT, x * 1024:x * 1024 + 1024 + 2 * GUT]
            yield t, out / f't/{kind}-{x}-{y}-v1.webp', quality


def save(a, path, quality):
    Image.fromarray(a).save(path, 'WEBP', quality=quality, method=6)


def main(src, out):
    (out / 't').mkdir(parents=True, exist_ok=True)
    col = Image.open(src / 'lroc_color_poles_16k.tif')
    c8 = np.asarray(col.resize((8192, 4096), Image.LANCZOS))
    save(np.asarray(Image.fromarray(c8).resize((2048, 1024), Image.LANCZOS)), out / 'base-color-v1.webp', 70)
    for t, p, q in tiles(c8, 'c', out, 70):
        save(t, p, q)
    raw = tifffile.imread(src / 'ldem_64_uint.tif')
    h = np.empty((4096, 8192), np.float32)
    for b in range(0, 11520, 1440):  # 23040 x 11520 -> 8192 x 4096 in bands, to save memory
        band = raw[b:b + 1440].astype(np.float32) / 2 - 10000
        h[b * 4096 // 11520:(b + 1440) * 4096 // 11520] = np.asarray(Image.fromarray(band).resize((8192, 512), Image.BOX))
    e, n = slopes(h)
    ge, gn = grey(e), grey(n)
    for (a, p, q), (b, _, _) in zip(tiles(ge, 'r', out, 55), tiles(gn, 'r', out, 55)):
        save(np.vstack([a, b]), p, q)
    e, n = slopes(mean_down(h, 4))
    save(np.vstack([grey(e), grey(n)]), out / 'base-relief-v1.webp', 50)
    e, n = slopes(mean_down(h, 8))
    save(np.vstack([grey(e), grey(n)]), out / 'base-relief-1k-v1.webp', 50)
    low = mean_down(raw, 16) / 2 - 10000
    (out / 'height-v1.bin.gz').write_bytes(pack(low, 5))


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
