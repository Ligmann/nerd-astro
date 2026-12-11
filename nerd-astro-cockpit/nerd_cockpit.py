# Nerd Astro Cockpit - UX overlay for Siril
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Version 1.0.0
"""
Nerd Astro Cockpit: a UX overlay for Siril (Siril >= 1.4)
=========================================================

A floating panel (always on top) next to the Siril window:

* Navigator: image thumbnail with the view rectangle. Drag the rectangle
  (or click) to pan the zoomed image in Siril; the mouse wheel zooms.
  Works like the "hand" tool known from other programs.
* Quick zoom: fit / 25 / 50 / 100 / 200 / 400 %.
* One-click display mode: linear, autostretch, asinh, log, histeq,
  plus linked channels.
* Command palette: search all Siril commands with their help text.
  Pick one, adjust the parameters, press Enter and it runs.
* Recent working directories: switch with one click.
* Nerd Astro plugins: Claude, hot pixels, gradient.
* Siril shortcut cheat sheet (e.g. panning: Cmd/Ctrl + drag, middle
  mouse button).

Run: Scripts menu -> nerd_cockpit, or in the console: pyscript nerd_cockpit.py
Options: -lang=en|pl, -probe (navigator diagnostics), -selftest (navigator test)
"""

import sys
import os
import json
import time
import contextlib
import threading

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
THUMB_PX = 340
ZOOM_FIT = -1.0

SHORTCUTS = [
    (_t("Panning a zoomed image", "Przesuwanie powiększonego obrazu"), _t("Cmd + drag (Mac) / Ctrl + drag, or the middle mouse button", "Cmd + przeciągnij (Mac) / Ctrl + przeciągnij, albo środkowy przycisk myszy")),
    (_t("Zoom", "Powiększanie"), _t("mouse wheel / Ctrl + wheel", "kółko myszy / Ctrl + kółko")),
    (_t("Fit to window / 100%", "Dopasuj do okna / 100%"), "Ctrl + 0 / Ctrl + 1"),
    ("Zaznaczenie obszaru", _t("drag with the left button", "przeciągnij lewym przyciskiem")),
    (_t("Undo / redo", "Cofnij / ponów"), "Ctrl + Z / Ctrl + Shift + Z (Cmd na Macu)"),
    ("Konsola: poprzednie komendy", _t("up/down arrows in the console field", "strzałki góra/dół w polu konsoli")),
    (_t("All shortcuts", "Wszystkie skróty"), "menu ☰ → Keyboard Shortcuts"),
]

PLUGINS = [
    ("✦ Claude", "claude.py", "-gui", _t("AI assistant with access to Siril", "Asystent AI z dostępem do Siril")),
    (_t("Hot pixels", "Hot pixele"), "nerd_hotpixels.py", "-gui", _t("Hot pixel removal (star-safe)", "Usuwanie hot pixeli (bezpieczne dla gwiazd)")),
    ("Gradient", "nerd_background.py", "-gui", _t("Gradient / light pollution / vignetting removal", "Usuwanie gradientu / łuny / winietowania")),
]

STF_MODES = [(_t("Linear", "Liniowy"), "LINEAR_DISPLAY"), ("Autostretch", "AUTOSTRETCH_DISPLAY"), ("Asinh", "ASINH_DISPLAY"),
             ("Log", "LOG_DISPLAY"), ("Histeq", "HISTEQ_DISPLAY")]

STYLE = """
QWidget { background:#1e1f22; color:#e6e6e6; font-size:12px; }
QPushButton { background:#2b2d31; border:1px solid #3a3d44; border-radius:6px; padding:4px 8px; }
QPushButton:hover { background:#34373d; border-color:#d97757; }
QPushButton:checked { background:#d97757; color:#1b1b1b; border:none; }
QLineEdit, QListWidget, QTextBrowser { background:#2b2d31; border:1px solid #3a3d44; border-radius:6px; padding:4px; }
QLineEdit:focus { border-color:#d97757; }
QListWidget::item:selected { background:#d97757; color:#1b1b1b; }
QTabWidget::pane { border:1px solid #2e3035; border-radius:6px; top:-1px; }
QTabBar::tab { background:#25272b; padding:5px 10px; border-top-left-radius:6px; border-top-right-radius:6px; margin-right:2px; }
QTabBar::tab:selected { background:#2f3136; color:#d97757; }
QLabel#title { font-size:14px; font-weight:bold; color:#d97757; }
QLabel#muted { color:#9aa0a6; }
"""


def config_path(siril):
    try:
        base = siril.get_siril_configdir()
    except Exception:
        base = os.path.expanduser("~/.siril")
    d = os.path.join(base, "nerd-astro-cockpit")
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, "config.json")


def load_cfg(siril):
    try:
        with open(config_path(siril)) as f:
            return json.load(f)
    except Exception:
        return {"recent_dirs": []}


def save_cfg(siril, cfg):
    with open(config_path(siril), "w") as f:
        json.dump(cfg, f, indent=1)


class SirilLink:
    """Thread-safe wrapper with view geometry helpers."""

    def __init__(self, siril):
        self.si = siril
        self.lock = threading.RLock()
        self.view_size = None          # (Vw, Vh) of Siril's drawing area in screen px

    def call(self, name, *a, **k):
        with self.lock:
            return getattr(self.si, name)(*a, **k)

    def image_dims(self):
        shp = tuple(self.call("get_image_shape"))
        return (shp[2], shp[1]) if len(shp) == 3 else (shp[1], shp[0])   # (w, h)

    def calibrate_view(self):
        """Find the size of Siril's image area: in 'fit' mode the image is centred, so
        offset = (V - img*zoom) / 2  =>  V = 2*offset + img*zoom."""
        with self.lock:
            ox, oy, z = self.si.get_siril_panzoom()
            w, h = self.image_dims()
            try:
                self.si.set_siril_zoom(ZOOM_FIT)
                fx, fy, fz = self.si.get_siril_panzoom()
            finally:
                with contextlib.suppress(Exception):
                    self.si.set_siril_zoom(z)
                    self.si.set_siril_pan(ox, oy)
            if fz <= 0:
                raise RuntimeError(_t("Siril did not return a zoom level.", "Siril nie zwrócił poziomu powiększenia."))
            self.view_size = (max(50.0, 2 * fx + w * fz), max(50.0, 2 * fy + h * fz))
            return self.view_size

    def visible_rect(self):
        """Visible image region (x, y, w, h) in display (top-down) image pixels."""
        ox, oy, z = self.call("get_siril_panzoom")
        if z <= 0 or not self.view_size:
            return None, z
        vw, vh = self.view_size
        return (-ox / z, -oy / z, vw / z, vh / z), z

    def center_on(self, cx, cy, z=None):
        with self.lock:
            if z is not None:
                self.si.set_siril_zoom(z)
            _, _, zz = self.si.get_siril_panzoom()
            vw, vh = self.view_size
            self.si.set_siril_pan(vw / 2 - cx * zz, vh / 2 - cy * zz)

    def thumbnail(self):
        data = np.asarray(self.call("get_image_pixeldata", preview=True, linked=True))
        if data.ndim == 3:
            data = np.transpose(data, (1, 2, 0))
        else:
            data = np.stack([data] * 3, -1)
        data = np.ascontiguousarray(data[::-1])       # FITS bottom-up -> display top-down
        h, w = data.shape[:2]
        sc = THUMB_PX / max(h, w)
        return np.ascontiguousarray(cv2.resize(data, (max(1, int(w * sc)), max(1, int(h * sc))),
                                               interpolation=cv2.INTER_AREA)), sc

    def capture_log(self, command):
        with self.lock:
            before = self.si.get_siril_log() or ""
            err = None
            try:
                self.si.cmd(command)
            except Exception as e:
                err = str(e)
            after = self.si.get_siril_log() or ""
        new = after[len(before):] if after.startswith(before[:2000]) else "\n".join(after.splitlines()[-40:])
        return new, err


def parse_help_list(text):
    cmds = []
    for line in text.splitlines():
        line = line.strip()
        if ":" in line[:12] and line[:2].isdigit():      # strip "HH:MM:SS: " log timestamps
            line = line.split(": ", 1)[-1].strip()
        tok = line.split()[0] if line.split() else ""
        if tok and tok.replace("_", "").isalnum() and tok.islower() and len(tok) > 1 and tok not in cmds:
            cmds.append(tok)
    return cmds


def gui_main(siril):
    s.ensure_installed("PyQt6")
    from PyQt6.QtCore import Qt, QTimer, QThread, pyqtSignal, QRectF, QPointF
    from PyQt6.QtGui import QImage, QPixmap, QPainter, QPen, QColor
    from PyQt6.QtWidgets import (QApplication, QWidget, QVBoxLayout, QHBoxLayout, QGridLayout, QLabel,
                                 QPushButton, QLineEdit, QListWidget, QTextBrowser, QTabWidget, QCheckBox,
                                 QMessageBox, QButtonGroup, QFileDialog, QComboBox)

    app = QApplication.instance() or QApplication(sys.argv)
    link = SirilLink(siril)
    cfg = load_cfg(siril)

    class Poller(QThread):
        state = pyqtSignal(object)

        def __init__(self):
            super().__init__()
            self.running = True

        def run(self):
            last_sig = None
            while self.running:
                st = {"image": False}
                try:
                    if link.call("is_image_loaded"):
                        st["image"] = True
                        st["file"] = link.call("get_image_filename")
                        st["dims"] = link.image_dims()
                        st["rect"], st["zoom"] = link.visible_rect()
                        sig = (st["file"], st["dims"])
                        st["new_image"] = sig != last_sig
                        last_sig = sig
                    st["wd"] = link.call("get_siril_wd")
                except Exception as e:
                    st["error"] = str(e)
                self.state.emit(st)
                time.sleep(0.35)

    class Navigator(QLabel):
        """Thumbnail with the visible rectangle; drag/click to pan, wheel to zoom."""

        def __init__(self):
            super().__init__()
            self.setMinimumSize(THUMB_PX, int(THUMB_PX * 0.67))
            self.setAlignment(Qt.AlignmentFlag.AlignCenter)
            self.setStyleSheet("background:#111214;border:1px solid #2e3035;border-radius:6px")
            self.setMouseTracking(True)
            self.pix = None; self.scale = 1.0; self.rect_img = None; self.zoom = 1.0; self.dragging = False
            self.setText(_t("Load an image in Siril", "Wczytaj obraz w Siril"))

        def set_thumb(self, rgb, scale):
            h, w = rgb.shape[:2]
            self.pix = QPixmap.fromImage(QImage(rgb.data, w, h, 3 * w, QImage.Format.Format_RGB888).copy())
            self.scale = scale
            self.update()

        def _origin(self):
            return QPointF((self.width() - self.pix.width()) / 2, (self.height() - self.pix.height()) / 2)

        def paintEvent(self, ev):
            if not self.pix:
                return super().paintEvent(ev)
            p = QPainter(self)
            o = self._origin()
            p.drawPixmap(o, self.pix)
            if self.rect_img:
                x, y, w, h = [v * self.scale for v in self.rect_img]
                r = QRectF(o.x() + x, o.y() + y, w, h).intersected(QRectF(o, QPointF(o.x() + self.pix.width(),
                                                                                    o.y() + self.pix.height())))
                p.fillRect(r, QColor(217, 119, 87, 40))
                p.setPen(QPen(QColor("#d97757"), 2)); p.drawRect(r)
            p.end()

        def _img_point(self, pos):
            o = self._origin()
            return (pos.x() - o.x()) / self.scale, (pos.y() - o.y()) / self.scale

        def mousePressEvent(self, ev):
            if self.pix and ev.button() == Qt.MouseButton.LeftButton:
                self.dragging = True
                self.setCursor(Qt.CursorShape.ClosedHandCursor)
                self._pan_to(ev.position())

        def mouseMoveEvent(self, ev):
            if self.dragging:
                self._pan_to(ev.position())
            elif self.pix:
                self.setCursor(Qt.CursorShape.OpenHandCursor)

        def mouseReleaseEvent(self, ev):
            self.dragging = False
            self.setCursor(Qt.CursorShape.OpenHandCursor)

        def _pan_to(self, pos):
            if not link.view_size:
                return
            cx, cy = self._img_point(pos)
            if self.rect_img:      # move rectangle immediately for snappy feedback
                x, y, w, h = self.rect_img
                self.rect_img = (cx - w / 2, cy - h / 2, w, h); self.update()
            with contextlib.suppress(Exception):
                link.center_on(cx, cy)

        def wheelEvent(self, ev):
            if not (self.pix and link.view_size):
                return
            f = 1.25 if ev.angleDelta().y() > 0 else 0.8
            cx, cy = self._img_point(ev.position())
            with contextlib.suppress(Exception):
                _, _, z = link.call("get_siril_panzoom")
                link.center_on(cx, cy, max(0.02, min(z * f, 32.0)))

    class Cockpit(QWidget):
        def __init__(self):
            super().__init__(None, Qt.WindowType.Window | Qt.WindowType.WindowStaysOnTopHint)
            self.setWindowTitle(f"Nerd Astro Cockpit {VERSION}")
            self.setStyleSheet(STYLE)
            self.resize(380, 720)
            v = QVBoxLayout(self); v.setContentsMargins(8, 8, 8, 8); v.setSpacing(6)
            top = QHBoxLayout()
            t = QLabel("✦ Nerd Astro Cockpit"); t.setObjectName("title"); top.addWidget(t); top.addStretch(1)
            self.lang = QComboBox(); self.lang.setToolTip("Language / Język")
            for code, name in LANGUAGES:
                self.lang.addItem(name, code)
            self.lang.setCurrentIndex([c for c, _n in LANGUAGES].index(LANG))
            self.lang.currentIndexChanged.connect(self.change_lang)
            top.addWidget(self.lang)
            self.pin = QCheckBox(_t("on top", "na wierzchu")); self.pin.setChecked(True); self.pin.toggled.connect(self.toggle_top)
            top.addWidget(self.pin)
            v.addLayout(top)

            # navigator
            self.nav = Navigator(); v.addWidget(self.nav)
            self.nav_info = QLabel(""); self.nav_info.setObjectName("muted"); v.addWidget(self.nav_info)
            zrow = QHBoxLayout()
            for lab, z in [(_t("Fit", "Dopasuj"), ZOOM_FIT), ("25%", .25), ("50%", .5), ("100%", 1.0), ("200%", 2.0), ("400%", 4.0)]:
                b = QPushButton(lab); b.clicked.connect(lambda _=False, zz=z: self.set_zoom(zz)); zrow.addWidget(b)
            v.addLayout(zrow)

            # display mode
            drow = QHBoxLayout(); self.stf_group = QButtonGroup(self); self.stf_group.setExclusive(True)
            for lab, name in STF_MODES:
                b = QPushButton(lab); b.setCheckable(True); self.stf_group.addButton(b)
                b.clicked.connect(lambda _=False, n=name: self.set_stf(n)); drow.addWidget(b)
            v.addLayout(drow)
            lrow = QHBoxLayout()
            self.linked = QCheckBox(_t("Link channels", "Łącz kanały (linked)")); self.linked.toggled.connect(self.set_linked)
            lrow.addWidget(self.linked); lrow.addStretch(1)
            b = QPushButton(_t("⟳ Refresh", "⟳ Odśwież")); b.setToolTip(_t("Refresh the thumbnail and measure the Siril window", "Odśwież miniaturę i zmierz okno Siril")); b.clicked.connect(self.refresh)
            lrow.addWidget(b)
            v.addLayout(lrow)

            tabs = QTabWidget(); v.addWidget(tabs, 1)
            tabs.addTab(self._palette_tab(), _t("Commands", "Komendy"))
            tabs.addTab(self._dirs_tab(), _t("Folders", "Katalogi"))
            tabs.addTab(self._plugins_tab(), _t("Plugins", "Pluginy"))
            tabs.addTab(self._shortcuts_tab(), _t("Shortcuts", "Skróty"))

            self.status = QLabel(""); self.status.setObjectName("muted"); self.status.setWordWrap(True)
            v.addWidget(self.status)

            self.poller = Poller(); self.poller.state.connect(self.on_state); self.poller.start()
            QTimer.singleShot(300, self.init_display_state)

        # ---- display ---------------------------------------------------- #
        def change_lang(self, _i):
            set_lang(self.lang.currentData())
            QMessageBox.information(self, "Nerd Astro", "Language saved. Reopen the window to apply it.\n"
                                    "Język zapisany. Otwórz okno ponownie, żeby go zastosować.")

        def toggle_top(self, on):
            self.setWindowFlag(Qt.WindowType.WindowStaysOnTopHint, on); self.show()

        def init_display_state(self):
            with contextlib.suppress(Exception):
                mode = int(link.call("get_siril_stf"))
                names = [n for _, n in STF_MODES]
                for i, b in enumerate(self.stf_group.buttons()):
                    b.setChecked(getattr(s.STFType, names[i]) == mode)
            with contextlib.suppress(Exception):
                self.linked.blockSignals(True); self.linked.setChecked(bool(link.call("get_siril_stf_linked")))
                self.linked.blockSignals(False)

        def set_stf(self, name):
            try:
                link.call("set_siril_stf", getattr(s.STFType, name))
                QTimer.singleShot(400, self.refresh_thumb)
            except Exception as e:
                self.status.setText(f"⚠ {e}")

        def set_linked(self, on):
            with contextlib.suppress(Exception):
                link.call("set_siril_stf_linked", bool(on))
                QTimer.singleShot(400, self.refresh_thumb)

        def set_zoom(self, z):
            try:
                if z == ZOOM_FIT or not link.view_size or not self.nav.rect_img:
                    link.call("set_siril_zoom", z)
                else:
                    x, y, w, h = self.nav.rect_img      # keep the current centre
                    link.center_on(x + w / 2, y + h / 2, z)
            except Exception as e:
                self.status.setText(f"⚠ {e}")

        def refresh(self):
            self.refresh_thumb()
            try:
                vw, vh = link.calibrate_view()
                self.status.setText(_t(f"Siril image view: {vw:.0f}×{vh:.0f} px.", f"Okno obrazu Siril: {vw:.0f}×{vh:.0f} px."))
            except Exception as e:
                self.status.setText(_t(f"⚠ Could not measure the Siril window: {e}", f"⚠ Nie udało się zmierzyć okna Siril: {e}"))

        def refresh_thumb(self):
            try:
                if link.call("is_image_loaded"):
                    rgb, sc = link.thumbnail()
                    self.nav.set_thumb(rgb, sc)
            except Exception as e:
                self.status.setText(f"⚠ {e}")

        def on_state(self, st):
            if st.get("error"):
                self.status.setText("⚠ " + st["error"]); return
            if st.get("wd") and st["wd"] not in cfg["recent_dirs"][:1]:
                self.remember_dir(st["wd"])
            if not st["image"]:
                self.nav.pix = None; self.nav.setText(_t("Load an image in Siril", "Wczytaj obraz w Siril")); self.nav_info.setText("")
                return
            if st.get("new_image"):
                self.refresh()
            self.nav.rect_img = st.get("rect")
            if not self.nav.dragging:
                self.nav.update()
            w, h = st["dims"]; z = st.get("zoom") or 0
            self.nav_info.setText(_t(f"{os.path.basename(st.get('file') or '')} · {w}×{h} · zoom {z * 100:.0f}% · drag the rectangle to pan", f"{os.path.basename(st.get('file') or '')} · {w}×{h} · powiększenie "
                                  f"{z * 100:.0f}% · przeciągnij prostokąt, żeby przesunąć"))

        # ---- command palette -------------------------------------------- #
        def _palette_tab(self):
            w = QWidget(); v = QVBoxLayout(w); v.setContentsMargins(4, 4, 4, 4)
            self.search = QLineEdit(); self.search.setPlaceholderText(_t("Search commands… (e.g. stack, crop, ght)", "Szukaj komendy… (np. stack, crop, ght)"))
            self.search.textChanged.connect(self.filter_cmds)
            self.cmd_list = QListWidget(); self.cmd_list.currentTextChanged.connect(self.show_help)
            self.help_view = QTextBrowser(); self.help_view.setMaximumHeight(130)
            self.cmd_edit = QLineEdit(); self.cmd_edit.setPlaceholderText(_t("Command with parameters. Enter runs it.", "Komenda z parametrami. Enter uruchamia."))
            self.cmd_edit.returnPressed.connect(self.run_cmd)
            run = QPushButton(_t("Run", "Uruchom")); run.clicked.connect(self.run_cmd)
            row = QHBoxLayout(); row.addWidget(self.cmd_edit, 1); row.addWidget(run)
            v.addWidget(self.search); v.addWidget(self.cmd_list, 1); v.addWidget(self.help_view); v.addLayout(row)
            self.all_cmds = []
            self.help_cache = {}
            QTimer.singleShot(800, self.load_cmds)
            return w

        def load_cmds(self):
            try:
                out, _ = link.capture_log("help")
                self.all_cmds = sorted(parse_help_list(out))
            except Exception:
                self.all_cmds = []
            if not self.all_cmds:
                self.all_cmds = sorted("""load save savetif savejpg cd convert calibrate register stack seqsubsky subsky
                    crop rotate mirrorx mirrory resample binxy autostretch asinh ght invght mtf linstretch satu scnr
                    rmgreen pcc spcc platesolve seqplatesolve denoise rl wiener starnet findstar psf stat bg bgnoise
                    histo clahe wavelet unsharp gauss fixbanding cosme find_hot find_cosme merge pm offset fmul
                    neg ccm icc_convert_to undo redo help""".split())
            self.filter_cmds(self.search.text())

        def filter_cmds(self, text):
            q = text.strip().lower()
            self.cmd_list.clear()
            self.cmd_list.addItems([c for c in self.all_cmds if q in c] if q else self.all_cmds)

        def show_help(self, cmd):
            if not cmd:
                return
            self.cmd_edit.setText(cmd + " ")
            if cmd not in self.help_cache:
                try:
                    out, _ = link.capture_log(f"help {cmd}")
                    lines = [l.split(": ", 1)[-1] if l[:2].isdigit() else l for l in out.splitlines()]
                    self.help_cache[cmd] = "\n".join(lines).strip() or _t("(no description)", "(brak opisu)")
                except Exception as e:
                    self.help_cache[cmd] = _t(f"(could not fetch the help text: {e})", f"(nie udało się pobrać opisu: {e})")
            self.help_view.setPlainText(self.help_cache[cmd])

        def run_cmd(self):
            c = self.cmd_edit.text().strip()
            if not c:
                return
            try:
                out, err = link.capture_log(c)
                self.help_view.setPlainText((f"⚠ {err}\n\n" if err else "✓ ") + out.strip()[-3000:])
                QTimer.singleShot(500, self.refresh_thumb)
            except Exception as e:
                self.help_view.setPlainText(f"⚠ {e}")

        # ---- recent dirs ------------------------------------------------ #
        def _dirs_tab(self):
            w = QWidget(); v = QVBoxLayout(w); v.setContentsMargins(4, 4, 4, 4)
            self.dir_list = QListWidget(); self.dir_list.itemDoubleClicked.connect(lambda it: self.cd(it.text()))
            v.addWidget(QLabel(_t("Double-click to set Siril's working directory:", "Dwuklik, żeby ustawić katalog roboczy Siril:"))); v.addWidget(self.dir_list, 1)
            row = QHBoxLayout()
            b = QPushButton(_t("Choose folder…", "Wybierz katalog…")); b.clicked.connect(self.pick_dir); row.addWidget(b)
            b = QPushButton(_t("Show in file manager", "Otwórz w Finderze")); b.clicked.connect(self.open_wd); row.addWidget(b)
            v.addLayout(row)
            self.fill_dirs()
            return w

        def fill_dirs(self):
            self.dir_list.clear(); self.dir_list.addItems(cfg["recent_dirs"])

        def remember_dir(self, d):
            if not d or not os.path.isdir(d):
                return
            lst = [x for x in cfg["recent_dirs"] if x != d]
            cfg["recent_dirs"] = [d] + lst[:14]
            with contextlib.suppress(Exception):
                save_cfg(siril, cfg)
            self.fill_dirs()

        def cd(self, d):
            out, err = link.capture_log(f'cd "{d}"')
            self.status.setText(f"⚠ {err}" if err else _t(f"Working directory: {d}", f"Katalog roboczy: {d}"))

        def pick_dir(self):
            d = QFileDialog.getExistingDirectory(self, _t("Working directory", "Katalog roboczy"), cfg["recent_dirs"][0] if cfg["recent_dirs"] else os.path.expanduser("~"))
            if d:
                self.cd(d)

        def open_wd(self):
            from PyQt6.QtGui import QDesktopServices
            from PyQt6.QtCore import QUrl
            with contextlib.suppress(Exception):
                QDesktopServices.openUrl(QUrl.fromLocalFile(link.call("get_siril_wd")))

        # ---- plugins ---------------------------------------------------- #
        def _plugins_tab(self):
            w = QWidget(); g = QGridLayout(w); g.setContentsMargins(4, 4, 4, 4)
            g.setAlignment(Qt.AlignmentFlag.AlignTop)
            for i, (lab, script, arg, tip) in enumerate(PLUGINS):
                b = QPushButton(lab); b.setToolTip(tip)
                b.clicked.connect(lambda _=False, sc=script, a=arg: self.launch(sc, a))
                d = QLabel(tip); d.setObjectName("muted")
                g.addWidget(b, i, 0); g.addWidget(d, i, 1)
            return w

        def launch(self, script, arg):
            out, err = link.capture_log(f"pyscript {script} {arg}")
            if err:
                QMessageBox.information(self, "Plugin", _t(f"Could not start {script} from the panel ({err}).\nRun it from Siril's Scripts menu.", f"Nie udało się uruchomić {script} z panelu ({err}).\n"
                                        f"Uruchom go z menu Scripts w Siril."))
            else:
                self.status.setText(_t(f"Started {script}", f"Uruchomiono {script}"))

        # ---- shortcuts --------------------------------------------------- #
        def _shortcuts_tab(self):
            w = QTextBrowser()
            html = "<table cellpadding='4'>" + "".join(
                f"<tr><td style='color:#d97757'>{a}</td><td>{b}</td></tr>" for a, b in SHORTCUTS) + "</table>"
            w.setHtml(html)
            return w

        def closeEvent(self, ev):
            self.poller.running = False
            self.poller.wait(1500)
            ev.accept()

    w = Cockpit()
    w.show()
    app.exec()


def selftest(siril):
    """Automatic navigator test inside the real Siril window. Writes a report to selftest.txt."""
    rep = []
    def out(msg):
        rep.append(msg)
        with contextlib.suppress(Exception):
            siril.log("Cockpit test: " + msg, s.LogColor.BLUE)
    path = os.path.join(os.path.dirname(config_path(siril)), "selftest.txt")
    link = SirilLink(siril)
    with contextlib.suppress(OSError):
        with open(path, "w") as f:
            f.write(f"started {time.strftime('%Y-%m-%d %H:%M:%S')} (no further lines = the test was interrupted)\n")
    out("started")
    try:
        if not siril.is_image_loaded():
            out("NO IMAGE - load a picture in Siril and run the test again."); return
        w, h = link.image_dims()
        pz0 = siril.get_siril_panzoom()
        out(f"image {w}x{h}, panzoom at start = {tuple(round(v, 3) for v in pz0)}")
        t0 = time.time(); vs = link.calibrate_view()
        pz1 = siril.get_siril_panzoom()
        out(f"image view size = {vs[0]:.0f}x{vs[1]:.0f} px ({(time.time()-t0)*1000:.0f} ms); "
            f"view restored: {'YES' if max(abs(a-b) for a, b in zip(pz0, pz1)) < 1e-3 else 'NO ' + str(pz1)}")
        ok = 50 < vs[0] < 10000 and 50 < vs[1] < 10000
        out(f"size plausible: {'YES' if ok else 'NO'}")
        worst = 0.0
        for z in (0.25, 1.0, 4.0):
            for fx, fy in ((0.5, 0.5), (0.15, 0.2), (0.85, 0.8)):
                cx, cy = w * fx, h * fy
                link.center_on(cx, cy, z)
                time.sleep(0.15)
                rect, zz = link.visible_rect()
                ex = rect[0] + rect[2] / 2 - cx; ey = rect[1] + rect[3] / 2 - cy
                err = (ex * ex + ey * ey) ** 0.5 * zz          # error in screen px
                worst = max(worst, err)
                out(f"zoom {z*100:.0f}% target ({cx:.0f},{cy:.0f}) -> zoom read back {zz*100:.1f}%, "
                    f"visible rect x={rect[0]:.0f} y={rect[1]:.0f} {rect[2]:.0f}x{rect[3]:.0f}, error {err:.1f} screen px")
        out(f"set/get consistency: {'OK' if worst < 3 else 'FAIL'} (worst {worst:.1f} px)")
        # visual check: centre the brightest compact spot at 400% and ask the user
        rgb, sc = link.thumbnail()
        lum = cv2.GaussianBlur(rgb.mean(axis=2).astype(np.float32), (3, 3), 0)
        y, x = np.unravel_index(int(np.argmax(lum)), lum.shape)
        sx, sy = x / sc, y / sc
        link.center_on(sx, sy, 4.0)
        siril.overlay_clear_polygons()
        with contextlib.suppress(Exception):
            siril.overlay_add_polygon(s.Polygon.from_rectangle((int(sx - 30), int(sy - 30), 60, 60),
                                                               color=0xFF00FFFF, fill=False))
        out(f"brightest spot ({sx:.0f},{sy:.0f}) centred at 400% and outlined")
        s.ensure_installed("PyQt6")
        from PyQt6.QtWidgets import QApplication, QMessageBox
        app = QApplication.instance() or QApplication(sys.argv)
        box = QMessageBox(QMessageBox.Icon.Question, "Nerd Astro Cockpit · test",
                          _t("Look at the Siril window (400%).\n\nIs the bright spot in the pink square roughly in the CENTRE of the image view?", "Spójrz na okno Siril (400%).\n\nCzy jasny punkt w różowym kwadracie jest "
                          "mniej więcej na ŚRODKU okna obrazu?"))
        box.addButton(_t("Yes, centred", "Tak, na środku"), QMessageBox.ButtonRole.YesRole)
        no = box.addButton(_t("No / elsewhere", "Nie / gdzie indziej"), QMessageBox.ButtonRole.NoRole)
        box.addButton(_t("No square visible", "Kwadratu nie widać"), QMessageBox.ButtonRole.RejectRole)
        box.setWindowFlag(__import__("PyQt6.QtCore", fromlist=["Qt"]).Qt.WindowType.WindowStaysOnTopHint, True)
        box.exec()
        out(f"visual check: {box.clickedButton().text()}")
        with contextlib.suppress(Exception):
            siril.overlay_clear_polygons()
        siril.set_siril_zoom(pz0[2]); siril.set_siril_pan(pz0[0], pz0[1])
        out("view restored to the state before the test")
    except Exception as e:
        import traceback
        out("EXCEPTION: " + repr(e)); rep.append(traceback.format_exc())
    finally:
        with open(path, "w") as f:
            f.write("\n".join(rep) + "\n")
        with contextlib.suppress(Exception):
            siril.log(f"Cockpit test: report saved to {path}", s.LogColor.GREEN)


def main():
    siril = s.SirilInterface()
    try:
        siril.connect()
    except s.SirilConnectionError:
        print(_t("Could not connect to Siril.", "Nie udało się połączyć z Siril."))
        return
    try:
        if "-probe" in sys.argv and siril.is_headless():
            siril.log(_t("Cockpit probe: Siril runs without a window (siril-cli); zoom and pan only exist in the GUI. Run -probe in the normal Siril console.", "Cockpit probe: Siril działa bez okna (siril-cli), a powiększenie i przesuwanie "
                      "istnieją tylko w oknie. Uruchom -probe w konsoli zwykłego Siril."), s.LogColor.SALMON)
        elif siril.is_cli() and "-probe" in sys.argv:
            # diagnostics: how this Siril version reports pan/zoom (helps if the navigator moves the wrong way)
            link = SirilLink(siril)
            pz = siril.get_siril_panzoom()
            vs = link.calibrate_view() if siril.is_image_loaded() else None
            siril.log(f"Cockpit probe: panzoom={pz} view_size={vs} image={link.image_dims() if vs else None}",
                      s.LogColor.BLUE)
        elif siril.is_headless():
            print(__doc__)
        elif "-selftest" in sys.argv:
            selftest(siril)
        else:
            gui_main(siril)
    finally:
        with contextlib.suppress(Exception):
            siril.disconnect()


if __name__ == "__main__":
    main()
