# Nerd Astro - Planetary processing for Siril
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Version 1.0.0
"""
Nerd Astro: planetary processing (Siril >= 1.4)
===============================================

Turns a planetary video (SER / AVI / FITS sequence loaded in Siril) into a
sharp image, in the usual "lucky imaging" order:

  1. grade   - sharpness of every frame (Laplacian energy around the planet)
  2. select  - keep the best N % of frames
  3. align   - centre on the planet, then sub-pixel phase correlation
  4. stack   - average of the aligned frames
  5. RGB     - re-align the red and blue channels to green (atmospheric dispersion)
  6. sharpen - a trous wavelets (6 layers, like Registax) with per-layer denoise,
               applied to luminance so colour noise is not amplified, with
               anti-ringing so no dark ring appears around the limb

Target "planet" follows the disc (Jupiter, Saturn, Mars...). Target "surface"
uses the whole frame (Moon or Sun close-ups). Alignment is global (one
alignment point), which suits planets; for big lunar mosaics a multi-point
stacker is still better.

Usage
-----
Window:  Scripts menu -> nerd_planets
Console:
    pyscript nerd_planets.py                          (window)
    pyscript nerd_planets.py -stack                   (loaded sequence, default settings)
    pyscript nerd_planets.py -stack -best=20 -target=planet -cfa=auto -norgb
    pyscript nerd_planets.py -stack -w=2.2,1.6,1.1,1,1,1 -dn=0.3,0.15
    pyscript nerd_planets.py -sharpen -w=1.5,1.3,1.1    (wavelets on the current image)
    -lang=en|pl                                       (interface language, remembered)

Results go to <working dir>/planets/: <sequence>_stack.fit (linear stack) and
<sequence>_sharp.fit (sharpened), both 32-bit float.
"""

import sys
import os
import json
import time
import argparse
import contextlib
import traceback

import sirilpy as s
s.ensure_installed("opencv-python")

import numpy as np
import cv2

# --------------------------------------------------------------------------- #
# Language (shared by all Nerd Astro plugins): English or Polish.
# --------------------------------------------------------------------------- #
NERD_SETTINGS = os.path.join(os.path.expanduser("~"), ".nerd-astro", "settings.json")
LANGUAGES = [("en", "English"), ("pl", "Polski")]


def _read_settings():
    try:
        with open(NERD_SETTINGS, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def set_lang(code):
    if code not in dict(LANGUAGES):
        return
    st = _read_settings()
    st["lang"] = code
    try:
        os.makedirs(os.path.dirname(NERD_SETTINGS), exist_ok=True)
        with open(NERD_SETTINGS, "w", encoding="utf-8") as f:
            json.dump(st, f, indent=1)
    except OSError:
        pass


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


VERSION = "1.0.0"
OUT_DIR = "planets"
CFA_CHOICES = ["auto", "none", "RGGB", "BGGR", "GRBG", "GBRG"]
DEFAULTS = {"best": 25.0, "target": "planet", "cfa": "auto", "rgb": True,
            "gains": [2.2, 1.6, 1.1, 1.0, 1.0, 1.0], "denoise": [0.3, 0.15, 0.0, 0.0, 0.0, 0.0]}
N_LAYERS = 6

# OpenCV names Bayer patterns one pixel off from the usual (sensor) names.
_CV_BAYER = {"RGGB": cv2.COLOR_BayerBG2RGB, "BGGR": cv2.COLOR_BayerRG2RGB,
             "GRBG": cv2.COLOR_BayerGB2RGB, "GBRG": cv2.COLOR_BayerGR2RGB}


# --------------------------------------------------------------------------- #
# Image maths (pure numpy + OpenCV, no Siril needed: testable on its own)
# --------------------------------------------------------------------------- #

def to_planes(img):
    """Any Siril array -> float32 (c, h, w) scaled to 0..1."""
    a = np.asarray(img)
    scale = 65535.0 if a.dtype == np.uint16 else (255.0 if a.dtype == np.uint8 else 1.0)
    a = a.astype(np.float32) / scale
    return a[None] if a.ndim == 2 else a


def debayer(img2d, pattern, bottom_up=False):
    """2D CFA frame -> float32 (3, h, w). The pattern is read from the top-left corner of the
    top-down image; Siril arrays are bottom-up, so flip first unless the header says BOTTOM-UP."""
    a = np.asarray(img2d)
    if a.dtype not in (np.uint8, np.uint16):
        a = np.clip(a * 65535.0, 0, 65535).astype(np.uint16)
    if not bottom_up:
        a = a[::-1]
    rgb = cv2.cvtColor(np.ascontiguousarray(a), _CV_BAYER[pattern])
    if not bottom_up:
        rgb = rgb[::-1]
    return to_planes(np.transpose(rgb, (2, 0, 1)))


def header_value(header_text, key):
    for line in (header_text or "").splitlines():
        if line[:8].strip() == key and "=" in line:
            return line.split("=", 1)[1].split("/")[0].strip().strip("'").strip()
    return ""


def luminance(planes):
    return planes.mean(axis=0) if planes.shape[0] > 1 else planes[0]


def find_target(lum):
    """Planet centre and size from a luminance frame: largest bright blob, intensity-weighted centroid.
    Returns (cx, cy, diameter) in array coordinates or None."""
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
    sel = labels == k
    wts = np.where(sel, g - bg, 0).astype(np.float64)
    tot = wts.sum()
    if tot <= 0:
        return None
    ys, xs = np.indices(g.shape)
    return float((xs * wts).sum() / tot), float((ys * wts).sum() / tot), float(max(w, h))


def sharpness(lum_roi):
    """Frame quality: Laplacian energy of a lightly smoothed patch, normalised by brightness,
    so a frame does not win just because it is brighter."""
    g = cv2.GaussianBlur(lum_roi, (0, 0), 1.0)
    lap = cv2.Laplacian(g, cv2.CV_32F, ksize=3)
    m = float(g.mean()) + 1e-6
    return float((lap * lap).mean()) / (m * m)


def crop(plane, cx, cy, size_w, size_h, interp=cv2.INTER_LANCZOS4):
    """Sub-pixel crop of size (size_w, size_h) centred on (cx, cy); borders are replicated."""
    m = np.float32([[1, 0, -(cx - size_w / 2.0)], [0, 1, -(cy - size_h / 2.0)]])
    return cv2.warpAffine(plane, m, (int(size_w), int(size_h)), flags=interp, borderMode=cv2.BORDER_REPLICATE)


_WIN_CACHE = {}


def _window(shape):
    if shape not in _WIN_CACHE:
        _WIN_CACHE[shape] = cv2.createHanningWindow((shape[1], shape[0]), cv2.CV_32F)
    return _WIN_CACHE[shape]


def phase_shift(ref, img):
    """Sub-pixel shift (dx, dy) of `img` relative to `ref` and the correlation peak (0..1)."""
    ref = ref - ref.mean()
    img = img - img.mean()
    (dx, dy), resp = cv2.phaseCorrelate(ref.astype(np.float32), img.astype(np.float32), _window(ref.shape))
    return dx, dy, resp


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


def sharpen_lum(lum, gains, denoise):
    """Wavelet-sharpened luminance. gains: per-layer amount (1 = unchanged);
    denoise: per-layer soft threshold in units of that layer's noise."""
    layers, res = wavelet_layers(lum, len(gains))
    out = res.copy()
    for j, (d, gain, dn) in enumerate(zip(layers, gains, denoise)):
        if dn > 0:
            sig = 1.4826 * float(np.median(np.abs(d - np.median(d))))
            thr = dn * 3.0 * sig
            d = np.sign(d) * np.maximum(np.abs(d) - thr, 0.0)
        out += gain * d
    return out


def dering(sharp, orig, radius=3, slack=0.1):
    """Anti-ringing: keep the sharpened value within the local min/max of the original
    (plus a little slack), so no dark ring appears around the planet's limb."""
    k = np.ones((2 * radius + 1, 2 * radius + 1), np.uint8)
    lo = cv2.erode(orig, k, borderType=cv2.BORDER_REFLECT)
    hi = cv2.dilate(orig, k, borderType=cv2.BORDER_REFLECT)
    pad = slack * (hi - lo)
    return np.clip(sharp, lo - pad, hi + pad)


def sharpen(planes, gains, denoise, antiring=True):
    """Sharpen colour through luminance: every channel gets the same detail boost,
    so the colour noise is not amplified."""
    lum = luminance(planes)
    sl = sharpen_lum(lum, gains, denoise)
    if antiring:
        sl = dering(sl, lum)
    return planes + (sl - lum)[None]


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


def display_rgb(planes, max_px=640):
    """8-bit top-down RGB for the preview window (range from the 0.1 / 99.95 percentiles)."""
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
    base = lambda x: [[int(x), h - 10]]
    cv2.fillPoly(img, [np.vstack([base(8), pts, base(w - 8)]).astype(np.int32)], (52, 54, 60))
    kk = max(1, min(keep, len(pts)))
    cv2.fillPoly(img, [np.vstack([base(8), pts[:kk], base(pts[kk - 1][0])]).astype(np.int32)], (110, 66, 52))
    cv2.polylines(img, [pts], False, (230, 230, 230), 1, cv2.LINE_AA)
    cv2.line(img, (int(pts[kk - 1][0]), 6), (int(pts[kk - 1][0]), h - 10), (217, 119, 87), 2, cv2.LINE_AA)
    return img


def write_fits(path, planes, extra=None):
    """Minimal 32-bit float FITS writer (data already in FITS / bottom-up order)."""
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


# --------------------------------------------------------------------------- #
# Pipeline (talks to Siril only through a few calls, so a fake can stand in for tests)
# --------------------------------------------------------------------------- #

class Cancelled(Exception):
    pass


class Planets:
    def __init__(self, siril):
        self.siril = siril
        self.grades = None      # list of dicts per frame
        self.result = None      # dict with stack, info

    def log(self, msg, color=None):
        with contextlib.suppress(Exception):
            self.siril.log(msg[:1000], color if color is not None else s.LogColor.DEFAULT)

    def _progress(self, text, frac):
        with contextlib.suppress(Exception):
            self.siril.update_progress(text, frac)

    # ---- frames ------------------------------------------------------------ #
    def _seq(self):
        if not self.siril.is_sequence_loaded():
            raise RuntimeError(_t("Load the video (SER / AVI) or a sequence in Siril first.",
                                  "Najpierw wczytaj w Siril nagranie (SER / AVI) albo sekwencję."))
        return self.siril.get_seq()

    def _cfa_mode(self, cfa):
        """Returns (pattern or None, bottom_up)."""
        head = ""
        with contextlib.suppress(Exception):
            head = self.siril.get_seq_frame_header(0) or ""
        bottom_up = header_value(head, "ROWORDER").upper() == "BOTTOM-UP"
        if cfa == "none":
            return None, bottom_up
        if cfa in _CV_BAYER:
            return cfa, bottom_up
        pat = header_value(head, "BAYERPAT").upper()
        return (pat if pat in _CV_BAYER else None), bottom_up

    def _frame(self, i, cfa_mode):
        a = self.siril.get_seq_frame_pixeldata(i)
        if a.ndim == 2 and cfa_mode[0]:
            return debayer(a, cfa_mode[0], cfa_mode[1])
        return to_planes(a)

    # ---- 1. grade ------------------------------------------------------------ #
    def grade(self, target="planet", cfa="auto", progress=None, cancel=None):
        seq = self._seq()
        cm = self._cfa_mode(cfa)
        n = seq.number
        grades, diam = [], []
        t0 = time.time()
        for i in range(n):
            if cancel and cancel():
                raise Cancelled()
            pl = self._frame(i, cm)
            lum = luminance(pl)
            h, w = lum.shape
            if target == "planet":
                f = find_target(lum)
                if f is None:
                    grades.append(dict(i=i, ok=False, score=0.0, cx=w / 2, cy=h / 2))
                    continue
                cx, cy, d = f
                diam.append(d)
                r = int(max(24, 0.75 * d))
                y0, y1 = max(0, int(cy) - r), min(h, int(cy) + r)
                x0, x1 = max(0, int(cx) - r), min(w, int(cx) + r)
                sc = sharpness(lum[y0:y1, x0:x1])
            else:
                cx, cy = w / 2.0, h / 2.0
                sc = sharpness(lum[h // 4: 3 * h // 4, w // 4: 3 * w // 4])
            grades.append(dict(i=i, ok=True, score=sc, cx=cx, cy=cy))
            el = time.time() - t0
            self._progress(_t(f"Grading {i + 1}/{n}", f"Ocena {i + 1}/{n}"), (i + 1) / n)
            if progress:
                progress(i + 1, n, el, el / (i + 1) * (n - i - 1))
        with contextlib.suppress(Exception):
            self.siril.reset_progress()
        ok = [g for g in grades if g["ok"]]
        if len(ok) < 3:
            raise RuntimeError(_t("Could not find the planet in the frames. For the Moon or the Sun choose target \"surface\".",
                                  "Nie udało się znaleźć planety na klatkach. Dla Księżyca albo Słońca wybierz cel „powierzchnia”."))
        self.grades = dict(frames=grades, target=target, cfa=cfa, cfa_used=cm[0], seqname=seq.seqname,
                           diameter=float(np.median(diam)) if diam else 0.0, shape=(h, w), channels=pl.shape[0],
                           took=time.time() - t0)
        self.log(_t(f"Planets: graded {n} frames ({len(ok)} usable) in {self.grades['took']:.0f} s.",
                    f"Planety: oceniono {n} klatek ({len(ok)} użytecznych) w {self.grades['took']:.0f} s."))
        return self.grades

    def best(self, percent):
        ok = sorted((g for g in self.grades["frames"] if g["ok"]), key=lambda g: -g["score"])
        k = max(3, min(len(ok), int(round(len(ok) * percent / 100.0))))
        return ok[:k]

    def mark_in_siril(self, percent):
        """Include only the best frames in the Siril sequence (so Siril's own stacking can use them too)."""
        sel = {g["i"] for g in self.best(percent)}
        n = len(self.grades["frames"])
        rest = [i for i in range(n) if i not in sel]
        if rest:
            self.siril.set_seq_frame_incl(rest, False)
        self.siril.set_seq_frame_incl(sorted(sel), True)
        return len(sel)

    # ---- 2-4. select, align, stack ------------------------------------------ #
    def stack(self, percent, rgb=True, progress=None, cancel=None):
        if not self.grades:
            raise RuntimeError(_t("Grade the frames first.", "Najpierw oceń klatki."))
        g = self.grades
        cm = self._cfa_mode(g["cfa"])
        chosen = self.best(percent)
        h, w = g["shape"]
        if g["target"] == "planet":
            size = int(min(max(64, 1.6 * g["diameter"] + 32), max(h, w)))
            size += size % 2
            sw = sh = size
        else:
            sw, sh = w - w % 2, h - h % 2
        # reference: average of the best few frames, each centred on its own centroid
        nref = min(len(chosen), max(5, len(chosen) // 10))
        ref = None
        for gg in chosen[:nref]:
            pl = self._frame(gg["i"], cm)
            c = crop(luminance(pl), gg["cx"], gg["cy"], sw, sh)
            ref = c if ref is None else ref + c
        ref /= nref
        acc = None
        shifts, peaks = [], []
        t0 = time.time()
        n = len(chosen)
        for k, gg in enumerate(chosen):
            if cancel and cancel():
                raise Cancelled()
            pl = self._frame(gg["i"], cm)
            lum = luminance(pl)
            first = crop(lum, gg["cx"], gg["cy"], sw, sh, cv2.INTER_LINEAR)
            dx, dy, peak = phase_shift(ref, first)
            cx, cy = gg["cx"] + dx, gg["cy"] + dy
            frame = np.stack([crop(p, cx, cy, sw, sh) for p in pl])
            acc = frame if acc is None else acc + frame
            shifts.append((dx, dy)); peaks.append(peak)
            el = time.time() - t0
            self._progress(_t(f"Stacking {k + 1}/{n}", f"Stackowanie {k + 1}/{n}"), (k + 1) / n)
            if progress:
                progress(k + 1, n, el, el / (k + 1) * (n - k - 1))
        with contextlib.suppress(Exception):
            self.siril.reset_progress()
        stack = acc / n
        rgb_shift = []
        if rgb and stack.shape[0] == 3:
            stack, rgb_shift = align_rgb(stack)
        self.result = dict(stack=stack, n=n, total=len(g["frames"]), percent=percent, rgb_shift=rgb_shift,
                           mean_peak=float(np.mean(peaks)), size=(sw, sh), seqname=g["seqname"],
                           took=time.time() - t0)
        self.log(_t(f"Planets: stacked the best {n} of {len(g['frames'])} frames ({percent:g} %), {sw}x{sh} px"
                    + (f", RGB shift R {rgb_shift[0][0]:+.2f},{rgb_shift[0][1]:+.2f} B {rgb_shift[1][0]:+.2f},{rgb_shift[1][1]:+.2f} px" if rgb_shift else "") + ".",
                    f"Planety: zestackowano najlepsze {n} z {len(g['frames'])} klatek ({percent:g} %), {sw}x{sh} px"
                    + (f", przesunięcie RGB R {rgb_shift[0][0]:+.2f},{rgb_shift[0][1]:+.2f} B {rgb_shift[1][0]:+.2f},{rgb_shift[1][1]:+.2f} px" if rgb_shift else "") + "."),
                 s.LogColor.GREEN)
        return self.result

    # ---- 5-6. save / open ---------------------------------------------------- #
    def out_dir(self):
        wd = self.siril.get_siril_wd()
        if not wd or not os.path.isdir(wd):
            raise RuntimeError(_t("Siril has no working directory.", "Siril nie ma katalogu roboczego."))
        d = os.path.join(wd, OUT_DIR)
        os.makedirs(d, exist_ok=True)
        return d

    def save(self, gains, denoise, open_in_siril=True):
        if not self.result:
            raise RuntimeError(_t("Stack first.", "Najpierw zrób stack."))
        r = self.result
        d = self.out_dir()
        name = "".join(ch if ch.isalnum() or ch in "-_" else "_" for ch in (r["seqname"] or "planet"))
        p_stack = os.path.join(d, f"{name}_stack.fit")
        p_sharp = os.path.join(d, f"{name}_sharp.fit")
        meta = {"NFRAMES": r["n"], "STACKCNT": r["n"]}
        write_fits(p_stack, r["stack"], meta)
        sharp = np.clip(sharpen(r["stack"], gains, denoise), 0, 1)
        meta["WAVELETS"] = ",".join(f"{x:g}" for x in gains)
        write_fits(p_sharp, sharp, meta)
        self.log(_t(f"Planets: saved {p_stack} and {p_sharp}.", f"Planety: zapisano {p_stack} i {p_sharp}."), s.LogColor.GREEN)
        if open_in_siril:
            rel = os.path.relpath(p_sharp, self.siril.get_siril_wd())
            self.siril.cmd(f'load "{rel}"')
        return p_stack, p_sharp

    # ---- wavelets on the image already open in Siril ------------------------- #
    def sharpen_current(self, gains, denoise):
        if not self.siril.is_image_loaded():
            raise RuntimeError(_t("Load an image in Siril.", "Wczytaj obraz w Siril."))
        data = self.siril.get_image_pixeldata()
        pl = to_planes(data)
        out = np.clip(sharpen(pl, gains, denoise), 0, 1)
        if data.dtype == np.uint16:
            out = np.clip(np.rint(out * 65535.0), 0, 65535).astype(np.uint16)
        else:
            out = out.astype(np.float32)
        out = out[0] if data.ndim == 2 else out
        with self.siril.image_lock():
            self.siril.undo_save_state("Wavelets " + ",".join(f"{x:g}" for x in gains))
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
QDoubleSpinBox, QComboBox, QSpinBox { background:#2b2d31; border:1px solid #3a3d44; border-radius:6px; padding:3px 6px; }
QGroupBox { border:1px solid #2e3035; border-radius:8px; margin-top:10px; padding:8px; }
QGroupBox::title { subcontrol-origin: margin; left:10px; color:#d97757; }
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
                                 QPushButton, QDoubleSpinBox, QComboBox, QCheckBox, QGroupBox, QSlider,
                                 QProgressBar, QMessageBox)

    app = QApplication.instance() or QApplication(sys.argv)
    tool = Planets(siril)

    class Job(QThread):
        done = pyqtSignal(object, str)
        prog = pyqtSignal(int, int, float, float)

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
    ]

    class Window(QWidget):
        def __init__(self):
            super().__init__()
            self.setWindowTitle(f"Nerd Astro · {_t('Planets', 'Planety')} {VERSION}")
            self.setStyleSheet(STYLE)
            self.resize(980, 760)
            self.job = None
            root = QHBoxLayout(self)
            left = QVBoxLayout(); right = QVBoxLayout()
            root.addLayout(left, 0); root.addLayout(right, 1)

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
            info = QLabel(_t("Load the planet video (SER / AVI) in Siril as a sequence, then go 1 → 2 → 3. "
                             "The wavelets can also sharpen a stack you already have (e.g. from AutoStakkert).",
                             "Wczytaj w Siril nagranie planety (SER / AVI) jako sekwencję, potem 1 → 2 → 3. "
                             "Falkami wyostrzysz też gotowy stack (np. z AutoStakkert)."))
            info.setWordWrap(True); info.setObjectName("muted"); left.addWidget(info)

            # 1. grade
            g = QGroupBox(_t("1 · Grade the frames", "1 · Oceń klatki")); gl = QGridLayout(g)
            self.target = QComboBox()
            self.target.addItem(_t("Planet (follow the disc)", "Planeta (śledź tarczę)"), "planet")
            self.target.addItem(_t("Surface: Moon / Sun (whole frame)", "Powierzchnia: Księżyc / Słońce (cała klatka)"), "surface")
            self.cfa = QComboBox(); self.cfa.addItems(CFA_CHOICES)
            self.cfa.setToolTip(_t("Colour camera: Bayer pattern. 'auto' reads it from the file. If the colours look wrong "
                                   "(red and blue swapped, green tint), pick another pattern.",
                                   "Kamera kolorowa: wzór Bayera. „auto” czyta go z pliku. Jeśli kolory wyglądają źle "
                                   "(zamienione czerwony z niebieskim, zielony nalot), wybierz inny wzór."))
            gl.addWidget(QLabel(_t("Target:", "Cel:")), 0, 0); gl.addWidget(self.target, 0, 1, 1, 3)
            gl.addWidget(QLabel(_t("Colour (CFA):", "Kolor (CFA):")), 1, 0); gl.addWidget(self.cfa, 1, 1)
            self.b_grade = QPushButton(_t("Grade frames", "Oceń klatki")); self.b_grade.clicked.connect(self.do_grade)
            gl.addWidget(self.b_grade, 1, 2, 1, 2)
            self.chart = QLabel(); self.chart.setMinimumHeight(120); gl.addWidget(self.chart, 2, 0, 1, 4)
            left.addWidget(g)

            # 2. stack
            g = QGroupBox(_t("2 · Select and stack", "2 · Wybierz i zestackuj")); gl = QGridLayout(g)
            self.best = QDoubleSpinBox(); self.best.setRange(1, 100); self.best.setSuffix(" %"); self.best.setValue(DEFAULTS["best"])
            self.best.setToolTip(_t("Share of the sharpest frames to keep. Good seeing: 30–50 %, poor: 5–15 %.",
                                    "Jaki odsetek najostrzejszych klatek zostawić. Dobry seeing: 30–50 %, słaby: 5–15 %."))
            self.best.valueChanged.connect(self.update_chart)
            self.kept = QLabel(""); self.kept.setObjectName("muted")
            self.rgb = QCheckBox(_t("Align R and B to G (dispersion)", "Wyrównaj R i B do G (dyspersja)")); self.rgb.setChecked(True)
            self.b_mark = QPushButton(_t("Mark them in Siril", "Zaznacz je w Siril"))
            self.b_mark.setToolTip(_t("Include only these frames in the Siril sequence, e.g. to stack them with Siril itself.",
                                      "Zostaw w sekwencji Siril tylko te klatki, np. żeby zestackować je samym Siril."))
            self.b_mark.clicked.connect(self.do_mark)
            self.b_stack = QPushButton(_t("Align and stack", "Wyrównaj i zestackuj")); self.b_stack.setObjectName("primary")
            self.b_stack.clicked.connect(self.do_stack)
            gl.addWidget(QLabel(_t("Keep the best:", "Zostaw najlepsze:")), 0, 0); gl.addWidget(self.best, 0, 1); gl.addWidget(self.kept, 0, 2, 1, 2)
            gl.addWidget(self.rgb, 1, 0, 1, 4)
            gl.addWidget(self.b_mark, 2, 0, 1, 2); gl.addWidget(self.b_stack, 2, 2, 1, 2)
            left.addWidget(g)

            # 3. wavelets
            g = QGroupBox(_t("3 · Sharpen (wavelets)", "3 · Wyostrz (falki)")); gl = QGridLayout(g)
            self.preset = QComboBox()
            for name, _g, _d in PRESETS:
                self.preset.addItem(name)
            self.preset.setCurrentIndex(1)
            self.preset.currentIndexChanged.connect(self.apply_preset)
            gl.addWidget(QLabel(_t("Preset:", "Ustawienie:")), 0, 0); gl.addWidget(self.preset, 0, 1, 1, 3)
            gl.addWidget(QLabel(_t("layer", "warstwa")), 1, 0); gl.addWidget(QLabel(_t("amount", "siła")), 1, 1)
            gl.addWidget(QLabel(_t("denoise", "odszumianie")), 1, 3)
            self.gain_s, self.gain_l, self.dn = [], [], []
            for j in range(N_LAYERS):
                sl = QSlider(Qt.Orientation.Horizontal); sl.setRange(50, 800)
                lab = QLabel(""); lab.setMinimumWidth(34)
                dn = QDoubleSpinBox(); dn.setRange(0, 2); dn.setSingleStep(0.05); dn.setDecimals(2)
                sl.valueChanged.connect(lambda v, l=lab: (l.setText(f"{v / 100:.2f}"), self.schedule()))
                dn.valueChanged.connect(lambda _v: self.schedule())
                gl.addWidget(QLabel(f"{j + 1} · {2 ** j}px"), 2 + j, 0); gl.addWidget(sl, 2 + j, 1); gl.addWidget(lab, 2 + j, 2); gl.addWidget(dn, 2 + j, 3)
                self.gain_s.append(sl); self.gain_l.append(lab); self.dn.append(dn)
            self.apply_preset(1)
            row = QHBoxLayout()
            self.b_cur = QPushButton(_t("Apply to the image in Siril", "Zastosuj do obrazu w Siril"))
            self.b_cur.setToolTip(_t("Sharpen the image currently open in Siril (e.g. a stack from another program). Undo reverts it.",
                                     "Wyostrz obraz otwarty teraz w Siril (np. stack z innego programu). Undo cofa zmianę."))
            self.b_cur.clicked.connect(self.do_current)
            self.b_save = QPushButton(_t("Save and open in Siril", "Zapisz i otwórz w Siril")); self.b_save.setObjectName("primary")
            self.b_save.clicked.connect(self.do_save); self.b_save.setEnabled(False)
            row.addWidget(self.b_cur); row.addWidget(self.b_save)
            gl.addLayout(row, 2 + N_LAYERS, 0, 1, 4)
            left.addWidget(g)

            self.bar = QProgressBar(); self.bar.hide(); left.addWidget(self.bar)
            self.status = QLabel(""); self.status.setWordWrap(True); left.addWidget(self.status)
            left.addStretch(1)

            # preview
            self.preview = QLabel(_t("The result appears here after stacking.", "Tu pojawi się wynik po stackowaniu."))
            self.preview.setObjectName("preview"); self.preview.setAlignment(Qt.AlignmentFlag.AlignCenter)
            self.preview.setMinimumSize(420, 420)
            right.addWidget(self.preview, 1)
            prow = QHBoxLayout()
            self.cmp = QCheckBox(_t("Compare: show without wavelets", "Porównaj: pokaż bez falek"))
            self.cmp.toggled.connect(lambda _on: self.render())
            prow.addWidget(self.cmp); prow.addStretch(1)
            right.addLayout(prow)
            self.timer = QTimer(self); self.timer.setSingleShot(True); self.timer.setInterval(120)
            self.timer.timeout.connect(self.render)

        # ---- helpers ---- #
        def gains(self):
            return [sl.value() / 100.0 for sl in self.gain_s]

        def denoise(self):
            return [d.value() for d in self.dn]

        def apply_preset(self, i):
            _n, gg, dd = PRESETS[i]
            for sl, v in zip(self.gain_s, gg):
                sl.setValue(int(round(v * 100)))
            for sp, v in zip(self.dn, dd):
                sp.setValue(v)
            self.schedule()

        def schedule(self):
            if tool.result is not None:
                self.timer.start()

        def render(self):
            r = tool.result
            if r is None:
                return
            img = r["stack"] if self.cmp.isChecked() else sharpen(r["stack"], self.gains(), self.denoise())
            pm = to_pixmap(display_rgb(img, max(420, min(self.preview.width(), self.preview.height()))))
            self.preview.setPixmap(pm)

        def busy(self, on, text=""):
            for b in (self.b_grade, self.b_stack, self.b_mark, self.b_cur, self.b_save):
                b.setEnabled(not on)
            if not on:
                self.b_mark.setEnabled(tool.grades is not None)
                self.b_stack.setEnabled(tool.grades is not None)
                self.b_save.setEnabled(tool.result is not None)
            if on:
                self.status.setText(text); self.bar.show(); self.bar.setValue(0)
            else:
                self.bar.hide()

        def run_job(self, fn, done):
            self.job = Job(fn)
            self.job.done.connect(done)
            self.job.prog.connect(self.on_prog)
            self.job.start()

        def on_prog(self, i, n, el, eta):
            self.bar.setRange(0, n); self.bar.setValue(i)
            self.bar.setFormat(_t(f"{i}/{n} · ~{int(eta // 60)}:{int(eta % 60):02d} left", f"{i}/{n} · zostało ~{int(eta // 60)}:{int(eta % 60):02d}"))

        def update_chart(self):
            if not tool.grades:
                return
            ok = [g["score"] for g in tool.grades["frames"] if g["ok"]]
            keep = len(tool.best(self.best.value()))
            self.chart.setPixmap(to_pixmap(quality_chart(ok, keep, max(300, self.chart.width() - 4))))
            self.kept.setText(_t(f"{keep} of {len(ok)} frames", f"{keep} z {len(ok)} klatek"))

        # ---- actions ---- #
        def do_grade(self):
            target, cfa = self.target.currentData(), self.cfa.currentText()
            self.busy(True, _t("Grading the frames…", "Oceniam klatki…"))
            self.run_job(lambda job: tool.grade(target, cfa, lambda *a: job.prog.emit(*a), lambda: job.stop), self.graded)

        def graded(self, res, err):
            self.busy(False)
            if err:
                self.status.setText("⚠ " + err); return
            cfa = res["cfa_used"] or _t("none", "brak")
            size = _t(f"planet ≈ {res['diameter']:.0f} px", f"planeta ≈ {res['diameter']:.0f} px") if res["target"] == "planet" else _t("whole frame", "cała klatka")
            self.status.setText(_t(f"✓ {len(res['frames'])} frames graded in {res['took']:.0f} s · {size} · CFA: {cfa}. "
                                   "Choose how many to keep and stack.",
                                   f"✓ Oceniono {len(res['frames'])} klatek w {res['took']:.0f} s · {size} · CFA: {cfa}. "
                                   "Wybierz, ile zostawić, i zestackuj."))
            self.update_chart()

        def do_mark(self):
            try:
                n = tool.mark_in_siril(self.best.value())
                self.status.setText(_t(f"✓ {n} frames included in the Siril sequence, the rest excluded.",
                                       f"✓ W sekwencji Siril zostało {n} klatek, reszta wyłączona."))
            except Exception as e:
                QMessageBox.warning(self, "Siril", str(e))

        def do_stack(self):
            pct, rgb = self.best.value(), self.rgb.isChecked()
            self.busy(True, _t("Aligning and stacking…", "Wyrównuję i stackuję…"))
            self.run_job(lambda job: tool.stack(pct, rgb, lambda *a: job.prog.emit(*a), lambda: job.stop), self.stacked)

        def stacked(self, r, err):
            self.busy(False)
            if err:
                self.status.setText("⚠ " + err); return
            rs = r["rgb_shift"]
            extra = _t(f" · RGB shift R {rs[0][0]:+.1f},{rs[0][1]:+.1f} B {rs[1][0]:+.1f},{rs[1][1]:+.1f} px",
                       f" · przesunięcie RGB R {rs[0][0]:+.1f},{rs[0][1]:+.1f} B {rs[1][0]:+.1f},{rs[1][1]:+.1f} px") if rs else ""
            self.status.setText(_t(f"✓ Stacked {r['n']} of {r['total']} frames in {r['took']:.0f} s{extra}. "
                                   "Tune the wavelets, then save.",
                                   f"✓ Zestackowano {r['n']} z {r['total']} klatek w {r['took']:.0f} s{extra}. "
                                   "Dostrój falki i zapisz."))
            self.render()

        def do_save(self):
            try:
                a, b = tool.save(self.gains(), self.denoise(), open_in_siril=True)
                self.status.setText(_t(f"✓ Saved and opened in Siril:<br>{b}<br>Linear stack: {a}",
                                       f"✓ Zapisano i otwarto w Siril:<br>{b}<br>Stack liniowy: {a}"))
            except Exception as e:
                self.status.setText(f"⚠ {e}")

        def do_current(self):
            gg, dd = self.gains(), self.denoise()
            self.busy(True, _t("Sharpening…", "Wyostrzam…"))
            self.run_job(lambda job: tool.sharpen_current(gg, dd), self.sharpened)

        def sharpened(self, _r, err):
            self.busy(False)
            self.status.setText("⚠ " + err if err else _t("✓ Wavelets applied to the image in Siril (Undo reverts them).",
                                                          "✓ Falki zastosowane do obrazu w Siril (Undo je cofa)."))

        def resizeEvent(self, ev):
            super().resizeEvent(ev)
            self.schedule()
            QTimer.singleShot(0, self.update_chart)

        def closeEvent(self, ev):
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


def main():
    siril = s.SirilInterface()
    try:
        siril.connect()
    except s.SirilConnectionError:
        print(_t("Could not connect to Siril.", "Nie udało się połączyć z Siril."))
        return
    try:
        if siril.is_cli() and len(sys.argv) > 1:
            p = argparse.ArgumentParser(prog="nerd_planets.py", add_help=False)
            p.add_argument("-stack", action="store_true")
            p.add_argument("-sharpen", action="store_true")
            p.add_argument("-gui", action="store_true")
            p.add_argument("-norgb", action="store_true")
            p.add_argument("-best", type=float, default=DEFAULTS["best"])
            p.add_argument("-target", choices=["planet", "surface"], default=DEFAULTS["target"])
            p.add_argument("-cfa", choices=CFA_CHOICES, default=DEFAULTS["cfa"])
            p.add_argument("-w", default="")
            p.add_argument("-dn", default="")
            argv = []
            for x in sys.argv[1:]:
                argv += x.split("=", 1) if x.startswith("-") and "=" in x else [x]
            a, _ = p.parse_known_args(argv)
            gains = _floats(a.w, N_LAYERS, DEFAULTS["gains"])
            dn = _floats(a.dn, N_LAYERS, DEFAULTS["denoise"])
            tool = Planets(siril)
            if a.gui:
                gui_main(siril)
            elif a.stack:
                tool.grade(a.target, a.cfa)
                tool.stack(a.best, rgb=not a.norgb)
                tool.save(gains, dn, open_in_siril=True)
            elif a.sharpen:
                tool.sharpen_current(gains, dn)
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
