# Nerd Astro - Hot Pixel Removal for Siril
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Version 1.0.0
"""
Nerd Astro: hot pixel removal (Siril >= 1.4)
============================================

Finds single, isolated hot (and optionally cold) pixels and replaces them
with the median of their neighbours. Stars are left alone: a pixel counts as
hot only when it is clearly brighter than the local median (k x noise) AND
clearly brighter than its brightest neighbour.

For raw Bayer (CFA) frames only pixels of the same colour are compared, which
works best: remove hot pixels before debayering.

Usage
-----
Window:  Scripts menu -> nerd_hotpixels
Console:
    pyscript nerd_hotpixels.py                     (window)
    pyscript nerd_hotpixels.py -run                (current image, default settings)
    pyscript nerd_hotpixels.py -run -sigma=6 -iso=0.5 -cold -cfa=auto
    pyscript nerd_hotpixels.py -seq                (whole sequence -> new sequence hp_<name>)
    pyscript nerd_hotpixels.py -run -nojournal     (do not record a step)
    -lang=en|pl                                    (interface language, remembered)

Every removal on a single image records a step in
<working dir>/process-nerd-astro-code (shared with the Claude plugin for Siril):
file NNN_hotpixels.fit, a preview, an entry in history.md and the command in steps.ssf.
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
DEFAULTS = {"sigma": 5.0, "iso": 0.5, "cold": False, "cfa": "auto"}


# --------------------------------------------------------------------------- #
# Detection / correction (pure numpy + OpenCV)
# --------------------------------------------------------------------------- #

_RING = np.array([[1, 1, 1], [1, 0, 1], [1, 1, 1]], np.uint8)


def _detect_plane(p, k, iso, cold):
    """p: 2D float32 plane. Returns (hot_mask, cold_mask, replacement)."""
    p = np.ascontiguousarray(p, dtype=np.float32)
    med = cv2.medianBlur(p, 3)
    nmax = cv2.dilate(p, _RING, borderType=cv2.BORDER_REFLECT)
    resid = p - med
    # robust per-pixel noise from neighbour differences (independent of the median filter)
    diff = (p[::2, 1:] - p[::2, :-1]).ravel()[::3]
    sigma = 1.4826 * np.median(np.abs(diff - np.median(diff))) / np.sqrt(2.0) + 1e-12
    hot = (resid > k * sigma) & ((p - nmax) > iso * resid)
    if cold:
        nmin = cv2.erode(p, _RING, borderType=cv2.BORDER_REFLECT)
        coldm = (resid < -k * sigma) & ((nmin - p) > iso * (-resid))
    else:
        coldm = np.zeros_like(hot)
    return hot, coldm, med


def _support_mask(ch, cfa, frac=0.15):
    """True where the pixel is NOT supported by its immediate (any-colour) neighbours, i.e. could be a hot pixel.
    A real star, even a very sharp one, lifts the 8 adjacent pixels; a hot pixel does not."""
    n = ch.astype(np.float32, copy=True)
    if cfa:   # equalise the four Bayer sub-planes so neighbours of other colours are comparable
        for oy in (0, 1):
            for ox in (0, 1):
                sub = n[oy::2, ox::2]
                m = float(np.median(sub[::4, ::4])) or 1.0
                n[oy::2, ox::2] = sub / m
    bg = cv2.medianBlur(n, 5)
    nb_mean = (cv2.blur(n, (3, 3), borderType=cv2.BORDER_REFLECT) * 9.0 - n) / 8.0
    elev = n - bg
    return (nb_mean - bg) < frac * np.abs(elev)


def detect_and_fix(img, k=5.0, iso=0.5, cold=False, cfa=False):
    """img: (h,w) or (c,h,w) float32/uint16. Returns (fixed, hot_mask(h,w), cold_mask(h,w), per_channel_counts)."""
    orig_dtype = img.dtype
    a = img.astype(np.float32, copy=True)
    planes = a[None] if a.ndim == 2 else a
    h, w = planes.shape[-2:]
    hot_all = np.zeros((h, w), bool)
    cold_all = np.zeros((h, w), bool)
    counts = []
    for ci in range(planes.shape[0]):
        ch = planes[ci]
        n_hot = n_cold = 0
        offsets = [(0, 0), (0, 1), (1, 0), (1, 1)] if cfa else [None]
        isolated = _support_mask(ch, cfa)
        for off in offsets:
            view = ch if off is None else ch[off[0]::2, off[1]::2]
            hot, cm, med = _detect_plane(view, k, iso, cold)
            iso_v = isolated if off is None else isolated[off[0]::2, off[1]::2]
            hot &= iso_v
            cm &= iso_v
            bad = hot | cm
            fixed = view.copy()
            fixed[bad] = med[bad]
            if off is None:
                planes[ci] = fixed
                hot_all |= hot; cold_all |= cm
            else:
                ch[off[0]::2, off[1]::2] = fixed
                hot_all[off[0]::2, off[1]::2] |= hot
                cold_all[off[0]::2, off[1]::2] |= cm
            n_hot += int(hot.sum()); n_cold += int(cm.sum())
        counts.append((n_hot, n_cold))
    out = planes[0] if img.ndim == 2 else planes
    if orig_dtype == np.uint16:
        out = np.clip(np.rint(out), 0, 65535).astype(np.uint16)
    return out, hot_all, cold_all, counts


def is_cfa_header(header_text):
    if not header_text:
        return False
    for line in header_text.splitlines():
        if line.startswith("BAYERPAT"):
            val = line.split("=", 1)[1].split("/")[0].strip().strip("'").strip()
            return val.upper() not in ("", "NONE")
    return False


# --------------------------------------------------------------------------- #
# Siril side
# --------------------------------------------------------------------------- #

class HotPixelTool:
    def __init__(self, siril):
        self.siril = siril
        self.last = None   # cached detection for preview/overlay

    def log(self, msg, color=s.LogColor.DEFAULT):
        with contextlib.suppress(Exception):
            self.siril.log(msg[:1000], color)

    def image_is_cfa(self):
        with contextlib.suppress(Exception):
            kw = self.siril.get_image_keywords()
            if kw is not None and getattr(kw, "bayer_pattern", ""):
                return kw.bayer_pattern.strip().upper() not in ("", "NONE")
        with contextlib.suppress(Exception):
            return is_cfa_header(self.siril.get_image_fits_header())
        return False

    def resolve_cfa(self, cfa, header_cfa):
        if cfa == "on":
            return True
        if cfa == "off":
            return False
        return header_cfa

    # ---- single image ---------------------------------------------------- #
    def analyse(self, sigma, iso, cold, cfa):
        if not self.siril.is_image_loaded():
            raise RuntimeError(_t("Load an image in Siril.", "Wczytaj obraz w Siril."))
        data = self.siril.get_image_pixeldata()
        use_cfa = self.resolve_cfa(cfa, self.image_is_cfa()) and data.ndim == 2
        t0 = time.time()
        fixed, hot, coldm, counts = detect_and_fix(data, sigma, iso, cold, use_cfa)
        self.last = dict(data=data, fixed=fixed, hot=hot, cold=coldm, counts=counts, cfa=use_cfa,
                         params=dict(sigma=sigma, iso=iso, cold=cold, cfa=cfa), took=time.time() - t0)
        return self.last

    def apply(self, sigma, iso, cold, cfa, journal=True):
        res = self.analyse(sigma, iso, cold, cfa)
        n = int(res["hot"].sum() + res["cold"].sum())
        if n == 0:
            self.log(_t("Hot pixels: nothing found, image unchanged.", "Hot pixele: nic nie znaleziono, obraz bez zmian."), s.LogColor.GREEN)
            return res
        j = Journal(self.siril) if journal else None
        if j:
            j.ensure_start()
        with self.siril.image_lock():
            self.siril.undo_save_state(f"Hot pixels k={sigma} iso={iso}{' cold' if cold else ''}")
            self.siril.set_image_pixeldata(res["fixed"])
        msg = (_t(f"Hot pixels: removed {int(res['hot'].sum())} hot" f"{', ' + str(int(res['cold'].sum())) + ' cold' if cold else ''} " f"({100.0 * n / res['hot'].size:.4f}% of pixels, {'CFA' if res['cfa'] else 'no CFA'}).", f"Hot pixele: usunięto {int(res['hot'].sum())} gorących"
               f"{', ' + str(int(res['cold'].sum())) + ' zimnych' if cold else ''} "
               f"({100.0 * n / res['hot'].size:.4f}% pikseli, {'CFA' if res['cfa'] else 'bez CFA'})."))
        self.log(msg, s.LogColor.GREEN)
        if j:
            cmd = cli_command(sigma, iso, cold, cfa)
            j.record(cmd, _t(f"Hot pixel removal: {n} pixels (k={sigma}, isolation={iso}" f"{', cold' if cold else ''}, {'CFA' if res['cfa'] else 'no CFA'})", f"Usunięcie hot pixeli: {n} pikseli (k={sigma}, izolacja={iso}"
                          f"{', zimne' if cold else ''}, {'CFA' if res['cfa'] else 'bez CFA'})"))
        self.last = None
        return res

    # ---- sequence ---------------------------------------------------------- #
    def apply_sequence(self, sigma, iso, cold, cfa, progress=None, cancel=None):
        if not self.siril.is_sequence_loaded():
            raise RuntimeError(_t("Load a sequence in Siril.", "Wczytaj sekwencję w Siril."))
        seq = self.siril.get_seq()
        prefix = "hp_"
        header_cfa = False
        with contextlib.suppress(Exception):
            header_cfa = is_cfa_header(self.siril.get_seq_frame_header(0))
        total_bad, t0 = 0, time.time()
        for i in range(seq.number):
            if cancel and cancel():
                self.log(_t("Hot pixels: cancelled.", "Hot pixele: przerwano."), s.LogColor.SALMON)
                return None
            data = self.siril.get_seq_frame_pixeldata(i)
            use_cfa = self.resolve_cfa(cfa, header_cfa) and data.ndim == 2
            fixed, hot, coldm, _ = detect_and_fix(data, sigma, iso, cold, use_cfa)
            total_bad += int(hot.sum() + coldm.sum())
            self.siril.set_seq_frame_pixeldata(i, fixed, prefix=prefix)
            el = time.time() - t0
            eta = el / (i + 1) * (seq.number - i - 1)
            with contextlib.suppress(Exception):
                self.siril.update_progress(f"Hot pixels {i + 1}/{seq.number}", (i + 1) / seq.number)
            if progress:
                progress(i + 1, seq.number, el, eta)
        with contextlib.suppress(Exception):
            self.siril.reset_progress()
        new_name = prefix + seq.seqname
        self.siril.create_new_seq(new_name)
        self.log(_t(f"Hot pixels: {seq.number} frames, on average {total_bad / max(1, seq.number):.0f} pixels per frame. " f"New sequence: {new_name}", f"Hot pixele: {seq.number} klatek, średnio {total_bad / max(1, seq.number):.0f} pikseli na klatkę. "
                 f"Nowa sekwencja: {new_name}"), s.LogColor.GREEN)
        return new_name

    # ---- overlay ------------------------------------------------------------- #
    def show_overlay(self, max_marks=400):
        if not self.last:
            raise RuntimeError(_t("Detect hot pixels first.", "Najpierw wykryj hot pixele."))
        h = self.last["hot"].shape[0]
        with contextlib.suppress(Exception):
            self.siril.overlay_clear_polygons()
        ys, xs = np.nonzero(self.last["hot"] | self.last["cold"])
        if len(xs) > max_marks:
            # mark the strongest ones
            d = self.last["data"]
            d2 = d if d.ndim == 2 else d.max(axis=0)
            order = np.argsort(-d2[ys, xs])[:max_marks]
            ys, xs = ys[order], xs[order]
        for x, y in zip(xs, ys):
            yd = h - 1 - int(y)          # FITS bottom-up row -> display top-down
            poly = s.Polygon.from_rectangle((int(x) - 3, yd - 3, 7, 7), color=0xFF3030FF, fill=False)
            self.siril.overlay_add_polygon(poly)
        return len(xs)

    def clear_overlay(self):
        with contextlib.suppress(Exception):
            self.siril.overlay_clear_polygons()


def cli_command(sigma, iso, cold, cfa):
    return (f"pyscript nerd_hotpixels.py -run -nojournal -sigma={sigma:g} -iso={iso:g}"
            f"{' -cold' if cold else ''} -cfa={cfa}")


# --------------------------------------------------------------------------- #
# Journal (compatible with the "Claude dla Siril" plugin)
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
        base = f"{n:03d}_{'start' if kind == 'start' else 'hotpixels'}"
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
            title = "start" if kind == "start" else "hotpixels"
            f.write(f"## {n:03d} · {title} · {step['time']}\n- **{_t('What and why', 'Co i dlaczego')}:** {description}\n")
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
QDoubleSpinBox, QComboBox { background:#2b2d31; border:1px solid #3a3d44; border-radius:6px; padding:3px 6px; }
QGroupBox { border:1px solid #2e3035; border-radius:8px; margin-top:10px; padding:8px; }
QGroupBox::title { subcontrol-origin: margin; left:10px; color:#d97757; }
QProgressBar { background:#2b2d31; border:none; border-radius:5px; text-align:center; }
QProgressBar::chunk { background:#d97757; border-radius:5px; }
QLabel#muted { color:#9aa0a6; }
QLabel#title { font-size:15px; font-weight:bold; color:#d97757; }
"""


def crop_tile(arr, x, y, r=5, zoom=8, ref=None):
    """8-bit zoomed crop around (x,y) of a 2D/3D float/uint16 array (FITS orientation).
    The display range comes from `ref` (the 'before' image) so before/after use the same scale."""
    a = arr if arr.ndim == 2 else np.transpose(arr, (1, 2, 0))
    h, w = a.shape[:2]
    y0, y1, x0, x1 = max(0, y - r), min(h, y + r + 1), max(0, x - r), min(w, x + r + 1)
    c = a[y0:y1, x0:x1].astype(np.float32)
    rr = c if ref is None else (ref if ref.ndim == 2 else np.transpose(ref, (1, 2, 0)))[y0:y1, x0:x1].astype(np.float32)
    lo, hi = np.percentile(rr, 1), rr.max()
    c = np.clip((c - lo) / max(hi - lo, 1e-9), 0, 1)
    c = (c ** 0.5 * 255).astype(np.uint8)[::-1]
    if c.ndim == 2:
        c = np.stack([c] * 3, -1)
    c = cv2.resize(c, (c.shape[1] * zoom, c.shape[0] * zoom), interpolation=cv2.INTER_NEAREST)
    return np.ascontiguousarray(c)


def gui_main(siril):
    s.ensure_installed("PyQt6")
    from PyQt6.QtCore import Qt, QThread, pyqtSignal
    from PyQt6.QtGui import QImage, QPixmap
    from PyQt6.QtWidgets import (QApplication, QWidget, QVBoxLayout, QHBoxLayout, QGridLayout, QLabel,
                                 QPushButton, QDoubleSpinBox, QComboBox, QCheckBox, QGroupBox, QRadioButton,
                                 QProgressBar, QMessageBox, QScrollArea)

    app = QApplication.instance() or QApplication(sys.argv)
    tool = HotPixelTool(siril)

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

    def to_pixmap(rgb):
        h, w = rgb.shape[:2]
        img = QImage(rgb.data, w, h, 3 * w, QImage.Format.Format_RGB888)
        return QPixmap.fromImage(img.copy())

    class Window(QWidget):
        def __init__(self):
            super().__init__()
            self.setWindowTitle(f"Nerd Astro · {_t('Hot pixels', 'Hot pixele')} {VERSION}")
            self.setStyleSheet(STYLE)
            self.resize(560, 720)
            self.job = None
            v = QVBoxLayout(self)
            trow = QHBoxLayout()
            t = QLabel(_t("✦ Hot pixel removal", "✦ Usuwanie hot pixeli")); t.setObjectName("title"); trow.addWidget(t, 1)
            self.lang_box = QComboBox(); self.lang_box.setToolTip("Language / Język")
            for _code, _name in LANGUAGES:
                self.lang_box.addItem(_name, _code)
            self.lang_box.setCurrentIndex([c for c, _n in LANGUAGES].index(LANG))
            self.lang_box.currentIndexChanged.connect(lambda _i: (set_lang(self.lang_box.currentData()), QMessageBox.information(
                self, "Nerd Astro", "Language saved. Reopen the window to apply it.\n"
                "Język zapisany. Otwórz okno ponownie, żeby go zastosować.")))
            trow.addWidget(self.lang_box); v.addLayout(trow)
            info = QLabel(_t("Finds single, isolated pixels and replaces them with the median of their neighbours. " "Stars are left untouched. Works best on raw (CFA) frames, before debayering.", "Wykrywa pojedyncze, odizolowane piksele i zastępuje je medianą sąsiadów. "
                          "Gwiazdy zostają nietknięte. Najlepiej działa na surowych klatkach (CFA), "
                          "przed debayeringiem."))
            info.setWordWrap(True); info.setObjectName("muted"); v.addWidget(info)

            g = QGroupBox(_t("What to process", "Co przetwarzać")); gl = QHBoxLayout(g)
            self.r_img = QRadioButton(_t("Current image", "Aktualny obraz")); self.r_img.setChecked(True)
            self.r_seq = QRadioButton(_t("Whole sequence (→ new hp_…)", "Cała sekwencja (→ nowa hp_…)"))
            gl.addWidget(self.r_img); gl.addWidget(self.r_seq); v.addWidget(g)

            g = QGroupBox(_t("Settings", "Ustawienia")); gg = QGridLayout(g)
            self.sigma = QDoubleSpinBox(); self.sigma.setRange(2, 50); self.sigma.setSingleStep(0.5)
            self.sigma.setValue(DEFAULTS["sigma"])
            self.sigma.setToolTip(_t("How many noise sigmas a pixel must exceed the local median by. Lower = more aggressive.", "O ile sigm szumu piksel musi przewyższać lokalną medianę. Mniej = agresywniej."))
            self.iso = QDoubleSpinBox(); self.iso.setRange(0.0, 1.0); self.iso.setSingleStep(0.05)
            self.iso.setValue(DEFAULTS["iso"])
            self.iso.setToolTip(_t("Isolation: what part of the excess a pixel must have above its brightest neighbour. " "Higher = safer for stars.", "Izolacja: jaką część nadwyżki piksel musi mieć ponad najjaśniejszego sąsiada. "
                                "Więcej = bezpieczniej dla gwiazd."))
            self.cfa = QComboBox(); self.cfa.addItems(["auto", "on", "off"])
            self.cfa.setToolTip(_t("CFA: compare only pixels of the same colour (raw Bayer frames).", "CFA: porównuj tylko piksele tego samego koloru (surowe klatki z matrycą Bayera)."))
            self.cold = QCheckBox(_t("Also remove cold (dead) pixels", "Usuwaj też zimne (martwe) piksele"))
            self.journal = QCheckBox(_t("Record the step in process-nerd-astro-code (+ history)", "Zapisz krok w process-nerd-astro-code (+ historia)"))
            self.journal.setChecked(True)
            gg.addWidget(QLabel(_t("Sensitivity k (σ):", "Czułość k (σ):")), 0, 0); gg.addWidget(self.sigma, 0, 1)
            gg.addWidget(QLabel(_t("Isolation:", "Izolacja:")), 0, 2); gg.addWidget(self.iso, 0, 3)
            gg.addWidget(QLabel("CFA:"), 1, 0); gg.addWidget(self.cfa, 1, 1)
            gg.addWidget(self.cold, 1, 2, 1, 2)
            gg.addWidget(self.journal, 2, 0, 1, 4)
            v.addWidget(g)

            row = QHBoxLayout()
            self.b_detect = QPushButton(_t("Detect (preview)", "Wykryj (podgląd)")); self.b_detect.clicked.connect(self.detect)
            self.b_mark = QPushButton(_t("Show in Siril", "Pokaż w Siril")); self.b_mark.clicked.connect(self.mark)
            self.b_mark.setEnabled(False)
            self.b_apply = QPushButton(_t("Remove hot pixels", "Usuń hot pixele")); self.b_apply.setObjectName("primary")
            self.b_apply.clicked.connect(self.apply)
            for b in (self.b_detect, self.b_mark, self.b_apply):
                row.addWidget(b)
            v.addLayout(row)

            self.bar = QProgressBar(); self.bar.hide(); v.addWidget(self.bar)
            self.result = QLabel(""); self.result.setWordWrap(True); v.addWidget(self.result)

            g = QGroupBox(_t("Strongest detected pixels: before → after", "Najsilniejsze wykryte piksele: przed → po")); self.tiles_box = QGridLayout(g)
            sc = QScrollArea(); sc.setWidgetResizable(True); sc.setWidget(g)
            v.addWidget(sc, 1)
            self.r_seq.toggled.connect(lambda on: (self.b_detect.setEnabled(not on), self.b_mark.setEnabled(False),
                                                   self.journal.setEnabled(not on)))

        def params(self):
            return self.sigma.value(), self.iso.value(), self.cold.isChecked(), self.cfa.currentText()

        def busy(self, on, text=""):
            for b in (self.b_detect, self.b_apply):
                b.setEnabled(not on)
            if on:
                self.result.setText(text)

        def run_job(self, fn, done):
            self.job = Job(fn)
            self.job.done.connect(done)
            self.job.prog.connect(self.on_prog)
            self.job.start()

        def on_prog(self, i, n, el, eta):
            self.bar.show(); self.bar.setRange(0, n); self.bar.setValue(i)
            self.bar.setFormat(_t(f"{i}/{n} · ~{int(eta // 60)}:{int(eta % 60):02d} left", f"{i}/{n} · zostało ~{int(eta // 60)}:{int(eta % 60):02d}"))

        def detect(self):
            self.busy(True, _t("Detecting…", "Wykrywam…"))
            self.run_job(lambda job: tool.analyse(*self.params()), self.detected)

        def detected(self, res, err):
            self.busy(False)
            if err:
                self.result.setText("⚠ " + err); return
            nh, nc = int(res["hot"].sum()), int(res["cold"].sum())
            per = ", ".join(_t(f"{'RGB'[i] if len(res['counts']) == 3 else 'channel'}: {a}", f"{'RGB'[i] if len(res['counts']) == 3 else 'kanał'}: {a}") for i, (a, b) in enumerate(res["counts"]))
            self.result.setText(_t(f"Found <b>{nh}</b> hot{f' and <b>{nc}</b> cold' if res['params']['cold'] else ''} " f"pixels ({100.0 * (nh + nc) / res['hot'].size:.4f}%) · {per} · " f"{'CFA mode' if res['cfa'] else 'no CFA'} · {res['took']:.1f}s. " f"If the number is very large, raise k or the isolation.", f"Wykryto <b>{nh}</b> gorących{f' i <b>{nc}</b> zimnych' if res['params']['cold'] else ''} "
                                f"pikseli ({100.0 * (nh + nc) / res['hot'].size:.4f}%) · {per} · "
                                f"{'tryb CFA' if res['cfa'] else 'bez CFA'} · {res['took']:.1f}s. "
                                f"Jeśli liczba jest bardzo duża, podnieś k albo izolację."))
            self.b_mark.setEnabled(nh + nc > 0)
            self.show_tiles(res)

        def show_tiles(self, res, n=12):
            while self.tiles_box.count():
                it = self.tiles_box.takeAt(0)
                if it.widget():
                    it.widget().deleteLater()
            ys, xs = np.nonzero(res["hot"] | res["cold"])
            if not len(xs):
                return
            d = res["data"]; d2 = d if d.ndim == 2 else d.max(axis=0)
            order = np.argsort(-d2[ys, xs])[:n]
            h = d2.shape[0]
            for k, idx in enumerate(order):
                x, y = int(xs[idx]), int(ys[idx])
                before = QLabel(); before.setPixmap(to_pixmap(crop_tile(d, x, y)))
                after = QLabel(); after.setPixmap(to_pixmap(crop_tile(res["fixed"], x, y, ref=d)))
                cap = QLabel(f"x={x}, y={h - 1 - y}"); cap.setObjectName("muted")
                r, c = divmod(k, 2)
                cell = QWidget(); cl = QVBoxLayout(cell); cl.setContentsMargins(2, 2, 2, 2)
                pair = QHBoxLayout(); pair.addWidget(before); pair.addWidget(QLabel("→")); pair.addWidget(after)
                cl.addLayout(pair); cl.addWidget(cap)
                self.tiles_box.addWidget(cell, r, c)

        def mark(self):
            try:
                n = tool.show_overlay()
                self.result.setText(self.result.text() + _t(f"<br>Marked {n} pixels in Siril (red squares).", f"<br>Zaznaczono {n} pikseli w Siril (czerwone kwadraty)."))
            except Exception as e:
                QMessageBox.warning(self, "Siril", str(e))

        def apply(self):
            sigma, iso, cold, cfa = self.params()
            if self.r_seq.isChecked():
                self.busy(True, _t("Processing the sequence…", "Przetwarzam sekwencję…"))

                def fn(job):
                    return tool.apply_sequence(sigma, iso, cold, cfa,
                                               progress=lambda i, n, el, eta: job.prog.emit(i, n, el, eta),
                                               cancel=lambda: job.stop)
                self.run_job(fn, self.applied_seq)
            else:
                self.busy(True, _t("Removing hot pixels…", "Usuwam hot pixele…"))
                journal = self.journal.isChecked()
                self.run_job(lambda job: tool.apply(sigma, iso, cold, cfa, journal), self.applied)

        def applied(self, res, err):
            self.busy(False)
            tool.clear_overlay()
            if err:
                self.result.setText("⚠ " + err); return
            n = int(res["hot"].sum() + res["cold"].sum())
            self.result.setText(_t(f"✓ Removed {n} pixels. Undo in Siril reverts it.", f"✓ Usunięto {n} pikseli. Cofniesz to przez Undo w Siril.")
                                + (_t(" Step recorded in process-nerd-astro-code.", " Krok zapisany w process-nerd-astro-code.") if self.journal.isChecked() and n else ""))
            self.b_mark.setEnabled(False)
            self.show_tiles(res)

        def applied_seq(self, name, err):
            self.busy(False); self.bar.hide()
            self.result.setText("⚠ " + err if err else (_t(f"✓ Done. New sequence: <b>{name}</b> " f"(load it to continue).", f"✓ Gotowe. Nowa sekwencja: <b>{name}</b> "
                                                         f"(wczytaj ją, żeby kontynuować).") if name else _t("Cancelled.", "Przerwano.")))

        def closeEvent(self, ev):
            if self.job and self.job.isRunning():
                self.job.stop = True
                self.job.wait(5000)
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
            p = argparse.ArgumentParser(prog="nerd_hotpixels.py", add_help=False)
            p.add_argument("-run", action="store_true")
            p.add_argument("-seq", action="store_true")
            p.add_argument("-gui", action="store_true")
            p.add_argument("-cold", action="store_true")
            p.add_argument("-nojournal", action="store_true")
            p.add_argument("-sigma", type=float, default=DEFAULTS["sigma"])
            p.add_argument("-iso", type=float, default=DEFAULTS["iso"])
            p.add_argument("-cfa", choices=["auto", "on", "off"], default=DEFAULTS["cfa"])
            argv = []
            for x in sys.argv[1:]:
                if x.startswith("-") and "=" in x:
                    argv += x.split("=", 1)
                else:
                    argv.append(x)
            a, _ = p.parse_known_args(argv)
            tool = HotPixelTool(siril)
            if a.gui:
                gui_main(siril)
            elif a.seq:
                tool.apply_sequence(a.sigma, a.iso, a.cold, a.cfa)
            elif a.run:
                tool.apply(a.sigma, a.iso, a.cold, a.cfa, journal=not a.nojournal)
            else:
                siril.log(__doc__)
        elif siril.is_headless():
            print(__doc__)
        else:
            gui_main(siril)
    except Exception as e:
        with contextlib.suppress(Exception):
            siril.log(_t(f"Hot pixels: error: {e}", f"Hot pixele: błąd: {e}"), s.LogColor.RED)
        print(traceback.format_exc())
    finally:
        with contextlib.suppress(Exception):
            siril.disconnect()


if __name__ == "__main__":
    main()
