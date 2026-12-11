# Nerd Astro - Planetary processing for Siril
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Version 1.1.0
"""
Nerd Astro: planetary processing (Siril >= 1.4)
===============================================

Turns planetary videos into sharp images, in the usual "lucky imaging" order:

  1. source   - the sequence loaded in Siril, or video files added in the window
                (SER, AVI, MP4, MOV, MKV) or a folder of frames (FITS, TIFF, PNG,
                JPG); several videos can be queued and processed in one go
  2. grade    - sharpness of every frame (Laplacian, gradient or local contrast),
                optional rejection of clipped frames and of a planet cut by the edge
  3. select   - best N % or best N frames
  4. align    - centre on the planet, sub-pixel phase correlation, optional local
                alignment points (grid) for the Moon and the Sun
  5. stack    - mean or sigma-clipped mean, optional quality weighting, brightness
                normalisation and 1.5x / 2x upsampling
  6. colour   - R and B re-aligned to G (atmospheric dispersion), black point
  7. sharpen  - a trous wavelets (6 layers, like Registax) with per-layer denoise,
                on luminance or per channel, with anti-ringing at the limb
  8. finish   - colour denoise, saturation, gamma; FITS 32-bit, TIFF 16-bit, PNG,
                quality log (CSV)

Usage
-----
Window:  Scripts menu -> nerd_planets
Console:
    pyscript nerd_planets.py -stack                        (sequence loaded in Siril)
    pyscript nerd_planets.py -stack -file=/path/jupiter.ser -file=/path/saturn.avi
    pyscript nerd_planets.py -stack -best=20 -target=planet -metric=laplace -aps=0
    pyscript nerd_planets.py -stack -target=surface -aps=5 -method=sigma -kappa=2.5
    pyscript nerd_planets.py -stack -count=300 -up=1.5 -weight -tif -csv
    pyscript nerd_planets.py -stack -dark=/path/dark.ser -start=100 -end=2000 -step=2
    pyscript nerd_planets.py -sharpen -w=2.2,1.6,1.1 -dn=0.3,0.15   (current image)
    -lang=en|pl                                            (interface language)

Results go to <working dir>/planets/ (or the folder chosen in the window):
<name>_stack.fit (linear stack) and <name>_final.fit (sharpened), plus
optional .tif / .png / _quality.csv.
"""

import sys
import os
import json
import time
import struct
import argparse
import contextlib
import traceback

import sirilpy as s
s.ensure_installed("opencv-python")

import numpy as np
import cv2

# --------------------------------------------------------------------------- #
# Language and settings (shared by all Nerd Astro plugins)
# --------------------------------------------------------------------------- #
NERD_SETTINGS = os.environ.get("NERD_ASTRO_SETTINGS") or os.path.join(os.path.expanduser("~"), ".nerd-astro", "settings.json")
LANGUAGES = [("en", "English"), ("pl", "Polski")]


def _read_settings():
    try:
        with open(NERD_SETTINGS, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def _write_settings(st):
    try:
        os.makedirs(os.path.dirname(NERD_SETTINGS), exist_ok=True)
        with open(NERD_SETTINGS, "w", encoding="utf-8") as f:
            json.dump(st, f, indent=1, ensure_ascii=False)
    except OSError:
        pass


def set_lang(code):
    if code in dict(LANGUAGES):
        st = _read_settings()
        st["lang"] = code
        _write_settings(st)


def _initial_lang():
    for a in sys.argv[1:]:
        if a.startswith("-lang="):
            code = a.split("=", 1)[1].strip().lower()
            if code in dict(LANGUAGES):
                set_lang(code)
                return code
    code = _read_settings().get("lang", "en")
    return code if code in dict(LANGUAGES) else "en"


LANG = _initial_lang()


def _t(en, pl):
    """Pick the UI text for the current language."""
    return pl if LANG == "pl" else en


VERSION = "1.1.0"
OUT_DIR = "planets"
N_LAYERS = 6
CFA_CHOICES = ["auto", "none", "RGGB", "BGGR", "GRBG", "GBRG"]
IMAGE_EXT = (".fit", ".fits", ".fts", ".tif", ".tiff", ".png", ".jpg", ".jpeg", ".bmp")

DEFAULTS = {
    # source
    "start": 0, "end": 0, "step": 1, "cfa": "auto", "endian": "auto", "dark": "",
    # grading and selection
    "target": "planet", "metric": "laplace", "area": 1.5, "reject_edge": True, "reject_clip": False,
    "select": "percent", "best": 25.0, "count": 300,
    # alignment and stacking
    "aps": 0, "upsample": 1.0, "method": "mean", "kappa": 2.5, "weight": False, "normalize": True,
    "rgb": True, "margin": 1.6, "black": True,
    # wavelets and finish
    "gains": [2.2, 1.6, 1.1, 1.0, 1.0, 1.0], "denoise": [0.3, 0.15, 0.0, 0.0, 0.0, 0.0],
    "sharp_mode": "lum", "antiring": True, "ring": 0.1, "saturation": 1.0, "gamma": 1.0, "chroma_dn": 0.0,
    # output
    "outdir": "", "tif": False, "png": True, "csv": False, "open": True,
}

# OpenCV names Bayer patterns one pixel off from the usual (sensor) names.
_CV_BAYER = {"RGGB": cv2.COLOR_BayerBG2RGB, "BGGR": cv2.COLOR_BayerRG2RGB,
             "GRBG": cv2.COLOR_BayerGB2RGB, "GBRG": cv2.COLOR_BayerGR2RGB}
_SER_BAYER = {8: "RGGB", 9: "GRBG", 10: "GBRG", 11: "BGGR"}


def load_options():
    o = dict(DEFAULTS)
    for k, v in _read_settings().get("planets", {}).items():
        if k not in o:
            continue
        if isinstance(o[k], bool):
            if isinstance(v, bool):
                o[k] = v
        elif isinstance(o[k], (int, float)) and isinstance(v, (int, float)) and not isinstance(v, bool):
            o[k] = type(o[k])(v)
        elif type(v) is type(o[k]):
            o[k] = v
    return o


def save_options(o):
    st = _read_settings()
    st["planets"] = {k: o[k] for k in DEFAULTS}
    _write_settings(st)


# --------------------------------------------------------------------------- #
# Image maths (pure numpy + OpenCV, testable without Siril)
# --------------------------------------------------------------------------- #

def to_planes(img):
    """Any array -> float32 (c, h, w) scaled to 0..1."""
    a = np.asarray(img)
    scale = 65535.0 if a.dtype == np.uint16 else (255.0 if a.dtype == np.uint8 else 1.0)
    a = a.astype(np.float32) / scale
    return a[None] if a.ndim == 2 else a


def debayer(plane, pattern, bottom_up=True):
    """2D CFA plane (float 0..1) -> float32 (3, h, w). The pattern is defined on the top-down image;
    arrays here are bottom-up (FITS order), so flip around the demosaic unless told otherwise."""
    a = np.clip(plane * 65535.0, 0, 65535).astype(np.uint16)
    if bottom_up:
        a = a[::-1]
    rgb = cv2.cvtColor(np.ascontiguousarray(a), _CV_BAYER[pattern])
    if bottom_up:
        rgb = rgb[::-1]
    return np.ascontiguousarray(np.transpose(rgb, (2, 0, 1))).astype(np.float32) / 65535.0


def header_value(header_text, key):
    for line in (header_text or "").splitlines():
        if line[:8].strip() == key and "=" in line:
            return line.split("=", 1)[1].split("/")[0].strip().strip("'").strip()
    return ""


def luminance(planes):
    return planes.mean(axis=0) if planes.shape[0] > 1 else planes[0]


def find_target(lum):
    """Planet centre and size: largest bright blob, intensity-weighted centroid.
    Returns (cx, cy, diameter, touches_edge) in array coordinates, or None."""
    g = cv2.GaussianBlur(lum, (0, 0), 2.0)
    bg = float(np.median(g))
    top = float(np.percentile(g, 99.9))
    if top - bg < 1e-6:
        return None
    mask = (g > bg + 0.25 * (top - bg)).astype(np.uint8)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    if n < 2:
        return None
    k = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    x, y, w, h, _area = stats[k]
    wts = np.where(labels == k, g - bg, 0).astype(np.float64)
    tot = wts.sum()
    if tot <= 0:
        return None
    ys, xs = np.indices(g.shape)
    H, W = g.shape
    edge = x <= 1 or y <= 1 or x + w >= W - 1 or y + h >= H - 1
    return float((xs * wts).sum() / tot), float((ys * wts).sum() / tot), float(max(w, h)), bool(edge)


def sharpness(lum_roi, metric="laplace"):
    """Frame quality, normalised by brightness so a brighter frame does not win by itself.
    laplace: Laplacian energy; gradient: Sobel energy; contrast: local standard deviation."""
    g = cv2.GaussianBlur(lum_roi, (0, 0), 1.0)
    m = float(g.mean()) + 1e-6
    if metric == "gradient":
        gx = cv2.Sobel(g, cv2.CV_32F, 1, 0, ksize=3)
        gy = cv2.Sobel(g, cv2.CV_32F, 0, 1, ksize=3)
        return float((gx * gx + gy * gy).mean()) / (m * m)
    if metric == "contrast":
        mu = cv2.blur(g, (7, 7))
        var = cv2.blur(g * g, (7, 7)) - mu * mu
        return float(np.sqrt(np.clip(var, 0, None)).mean()) / m
    lap = cv2.Laplacian(g, cv2.CV_32F, ksize=3)
    return float((lap * lap).mean()) / (m * m)


def crop(plane, cx, cy, size_w, size_h, interp=cv2.INTER_LANCZOS4, scale=1.0):
    """Sub-pixel crop of (size_w, size_h) source pixels centred on (cx, cy), resampled by `scale`."""
    m = np.float32([[scale, 0, -scale * (cx - size_w / 2.0)], [0, scale, -scale * (cy - size_h / 2.0)]])
    return cv2.warpAffine(plane, m, (int(round(size_w * scale)), int(round(size_h * scale))),
                          flags=interp, borderMode=cv2.BORDER_REPLICATE)


_WIN_CACHE = {}


def _window(shape):
    if shape not in _WIN_CACHE:
        _WIN_CACHE[shape] = cv2.createHanningWindow((shape[1], shape[0]), cv2.CV_32F)
    return _WIN_CACHE[shape]


def phase_shift(ref, img):
    """Sub-pixel shift (dx, dy) of `img` relative to `ref` and the correlation peak."""
    ref = ref - ref.mean()
    img = img - img.mean()
    (dx, dy), resp = cv2.phaseCorrelate(ref.astype(np.float32), img.astype(np.float32), _window(ref.shape))
    return dx, dy, resp


def local_align(frame, ref_lum, grid):
    """Alignment points: a grid of patches, each matched to the reference; the shift field is
    smoothed and applied with remap. Patches without detail or with a weak match are left alone."""
    lum = luminance(frame)
    h, w = lum.shape
    ts = max(12, min(h, w) // (grid + 1))
    patch = 2 * ts
    thr = 0.15 * float(ref_lum.std())
    fx = np.zeros((grid, grid), np.float32)
    fy = np.zeros((grid, grid), np.float32)
    for gj, cy in enumerate(np.linspace(ts, h - ts, grid)):
        for gi, cx in enumerate(np.linspace(ts, w - ts, grid)):
            rp = crop(ref_lum, cx, cy, patch, patch, cv2.INTER_LINEAR)
            if float(rp.std()) < thr:
                continue
            fp = crop(lum, cx, cy, patch, patch, cv2.INTER_LINEAR)
            dx, dy, peak = phase_shift(rp, fp)
            if peak < 0.08 or np.hypot(dx, dy) > ts / 3.0:
                continue
            fx[gj, gi], fy[gj, gi] = dx, dy
    if not fx.any() and not fy.any():
        return frame
    big_x = cv2.GaussianBlur(cv2.resize(fx, (w, h), interpolation=cv2.INTER_CUBIC), (0, 0), ts / 2.0)
    big_y = cv2.GaussianBlur(cv2.resize(fy, (w, h), interpolation=cv2.INTER_CUBIC), (0, 0), ts / 2.0)
    xx, yy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    mx, my = xx + big_x, yy + big_y
    return np.stack([cv2.remap(p, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE) for p in frame])


def wavelet_layers(plane, n=N_LAYERS):
    """A trous B3-spline decomposition: n detail layers + residual (sum == plane)."""
    k1 = np.array([1, 4, 6, 4, 1], np.float32) / 16.0
    cur = plane.astype(np.float32)
    layers = []
    for j in range(n):
        step = 2 ** j
        k = np.zeros(4 * step + 1, np.float32)
        k[::step] = k1
        smooth = cv2.sepFilter2D(cur, cv2.CV_32F, k, k, borderType=cv2.BORDER_REFLECT)
        layers.append(cur - smooth)
        cur = smooth
    return layers, cur


def sharpen_plane(p, gains, denoise):
    """Wavelet-sharpened plane. gains: per-layer amount (1 = unchanged);
    denoise: per-layer soft threshold in units of that layer's noise."""
    layers, res = wavelet_layers(p, len(gains))
    out = res.copy()
    for d, gain, dn in zip(layers, gains, denoise):
        if dn > 0:
            sig = 1.4826 * float(np.median(np.abs(d - np.median(d))))
            d = np.sign(d) * np.maximum(np.abs(d) - dn * 3.0 * sig, 0.0)
        out += gain * d
    return out


sharpen_lum = sharpen_plane   # older name


def dering(sharp, orig, radius=3, slack=0.1):
    """Anti-ringing: keep the sharpened value within the local min/max of the original
    (plus some slack), so no dark ring appears around the planet's limb."""
    k = np.ones((2 * radius + 1, 2 * radius + 1), np.uint8)
    lo = cv2.erode(orig, k, borderType=cv2.BORDER_REFLECT)
    hi = cv2.dilate(orig, k, borderType=cv2.BORDER_REFLECT)
    pad = slack * (hi - lo)
    return np.clip(sharp, lo - pad, hi + pad)


def sharpen(planes, gains, denoise, antiring=True, mode="lum", slack=0.1):
    """mode lum: one detail boost for all channels (colour noise is not amplified);
    mode rgb: every channel sharpened on its own."""
    if mode == "rgb" or planes.shape[0] == 1:
        out = []
        for p in planes:
            sp = sharpen_plane(p, gains, denoise)
            out.append(dering(sp, p, slack=slack) if antiring else sp)
        return np.stack(out)
    lum = luminance(planes)
    sl = sharpen_plane(lum, gains, denoise)
    if antiring:
        sl = dering(sl, lum, slack=slack)
    return planes + (sl - lum)[None]


def finish(stack, o):
    """Wavelets and colour finishing, as used for the preview and the saved result."""
    img = sharpen(stack, o["gains"], o["denoise"], o["antiring"], o["sharp_mode"], o["ring"])
    if img.shape[0] == 3 and (o["chroma_dn"] > 0 or abs(o["saturation"] - 1) > 1e-3):
        lum = luminance(img)
        chroma = img - lum[None]
        if o["chroma_dn"] > 0:
            sig = 0.5 + 3.0 * o["chroma_dn"]
            chroma = np.stack([cv2.GaussianBlur(c, (0, 0), sig) for c in chroma])
        img = lum[None] + o["saturation"] * chroma
    img = np.clip(img, 0, None)
    if abs(o["gamma"] - 1) > 1e-3:
        mx = max(float(img.max()), 1e-6)
        img = mx * (img / mx) ** (1.0 / o["gamma"])
    return np.clip(img, 0, 1).astype(np.float32)


def align_rgb(planes):
    """Shift R and B onto G (atmospheric dispersion). Returns (planes, [(dx, dy) R, (dx, dy) B])."""
    if planes.shape[0] != 3:
        return planes, []
    out = planes.copy()
    shifts = []
    h, w = planes.shape[1:]
    for c in (0, 2):
        dx, dy, _ = phase_shift(planes[1], planes[c])
        m = np.float32([[1, 0, -dx], [0, 1, -dy]])
        out[c] = cv2.warpAffine(planes[c], m, (w, h), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
        shifts.append((dx, dy))
    return out, shifts


def black_point(planes):
    """Sky background to zero, per channel (2nd percentile)."""
    lo = np.percentile(planes.reshape(planes.shape[0], -1), 2, axis=1)
    return np.clip(planes - lo[:, None, None], 0, None).astype(np.float32)


def display_rgb(planes, max_px=640):
    """8-bit top-down RGB for the preview (range from the 0.1 / 99.95 percentiles)."""
    a = np.clip(planes, 0, None)
    lo = float(np.percentile(a, 0.1))
    hi = float(np.percentile(a, 99.95))
    a = np.clip((a - lo) / max(hi - lo, 1e-9), 0, 1)
    a = (a * 255).astype(np.uint8)
    a = np.transpose(a, (1, 2, 0)) if a.shape[0] == 3 else np.stack([a[0]] * 3, -1)
    a = np.ascontiguousarray(a[::-1])
    h, w = a.shape[:2]
    sc = max_px / max(h, w)
    if abs(sc - 1) > 0.02:
        a = cv2.resize(a, (max(1, int(w * sc)), max(1, int(h * sc))),
                       interpolation=cv2.INTER_AREA if sc < 1 else cv2.INTER_CUBIC)
    return np.ascontiguousarray(a)


def quality_chart(scores, keep, w=520, h=120):
    """Sorted frame-quality curve with the cut-off, as an 8-bit RGB image."""
    img = np.full((h, w, 3), (30, 31, 34), np.uint8)
    if len(scores) < 2:
        return img
    srt = np.sort(np.asarray(scores, dtype=np.float64))[::-1]
    srt = srt / max(srt[0], 1e-12)
    xs = np.linspace(8, w - 8, len(srt))
    ys = h - 10 - srt * (h - 22)
    pts = np.stack([xs, ys], 1).astype(np.int32)

    def base(x):
        return [[int(x), h - 10]]
    cv2.fillPoly(img, [np.vstack([base(8), pts, base(w - 8)]).astype(np.int32)], (52, 54, 60))
    kk = max(1, min(keep, len(pts)))
    cv2.fillPoly(img, [np.vstack([base(8), pts[:kk], base(pts[kk - 1][0])]).astype(np.int32)], (110, 66, 52))
    cv2.polylines(img, [pts], False, (230, 230, 230), 1, cv2.LINE_AA)
    cv2.line(img, (int(pts[kk - 1][0]), 6), (int(pts[kk - 1][0]), h - 10), (217, 119, 87), 2, cv2.LINE_AA)
    return img


# --------------------------------------------------------------------------- #
# Files: FITS, SER, video, image folders
# --------------------------------------------------------------------------- #

def write_fits(path, planes, extra=None):
    """Minimal 32-bit float FITS writer (data in FITS / bottom-up order)."""
    data = np.ascontiguousarray(planes[0] if planes.shape[0] == 1 else planes, dtype=">f4")
    cards = [("SIMPLE", "T"), ("BITPIX", "-32"), ("NAXIS", str(data.ndim))]
    for i, n in enumerate(reversed(data.shape)):
        cards.append((f"NAXIS{i + 1}", str(n)))
    cards += [("BZERO", "0.0"), ("BSCALE", "1.0"), ("ROWORDER", "'BOTTOM-UP'"),
              ("CREATOR", f"'Nerd Astro planets {VERSION}'")]
    for k, v in (extra or {}).items():
        cards.append((k[:8].upper(), f"'{v}'" if isinstance(v, str) else str(v)))
    head = "".join((f"{k:<8}= {v:<20}" if v.startswith("'") else f"{k:<8}= {v:>20}").ljust(80)[:80]
                   for k, v in cards) + "END".ljust(80)
    head += " " * ((2880 - len(head) % 2880) % 2880)
    raw = data.tobytes()
    raw += b"\0" * ((2880 - len(raw) % 2880) % 2880)
    with open(path, "wb") as f:
        f.write(head.encode("ascii"))
        f.write(raw)


def read_fits(path):
    """Minimal FITS reader for simple images (BITPIX 8/16/32/-32/-64). Returns float32 (c, h, w)
    in bottom-up order, and the header text."""
    with open(path, "rb") as f:
        cards = []
        while True:
            block = f.read(2880)
            if len(block) < 2880:
                raise ValueError(_t("Not a FITS file.", "To nie jest plik FITS."))
            block = block.decode("ascii", "replace")
            cards += [block[i:i + 80] for i in range(0, 2880, 80)]
            if any(c.rstrip() == "END" for c in cards[-36:]):
                break
        text = "\n".join(cards)
        bitpix = int(header_value(text, "BITPIX"))
        naxis = int(header_value(text, "NAXIS"))
        dims = [int(header_value(text, f"NAXIS{i + 1}")) for i in range(naxis)]
        bzero = float(header_value(text, "BZERO") or 0)
        bscale = float(header_value(text, "BSCALE") or 1)
        dt = {8: ">u1", 16: ">i2", 32: ">i4", -32: ">f4", -64: ">f8"}[bitpix]
        n = int(np.prod(dims))
        data = np.frombuffer(f.read(n * abs(bitpix) // 8), dtype=dt).astype(np.float64) * bscale + bzero
    data = data.reshape(list(reversed(dims))).astype(np.float32)
    if bitpix == 16:
        data /= 65535.0
    elif bitpix == 8:
        data /= 255.0
    elif bitpix == 32:
        data /= 4294967295.0
    if header_value(text, "ROWORDER").upper() == "TOP-DOWN":
        data = data[..., ::-1, :]
    data = np.ascontiguousarray(data)
    return (data[None] if data.ndim == 2 else data), text


class SerReader:
    """SER video (LUCAM-RECORDER). Frames come out bottom-up, float 0..1, raw (CFA not demosaiced)."""
    def __init__(self, path, endian="auto"):
        self.path = path
        with open(path, "rb") as f:
            h = f.read(178)
        if len(h) < 178:
            raise ValueError(_t("Not a SER file.", "To nie jest plik SER."))
        (_lu, self.color, _little, self.w, self.h, self.depth, n) = struct.unpack("<7i", h[14:42])
        self.planes = 3 if self.color in (100, 101) else 1
        self.bpp = 1 if self.depth <= 8 else 2
        self.frame_bytes = self.w * self.h * self.planes * self.bpp
        if self.frame_bytes <= 0:
            raise ValueError(_t("Damaged SER header.", "Uszkodzony nagłówek SER."))
        self.pattern = _SER_BAYER.get(self.color)
        self.n = min(n, (os.path.getsize(path) - 178) // self.frame_bytes)
        self.big = False
        if self.bpp == 2:
            self.big = endian == "big" or (endian == "auto" and self._guess_big())

    def _raw(self, i):
        with open(self.path, "rb") as f:
            f.seek(178 + i * self.frame_bytes)
            return f.read(self.frame_bytes)

    def _guess_big(self):
        """The SER endianness flag is unreliable; pick the byte order that gives the smoother image."""
        if not self.n:
            return False
        buf = self._raw(self.n // 2)
        rough = []
        for dt in ("<u2", ">u2"):
            a = np.frombuffer(buf, dtype=dt).astype(np.float32).reshape(self.h, self.w * self.planes)
            rough.append(float(np.abs(np.diff(a[::4, ::self.planes], axis=1)).mean()) / (float(a.mean()) + 1))
        return rough[1] < rough[0]

    def frame(self, i):
        dt = np.uint8 if self.bpp == 1 else (">u2" if self.big else "<u2")
        a = np.frombuffer(self._raw(i), dtype=dt).reshape(self.h, self.w, self.planes).astype(np.float32)
        a /= 255.0 if self.bpp == 1 else float(2 ** min(16, max(self.depth, 9)) - 1)
        a = np.clip(a, 0, 1)
        if self.planes == 3:
            if self.color == 101:      # BGR
                a = a[:, :, ::-1]
            out = np.transpose(a, (2, 0, 1))
        else:
            out = a[:, :, 0][None]
        return np.ascontiguousarray(out[:, ::-1])  # top-down -> bottom-up


class VideoReader:
    """AVI / MP4 / MOV ... through OpenCV. Reads forward efficiently, seeks when it has to."""
    def __init__(self, path):
        self.path = path
        self.cap = cv2.VideoCapture(path)
        if not self.cap.isOpened():
            raise ValueError(_t(f"Cannot open the video: {path}", f"Nie da się otworzyć nagrania: {path}"))
        self.n = int(self.cap.get(cv2.CAP_PROP_FRAME_COUNT))
        self.pos = 0
        self.pattern = None
        if self.n <= 0:        # some containers do not report it: count
            self.n = 0
            while self.cap.grab():
                self.n += 1
            self.cap.set(cv2.CAP_PROP_POS_FRAMES, 0)

    def frame(self, i):
        if i < self.pos or i - self.pos > 300:
            self.cap.set(cv2.CAP_PROP_POS_FRAMES, i)
            self.pos = i
        while self.pos < i:
            self.cap.grab()
            self.pos += 1
        ok, img = self.cap.read()
        self.pos += 1
        if not ok:
            raise ValueError(_t(f"Cannot read frame {i}.", f"Nie da się odczytać klatki {i}."))
        a = to_planes(img if img.ndim == 2 else np.transpose(img[:, :, ::-1], (2, 0, 1)))
        if a.shape[0] == 3 and np.array_equal(a[0], a[1]) and np.array_equal(a[1], a[2]):
            a = a[:1]          # grey video stored as RGB: keep one plane (it may be a raw CFA frame)
        return np.ascontiguousarray(a[:, ::-1])


class FolderReader:
    """A folder of frames (FITS, TIFF, PNG, JPG), sorted by name."""
    def __init__(self, path):
        self.path = path
        self.files = sorted(os.path.join(path, f) for f in os.listdir(path) if f.lower().endswith(IMAGE_EXT))
        if not self.files:
            raise ValueError(_t("No images in this folder.", "W tym folderze nie ma obrazów."))
        self.n = len(self.files)
        self.pattern = None
        if self.files[0].lower().endswith((".fit", ".fits", ".fts")):
            pat = header_value(read_fits(self.files[0])[1], "BAYERPAT").upper()
            self.pattern = pat if pat in _CV_BAYER else None

    def frame(self, i):
        f = self.files[i]
        if f.lower().endswith((".fit", ".fits", ".fts")):
            return read_fits(f)[0]
        img = cv2.imread(f, cv2.IMREAD_UNCHANGED)
        if img is None:
            raise ValueError(f)
        if img.ndim == 3:
            img = np.transpose(img[:, :, 2::-1], (2, 0, 1))
        return np.ascontiguousarray(to_planes(img)[:, ::-1])


class SingleImageReader:
    def __init__(self, path):
        self.path, self.n, self.pattern = path, 1, None

    def frame(self, i):
        if self.path.lower().endswith((".fit", ".fits", ".fts")):
            return read_fits(self.path)[0]
        img = cv2.imread(self.path, cv2.IMREAD_UNCHANGED)
        if img.ndim == 3:
            img = np.transpose(img[:, :, 2::-1], (2, 0, 1))
        return np.ascontiguousarray(to_planes(img)[:, ::-1])


def open_reader(path, endian="auto"):
    if not os.path.exists(path):
        raise ValueError(_t(f"File not found: {path}", f"Nie ma pliku: {path}"))
    if os.path.isdir(path):
        return FolderReader(path)
    low = path.lower()
    if low.endswith(".ser"):
        return SerReader(path, endian)
    if low.endswith(IMAGE_EXT):
        return SingleImageReader(path)
    return VideoReader(path)


class SirilReader:
    """The sequence (or SER / AVI) currently loaded in Siril."""
    def __init__(self, siril):
        self.siril = siril
        if not siril.is_sequence_loaded():
            raise RuntimeError(_t("Load a video (SER / AVI) or a sequence in Siril, or add video files in the window (tab 1).",
                                  "Wczytaj w Siril nagranie (SER / AVI) albo sekwencję, albo dodaj pliki nagrań w oknie (zakładka 1)."))
        seq = siril.get_seq()
        self.n, self.name = seq.number, seq.seqname
        head = ""
        with contextlib.suppress(Exception):
            head = siril.get_seq_frame_header(0) or ""
        pat = header_value(head, "BAYERPAT").upper()
        self.pattern = pat if pat in _CV_BAYER else None
        self.bottom_up = header_value(head, "ROWORDER").upper() == "BOTTOM-UP"

    def frame(self, i):
        return to_planes(self.siril.get_seq_frame_pixeldata(i))


# --------------------------------------------------------------------------- #
# Pipeline
# --------------------------------------------------------------------------- #

class Cancelled(Exception):
    pass


class Source:
    """A reader plus everything applied before grading: frame range, dark, demosaic."""
    def __init__(self, reader, name, o, dark=None, siril_seq=False):
        self.r, self.name, self.siril_seq = reader, name, siril_seq
        n = reader.n
        start = max(0, min(int(o["start"]), n - 1))
        end = n if int(o["end"]) <= 0 else max(start + 1, min(int(o["end"]) + 1, n))
        self.indices = list(range(start, end, max(1, int(o["step"]))))
        cfa = o["cfa"]
        self.pattern = None if cfa == "none" else (cfa if cfa in _CV_BAYER else reader.pattern)
        # files read here are flipped to bottom-up already; a Siril sequence says so in ROWORDER
        self.flip = not getattr(reader, "bottom_up", False) if siril_seq else True
        self.dark = dark

    def frame(self, i):
        a = self.r.frame(i)
        if self.dark is not None and self.dark.shape == a.shape:
            a = np.clip(a - self.dark, 0, None)
        if a.shape[0] == 1 and self.pattern:
            return debayer(a[0], self.pattern, self.flip)
        return a


def master_dark(path, endian="auto", max_frames=64):
    """Average of up to 64 dark frames from a video / SER / folder, or a single FITS / image."""
    r = open_reader(path, endian)
    idx = np.unique(np.linspace(0, r.n - 1, min(r.n, max_frames)).astype(int))
    acc = None
    for i in idx:
        f = r.frame(int(i))
        acc = f.astype(np.float64) if acc is None else acc + f
    return (acc / len(idx)).astype(np.float32)


class Planets:
    def __init__(self, siril):
        self.siril = siril
        self.grades = None
        self.result = None
        self.source = None

    def log(self, msg, color=None):
        with contextlib.suppress(Exception):
            self.siril.log(msg[:1000], color if color is not None else s.LogColor.DEFAULT)

    def _progress(self, text, frac):
        with contextlib.suppress(Exception):
            self.siril.update_progress(text, frac)

    def _done_progress(self):
        with contextlib.suppress(Exception):
            self.siril.reset_progress()

    # ---- source --------------------------------------------------------------- #
    def open_source(self, path, o):
        """path None = the sequence loaded in Siril."""
        dark = master_dark(o["dark"], o["endian"]) if o["dark"] else None
        if path:
            r = open_reader(path, o["endian"])
            name = os.path.splitext(os.path.basename(os.path.normpath(path)))[0]
            self.source = Source(r, name, o, dark)
        else:
            r = SirilReader(self.siril)
            self.source = Source(r, r.name, o, dark, siril_seq=True)
        if len(self.source.indices) < 3:
            raise RuntimeError(_t("Too few frames in the chosen range.", "Za mało klatek w wybranym zakresie."))
        self.grades = self.result = None
        return self.source

    # ---- grade ----------------------------------------------------------------- #
    def grade(self, o, progress=None, cancel=None):
        src = self.source
        idx = src.indices
        n = len(idx)
        grades, diam = [], []
        rej = {"none": 0, "edge": 0, "clip": 0}
        t0 = time.time()
        shape = channels = None
        for k, i in enumerate(idx):
            if cancel and cancel():
                raise Cancelled()
            pl = src.frame(i)
            lum = luminance(pl)
            h, w = lum.shape
            shape, channels = (h, w), pl.shape[0]
            g = dict(i=i, ok=True, score=0.0, cx=w / 2.0, cy=h / 2.0, why="")
            if o["reject_clip"] and float((lum >= 0.985).mean()) > 0.002:
                g.update(ok=False, why="clip"); rej["clip"] += 1
            if o["target"] == "planet":
                f = find_target(lum)
                if f is None:
                    if g["ok"]:
                        rej["none"] += 1
                    g.update(ok=False, why="none")
                else:
                    cx, cy, d, edge = f
                    g.update(cx=cx, cy=cy)
                    diam.append(d)
                    if edge and o["reject_edge"] and g["ok"]:
                        g.update(ok=False, why="edge"); rej["edge"] += 1
                    r = int(max(24, 0.5 * o["area"] * d))
                    y0, y1 = max(0, int(cy) - r), min(h, int(cy) + r)
                    x0, x1 = max(0, int(cx) - r), min(w, int(cx) + r)
                    g["score"] = sharpness(lum[y0:y1, x0:x1], o["metric"])
            else:
                a = min(0.95, 0.5 * o["area"] / 1.5 + 0.0)
                y0, y1 = int(h * (0.5 - a / 2)), int(h * (0.5 + a / 2))
                x0, x1 = int(w * (0.5 - a / 2)), int(w * (0.5 + a / 2))
                g["score"] = sharpness(lum[y0:y1, x0:x1], o["metric"])
            grades.append(g)
            el = time.time() - t0
            self._progress(_t(f"Grading {k + 1}/{n}", f"Ocena {k + 1}/{n}"), (k + 1) / n)
            if progress:
                progress(k + 1, n, el, el / (k + 1) * (n - k - 1))
        self._done_progress()
        ok = [g for g in grades if g["ok"]]
        if len(ok) < 3:
            raise RuntimeError(_t("Fewer than 3 usable frames. For the Moon or the Sun choose target \"surface\"; "
                                  "check the rejection options.",
                                  "Mniej niż 3 użyteczne klatki. Dla Księżyca albo Słońca wybierz cel „powierzchnia”; "
                                  "sprawdź opcje odrzucania."))
        self.grades = dict(frames=grades, target=o["target"], name=src.name, rejected=rej,
                           diameter=float(np.median(diam)) if diam else 0.0, shape=shape, channels=channels,
                           took=time.time() - t0, cfa=src.pattern)
        self.result = None
        self.log(_t(f"Planets: {src.name}: graded {n} frames ({len(ok)} usable) in {self.grades['took']:.0f} s.",
                    f"Planety: {src.name}: oceniono {n} klatek ({len(ok)} użytecznych) w {self.grades['took']:.0f} s."))
        return self.grades

    def best(self, o):
        ok = sorted((g for g in self.grades["frames"] if g["ok"]), key=lambda g: -g["score"])
        if o["select"] == "count":
            k = int(o["count"])
        else:
            k = int(round(len(ok) * float(o["best"]) / 100.0))
        return ok[:max(3, min(len(ok), k))]

    def mark_in_siril(self, o):
        """Include only the best frames in the Siril sequence (Siril's own stacking can use them)."""
        if not self.source or not self.source.siril_seq or not self.grades:
            raise RuntimeError(_t("Grade the sequence loaded in Siril first.", "Najpierw oceń sekwencję wczytaną w Siril."))
        sel = {g["i"] for g in self.best(o)}
        n = self.source.r.n
        rest = [i for i in range(n) if i not in sel]
        if rest:
            self.siril.set_seq_frame_incl(rest, False)
        self.siril.set_seq_frame_incl(sorted(sel), True)
        return len(sel)

    # ---- align + stack ---------------------------------------------------------- #
    def stack(self, o, progress=None, cancel=None):
        if not self.grades:
            raise RuntimeError(_t("Grade the frames first.", "Najpierw oceń klatki."))
        g, src = self.grades, self.source
        chosen = self.best(o)
        h, w = g["shape"]
        if g["target"] == "planet":
            size = int(min(max(64, o["margin"] * g["diameter"] + 32), max(h, w)))
            sw = sh = size + size % 2
        else:
            sw, sh = w - w % 2, h - h % 2
        up = float(o["upsample"])
        nref = min(len(chosen), max(5, len(chosen) // 10))

        # reference 1: best frames centred on their centroids (1x, luminance)
        ref1 = None
        for gg in chosen[:nref]:
            c = crop(luminance(src.frame(gg["i"])), gg["cx"], gg["cy"], sw, sh)
            ref1 = c if ref1 is None else ref1 + c
        ref1 /= nref

        def global_render(gg):
            pl = src.frame(gg["i"])
            first = crop(luminance(pl), gg["cx"], gg["cy"], sw, sh, cv2.INTER_LINEAR)
            dx, dy, peak = phase_shift(ref1, first)
            fr = np.stack([crop(p, gg["cx"] + dx, gg["cy"] + dy, sw, sh, scale=up) for p in pl])
            return fr, dx, dy, peak

        # reference 2: the same frames, globally aligned, at the output scale
        ref_up = None
        for gg in chosen[:nref]:
            fr = global_render(gg)[0]
            ref_up = fr if ref_up is None else ref_up + fr
        ref_up /= nref
        ref_lum = luminance(ref_up)
        ref_mean = float(ref_lum.mean())
        top = max(chosen[0]["score"], 1e-12)

        def render(gg):
            fr, dx, dy, peak = global_render(gg)
            if o["normalize"]:
                m = float(luminance(fr).mean())
                if m > 1e-6:
                    fr *= ref_mean / m
            if int(o["aps"]) > 0:
                fr = local_align(fr, ref_lum, int(o["aps"]))
            return fr, (dx, dy, peak)

        def weight(gg):
            return (gg["score"] / top) if o["weight"] else 1.0

        t0 = time.time()
        n = len(chosen)
        passes = 2 if o["method"] == "sigma" else 1
        total = n * passes
        acc = acc2 = None
        wsum = 0.0
        info = {}
        step = 0
        for gg in chosen:
            if cancel and cancel():
                raise Cancelled()
            fr, sh_ = render(gg)
            wt = weight(gg)
            info[gg["i"]] = sh_
            if acc is None:
                acc, acc2 = np.zeros(fr.shape, np.float64), np.zeros(fr.shape, np.float64)
            acc += wt * fr
            if passes == 2:
                acc2 += wt * fr.astype(np.float64) ** 2
            wsum += wt
            step += 1
            self._tick(_t("Stacking", "Stackowanie"), step, total, t0, progress)
        mean = acc / wsum
        rejected = 0.0
        if passes == 2:
            std = np.sqrt(np.clip(acc2 / wsum - mean ** 2, 0, None)) + 1e-4
            acc_c = np.zeros_like(mean)
            cnt = np.zeros_like(mean)
            for gg in chosen:
                if cancel and cancel():
                    raise Cancelled()
                fr = render(gg)[0]
                wt = weight(gg)
                keep = np.abs(fr - mean) <= o["kappa"] * std
                acc_c += wt * fr * keep
                cnt += wt * keep
                step += 1
                self._tick(_t("Sigma clipping", "Odrzucanie sigma"), step, total, t0, progress)
            stack = np.where(cnt > 0, acc_c / np.maximum(cnt, 1e-12), mean)
            rejected = float(1 - cnt.sum() / (wsum * mean.size))
        else:
            stack = mean
        stack = stack.astype(np.float32)
        self._done_progress()
        rgb_shift = []
        if o["rgb"] and stack.shape[0] == 3:
            stack, rgb_shift = align_rgb(stack)
        if o["black"]:
            stack = black_point(stack)
        self.result = dict(stack=stack, n=n, total=len(g["frames"]), rgb_shift=rgb_shift, rejected=rejected,
                           size=(stack.shape[2], stack.shape[1]), name=g["name"], took=time.time() - t0, info=info,
                           used={gg["i"] for gg in chosen})
        rs = (_t(f", RGB shift R {rgb_shift[0][0]:+.2f},{rgb_shift[0][1]:+.2f} B {rgb_shift[1][0]:+.2f},{rgb_shift[1][1]:+.2f} px",
                 f", przesunięcie RGB R {rgb_shift[0][0]:+.2f},{rgb_shift[0][1]:+.2f} B {rgb_shift[1][0]:+.2f},{rgb_shift[1][1]:+.2f} px")
              if rgb_shift else "")
        self.log(_t(f"Planets: {g['name']}: stacked {n} of {len(g['frames'])} frames, {stack.shape[2]}x{stack.shape[1]} px{rs}.",
                    f"Planety: {g['name']}: zestackowano {n} z {len(g['frames'])} klatek, {stack.shape[2]}x{stack.shape[1]} px{rs}."),
                 s.LogColor.GREEN)
        return self.result

    def _tick(self, label, step, total, t0, progress):
        el = time.time() - t0
        self._progress(f"{label} {step}/{total}", step / total)
        if progress:
            progress(step, total, el, el / step * (total - step))

    # ---- save ------------------------------------------------------------------- #
    def out_dir(self, o):
        if o["outdir"]:
            d = o["outdir"]
        else:
            wd = self.siril.get_siril_wd()
            if not wd or not os.path.isdir(wd):
                raise RuntimeError(_t("Siril has no working directory; choose an output folder.",
                                      "Siril nie ma katalogu roboczego; wybierz folder zapisu."))
            d = os.path.join(wd, OUT_DIR)
        os.makedirs(d, exist_ok=True)
        return d

    def save(self, o, open_in_siril=None):
        if not self.result:
            raise RuntimeError(_t("Stack first.", "Najpierw zrób stack."))
        r = self.result
        d = self.out_dir(o)
        name = "".join(ch if ch.isalnum() or ch in "-_" else "_" for ch in (r["name"] or "planet"))
        files = []
        meta = {"NFRAMES": r["n"], "STACKCNT": r["n"]}
        p = os.path.join(d, f"{name}_stack.fit"); write_fits(p, r["stack"], meta); files.append(p)
        final = finish(r["stack"], o)
        meta["WAVELETS"] = ",".join(f"{x:g}" for x in o["gains"])
        p_final = os.path.join(d, f"{name}_final.fit"); write_fits(p_final, final, meta); files.append(p_final)
        if o["tif"] or o["png"]:
            img = np.transpose(final, (1, 2, 0)) if final.shape[0] == 3 else final[0]
            img = np.ascontiguousarray(img[::-1])
            if img.ndim == 3:
                img = np.ascontiguousarray(img[:, :, ::-1])         # RGB -> BGR for OpenCV
            if o["tif"]:
                p = os.path.join(d, f"{name}_final.tif")
                cv2.imwrite(p, np.clip(np.rint(img * 65535), 0, 65535).astype(np.uint16)); files.append(p)
            if o["png"]:
                p = os.path.join(d, f"{name}_final.png")
                cv2.imwrite(p, np.clip(np.rint(img * 255), 0, 255).astype(np.uint8)); files.append(p)
        if o["csv"] and self.grades:
            p = os.path.join(d, f"{name}_quality.csv")
            with open(p, "w", encoding="utf-8") as f:
                f.write("frame,score,usable,rejected_because,used,centre_x,centre_y,shift_x,shift_y,match\n")
                for gg in self.grades["frames"]:
                    sh_ = r["info"].get(gg["i"])
                    tail = f"{sh_[0]:.3f},{sh_[1]:.3f},{sh_[2]:.3f}" if sh_ else ",,"
                    f.write(f"{gg['i']},{gg['score']:.6g},{int(gg['ok'])},{gg['why']},{int(gg['i'] in r['used'])},"
                            f"{gg['cx']:.2f},{gg['cy']:.2f},{tail}\n")
            files.append(p)
        self.log(_t("Planets: saved ", "Planety: zapisano ") + ", ".join(os.path.basename(x) for x in files)
                 + f" → {d}", s.LogColor.GREEN)
        if o["open"] if open_in_siril is None else open_in_siril:
            with contextlib.suppress(Exception):
                self.siril.cmd(f'load "{p_final}"')
        return files

    # ---- whole pipeline (console and batch) ------------------------------------- #
    def run(self, path, o, progress=None, cancel=None, open_in_siril=None):
        self.open_source(path, o)
        self.grade(o, progress, cancel)
        self.stack(o, progress, cancel)
        return self.save(o, open_in_siril)

    # ---- wavelets on the image already open in Siril ----------------------------- #
    def sharpen_current(self, o):
        if not self.siril.is_image_loaded():
            raise RuntimeError(_t("Load an image in Siril.", "Wczytaj obraz w Siril."))
        data = self.siril.get_image_pixeldata()
        out = finish(to_planes(data), o)
        if data.dtype == np.uint16:
            out = np.clip(np.rint(out * 65535.0), 0, 65535).astype(np.uint16)
        out = out[0] if data.ndim == 2 else out
        with self.siril.image_lock():
            self.siril.undo_save_state("Wavelets " + ",".join(f"{x:g}" for x in o["gains"]))
            self.siril.set_image_pixeldata(out)
        self.log(_t("Planets: wavelets applied (Undo reverts them).", "Planety: falki zastosowane (Undo je cofa)."), s.LogColor.GREEN)


# --------------------------------------------------------------------------- #
# GUI
# --------------------------------------------------------------------------- #

STYLE = """
QWidget { background:#1e1f22; color:#e6e6e6; font-size:13px; }
QPushButton { background:#2b2d31; border:1px solid #3a3d44; border-radius:7px; padding:6px 10px; }
QPushButton:hover { background:#34373d; border-color:#d97757; }
QPushButton:disabled { color:#6b6f78; }
QPushButton#primary { background:#d97757; color:#1b1b1b; border:none; font-weight:bold; }
QPushButton#primary:disabled { background:#5a3f35; color:#9a8a84; }
QDoubleSpinBox, QComboBox, QSpinBox, QLineEdit { background:#2b2d31; border:1px solid #3a3d44; border-radius:6px; padding:3px 6px; }
QListWidget { background:#17181b; border:1px solid #2e3035; border-radius:6px; }
QGroupBox { border:1px solid #2e3035; border-radius:8px; margin-top:10px; padding:8px; }
QGroupBox::title { subcontrol-origin: margin; left:10px; color:#d97757; }
QTabWidget::pane { border:1px solid #2e3035; border-radius:8px; top:-1px; }
QTabBar::tab { background:#2b2d31; padding:6px 10px; border-top-left-radius:6px; border-top-right-radius:6px; margin-right:2px; color:#9aa0a6; }
QTabBar::tab:selected { background:#3a2d27; color:#fff; }
QProgressBar { background:#2b2d31; border:none; border-radius:5px; text-align:center; }
QProgressBar::chunk { background:#d97757; border-radius:5px; }
QSlider::groove:horizontal { height:4px; background:#3a3d44; border-radius:2px; }
QSlider::handle:horizontal { background:#d97757; width:14px; margin:-6px 0; border-radius:7px; }
QLabel#muted { color:#9aa0a6; }
QLabel#title { font-size:15px; font-weight:bold; color:#d97757; }
QLabel#preview { background:#000; border-radius:8px; }
"""


def gui_main(siril):
    s.ensure_installed("PyQt6")
    from PyQt6.QtCore import Qt, QThread, QTimer, pyqtSignal
    from PyQt6.QtGui import QImage, QPixmap
    from PyQt6.QtWidgets import (QApplication, QWidget, QVBoxLayout, QHBoxLayout, QGridLayout, QLabel,
                                 QPushButton, QDoubleSpinBox, QSpinBox, QComboBox, QCheckBox, QGroupBox, QSlider,
                                 QProgressBar, QMessageBox, QTabWidget, QListWidget, QFileDialog, QRadioButton,
                                 QLineEdit, QScrollArea)

    app = QApplication.instance() or QApplication(sys.argv)
    tool = Planets(siril)

    class Job(QThread):
        done = pyqtSignal(object, str)
        prog = pyqtSignal(int, int, float, float)
        note = pyqtSignal(str)

        def __init__(self, fn):
            super().__init__()
            self.fn, self.stop = fn, False

        def run(self):
            try:
                self.done.emit(self.fn(self), "")
            except Cancelled:
                self.done.emit(None, _t("Cancelled.", "Przerwano."))
            except Exception as e:
                self.done.emit(None, f"{type(e).__name__}: {e}")

    def to_pixmap(rgb):
        h, w = rgb.shape[:2]
        return QPixmap.fromImage(QImage(rgb.data, w, h, 3 * w, QImage.Format.Format_RGB888).copy())

    PRESETS = [
        (_t("Gentle", "Delikatnie"), [1.5, 1.3, 1.1, 1.0, 1.0, 1.0], [0.25, 0.1, 0, 0, 0, 0]),
        (_t("Planet (default)", "Planeta (domyślnie)"), DEFAULTS["gains"], DEFAULTS["denoise"]),
        (_t("Strong (poor seeing)", "Mocno (słaby seeing)"), [3.0, 2.0, 1.3, 1.0, 1.0, 1.0], [0.45, 0.2, 0.05, 0, 0, 0]),
        (_t("Moon / Sun detail", "Księżyc / Słońce"), [1.6, 1.8, 1.4, 1.1, 1.0, 1.0], [0.35, 0.1, 0, 0, 0, 0]),
        (_t("Off (no sharpening)", "Wyłączone (bez wyostrzania)"), [1.0] * 6, [0.0] * 6),
    ]

    def combo(items, current):
        c = QComboBox()
        for label, data in items:
            c.addItem(label, data)
        datas = [d for _l, d in items]
        c.setCurrentIndex(datas.index(current) if current in datas else 0)
        return c

    def dspin(lo, hi, step, val, dec=2, suffix=""):
        sp = QDoubleSpinBox(); sp.setRange(lo, hi); sp.setSingleStep(step); sp.setDecimals(dec); sp.setValue(val)
        if suffix:
            sp.setSuffix(suffix)
        return sp

    def ispin(lo, hi, val, special=""):
        sp = QSpinBox(); sp.setRange(lo, hi); sp.setValue(val)
        if special:
            sp.setSpecialValueText(special)
        return sp

    def tip(wdg, en, pl):
        wdg.setToolTip(_t(en, pl))
        return wdg

    def check(label_en, label_pl, val):
        c = QCheckBox(_t(label_en, label_pl)); c.setChecked(bool(val))
        return c

    class Window(QWidget):
        def __init__(self):
            super().__init__()
            self.o = load_options()
            o = self.o
            self.setWindowTitle(f"Nerd Astro · {_t('Planets', 'Planety')} {VERSION}")
            self.setStyleSheet(STYLE)
            self.resize(1140, 820)
            self.job = None
            root = QHBoxLayout(self)
            left = QVBoxLayout(); right = QVBoxLayout()
            lw = QWidget(); lw.setLayout(left); lw.setFixedWidth(560)
            root.addWidget(lw, 0); root.addLayout(right, 1)

            trow = QHBoxLayout()
            t = QLabel(_t("✦ Planetary processing", "✦ Obróbka planet")); t.setObjectName("title"); trow.addWidget(t, 1)
            self.lang_box = QComboBox(); self.lang_box.setToolTip("Language / Język")
            for code, name in LANGUAGES:
                self.lang_box.addItem(name, code)
            self.lang_box.setCurrentIndex([c for c, _n in LANGUAGES].index(LANG))
            self.lang_box.currentIndexChanged.connect(lambda _i: (set_lang(self.lang_box.currentData()), QMessageBox.information(
                self, "Nerd Astro", "Language saved. Reopen the window to apply it.\n"
                "Język zapisany. Otwórz okno ponownie, żeby go zastosować.")))
            trow.addWidget(self.lang_box); left.addLayout(trow)

            tabs = QTabWidget(); left.addWidget(tabs, 1)
            self.tabs = tabs

            # ---------- tab 1: source ---------- #
            w1 = QWidget(); v = QVBoxLayout(w1)
            self.r_siril = QRadioButton(_t("Sequence loaded in Siril (SER / AVI / FITS)", "Sekwencja wczytana w Siril (SER / AVI / FITS)"))
            self.r_files = QRadioButton(_t("Video files added here (several = batch)", "Pliki nagrań dodane tutaj (kilka = wsadowo)"))
            self.r_siril.setChecked(True)
            v.addWidget(self.r_siril); v.addWidget(self.r_files)
            self.files = QListWidget(); self.files.setMinimumHeight(110)
            self.files.setToolTip(_t("Grade / stack use the selected video; 'Process everything' goes through all of them.",
                                     "Ocena i stack używają zaznaczonego nagrania; „Zrób wszystko” przechodzi przez wszystkie."))
            v.addWidget(self.files)
            row = QHBoxLayout()
            for label, fn in ((_t("+ Video…", "+ Nagranie…"), self.add_video), (_t("+ Folder of frames…", "+ Folder klatek…"), self.add_folder),
                              (_t("Remove", "Usuń"), self.remove_file), (_t("Clear", "Wyczyść"), self.files.clear)):
                b = QPushButton(label); b.clicked.connect(fn); row.addWidget(b)
            v.addLayout(row)
            note = QLabel(_t("SER, AVI, MP4, MOV, MKV, or a folder of FITS / TIFF / PNG frames. The video is read directly; "
                             "Siril does not need to convert it.",
                             "SER, AVI, MP4, MOV, MKV albo folder klatek FITS / TIFF / PNG. Nagranie jest czytane bezpośrednio, "
                             "Siril nie musi go konwertować."))
            note.setObjectName("muted"); note.setWordWrap(True); v.addWidget(note)
            g = QGroupBox(_t("Frames and colour", "Klatki i kolor")); gl = QGridLayout(g)
            self.start = tip(ispin(0, 10 ** 7, o["start"]), "First frame to use (0 = from the start).", "Pierwsza używana klatka (0 = od początku).")
            self.end = tip(ispin(0, 10 ** 7, o["end"], _t("end", "koniec")), "Last frame (0 = to the end).", "Ostatnia klatka (0 = do końca).")
            self.step = tip(ispin(1, 100, o["step"]), "Use every n-th frame (quick tests on long videos).", "Bierz co n-tą klatkę (szybkie próby na długich nagraniach).")
            self.cfa = tip(combo([(c, c) for c in CFA_CHOICES], o["cfa"]),
                           "Colour camera: Bayer pattern. 'auto' reads it from the file. Wrong colours (red and blue swapped, green tint) = try another.",
                           "Kamera kolorowa: wzór Bayera. „auto” czyta go z pliku. Złe kolory (zamieniony czerwony z niebieskim, zielony nalot) = spróbuj innego.")
            self.endian = tip(combo([("auto", "auto"), ("little-endian", "little"), ("big-endian", "big")], o["endian"]),
                              "Byte order of 16-bit SER files. 'auto' picks the one that gives a smooth image.",
                              "Kolejność bajtów w 16-bitowych SER. „auto” wybiera tę, która daje gładki obraz.")
            gl.addWidget(QLabel(_t("From frame:", "Od klatki:")), 0, 0); gl.addWidget(self.start, 0, 1)
            gl.addWidget(QLabel(_t("to:", "do:")), 0, 2); gl.addWidget(self.end, 0, 3)
            gl.addWidget(QLabel(_t("Every n-th:", "Co n-ta:")), 1, 0); gl.addWidget(self.step, 1, 1)
            gl.addWidget(QLabel("CFA:"), 1, 2); gl.addWidget(self.cfa, 1, 3)
            gl.addWidget(QLabel(_t("SER bytes:", "Bajty SER:")), 2, 0); gl.addWidget(self.endian, 2, 1)
            v.addWidget(g)
            g = QGroupBox(_t("Dark (optional)", "Dark (opcjonalnie)")); gl = QHBoxLayout(g)
            self.dark = QLineEdit(o["dark"]); self.dark.setPlaceholderText(_t("dark video, SER or FITS…", "nagranie, SER albo FITS z darkiem…"))
            self.dark.setToolTip(_t("Recorded with the same settings and the telescope covered. Up to 64 frames are averaged and subtracted before demosaicing.",
                                    "Nagrany z tymi samymi ustawieniami przy zasłoniętym teleskopie. Do 64 klatek jest uśrednianych i odejmowanych przed debayeringiem."))
            b = QPushButton("…"); b.clicked.connect(self.pick_dark)
            b2 = QPushButton("✕"); b2.clicked.connect(lambda: self.dark.setText(""))
            gl.addWidget(self.dark, 1); gl.addWidget(b); gl.addWidget(b2)
            v.addWidget(g)
            v.addStretch(1)
            tabs.addTab(w1, _t("1 Source", "1 Źródło"))

            # ---------- tab 2: grade + select ---------- #
            w2 = QWidget(); v = QVBoxLayout(w2)
            g = QGroupBox(_t("Grading", "Ocena")); gl = QGridLayout(g)
            self.target = combo([(_t("Planet (follow the disc)", "Planeta (śledź tarczę)"), "planet"),
                                 (_t("Surface: Moon / Sun (whole frame)", "Powierzchnia: Księżyc / Słońce (cała klatka)"), "surface")], o["target"])
            self.metric = tip(combo([(_t("Laplacian (fine detail)", "Laplasjan (drobne szczegóły)"), "laplace"),
                                     (_t("Gradient (edges)", "Gradient (krawędzie)"), "gradient"),
                                     (_t("Local contrast", "Kontrast lokalny"), "contrast")], o["metric"]),
                              "How sharpness is measured. Laplacian suits most planets; gradient is steadier on noisy video; local contrast suits the Moon.",
                              "Jak mierzyć ostrość. Laplasjan pasuje do większości planet, gradient jest stabilniejszy przy szumie, kontrast lokalny pasuje do Księżyca.")
            self.area = tip(dspin(0.5, 3.0, 0.1, o["area"], 1, "×"), "Graded area: multiple of the planet's diameter (surface: share of the frame).",
                            "Oceniany obszar: wielokrotność średnicy planety (powierzchnia: część klatki).")
            self.reject_edge = check("Reject frames where the planet touches the edge", "Odrzuć klatki, w których planeta dotyka krawędzi", o["reject_edge"])
            self.reject_clip = check("Reject overexposed (clipped) frames", "Odrzuć prześwietlone (przepalone) klatki", o["reject_clip"])
            gl.addWidget(QLabel(_t("Target:", "Cel:")), 0, 0); gl.addWidget(self.target, 0, 1, 1, 3)
            gl.addWidget(QLabel(_t("Measure:", "Miara:")), 1, 0); gl.addWidget(self.metric, 1, 1)
            gl.addWidget(QLabel(_t("Area:", "Obszar:")), 1, 2); gl.addWidget(self.area, 1, 3)
            gl.addWidget(self.reject_edge, 2, 0, 1, 4); gl.addWidget(self.reject_clip, 3, 0, 1, 4)
            self.b_grade = QPushButton(_t("Grade frames", "Oceń klatki")); self.b_grade.setObjectName("primary")
            self.b_grade.clicked.connect(self.do_grade)
            gl.addWidget(self.b_grade, 4, 0, 1, 4)
            v.addWidget(g)
            g = QGroupBox(_t("Selection", "Wybór")); gl = QGridLayout(g)
            self.sel_mode = combo([(_t("best %", "najlepsze %"), "percent"), (_t("best N frames", "najlepsze N klatek"), "count")], o["select"])
            self.best = tip(dspin(1, 100, 1, o["best"], 1, " %"), "Good seeing: 30–50 %, poor: 5–15 %.", "Dobry seeing: 30–50 %, słaby: 5–15 %.")
            self.count = ispin(3, 10 ** 6, o["count"])
            self.kept = QLabel(""); self.kept.setObjectName("muted")
            gl.addWidget(self.sel_mode, 0, 0); gl.addWidget(self.best, 0, 1); gl.addWidget(self.count, 0, 1); gl.addWidget(self.kept, 0, 2)
            self.chart = QLabel(); self.chart.setMinimumHeight(120); gl.addWidget(self.chart, 1, 0, 1, 3)
            self.b_mark = tip(QPushButton(_t("Mark them in Siril", "Zaznacz je w Siril")),
                              "Include only these frames in the Siril sequence, e.g. to stack them with Siril itself.",
                              "Zostaw w sekwencji Siril tylko te klatki, np. żeby zestackować je samym Siril.")
            self.b_mark.clicked.connect(self.do_mark)
            gl.addWidget(self.b_mark, 2, 0, 1, 3)
            v.addWidget(g); v.addStretch(1)
            tabs.addTab(w2, _t("2 Grade", "2 Ocena"))

            # ---------- tab 3: align + stack ---------- #
            w3 = QWidget(); v = QVBoxLayout(w3)
            g = QGroupBox(_t("Alignment", "Wyrównanie")); gl = QGridLayout(g)
            self.aps = tip(combo([(_t("off (global)", "wyłączone (globalne)"), 0), ("3 × 3", 3), ("5 × 5", 5), ("8 × 8", 8)], o["aps"]),
                           "Local alignment points: a grid of patches aligned separately. Helps on the Moon and the Sun and on large planets in poor seeing; slower.",
                           "Lokalne punkty wyrównania: siatka fragmentów wyrównywanych osobno. Pomaga na Księżycu i Słońcu oraz przy dużych planetach w słabym seeingu; wolniejsze.")
            self.upsample = tip(combo([("1×", 1.0), ("1.5×", 1.5), ("2×", 2.0)], o["upsample"]),
                                "Upsample while stacking (like drizzle). Useful when the planet is small and frames are many.",
                                "Powiększenie przy stackowaniu (jak drizzle). Przydaje się, gdy planeta jest mała, a klatek jest dużo.")
            self.margin = tip(dspin(1.1, 4.0, 0.1, o["margin"], 1, "×"), "Size of the result around the planet (× diameter).",
                              "Wielkość wyniku wokół planety (× średnica).")
            gl.addWidget(QLabel(_t("Alignment points:", "Punkty wyrównania:")), 0, 0); gl.addWidget(self.aps, 0, 1)
            gl.addWidget(QLabel(_t("Upsample:", "Powiększenie:")), 1, 0); gl.addWidget(self.upsample, 1, 1)
            gl.addWidget(QLabel(_t("Crop around the planet:", "Kadr wokół planety:")), 2, 0); gl.addWidget(self.margin, 2, 1)
            v.addWidget(g)
            g = QGroupBox(_t("Stacking", "Stackowanie")); gl = QGridLayout(g)
            self.method = tip(combo([(_t("mean", "średnia"), "mean"), (_t("sigma-clipped mean", "średnia z odrzucaniem sigma"), "sigma")], o["method"]),
                              "Sigma clipping drops outliers (cosmic hits, satellites, hot pixels) at the cost of a second pass.",
                              "Odrzucanie sigma usuwa odstające piksele (promienie kosmiczne, satelity, hot pixele) kosztem drugiego przejścia.")
            self.kappa = tip(dspin(1.0, 5.0, 0.1, o["kappa"], 1, " σ"), "Lower = more rejected.", "Mniej = więcej odrzuca.")
            self.method.currentIndexChanged.connect(lambda _i: self.kappa.setEnabled(self.method.currentData() == "sigma"))
            self.kappa.setEnabled(o["method"] == "sigma")
            self.weight = tip(check("Weight frames by quality", "Waż klatki według jakości", o["weight"]),
                              "Sharper frames count more in the average.", "Ostrzejsze klatki liczą się bardziej w średniej.")
            self.normalize = tip(check("Normalise brightness (clouds, haze)", "Wyrównaj jasność (chmury, mgiełka)", o["normalize"]),
                                 "Scale every frame to the same mean brightness.", "Przeskaluj każdą klatkę do tej samej średniej jasności.")
            gl.addWidget(QLabel(_t("Method:", "Metoda:")), 0, 0); gl.addWidget(self.method, 0, 1); gl.addWidget(self.kappa, 0, 2)
            gl.addWidget(self.weight, 1, 0, 1, 3); gl.addWidget(self.normalize, 2, 0, 1, 3)
            v.addWidget(g)
            g = QGroupBox(_t("Colour", "Kolor")); gl = QVBoxLayout(g)
            self.rgb = check("Align R and B to G (atmospheric dispersion)", "Wyrównaj R i B do G (dyspersja atmosferyczna)", o["rgb"])
            self.black = check("Black point: sky background to zero", "Punkt czerni: tło nieba do zera", o["black"])
            gl.addWidget(self.rgb); gl.addWidget(self.black)
            v.addWidget(g)
            self.b_stack = QPushButton(_t("Align and stack", "Wyrównaj i zestackuj")); self.b_stack.setObjectName("primary")
            self.b_stack.clicked.connect(self.do_stack)
            v.addWidget(self.b_stack); v.addStretch(1)
            tabs.addTab(w3, _t("3 Stack", "3 Stack"))

            # ---------- tab 4: wavelets + finish ---------- #
            w4 = QWidget(); v = QVBoxLayout(w4)
            g = QGroupBox(_t("Wavelets", "Falki")); gl = QGridLayout(g)
            self.preset = QComboBox()
            self.preset.addItem(_t("preset…", "gotowe ustawienie…"))
            for name, _g, _d in PRESETS:
                self.preset.addItem(name)
            self.preset.activated.connect(self.apply_preset)
            self.sharp_mode = tip(combo([(_t("on luminance", "na luminancji"), "lum"), (_t("per channel", "na każdym kanale"), "rgb")], o["sharp_mode"]),
                                  "Luminance: colour noise is not amplified (recommended). Per channel: slightly crisper colour edges.",
                                  "Luminancja: szum kolorowy nie rośnie (zalecane). Każdy kanał: trochę ostrzejsze kolorowe krawędzie.")
            gl.addWidget(self.preset, 0, 0, 1, 2); gl.addWidget(self.sharp_mode, 0, 2, 1, 2)
            gl.addWidget(QLabel(_t("layer", "warstwa")), 1, 0); gl.addWidget(QLabel(_t("amount", "siła")), 1, 1)
            gl.addWidget(QLabel(_t("denoise", "odszumianie")), 1, 3)
            self.gain_s, self.gain_l, self.dn = [], [], []
            for j in range(N_LAYERS):
                sl = QSlider(Qt.Orientation.Horizontal); sl.setRange(50, 800)
                lab = QLabel(""); lab.setMinimumWidth(34)
                dn = QDoubleSpinBox(); dn.setRange(0, 2); dn.setSingleStep(0.05); dn.setDecimals(2)
                sl.valueChanged.connect(lambda val, l=lab: (l.setText(f"{val / 100:.2f}"), self.schedule()))
                dn.valueChanged.connect(lambda _v: self.schedule())
                gl.addWidget(QLabel(f"{j + 1} · {2 ** j}px"), 2 + j, 0); gl.addWidget(sl, 2 + j, 1); gl.addWidget(lab, 2 + j, 2); gl.addWidget(dn, 2 + j, 3)
                self.gain_s.append(sl); self.gain_l.append(lab); self.dn.append(dn)
            for sl, val in zip(self.gain_s, o["gains"]):
                sl.setValue(int(round(val * 100)))
            for sp, val in zip(self.dn, o["denoise"]):
                sp.setValue(val)
            self.antiring = tip(check("Anti-ringing at the limb", "Ochrona przed ringingiem na brzegu", o["antiring"]),
                                "Keeps a dark or bright ring from appearing around the planet.", "Nie dopuszcza do ciemnej albo jasnej obwódki wokół planety.")
            self.ring = tip(dspin(0.0, 1.0, 0.05, o["ring"]), "How much overshoot is still allowed (0 = none).", "Ile przestrzelenia jest jeszcze dozwolone (0 = wcale).")
            gl.addWidget(self.antiring, 2 + N_LAYERS, 0, 1, 3); gl.addWidget(self.ring, 2 + N_LAYERS, 3)
            v.addWidget(g)
            g = QGroupBox(_t("Finish", "Wykończenie")); gl = QGridLayout(g)
            self.saturation = dspin(0.0, 3.0, 0.05, o["saturation"])
            self.gamma = tip(dspin(0.4, 2.5, 0.05, o["gamma"]), "Above 1 brightens the mid-tones.", "Powyżej 1 rozjaśnia półcienie.")
            self.chroma_dn = tip(dspin(0.0, 3.0, 0.1, o["chroma_dn"], 1), "Smooths colour noise only; detail stays in luminance.",
                                 "Wygładza tylko szum kolorowy; szczegóły zostają w luminancji.")
            gl.addWidget(QLabel(_t("Saturation:", "Nasycenie:")), 0, 0); gl.addWidget(self.saturation, 0, 1)
            gl.addWidget(QLabel(_t("Gamma:", "Gamma:")), 0, 2); gl.addWidget(self.gamma, 0, 3)
            gl.addWidget(QLabel(_t("Colour denoise:", "Odszumianie koloru:")), 1, 0); gl.addWidget(self.chroma_dn, 1, 1)
            v.addWidget(g)
            for wdg in (self.saturation, self.gamma, self.chroma_dn, self.ring):
                wdg.valueChanged.connect(lambda _v: self.schedule())
            self.antiring.toggled.connect(lambda _v: self.schedule())
            self.sharp_mode.currentIndexChanged.connect(lambda _i: self.schedule())
            self.b_cur = tip(QPushButton(_t("Apply to the image in Siril", "Zastosuj do obrazu w Siril")),
                             "Wavelets and finish on the image open in Siril (e.g. a stack from another program). Undo reverts it.",
                             "Falki i wykończenie na obrazie otwartym w Siril (np. stack z innego programu). Undo cofa zmianę.")
            self.b_cur.clicked.connect(self.do_current)
            v.addWidget(self.b_cur); v.addStretch(1)
            sc = QScrollArea(); sc.setWidgetResizable(True); sc.setWidget(w4)
            tabs.addTab(sc, _t("4 Wavelets", "4 Falki"))

            # ---------- tab 5: output ---------- #
            w5 = QWidget(); v = QVBoxLayout(w5)
            g = QGroupBox(_t("Where and what", "Gdzie i co")); gl = QGridLayout(g)
            self.outdir = QLineEdit(o["outdir"]); self.outdir.setPlaceholderText(_t("<Siril working dir>/planets", "<katalog roboczy Siril>/planets"))
            b = QPushButton("…"); b.clicked.connect(self.pick_out)
            gl.addWidget(QLabel(_t("Folder:", "Folder:")), 0, 0); gl.addWidget(self.outdir, 0, 1); gl.addWidget(b, 0, 2)
            self.tif = check("TIFF 16-bit", "TIFF 16-bit", o["tif"])
            self.png = check("PNG (for sharing)", "PNG (do pokazania)", o["png"])
            self.csv = tip(check("Quality log (CSV)", "Dziennik jakości (CSV)", o["csv"]), "Every frame: score, used or not, centre and shift.",
                           "Każda klatka: ocena, czy użyta, środek i przesunięcie.")
            self.open = check("Open the result in Siril", "Otwórz wynik w Siril", o["open"])
            note = QLabel(_t("Always saved: <name>_stack.fit (linear) and <name>_final.fit (with wavelets).",
                             "Zawsze zapisywane: <nazwa>_stack.fit (liniowy) i <nazwa>_final.fit (z falkami)."))
            note.setObjectName("muted"); note.setWordWrap(True)
            gl.addWidget(self.tif, 1, 0, 1, 3); gl.addWidget(self.png, 2, 0, 1, 3); gl.addWidget(self.csv, 3, 0, 1, 3)
            gl.addWidget(self.open, 4, 0, 1, 3); gl.addWidget(note, 5, 0, 1, 3)
            v.addWidget(g)
            row = QHBoxLayout()
            self.b_save = QPushButton(_t("Save", "Zapisz")); self.b_save.setObjectName("primary"); self.b_save.clicked.connect(self.do_save)
            b = QPushButton(_t("Restore default options", "Przywróć domyślne opcje")); b.clicked.connect(self.reset)
            row.addWidget(self.b_save); row.addWidget(b)
            v.addLayout(row); v.addStretch(1)
            tabs.addTab(w5, _t("5 Save", "5 Zapis"))

            # ---------- bottom ---------- #
            row = QHBoxLayout()
            self.b_all = tip(QPushButton(_t("▶ Process everything (1 → 5)", "▶ Zrób wszystko (1 → 5)")),
                             "Grade, stack and save with the current options; with several videos, one after another.",
                             "Ocena, stack i zapis z bieżącymi opcjami; przy kilku nagraniach jedno po drugim.")
            self.b_all.setObjectName("primary"); self.b_all.clicked.connect(self.do_all)
            self.b_stop = QPushButton(_t("Stop", "Stop")); self.b_stop.clicked.connect(self.stop_job)
            row.addWidget(self.b_all, 1); row.addWidget(self.b_stop)
            left.addLayout(row)
            self.bar = QProgressBar(); self.bar.hide(); left.addWidget(self.bar)
            self.status = QLabel(""); self.status.setWordWrap(True); left.addWidget(self.status)

            # ---------- preview ---------- #
            self.preview = QLabel(_t("The result appears here after stacking.", "Tu pojawi się wynik po stackowaniu."))
            self.preview.setObjectName("preview"); self.preview.setAlignment(Qt.AlignmentFlag.AlignCenter)
            self.preview.setMinimumSize(420, 420)
            right.addWidget(self.preview, 1)
            prow = QHBoxLayout()
            self.cmp = check("Compare: show the plain stack", "Porównaj: pokaż sam stack", False)
            self.cmp.toggled.connect(lambda _on: self.render())
            self.info = QLabel(""); self.info.setObjectName("muted")
            prow.addWidget(self.cmp); prow.addStretch(1); prow.addWidget(self.info)
            right.addLayout(prow)
            self.timer = QTimer(self); self.timer.setSingleShot(True); self.timer.setInterval(150)
            self.timer.timeout.connect(self.render)
            for wdg in (self.best, self.count):
                wdg.valueChanged.connect(self.update_chart)
            self.sel_mode.currentIndexChanged.connect(self.sel_mode_changed)
            self.r_files.toggled.connect(self.source_changed)
            self.sel_mode_changed()

        # ---- options ---- #
        def read(self):
            self.o.update(start=self.start.value(), end=self.end.value(), step=self.step.value(), cfa=self.cfa.currentData(),
                          endian=self.endian.currentData(), dark=self.dark.text().strip(), target=self.target.currentData(),
                          metric=self.metric.currentData(), area=self.area.value(), reject_edge=self.reject_edge.isChecked(),
                          reject_clip=self.reject_clip.isChecked(), select=self.sel_mode.currentData(), best=self.best.value(),
                          count=self.count.value(), aps=self.aps.currentData(), upsample=self.upsample.currentData(),
                          method=self.method.currentData(), kappa=self.kappa.value(), weight=self.weight.isChecked(),
                          normalize=self.normalize.isChecked(), rgb=self.rgb.isChecked(), margin=self.margin.value(),
                          black=self.black.isChecked(), gains=[sl.value() / 100.0 for sl in self.gain_s],
                          denoise=[d.value() for d in self.dn], sharp_mode=self.sharp_mode.currentData(),
                          antiring=self.antiring.isChecked(), ring=self.ring.value(), saturation=self.saturation.value(),
                          gamma=self.gamma.value(), chroma_dn=self.chroma_dn.value(), outdir=self.outdir.text().strip(),
                          tif=self.tif.isChecked(), png=self.png.isChecked(), csv=self.csv.isChecked(), open=self.open.isChecked())
            return dict(self.o)

        def reset(self):
            st = _read_settings(); st.pop("planets", None); _write_settings(st)
            self.o = dict(DEFAULTS)
            QMessageBox.information(self, "Nerd Astro", _t("Defaults restored. Reopen the window to see them.",
                                                           "Przywrócono domyślne opcje. Otwórz okno ponownie, żeby je zobaczyć."))

        def source_changed(self):
            on = self.r_files.isChecked()
            self.files.setEnabled(on)
            self.b_mark.setEnabled(not on and tool.grades is not None)

        def sel_mode_changed(self):
            cnt = self.sel_mode.currentData() == "count"
            self.best.setVisible(not cnt); self.count.setVisible(cnt)
            self.update_chart()

        def add_video(self):
            paths, _f = QFileDialog.getOpenFileNames(
                self, _t("Add videos", "Dodaj nagrania"), "",
                _t("Videos", "Nagrania") + " (*.ser *.SER *.avi *.AVI *.mp4 *.MP4 *.mov *.MOV *.mkv *.m4v);;"
                + _t("All files", "Wszystkie pliki") + " (*)")
            for p in paths:
                self.files.addItem(p)
            if paths:
                self.r_files.setChecked(True)
                self.files.setCurrentRow(self.files.count() - len(paths))

        def add_folder(self):
            d = QFileDialog.getExistingDirectory(self, _t("Folder with frames", "Folder z klatkami"))
            if d:
                self.files.addItem(d); self.r_files.setChecked(True); self.files.setCurrentRow(self.files.count() - 1)

        def remove_file(self):
            for it in self.files.selectedItems():
                self.files.takeItem(self.files.row(it))

        def pick_dark(self):
            p, _f = QFileDialog.getOpenFileName(self, _t("Dark frame / dark video", "Dark (klatka albo nagranie)"), "",
                                                "SER / AVI / FITS (*.ser *.avi *.mp4 *.mov *.fit *.fits *.tif *.png);;* (*)")
            if p:
                self.dark.setText(p)

        def pick_out(self):
            d = QFileDialog.getExistingDirectory(self, _t("Output folder", "Folder zapisu"))
            if d:
                self.outdir.setText(d)

        def current_path(self):
            if not self.r_files.isChecked():
                return None
            it = self.files.currentItem() or (self.files.item(0) if self.files.count() else None)
            if it is None:
                raise RuntimeError(_t("Add a video first (tab 1).", "Najpierw dodaj nagranie (zakładka 1)."))
            return it.text()

        def apply_preset(self, i):
            if i <= 0:
                return
            _n, gg, dd = PRESETS[i - 1]
            for sl, val in zip(self.gain_s, gg):
                sl.setValue(int(round(val * 100)))
            for sp, val in zip(self.dn, dd):
                sp.setValue(val)
            self.preset.setCurrentIndex(0)
            self.schedule()

        def schedule(self):
            if tool.result is not None:
                self.timer.start()

        def render(self):
            r = tool.result
            if r is None:
                return
            o = self.read()
            img = r["stack"] if self.cmp.isChecked() else finish(r["stack"], o)
            self.preview.setPixmap(to_pixmap(display_rgb(img, max(420, min(self.preview.width(), self.preview.height())))))
            self.info.setText(f"{r['name']} · {r['size'][0]}×{r['size'][1]} px · {r['n']}/{r['total']}")

        # ---- jobs ---- #
        def busy(self, on, text=""):
            for b in (self.b_grade, self.b_stack, self.b_mark, self.b_cur, self.b_save, self.b_all):
                b.setEnabled(not on)
            self.b_stop.setEnabled(on)
            if on:
                self.status.setText(text); self.bar.show(); self.bar.setValue(0)
            else:
                self.bar.hide()
                self.b_mark.setEnabled(tool.grades is not None and tool.source is not None and tool.source.siril_seq)
                self.b_stack.setEnabled(tool.grades is not None)
                self.b_save.setEnabled(tool.result is not None)

        def run_job(self, fn, done):
            save_options(self.read())
            self.job = Job(fn)
            self.job.done.connect(done)
            self.job.prog.connect(self.on_prog)
            self.job.note.connect(self.status.setText)
            self.job.start()

        def stop_job(self):
            if self.job:
                self.job.stop = True

        def on_prog(self, i, n, el, eta):
            self.bar.setRange(0, n); self.bar.setValue(i)
            self.bar.setFormat(_t(f"{i}/{n} · ~{int(eta // 60)}:{int(eta % 60):02d} left", f"{i}/{n} · zostało ~{int(eta // 60)}:{int(eta % 60):02d}"))

        def update_chart(self):
            if not tool.grades:
                return
            o = self.read()
            ok = [g["score"] for g in tool.grades["frames"] if g["ok"]]
            keep = len(tool.best(o))
            self.chart.setPixmap(to_pixmap(quality_chart(ok, keep, max(300, self.chart.width() - 4))))
            self.kept.setText(_t(f"{keep} of {len(ok)} frames", f"{keep} z {len(ok)} klatek"))

        def do_grade(self):
            try:
                path = self.current_path()
            except RuntimeError as e:
                self.status.setText("⚠ " + str(e)); return
            o = self.read()
            self.busy(True, _t("Grading the frames…", "Oceniam klatki…"))

            def fn(job):
                tool.open_source(path, o)
                return tool.grade(o, lambda *a: job.prog.emit(*a), lambda: job.stop)
            self.run_job(fn, self.graded)

        def graded(self, res, err):
            self.busy(False)
            if err:
                self.status.setText("⚠ " + err); return
            rej = res["rejected"]
            why = ", ".join(x for x in (
                _t(f"{rej['none']} without a planet", f"{rej['none']} bez planety") if rej["none"] else "",
                _t(f"{rej['edge']} at the edge", f"{rej['edge']} przy krawędzi") if rej["edge"] else "",
                _t(f"{rej['clip']} overexposed", f"{rej['clip']} prześwietlonych") if rej["clip"] else "") if x)
            size = _t(f"planet ≈ {res['diameter']:.0f} px", f"planeta ≈ {res['diameter']:.0f} px") if res["target"] == "planet" else _t("whole frame", "cała klatka")
            self.status.setText(_t(f"✓ {res['name']}: {len(res['frames'])} frames graded in {res['took']:.0f} s · {size} · CFA: {res['cfa'] or 'none'}"
                                   + (f" · rejected: {why}" if why else "") + ". Choose how many to keep, then stack (tab 3).",
                                   f"✓ {res['name']}: oceniono {len(res['frames'])} klatek w {res['took']:.0f} s · {size} · CFA: {res['cfa'] or 'brak'}"
                                   + (f" · odrzucone: {why}" if why else "") + ". Wybierz, ile zostawić, i zestackuj (zakładka 3)."))
            self.update_chart()

        def do_mark(self):
            try:
                n = tool.mark_in_siril(self.read())
                self.status.setText(_t(f"✓ {n} frames included in the Siril sequence, the rest excluded.",
                                       f"✓ W sekwencji Siril zostało {n} klatek, reszta wyłączona."))
            except Exception as e:
                self.status.setText(f"⚠ {e}")

        def do_stack(self):
            o = self.read()
            self.busy(True, _t("Aligning and stacking…", "Wyrównuję i stackuję…"))
            self.run_job(lambda job: tool.stack(o, lambda *a: job.prog.emit(*a), lambda: job.stop), self.stacked)

        def stacked(self, r, err):
            self.busy(False)
            if err:
                self.status.setText("⚠ " + err); return
            rs = r["rgb_shift"]
            extra = _t(f" · RGB shift R {rs[0][0]:+.1f},{rs[0][1]:+.1f} B {rs[1][0]:+.1f},{rs[1][1]:+.1f} px",
                       f" · przesunięcie RGB R {rs[0][0]:+.1f},{rs[0][1]:+.1f} B {rs[1][0]:+.1f},{rs[1][1]:+.1f} px") if rs else ""
            if r["rejected"]:
                extra += _t(f" · sigma rejected {100 * r['rejected']:.2f} % of pixels", f" · sigma odrzuciło {100 * r['rejected']:.2f} % pikseli")
            self.status.setText(_t(f"✓ Stacked {r['n']} of {r['total']} frames in {r['took']:.0f} s{extra}. Tune the wavelets (tab 4), then save (tab 5).",
                                   f"✓ Zestackowano {r['n']} z {r['total']} klatek w {r['took']:.0f} s{extra}. Dostrój falki (zakładka 4) i zapisz (zakładka 5)."))
            self.tabs.setCurrentIndex(3)
            self.render()

        def do_save(self):
            o = self.read()
            save_options(o)
            try:
                files = tool.save(o)
                self.status.setText(_t("✓ Saved:<br>", "✓ Zapisano:<br>") + "<br>".join(files))
            except Exception as e:
                self.status.setText(f"⚠ {e}")

        def do_current(self):
            o = self.read()
            self.busy(True, _t("Sharpening…", "Wyostrzam…"))
            self.run_job(lambda job: tool.sharpen_current(o), self.sharpened)

        def sharpened(self, _r, err):
            self.busy(False)
            self.status.setText("⚠ " + err if err else _t("✓ Applied to the image in Siril (Undo reverts it).",
                                                          "✓ Zastosowano do obrazu w Siril (Undo cofa zmianę)."))

        def do_all(self):
            o = self.read()
            if self.r_files.isChecked():
                paths = [self.files.item(i).text() for i in range(self.files.count())]
                if not paths:
                    self.status.setText("⚠ " + _t("Add a video first (tab 1).", "Najpierw dodaj nagranie (zakładka 1).")); return
            else:
                paths = [None]
            self.busy(True, _t("Processing…", "Przetwarzam…"))

            def fn(job):
                done, failed = [], []
                for k, p in enumerate(paths):
                    if job.stop:
                        raise Cancelled()
                    label = os.path.basename(p) if p else _t("Siril sequence", "sekwencja Siril")
                    job.note.emit(_t(f"Video {k + 1}/{len(paths)}: {label}…", f"Nagranie {k + 1}/{len(paths)}: {label}…"))
                    try:
                        files = tool.run(p, o, lambda *a: job.prog.emit(*a), lambda: job.stop,
                                         open_in_siril=o["open"] and k == len(paths) - 1)
                        done.append((label, files))
                    except Cancelled:
                        raise
                    except Exception as e:
                        failed.append((label, f"{type(e).__name__}: {e}"))
                        tool.log(_t(f"Planets: {label}: {e}", f"Planety: {label}: {e}"), s.LogColor.RED)
                return done, failed
            self.run_job(fn, self.all_done)

        def all_done(self, res, err):
            self.busy(False)
            if err:
                self.status.setText("⚠ " + err); return
            done, failed = res
            txt = _t(f"✓ Done: {len(done)} of {len(done) + len(failed)} video(s).", f"✓ Gotowe: {len(done)} z {len(done) + len(failed)} nagrań.")
            if done:
                txt += "<br>" + "<br>".join(f"{lab} → {os.path.basename(files[1])}" for lab, files in done)
            if failed:
                txt += "<br>⚠ " + "<br>⚠ ".join(f"{lab}: {e}" for lab, e in failed)
            self.status.setText(txt)
            self.update_chart()
            self.render()

        def resizeEvent(self, ev):
            super().resizeEvent(ev)
            self.schedule()
            QTimer.singleShot(0, self.update_chart)

        def closeEvent(self, ev):
            save_options(self.read())
            if self.job and self.job.isRunning():
                self.job.stop = True
                self.job.wait(5000)
            ev.accept()

    w = Window()
    w.busy(False)
    w.show()
    app.exec()


# --------------------------------------------------------------------------- #

def _floats(txt, n, default):
    try:
        v = [float(x) for x in txt.split(",") if x.strip()]
    except ValueError:
        return list(default)
    return (v + list(default)[len(v):])[:n]


def cli_options(argv_in):
    """Console flags -> options (missing flags keep the defaults)."""
    d = DEFAULTS
    p = argparse.ArgumentParser(prog="nerd_planets.py", add_help=False)
    for flag in ("-stack", "-sharpen", "-gui", "-norgb", "-weight", "-nonorm", "-tif", "-png", "-nopng", "-csv",
                 "-noopen", "-noblack", "-keepedge", "-rejectclip", "-noantiring"):
        p.add_argument(flag, action="store_true")
    p.add_argument("-file", action="append", default=[])
    p.add_argument("-best", type=float, default=d["best"])
    p.add_argument("-count", type=int, default=0)
    p.add_argument("-target", choices=["planet", "surface"], default=d["target"])
    p.add_argument("-metric", choices=["laplace", "gradient", "contrast"], default=d["metric"])
    p.add_argument("-cfa", choices=CFA_CHOICES, default=d["cfa"])
    p.add_argument("-endian", choices=["auto", "little", "big"], default=d["endian"])
    p.add_argument("-start", type=int, default=0)
    p.add_argument("-end", type=int, default=0)
    p.add_argument("-step", type=int, default=1)
    p.add_argument("-dark", default="")
    p.add_argument("-aps", type=int, choices=[0, 3, 5, 8], default=0)
    p.add_argument("-up", type=float, choices=[1.0, 1.5, 2.0], default=1.0)
    p.add_argument("-method", choices=["mean", "sigma"], default="mean")
    p.add_argument("-kappa", type=float, default=d["kappa"])
    p.add_argument("-margin", type=float, default=d["margin"])
    p.add_argument("-w", default="")
    p.add_argument("-dn", default="")
    p.add_argument("-sat", type=float, default=1.0)
    p.add_argument("-gamma", type=float, default=1.0)
    p.add_argument("-out", default="")
    argv = []
    for x in argv_in:
        argv += x.split("=", 1) if x.startswith("-") and "=" in x else [x]
    a, _ = p.parse_known_args(argv)
    o = dict(d)
    o.update(best=a.best, select="count" if a.count else "percent", count=a.count or d["count"], target=a.target,
             metric=a.metric, cfa=a.cfa, endian=a.endian, start=a.start, end=a.end, step=a.step, dark=a.dark,
             aps=a.aps, upsample=a.up, method=a.method, kappa=a.kappa, margin=a.margin, weight=a.weight,
             normalize=not a.nonorm, rgb=not a.norgb, black=not a.noblack, reject_edge=not a.keepedge,
             reject_clip=a.rejectclip, antiring=not a.noantiring, saturation=a.sat, gamma=a.gamma,
             gains=_floats(a.w, N_LAYERS, d["gains"]), denoise=_floats(a.dn, N_LAYERS, d["denoise"]),
             tif=a.tif, png=not a.nopng, csv=a.csv, open=not a.noopen, outdir=a.out)
    return a, o


def main():
    siril = s.SirilInterface()
    try:
        siril.connect()
    except s.SirilConnectionError:
        print(_t("Could not connect to Siril.", "Nie udało się połączyć z Siril."))
        return
    try:
        if siril.is_cli() and len(sys.argv) > 1:
            a, o = cli_options(sys.argv[1:])
            tool = Planets(siril)
            if a.gui:
                gui_main(siril)
            elif a.stack:
                paths = a.file or [None]
                for k, path in enumerate(paths):
                    try:
                        tool.run(path, o, open_in_siril=o["open"] and k == len(paths) - 1)
                    except Exception as e:
                        siril.log(_t(f"Planets: {path or 'sequence'}: {e}", f"Planety: {path or 'sekwencja'}: {e}"), s.LogColor.RED)
            elif a.sharpen:
                tool.sharpen_current(o)
            else:
                siril.log(__doc__)
        elif siril.is_headless():
            print(__doc__)
        else:
            gui_main(siril)
    except Exception as e:
        with contextlib.suppress(Exception):
            siril.log(_t(f"Planets: error: {e}", f"Planety: błąd: {e}"), s.LogColor.RED)
        print(traceback.format_exc())
    finally:
        with contextlib.suppress(Exception):
            siril.disconnect()


if __name__ == "__main__":
    main()
