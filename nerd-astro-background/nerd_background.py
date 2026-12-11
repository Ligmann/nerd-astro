# Nerd Astro - Background / Gradient Removal for Siril
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Version 1.0.0
"""
Nerd Astro: gradient removal (Siril >= 1.4)
===========================================

Models the background (gradients from city lights, the Moon, vignetting)
from grid samples and removes it from the image.

* Samples: in every grid cell stars are cut off by sigma clipping, and cells
  with nebulae/galaxies are rejected iteratively against the fitted model
  (tolerance in sigmas). You can also exclude areas with a Siril selection.
* Model: RBF (thin-plate, adjustable smoothness) or a polynomial of degree 1-4.
* Correction: subtraction (additive gradients: light pollution, Moon) or
  division (vignetting). Optional background colour neutralisation.

Best used on linear data (after stacking, before stretching).

Usage
-----
Window:  Scripts menu -> nerd_background
Console:
    pyscript nerd_background.py -run
    pyscript nerd_background.py -run -method=rbf -smooth=0.5 -grid=16 -tol=2 -mode=sub -neutral
    pyscript nerd_background.py -run -method=poly -degree=2
    pyscript nerd_background.py -seq            (whole sequence -> new nbg_<name>)
    pyscript nerd_background.py -run -nojournal -savemodel
    -lang=en|pl                                 (interface language, remembered)

Every change of a single image records a step in
<working dir>/process-nerd-astro-code (shared with the Claude plugin for Siril).
"""

import sys
import os
import json
import time
import argparse
import contextlib
import traceback

import sirilpy as s
s.ensure_installed("opencv-python", "scipy")

import numpy as np
import cv2

# --------------------------------------------------------------------------- #
# Language (shared by all Nerd Astro plugins): English or Polish.
# Stored in ~/.nerd-astro/settings.json; "-lang=pl" / "-lang=en" sets it.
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
JOURNAL_DIR = "process-nerd-astro-code"
DEFAULTS = {"method": "rbf", "degree": 2, "smooth": 0.5, "grid": 16, "tol": 2.0, "mode": "sub", "neutral": False}
WORK_PX = 1024          # longer side of the downsampled working image


# --------------------------------------------------------------------------- #
# Model (pure numpy / OpenCV / SciPy)
# --------------------------------------------------------------------------- #

def _robust(v):
    med = float(np.median(v))
    return med, 1.4826 * float(np.median(np.abs(v - med))) + 1e-12


def sample_grid(plane, grid, excl=None):
    """plane: 2D small image. Returns (xs, ys, vals) in small-image pixel coords (row 0 = first row of array)."""
    h, w = plane.shape
    n_long = grid
    step = max(h, w) / n_long
    nx, ny = max(2, int(round(w / step))), max(2, int(round(h / step)))
    xs, ys, vals = [], [], []
    for j in range(ny):
        for i in range(nx):
            y0, y1 = int(j * h / ny), int((j + 1) * h / ny)
            x0, x1 = int(i * w / nx), int((i + 1) * w / nx)
            if excl is not None and excl[y0:y1, x0:x1].mean() > 0.5:
                continue
            t = plane[y0:y1, x0:x1].ravel()
            t = t[np.isfinite(t)]
            if t.size < 8:
                continue
            for _ in range(3):                      # reject stars inside the tile
                med, sig = _robust(t)
                keep = t < med + 2.5 * sig
                if keep.all() or keep.sum() < 8:
                    break
                t = t[keep]
            xs.append((x0 + x1 - 1) / 2.0); ys.append((y0 + y1 - 1) / 2.0); vals.append(float(np.median(t)))
    return np.array(xs), np.array(ys), np.array(vals)


def _poly_terms(x, y, deg):
    return np.stack([x ** i * y ** j for i in range(deg + 1) for j in range(deg + 1 - i)], axis=-1)


def fit_surface(xs, ys, vals, shape, method="rbf", degree=2, smooth=0.5):
    """Fit a smooth background surface; returns 2D array of `shape`."""
    h, w = shape
    nx = (xs / max(w - 1, 1)) * 2 - 1
    ny = (ys / max(h - 1, 1)) * 2 - 1
    if method == "poly" or len(vals) < 10:
        gy, gx = np.mgrid[0:h, 0:w]
        gxn, gyn = (gx / max(w - 1, 1)) * 2 - 1, (gy / max(h - 1, 1)) * 2 - 1
        deg = int(max(1, min(degree, 4)))
        A = _poly_terms(nx, ny, deg)
        coef, *_ = np.linalg.lstsq(A, vals, rcond=None)
        return (_poly_terms(gxn.ravel(), gyn.ravel(), deg) @ coef).reshape(h, w).astype(np.float32)
    from scipy.interpolate import RBFInterpolator
    # smoothing: 0 would interpolate every sample exactly (and eat nebulae); default 0.5 -> 1.0
    sm = max(0.05, float(smooth) * 2.0)
    rbf = RBFInterpolator(np.c_[nx, ny], vals, kernel="thin_plate_spline", smoothing=sm, degree=1)
    # evaluate on a coarse grid (the model is smooth) and upscale
    f = min(1.0, 160.0 / max(h, w))
    ch_, cw_ = max(4, int(h * f)), max(4, int(w * f))
    cy, cx = np.mgrid[0:ch_, 0:cw_]
    pts = np.c_[(cx.ravel() / max(cw_ - 1, 1)) * 2 - 1, (cy.ravel() / max(ch_ - 1, 1)) * 2 - 1]
    coarse = rbf(pts).reshape(ch_, cw_).astype(np.float32)
    return cv2.resize(coarse, (w, h), interpolation=cv2.INTER_CUBIC)


def model_plane(small, grid, tol, method, degree, smooth, excl=None):
    """Iteratively fit, rejecting samples on nebulae/galaxies. Returns (model_small, xs, ys, used_mask)."""
    xs, ys, vals = sample_grid(small, grid, excl)
    if len(vals) < 4:
        raise RuntimeError(_t("Too few background samples (reduce the exclusions or increase the grid).", "Za mało próbek tła (zmniejsz wykluczenia albo zwiększ siatkę)."))
    used = np.ones(len(vals), bool)
    model = None
    for _ in range(4):
        model = fit_surface(xs[used], ys[used], vals[used], small.shape, method, degree, smooth)
        pred = model[np.clip(ys.astype(int), 0, small.shape[0] - 1), np.clip(xs.astype(int), 0, small.shape[1] - 1)]
        res = vals - pred
        _, sig = _robust(res[used])
        new_used = res < tol * sig          # only positive outliers are objects
        new_used &= res > -4 * tol * sig    # extreme dark samples (dust lanes, borders) too
        if new_used.sum() < max(6, 0.3 * len(vals)) or (new_used == used).all():
            break
        used = new_used
    return model, xs, ys, used


def gradient_pct(model):
    lo, hi = np.percentile(model, 2), np.percentile(model, 98)
    return 100.0 * (hi - lo) / max(abs(float(np.median(model))), 1e-9)


def remove_gradient(img, method="rbf", degree=2, smooth=0.5, grid=16, tol=2.0, mode="sub",
                    neutral=False, excl_full=None):
    """img: (h,w) or (c,h,w) float32/uint16 in FITS orientation.
    excl_full: optional bool mask (h,w) of regions to exclude from sampling.
    Returns dict with fixed image, full-res model, small previews and stats."""
    orig_dtype = img.dtype
    a = img.astype(np.float32)
    scale = 65535.0 if orig_dtype == np.uint16 else 1.0
    a = a / scale
    planes = a[None] if a.ndim == 2 else a
    c, h, w = planes.shape
    f = min(1.0, WORK_PX / max(h, w))
    sw, sh = max(8, int(w * f)), max(8, int(h * f))
    excl = None
    if excl_full is not None and excl_full.any():
        excl = cv2.resize(excl_full.astype(np.uint8), (sw, sh), interpolation=cv2.INTER_NEAREST).astype(bool)
    models_small, models_full, samples, stats = [], [], [], []
    for ch in range(c):
        small = cv2.resize(planes[ch], (sw, sh), interpolation=cv2.INTER_AREA)
        m, xs, ys, used = model_plane(small, grid, tol, method, degree, smooth, excl)
        models_small.append(m)
        samples.append((xs / f, ys / f, used))
        models_full.append(cv2.resize(m, (w, h), interpolation=cv2.INTER_CUBIC))
        stats.append({"gradient_before_pct": gradient_pct(m), "samples": int(len(xs)), "used": int(used.sum())})
    ped = [float(np.median(m)) for m in models_small]
    target = [float(np.mean(ped))] * c if (neutral and c == 3) else ped
    out = np.empty_like(planes)
    for ch in range(c):
        bg = models_full[ch]
        if mode == "div":
            out[ch] = planes[ch] / np.maximum(bg, 1e-6) * target[ch]
        else:
            out[ch] = planes[ch] - bg + target[ch]
    out = np.clip(out, 0, None)
    # residual gradient after correction
    for ch in range(c):
        small_after = cv2.resize(out[ch], (sw, sh), interpolation=cv2.INTER_AREA)
        m2, *_ = model_plane(small_after, grid, tol, "poly", 2, smooth, excl)
        stats[ch]["gradient_after_pct"] = gradient_pct(m2)
    res = out[0] if img.ndim == 2 else out
    if orig_dtype == np.uint16:
        res = np.clip(np.rint(res * 65535.0), 0, 65535).astype(np.uint16)
    model = np.stack(models_full)[0] if img.ndim == 2 else np.stack(models_full)
    if orig_dtype == np.uint16:
        model = np.clip(np.rint(model * 65535.0), 0, 65535).astype(np.uint16)
    return {"fixed": res, "model": model, "samples": samples, "stats": stats, "small_shape": (sh, sw),
            "small_before": np.stack([cv2.resize(p, (sw, sh), interpolation=cv2.INTER_AREA) for p in planes]),
            "small_after": np.stack([cv2.resize(p, (sw, sh), interpolation=cv2.INTER_AREA) for p in out]),
            "small_model": np.stack(models_small)}


def autostretch_rgb(small, ref=None, target=0.25):
    """small: (c,h,w) float in FITS orientation -> 8-bit RGB for display, top-down.
    Stretch parameters come from `ref` (default: small itself), linked across channels."""
    r = small if ref is None else ref
    med, sig = _robust(r[:, ::2, ::2].ravel())
    lo = max(0.0, med - 2.8 * sig)
    m = (med - lo) / max(float(r.max()) - lo, 1e-9)
    x = np.clip((small - lo) / max(float(r.max()) - lo, 1e-9), 0, 1)
    mtf = (m - 1) * target / ((2 * target - 1) * m - target) if 0 < m < 1 else 0.5
    y = ((mtf - 1) * x) / ((2 * mtf - 1) * x - mtf)
    y = (np.clip(y, 0, 1) * 255).astype(np.uint8)
    if y.shape[0] == 1:
        y = np.repeat(y, 3, 0)
    return np.ascontiguousarray(np.transpose(y, (1, 2, 0))[::-1])


def model_rgb(small_model):
    lo, hi = float(small_model.min()), float(small_model.max())
    y = ((small_model - lo) / max(hi - lo, 1e-12) * 255).astype(np.uint8)
    if y.shape[0] == 1:
        y = np.repeat(y, 3, 0)
    return np.ascontiguousarray(np.transpose(y, (1, 2, 0))[::-1])


# --------------------------------------------------------------------------- #
# Siril side
# --------------------------------------------------------------------------- #

class BackgroundTool:
    def __init__(self, siril):
        self.siril = siril
        self.excl_rects = []        # display-coordinate rectangles (x, y, w, h)
        self.last = None

    def log(self, msg, color=s.LogColor.DEFAULT):
        with contextlib.suppress(Exception):
            self.siril.log(msg[:1000], color)

    def add_selection_exclusion(self):
        sel = self.siril.get_siril_selection()
        if not sel or sel[2] <= 0 or sel[3] <= 0:
            raise RuntimeError(_t("Select a rectangle in Siril (drag the mouse over the image).", "Zaznacz prostokąt w Siril (przeciągnij myszą po obrazie)."))
        self.excl_rects.append(tuple(int(v) for v in sel))
        return sel

    def _excl_mask(self, h, w):
        if not self.excl_rects:
            return None
        m = np.zeros((h, w), bool)
        for x, y, rw, rh in self.excl_rects:
            y_f0 = max(0, h - (y + rh))         # display (top-down) -> FITS rows (bottom-up)
            m[y_f0:h - y, max(0, x):x + rw] = True
        return m

    def analyse(self, **p):
        if not self.siril.is_image_loaded():
            raise RuntimeError(_t("Load an image in Siril.", "Wczytaj obraz w Siril."))
        data = self.siril.get_image_pixeldata()
        h, w = data.shape[-2:]
        t0 = time.time()
        res = remove_gradient(data, excl_full=self._excl_mask(h, w), **p)
        res.update(params=p, took=time.time() - t0, shape=(h, w))
        self.last = res
        return res

    def apply(self, journal=True, save_model=False, **p):
        res = self.analyse(**p)
        j = Journal(self.siril) if journal else None
        if j:
            j.ensure_start()
        with self.siril.image_lock():
            self.siril.undo_save_state(f"Gradient {p.get('method')} {p.get('mode')}")
            self.siril.set_image_pixeldata(res["fixed"])
        st = res["stats"]
        before = np.mean([x["gradient_before_pct"] for x in st])
        after = np.mean([x["gradient_after_pct"] for x in st])
        self.log(_t(f"Gradient: {before:.1f}% → {after:.1f}% ({p.get('method')}, {p.get('mode')}" f"{', neutralised' if p.get('neutral') else ''}, samples {st[0]['used']}/{st[0]['samples']}).", f"Gradient: {before:.1f}% → {after:.1f}% ({p.get('method')}, {p.get('mode')}"
                 f"{', neutralizacja' if p.get('neutral') else ''}, próbki {st[0]['used']}/{st[0]['samples']})."),
                 s.LogColor.GREEN)
        if save_model:
            with contextlib.suppress(Exception):
                d = Journal(self.siril).folder() or self.siril.get_siril_wd()
                np.save(os.path.join(d, f"background_model_{time.strftime('%H%M%S')}.npy"), res["model"])
        if j:
            j.record(cli_command(p), _t(f"Gradient removal ({p.get('method')}, {'division' if p.get('mode') == 'div' else 'subtraction'}" f"{', neutral background' if p.get('neutral') else ''}): {before:.1f}% → {after:.1f}%", f"Usunięcie gradientu ({p.get('method')}, {'dzielenie' if p.get('mode') == 'div' else 'odejmowanie'}"
                                     f"{', neutralne tło' if p.get('neutral') else ''}): {before:.1f}% → {after:.1f}%"))
        self.last = None
        return res

    def apply_sequence(self, progress=None, cancel=None, **p):
        if not self.siril.is_sequence_loaded():
            raise RuntimeError(_t("Load a sequence in Siril.", "Wczytaj sekwencję w Siril."))
        seq = self.siril.get_seq()
        prefix, t0 = "nbg_", time.time()
        for i in range(seq.number):
            if cancel and cancel():
                self.log(_t("Gradient: cancelled.", "Gradient: przerwano."), s.LogColor.SALMON)
                return None
            data = self.siril.get_seq_frame_pixeldata(i)
            h, w = data.shape[-2:]
            res = remove_gradient(data, excl_full=self._excl_mask(h, w), **p)
            self.siril.set_seq_frame_pixeldata(i, res["fixed"], prefix=prefix)
            el = time.time() - t0
            eta = el / (i + 1) * (seq.number - i - 1)
            with contextlib.suppress(Exception):
                self.siril.update_progress(f"Gradient {i + 1}/{seq.number}", (i + 1) / seq.number)
            if progress:
                progress(i + 1, seq.number, el, eta)
        with contextlib.suppress(Exception):
            self.siril.reset_progress()
        name = prefix + seq.seqname
        self.siril.create_new_seq(name)
        self.log(_t(f"Gradient: processed {seq.number} frames. New sequence: {name}", f"Gradient: przetworzono {seq.number} klatek. Nowa sekwencja: {name}"), s.LogColor.GREEN)
        return name

    def show_samples(self):
        if not self.last:
            raise RuntimeError(_t("Click Analyse first.", "Najpierw kliknij Analizuj."))
        with contextlib.suppress(Exception):
            self.siril.overlay_clear_polygons()
        h, w = self.last["shape"]
        xs, ys, used = self.last["samples"][0]
        r = max(4, int(max(h, w) / (self.last["params"].get("grid", 16) * 6)))
        n = 0
        for x, y, u in zip(xs, ys, used):
            yd = h - 1 - int(y)
            col = 0x30E060FF if u else 0xFF3030FF
            self.siril.overlay_add_polygon(s.Polygon.from_rectangle((int(x) - r, yd - r, 2 * r, 2 * r), color=col))
            n += 1
        for x, y, rw, rh in self.excl_rects:
            self.siril.overlay_add_polygon(s.Polygon.from_rectangle((x, y, rw, rh), color=0xFFA000FF))
        return n

    def clear_overlay(self):
        with contextlib.suppress(Exception):
            self.siril.overlay_clear_polygons()


def cli_command(p):
    return (f"pyscript nerd_background.py -run -nojournal -method={p['method']} -degree={p['degree']} "
            f"-smooth={p['smooth']:g} -grid={p['grid']} -tol={p['tol']:g} -mode={p['mode']}"
            f"{' -neutral' if p.get('neutral') else ''}")


# --------------------------------------------------------------------------- #
# Journal (compatible with "Claude dla Siril")
# --------------------------------------------------------------------------- #

class Journal:
    def __init__(self, siril):
        self.siril = siril

    def folder(self):
        wd = self.siril.get_siril_wd()
        if not wd or not os.path.isdir(wd):
            return None
        d = wd if os.path.basename(os.path.normpath(wd)) == JOURNAL_DIR else os.path.join(wd, JOURNAL_DIR)
        os.makedirs(os.path.join(d, "previews"), exist_ok=True)
        return d

    @staticmethod
    def load(d):
        try:
            with open(os.path.join(d, "journal.json"), encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return []

    def ensure_start(self):
        d = self.folder()
        if d and not self.load(d):
            self._record(d, [], "start", _t("Initial state before processing", "Stan wyjściowy przed obróbką"), "start")

    def record(self, command, description):
        d = self.folder()
        if d:
            self._record(d, self.load(d), command, description, "siril")

    def _record(self, d, steps, command, description, kind):
        n = len(steps)
        base = f"{n:03d}_{'start' if kind == 'start' else 'gradient'}"
        rel = os.path.relpath(os.path.join(d, base), self.siril.get_siril_wd())
        self.siril.cmd(f'save "{rel}"')
        saved = sorted(f for f in os.listdir(d) if f.startswith(base + "."))
        preview = os.path.join("previews", base + ".jpg")
        try:
            with open(os.path.join(d, preview), "wb") as f:
                f.write(self._preview_jpeg())
        except Exception:
            preview = None
        step = {"n": n, "time": time.strftime("%Y-%m-%d %H:%M:%S"), "kind": kind, "command": command,
                "description": description, "file": saved[0] if saved else base, "preview": preview, "folder": d}
        steps.append(step)
        with open(os.path.join(d, "journal.json"), "w", encoding="utf-8") as f:
            json.dump(steps, f, ensure_ascii=False, indent=1)
        hist = os.path.join(d, "history.md")
        new = not os.path.exists(hist)
        with open(hist, "a", encoding="utf-8") as f:
            if new:
                f.write(_t("# Processing history\n\nEach step is a separate file: the result after the step. " "The state *before* a step is the file of the previous step.\n\n", "# Historia obróbki\n\nKażdy krok to osobny plik: wynik po kroku. "
                        "Stan *przed* krokiem to plik z poprzedniego kroku.\n\n"))
            f.write(f"## {n:03d} · {'start' if kind == 'start' else 'gradient'} · {step['time']}\n"
                    f"- **{_t('What and why', 'Co i dlaczego')}:** {description}\n")
            if kind != "start":
                f.write(_t(f"- **Command:** `{command}`\n", f"- **Komenda:** `{command}`\n"))
            f.write(_t(f"- **File after the step:** `{step['file']}`\n", f"- **Plik po kroku:** `{step['file']}`\n"))
            if n > 0:
                f.write(_t(f"- **File before the step:** `{steps[n - 1]['file']}`\n", f"- **Plik przed krokiem:** `{steps[n - 1]['file']}`\n"))
            f.write("\n")
        if kind != "start":
            ssf = os.path.join(d, "steps.ssf")
            new = not os.path.exists(ssf)
            with open(ssf, "a", encoding="utf-8") as f:
                if new:
                    f.write(_t("# Processing steps - repeat them on another image\nrequires 1.4.0\n\n", "# Kroki obróbki - powtórz na innym obrazie\nrequires 1.4.0\n\n"))
                f.write(f"# {n:03d} {description}\n{command}\n")

    def _preview_jpeg(self, max_px=900):
        stretched = False
        with contextlib.suppress(Exception):
            st = self.siril.get_image_stats(0)
            stretched = (st.median / (65535.0 if st.max > 1.5 else 1.0)) > 0.06
        if stretched:
            arr = np.asarray(self.siril.get_image_pixeldata(), dtype=np.float32)
            if arr.max() > 1.5:
                arr /= 65535.0
            arr = (np.clip(arr, 0, 1) * 255).astype(np.uint8)
        else:
            arr = np.asarray(self.siril.get_image_pixeldata(preview=True, linked=True))
        if arr.ndim == 3:
            arr = np.transpose(arr, (1, 2, 0))[:, :, ::-1]
        arr = np.ascontiguousarray(arr[::-1])
        hh, ww = arr.shape[:2]
        sc = min(1.0, max_px / max(hh, ww))
        if sc < 1:
            arr = cv2.resize(arr, (int(ww * sc), int(hh * sc)), interpolation=cv2.INTER_AREA)
        return cv2.imencode(".jpg", arr, [int(cv2.IMWRITE_JPEG_QUALITY), 88])[1].tobytes()


# --------------------------------------------------------------------------- #
# GUI
# --------------------------------------------------------------------------- #

STYLE = """
QWidget { background:#1e1f22; color:#e6e6e6; font-size:13px; }
QPushButton { background:#2b2d31; border:1px solid #3a3d44; border-radius:7px; padding:6px 10px; }
QPushButton:hover { background:#34373d; border-color:#d97757; }
QPushButton:disabled { color:#6b6f78; }
QPushButton#primary { background:#d97757; color:#1b1b1b; border:none; font-weight:bold; }
QDoubleSpinBox, QSpinBox, QComboBox { background:#2b2d31; border:1px solid #3a3d44; border-radius:6px; padding:3px 6px; }
QGroupBox { border:1px solid #2e3035; border-radius:8px; margin-top:10px; padding:8px; }
QGroupBox::title { subcontrol-origin: margin; left:10px; color:#d97757; }
QProgressBar { background:#2b2d31; border:none; border-radius:5px; text-align:center; }
QProgressBar::chunk { background:#d97757; border-radius:5px; }
QLabel#muted { color:#9aa0a6; }
QLabel#title { font-size:15px; font-weight:bold; color:#d97757; }
QLabel#img { background:#111214; border:1px solid #2e3035; border-radius:6px; }
"""


def gui_main(siril):
    s.ensure_installed("PyQt6")
    from PyQt6.QtCore import Qt, QThread, pyqtSignal
    from PyQt6.QtGui import QImage, QPixmap
    from PyQt6.QtWidgets import (QApplication, QWidget, QVBoxLayout, QHBoxLayout, QGridLayout, QLabel,
                                 QPushButton, QDoubleSpinBox, QSpinBox, QComboBox, QCheckBox, QGroupBox,
                                 QRadioButton, QProgressBar, QMessageBox, QSizePolicy)

    app = QApplication.instance() or QApplication(sys.argv)
    tool = BackgroundTool(siril)

    class Job(QThread):
        done = pyqtSignal(object, str)
        prog = pyqtSignal(int, int, float, float)

        def __init__(self, fn):
            super().__init__()
            self.fn, self.stop = fn, False

        def run(self):
            try:
                self.done.emit(self.fn(self), "")
            except Exception as e:
                self.done.emit(None, f"{type(e).__name__}: {e}")

    def to_pixmap(rgb, size):
        h, w = rgb.shape[:2]
        img = QImage(rgb.data, w, h, 3 * w, QImage.Format.Format_RGB888).copy()
        return QPixmap.fromImage(img).scaled(size, size, Qt.AspectRatioMode.KeepAspectRatio,
                                             Qt.TransformationMode.SmoothTransformation)

    class Window(QWidget):
        def __init__(self):
            super().__init__()
            self.setWindowTitle(f"Nerd Astro · Gradient {VERSION}")
            self.setStyleSheet(STYLE)
            self.resize(720, 760)
            self.job = None
            self.res = None
            v = QVBoxLayout(self)
            trow = QHBoxLayout()
            t = QLabel(_t("✦ Gradient removal", "✦ Usuwanie gradientu")); t.setObjectName("title"); trow.addWidget(t, 1)
            self.lang_box = QComboBox(); self.lang_box.setToolTip("Language / Język")
            for _code, _name in LANGUAGES:
                self.lang_box.addItem(_name, _code)
            self.lang_box.setCurrentIndex([c for c, _n in LANGUAGES].index(LANG))
            self.lang_box.currentIndexChanged.connect(lambda _i: (set_lang(self.lang_box.currentData()), QMessageBox.information(
                self, "Nerd Astro", "Language saved. Reopen the window to apply it.\n"
                "Język zapisany. Otwórz okno ponownie, żeby go zastosować.")))
            trow.addWidget(self.lang_box); v.addLayout(trow)
            info = QLabel(_t("Models the background from samples (stars and nebulae are rejected) and removes the gradient. " "Best on linear data, after stacking and before stretching.", "Modeluje tło z próbek (gwiazdy i mgławice są odrzucane) i usuwa gradient. "
                          "Najlepiej na danych liniowych, po stacku i przed rozciągnięciem."))
            info.setWordWrap(True); info.setObjectName("muted"); v.addWidget(info)

            g = QGroupBox(_t("What to process", "Co przetwarzać")); gl = QHBoxLayout(g)
            self.r_img = QRadioButton(_t("Current image", "Aktualny obraz")); self.r_img.setChecked(True)
            self.r_seq = QRadioButton(_t("Whole sequence (→ new nbg_…)", "Cała sekwencja (→ nowa nbg_…)"))
            gl.addWidget(self.r_img); gl.addWidget(self.r_seq); v.addWidget(g)

            g = QGroupBox(_t("Settings", "Ustawienia")); gg = QGridLayout(g)
            self.method = QComboBox(); self.method.addItem(_t("RBF (flexible)", "RBF (elastyczny)"), "rbf")
            self.method.addItem(_t("Polynomial (simple gradient)", "Wielomian (prosty gradient)"), "poly")
            self.degree = QSpinBox(); self.degree.setRange(1, 4); self.degree.setValue(DEFAULTS["degree"])
            self.degree.setToolTip(_t("Polynomial degree: 1 = linear gradient, 2-3 = vignetting/arcs.", "Stopień wielomianu: 1 = liniowy gradient, 2-3 = winietowanie/łuki."))
            self.smooth = QDoubleSpinBox(); self.smooth.setRange(0.0, 5.0); self.smooth.setSingleStep(0.1)
            self.smooth.setValue(DEFAULTS["smooth"])
            self.smooth.setToolTip(_t("RBF smoothness: higher = gentler model (safer for nebulae).", "Gładkość RBF: więcej = łagodniejszy model (bezpieczniej dla mgławic)."))
            self.grid = QSpinBox(); self.grid.setRange(6, 48); self.grid.setValue(DEFAULTS["grid"])
            self.grid.setToolTip(_t("Number of sample grid cells along the longer side.", "Liczba pól siatki próbek wzdłuż dłuższego boku."))
            self.tol = QDoubleSpinBox(); self.tol.setRange(0.5, 6.0); self.tol.setSingleStep(0.25)
            self.tol.setValue(DEFAULTS["tol"])
            self.tol.setToolTip(_t("Tolerance: samples brighter than the model by more than this many sigmas are rejected " "(nebula/galaxy). Lower = stricter rejection.", "Tolerancja: próbki jaśniejsze od modelu o więcej niż tyle sigm są odrzucane "
                                "(mgławica/galaktyka). Mniej = ostrzejsze odrzucanie."))
            self.mode = QComboBox(); self.mode.addItem(_t("Subtraction (light pollution, Moon)", "Odejmowanie (światło, Księżyc)"), "sub")
            self.mode.addItem(_t("Division (vignetting)", "Dzielenie (winietowanie)"), "div")
            self.neutral = QCheckBox(_t("Neutralise background colour", "Neutralizuj kolor tła"))
            self.journal = QCheckBox(_t("Record the step in process-nerd-astro-code (+ history)", "Zapisz krok w process-nerd-astro-code (+ historia)")); self.journal.setChecked(True)
            self.savemodel = QCheckBox(_t("Save the background model (.npy)", "Zapisz model tła (.npy)"))
            rows = [(_t("Method:", "Metoda:"), self.method), (_t("Degree:", "Stopień:"), self.degree), (_t("Smoothness:", "Gładkość:"), self.smooth),
                    (_t("Grid:", "Siatka:"), self.grid), (_t("Tolerance σ:", "Tolerancja σ:"), self.tol), (_t("Correction:", "Korekcja:"), self.mode)]
            for i, (lab, wdg) in enumerate(rows):
                gg.addWidget(QLabel(lab), i // 2, (i % 2) * 2); gg.addWidget(wdg, i // 2, (i % 2) * 2 + 1)
            gg.addWidget(self.neutral, 3, 0, 1, 2); gg.addWidget(self.savemodel, 3, 2, 1, 2)
            gg.addWidget(self.journal, 4, 0, 1, 4)
            v.addWidget(g)
            self.method.currentIndexChanged.connect(self.sync_enabled); self.sync_enabled()

            ex = QHBoxLayout()
            self.excl_label = QLabel(_t("Exclusions: none", "Wykluczenia: brak")); self.excl_label.setObjectName("muted")
            b1 = QPushButton(_t("+ Exclude the Siril selection", "+ Wyklucz zaznaczenie z Siril")); b1.clicked.connect(self.add_excl)
            b2 = QPushButton(_t("Clear", "Wyczyść")); b2.clicked.connect(self.clear_excl)
            ex.addWidget(self.excl_label, 1); ex.addWidget(b1); ex.addWidget(b2)
            v.addLayout(ex)

            row = QHBoxLayout()
            self.b_an = QPushButton(_t("Analyse (preview)", "Analizuj (podgląd)")); self.b_an.clicked.connect(self.analyse)
            self.b_mark = QPushButton(_t("Show samples in Siril", "Pokaż próbki w Siril")); self.b_mark.clicked.connect(self.mark)
            self.b_mark.setEnabled(False)
            self.b_apply = QPushButton(_t("Remove gradient", "Usuń gradient")); self.b_apply.setObjectName("primary")
            self.b_apply.clicked.connect(self.apply)
            for b in (self.b_an, self.b_mark, self.b_apply):
                row.addWidget(b)
            v.addLayout(row)
            self.bar = QProgressBar(); self.bar.hide(); v.addWidget(self.bar)
            self.result = QLabel(""); self.result.setWordWrap(True); v.addWidget(self.result)

            imgs = QHBoxLayout()
            self.imgs = []
            for cap in (_t("BEFORE", "PRZED"), _t("BACKGROUND MODEL", "MODEL TŁA"), _t("AFTER", "PO")):
                col = QVBoxLayout()
                c = QLabel(cap); c.setObjectName("muted"); c.setAlignment(Qt.AlignmentFlag.AlignCenter)
                im = QLabel(); im.setObjectName("img"); im.setAlignment(Qt.AlignmentFlag.AlignCenter)
                im.setMinimumSize(200, 200)
                im.setSizePolicy(QSizePolicy.Policy.Ignored, QSizePolicy.Policy.Ignored)
                col.addWidget(c); col.addWidget(im, 1)
                imgs.addLayout(col, 1); self.imgs.append(im)
            v.addLayout(imgs, 1)
            self.r_seq.toggled.connect(lambda on: (self.b_an.setEnabled(not on), self.journal.setEnabled(not on)))

        def sync_enabled(self):
            rbf = self.method.currentData() == "rbf"
            self.smooth.setEnabled(rbf); self.degree.setEnabled(not rbf)

        def params(self):
            return dict(method=self.method.currentData(), degree=self.degree.value(), smooth=self.smooth.value(),
                        grid=self.grid.value(), tol=self.tol.value(), mode=self.mode.currentData(),
                        neutral=self.neutral.isChecked())

        def add_excl(self):
            try:
                tool.add_selection_exclusion()
                self.excl_label.setText(_t(f"Exclusions: {len(tool.excl_rects)} area(s)", f"Wykluczenia: {len(tool.excl_rects)} obszar(y)"))
            except Exception as e:
                QMessageBox.information(self, _t("Exclusion", "Wykluczenie"), str(e))

        def clear_excl(self):
            tool.excl_rects.clear(); self.excl_label.setText(_t("Exclusions: none", "Wykluczenia: brak"))

        def busy(self, on, text=""):
            for b in (self.b_an, self.b_apply):
                b.setEnabled(not on)
            if on:
                self.result.setText(text)

        def run_job(self, fn, done):
            self.job = Job(fn); self.job.done.connect(done); self.job.prog.connect(self.on_prog); self.job.start()

        def on_prog(self, i, n, el, eta):
            self.bar.show(); self.bar.setRange(0, n); self.bar.setValue(i)
            self.bar.setFormat(_t(f"{i}/{n} · ~{int(eta // 60)}:{int(eta % 60):02d} left", f"{i}/{n} · zostało ~{int(eta // 60)}:{int(eta % 60):02d}"))

        def show_previews(self, res):
            self.res = res
            size = max(180, self.imgs[0].width() - 8)
            self.imgs[0].setPixmap(to_pixmap(autostretch_rgb(res["small_before"]), size))
            self.imgs[1].setPixmap(to_pixmap(model_rgb(res["small_model"]), size))
            self.imgs[2].setPixmap(to_pixmap(autostretch_rgb(res["small_after"]), size))

        def describe(self, res):
            st = res["stats"]; names = "RGB" if len(st) == 3 else ["mono"]
            parts = [f"{names[i]}: {x['gradient_before_pct']:.1f}% → <b>{x['gradient_after_pct']:.1f}%</b>"
                     for i, x in enumerate(st)]
            return (_t(f"Gradient (background spread): {' · '.join(parts)}<br>Background samples: {st[0]['used']}/{st[0]['samples']} " f"(rejected = objects/stars) · {res['took']:.1f}s", f"Gradient (rozpiętość tła): {' · '.join(parts)}<br>Próbki tła: {st[0]['used']}/{st[0]['samples']} "
                    f"(odrzucone to obiekty/gwiazdy) · {res['took']:.1f}s"))

        def analyse(self):
            self.busy(True, _t("Analysing the background…", "Analizuję tło…"))
            p = self.params()
            self.run_job(lambda job: tool.analyse(**p), self.analysed)

        def analysed(self, res, err):
            self.busy(False)
            if err:
                self.result.setText("⚠ " + err); return
            self.result.setText(self.describe(res) + _t("<br>Preview: nothing has been changed yet.", "<br>Podgląd: nic jeszcze nie zmieniono."))
            self.b_mark.setEnabled(True)
            self.show_previews(res)

        def mark(self):
            try:
                n = tool.show_samples()
                self.result.setText(self.result.text() + _t(f"<br>In Siril: {n} samples (green = used, red = " f"rejected, orange = exclusions).", f"<br>W Siril: {n} próbek (zielone = użyte, czerwone = "
                                                         f"odrzucone, pomarańczowe = wykluczenia)."))
            except Exception as e:
                QMessageBox.warning(self, "Siril", str(e))

        def apply(self):
            p = self.params()
            if self.r_seq.isChecked():
                self.busy(True, _t("Processing the sequence…", "Przetwarzam sekwencję…"))
                self.run_job(lambda job: tool.apply_sequence(
                    progress=lambda i, n, el, eta: job.prog.emit(i, n, el, eta), cancel=lambda: job.stop, **p),
                    self.applied_seq)
            else:
                self.busy(True, _t("Removing the gradient…", "Usuwam gradient…"))
                j, sm = self.journal.isChecked(), self.savemodel.isChecked()
                self.run_job(lambda job: tool.apply(journal=j, save_model=sm, **p), self.applied)

        def applied(self, res, err):
            self.busy(False); tool.clear_overlay(); self.b_mark.setEnabled(False)
            if err:
                self.result.setText("⚠ " + err); return
            self.result.setText("✓ " + self.describe(res) + _t("<br>Undo in Siril reverts it.", "<br>Cofniesz przez Undo w Siril.")
                                + (_t(" Step recorded in process-nerd-astro-code.", " Krok zapisany w process-nerd-astro-code.") if self.journal.isChecked() else ""))
            self.show_previews(res)

        def applied_seq(self, name, err):
            self.busy(False); self.bar.hide()
            self.result.setText("⚠ " + err if err else (_t(f"✓ Done. New sequence: <b>{name}</b>.", f"✓ Gotowe. Nowa sekwencja: <b>{name}</b>.") if name else _t("Cancelled.", "Przerwano.")))

        def resizeEvent(self, ev):
            super().resizeEvent(ev)
            if self.res is not None:
                self.show_previews(self.res)

        def closeEvent(self, ev):
            if self.job and self.job.isRunning():
                self.job.stop = True; self.job.wait(5000)
            tool.clear_overlay()
            ev.accept()

    w = Window()
    w.show()
    app.exec()


# --------------------------------------------------------------------------- #

def main():
    siril = s.SirilInterface()
    try:
        siril.connect()
    except s.SirilConnectionError:
        print(_t("Could not connect to Siril.", "Nie udało się połączyć z Siril."))
        return
    try:
        if siril.is_cli() and len(sys.argv) > 1:
            p = argparse.ArgumentParser(prog="nerd_background.py", add_help=False)
            for flag in ("-run", "-seq", "-gui", "-neutral", "-nojournal", "-savemodel"):
                p.add_argument(flag, action="store_true")
            p.add_argument("-method", choices=["rbf", "poly"], default=DEFAULTS["method"])
            p.add_argument("-degree", type=int, default=DEFAULTS["degree"])
            p.add_argument("-smooth", type=float, default=DEFAULTS["smooth"])
            p.add_argument("-grid", type=int, default=DEFAULTS["grid"])
            p.add_argument("-tol", type=float, default=DEFAULTS["tol"])
            p.add_argument("-mode", choices=["sub", "div"], default=DEFAULTS["mode"])
            argv = []
            for x in sys.argv[1:]:
                argv += x.split("=", 1) if x.startswith("-") and "=" in x else [x]
            a, _ = p.parse_known_args(argv)
            params = dict(method=a.method, degree=a.degree, smooth=a.smooth, grid=a.grid, tol=a.tol,
                          mode=a.mode, neutral=a.neutral)
            tool = BackgroundTool(siril)
            if a.gui:
                gui_main(siril)
            elif a.seq:
                tool.apply_sequence(**params)
            elif a.run:
                tool.apply(journal=not a.nojournal, save_model=a.savemodel, **params)
            else:
                siril.log(__doc__)
        elif siril.is_headless():
            print(__doc__)
        else:
            gui_main(siril)
    except Exception as e:
        with contextlib.suppress(Exception):
            siril.log(_t(f"Gradient: error: {e}", f"Gradient: błąd: {e}"), s.LogColor.RED)
        print(traceback.format_exc())
    finally:
        with contextlib.suppress(Exception):
            siril.disconnect()


if __name__ == "__main__":
    main()
