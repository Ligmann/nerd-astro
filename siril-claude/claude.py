# Claude Assistant for Siril
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Version 1.0.0
"""
Claude Assistant for Siril
==========================

AI assistant (Claude, Anthropic) with full access to Siril: it runs any Siril
command, reads image/sequence statistics, measures stars, looks at the image
(autostretched preview) and helps with processing and quality evaluation.

Two ways to use it
------------------
1. Scripts menu -> "claude"  : chat window (PyQt6).
2. Siril console (pyscript)  :
       pyscript claude.py oceń to zdjęcie i zaproponuj dalszą obróbkę
       pyscript claude.py -new            (start a new conversation)
       pyscript claude.py -gui            (open the chat window)
       pyscript claude.py -key sk-ant-... (save API key)
       pyscript claude.py -model claude-opus-5-5
       pyscript claude.py -effort high    (low|medium|high|xhigh|max)
       pyscript claude.py -confirm on|off (ask before each Siril command, GUI only)
       pyscript claude.py -python on|off  (allow Claude to run Python code)
       pyscript claude.py -backend auto|claude_code|api
       pyscript claude.py -status

The console and the window share one conversation, so you can continue in
either. Answers from the console mode are printed in the Siril log.

Backends:
- claude_code : uses your Claude Code login (Claude.ai Pro/Max subscription),
                no API key needed. Siril tools are exposed to it over a local MCP bridge.
- api         : Anthropic API key (ANTHROPIC_API_KEY, -key, or settings dialog).
- auto        : api if a key is set, otherwise Claude Code if installed.
"""

import sys
import os
import io
import json
import base64
import contextlib
import threading
import traceback
import fnmatch
import time

import sirilpy as s
s.ensure_installed("anthropic", "opencv-python")

import numpy as np
import cv2
import anthropic

VERSION = "1.0.0"
DEFAULT_CONFIG = {
    "model": "claude-opus-5-5",
    "effort": "high",
    "api_key": "",
    "confirm_commands": False,
    "allow_python": True,
    "max_image_px": 1568,
    "max_tool_loops": 40,
    "backend": "auto",        # auto | claude_code | api
    "cc_model": "",           # model for Claude Code backend ("" = its default)
    "claude_path": "",
}
BETAS = ["server-side-fallback-2026-07-01", "thinking-display-updates-2026-08-18"]

SYSTEM_PROMPT = """You are an expert astrophotography image-processing assistant embedded in Siril 1.4 \
(the astronomical image processing program). You are connected to the user's running Siril instance and \
have full access to it through tools: you can run any Siril command, read statistics, FITS headers, \
sequence registration data, measure stars, look at an autostretched preview of the image, list files \
and (if enabled) run Python code against the sirilpy API.

How to work:
- Reply in the user's language (usually Polish). Be concrete and practical.
- Before changing anything, inspect: siril_status, then image_stats / analyze_stars / analyze_background / \
view_image or sequence_info as relevant. Base your evaluation on measured numbers, not guesses.
- Run Siril commands with siril_command exactly as they would be typed in the Siril console \
(e.g. "cd /path", "convert light -out=../process", "seqplatesolve", "register r_pp_light", \
"stack r_pp_light rej 3 3 -norm=addscale -output_norm -32b", "subsky -rbf", "spcc", "autostretch", \
"ght -D=2.0 -B=0", "savetif result"). If you are not sure of a command's syntax, run \
siril_command("help <command>") first and read the output. Never invent options.
- Every command's log output is returned to you; read it and check for errors before continuing.
- Processing changes the image in memory; Siril keeps undo history (command "undo" is not available, \
but the user can undo in the GUI; via Python you can call siril.undo()). Save important intermediate \
results under new file names, never overwrite the user's original data (lights, darks, flats, biases) \
and never delete files unless the user explicitly asks.
- Linear vs. non-linear matters: do background extraction, colour calibration (pcc/spcc), deconvolution \
and noise reduction decisions while data is linear; stretch afterwards. Tell the user which stage the \
image is in.
- When evaluating quality, cover: SNR/background noise, gradients and background uniformity, \
star FWHM (px and arcsec when available), roundness/elongation and its variation across the field \
(tilt, coma, guiding), saturation/clipping, colour balance, and for sequences which frames to reject \
and why. Give a short verdict plus prioritised next steps.
- Long multi-step pipelines: say what you are about to do, then do it step by step, verifying results.
- Keep answers readable in a narrow window: short paragraphs and lists, no wide tables.
"""

# --------------------------------------------------------------------------- #
# Tool definitions
# --------------------------------------------------------------------------- #

def _schema(props=None, required=None):
    return {"type": "object", "properties": props or {}, "required": required or [],
            "additionalProperties": False}

TOOLS = [
    {"name": "siril_command",
     "description": "Run one or more Siril commands (one per line), exactly as typed in the Siril console. "
                    "Execution stops at the first failing command. Returns the status and the new Siril "
                    "log output produced by the commands. Use 'help <cmd>' to read a command's syntax.",
     "input_schema": _schema({"command": {"type": "string", "description": "Siril command line(s)"}},
                             ["command"])},
    {"name": "siril_status",
     "description": "Current Siril state: working directory, loaded image (file, size, channels, bit depth) "
                    "or sequence (name, frames, selected), and the image files in the working directory.",
     "input_schema": _schema()},
    {"name": "image_stats",
     "description": "Per-channel statistics of the loaded image (mean, median, sigma, MAD, bgnoise, min, max, "
                    "ngoodpix) plus derived SNR-like indicators and clipping fractions.",
     "input_schema": _schema()},
    {"name": "image_header",
     "description": "FITS header and processing history of the loaded image.",
     "input_schema": _schema()},
    {"name": "analyze_stars",
     "description": "Detect/model stars in the loaded image and summarise: count, FWHM (px and arcsec), "
                    "roundness, saturated stars, and FWHM/roundness per 3x3 zone of the field "
                    "(to detect tilt, coma, curvature, guiding errors).",
     "input_schema": _schema({"channel": {"type": "integer", "description": "0=R/mono, 1=G, 2=B (optional)"}})},
    {"name": "analyze_background",
     "description": "Measure background uniformity of the loaded image on a grid (robust median per cell, "
                    "per channel): gradient strength, direction, and colour cast of the background.",
     "input_schema": _schema({"grid": {"type": "integer", "description": "Grid size, default 5"}})},
    {"name": "view_image",
     "description": "Look at the loaded image as an autostretched preview (as Siril displays it). Optionally "
                    "crop a region [x, y, w, h] in image pixel coordinates (x,y = top-left as displayed) "
                    "to inspect detail at 1:1, e.g. star shapes in corners.",
     "input_schema": _schema({
         "region": {"type": "array", "items": {"type": "integer"}, "description": "[x, y, w, h], optional"},
         "linked": {"type": "boolean", "description": "Linked autostretch (default false)"}})},
    {"name": "sequence_info",
     "description": "Loaded sequence: per-frame inclusion, date, FWHM, weighted FWHM, roundness, quality, "
                    "background level and star count (after registration), plus summary statistics and "
                    "outliers. Use to decide which frames to reject.",
     "input_schema": _schema({"max_frames": {"type": "integer", "description": "Max rows listed (default 400)"}})},
    {"name": "list_files",
     "description": "List files in a directory (default: Siril working directory) with sizes.",
     "input_schema": _schema({"path": {"type": "string"},
                              "pattern": {"type": "string", "description": "glob, e.g. *.fit"}})},
    {"name": "read_log",
     "description": "Return the last N lines of the Siril log (default 80).",
     "input_schema": _schema({"lines": {"type": "integer"}})},
    {"name": "run_python",
     "description": "Execute Python code inside this plugin with full sirilpy access. Available names: "
                    "siril (connected sirilpy.SirilInterface), s (sirilpy module), np (numpy), cv2. "
                    "Use print() for output. Use for things no Siril command can do (custom measurements, "
                    "pixel math in numpy, siril.get_image_pixeldata()/set_image_pixeldata(), overlays...). "
                    "Call siril.undo_save_state('description') before modifying pixels.",
     "input_schema": _schema({"code": {"type": "string"}}, ["code"])},
]


# --------------------------------------------------------------------------- #
# Config / history persistence
# --------------------------------------------------------------------------- #

class Store:
    def __init__(self, siril):
        try:
            base = siril.get_siril_configdir()
        except Exception:
            base = os.path.expanduser("~/.siril")
        self.dir = os.path.join(base, "claude-assistant")
        os.makedirs(self.dir, exist_ok=True)
        self.cfg_path = os.path.join(self.dir, "config.json")
        self.hist_path = os.path.join(self.dir, "history.json")
        self.session_path = os.path.join(self.dir, "cc_session.json")
        self.transcript_path = os.path.join(self.dir, "cc_transcript.json")

    def load_config(self):
        cfg = dict(DEFAULT_CONFIG)
        try:
            with open(self.cfg_path) as f:
                cfg.update(json.load(f))
        except FileNotFoundError:
            pass
        except Exception:
            pass
        return cfg

    def save_config(self, cfg):
        tmp = self.cfg_path + ".tmp"
        with open(tmp, "w") as f:
            json.dump(cfg, f, indent=2)
        os.chmod(tmp, 0o600)
        os.replace(tmp, self.cfg_path)

    def load_history(self):
        try:
            with open(self.hist_path) as f:
                return json.load(f)
        except Exception:
            return []

    def save_history(self, history):
        tmp = self.hist_path + ".tmp"
        with open(tmp, "w") as f:
            json.dump(history, f)
        os.replace(tmp, self.hist_path)

    def reset_history(self):
        for p in (self.hist_path, self.session_path, self.transcript_path):
            with contextlib.suppress(FileNotFoundError):
                os.remove(p)

    def load_transcript(self):
        try:
            with open(self.transcript_path) as f:
                return json.load(f)
        except Exception:
            return []

    def add_transcript(self, role, **kw):
        tr = self.load_transcript()
        tr.append(dict(role=role, **kw))
        tmp = self.transcript_path + ".tmp"
        with open(tmp, "w") as f:
            json.dump(tr, f)
        os.replace(tmp, self.transcript_path)


# --------------------------------------------------------------------------- #
# Tool implementations
# --------------------------------------------------------------------------- #

def _f(x, n=5):
    try:
        return float(f"{float(x):.{n}g}")
    except Exception:
        return x


def _trunc(text, limit=12000):
    if len(text) <= limit:
        return text
    half = limit // 2
    return text[:half] + f"\n... [{len(text) - limit} characters cut] ...\n" + text[-half:]


class SirilTools:
    def __init__(self, siril, cfg, confirm=None, notify=None):
        self.siril = siril
        self.cfg = cfg
        self.confirm = confirm      # callable(str) -> bool, or None
        self.notify = notify or (lambda msg: None)
        self.py_ns = {"siril": siril, "s": s, "np": np, "cv2": cv2}

    # ---- helpers --------------------------------------------------------- #
    def _log_text(self):
        try:
            return self.siril.get_siril_log() or ""
        except Exception:
            return ""

    def _require_image(self):
        if not self.siril.is_image_loaded():
            raise RuntimeError("No single image is loaded in Siril (load one with 'load <file>').")

    def _dims(self):
        shape = tuple(self.siril.get_image_shape())
        return shape if len(shape) == 3 else (1,) + shape   # (channels, height, width)

    def _channels(self):
        return self._dims()[0]

    # ---- dispatcher -------------------------------------------------------- #
    def run(self, name, args):
        fn = getattr(self, "t_" + name, None)
        if fn is None:
            raise RuntimeError(f"Unknown tool {name}")
        return fn(**(args or {}))

    # ---- tools -------------------------------------------------------------- #
    def t_siril_command(self, command):
        lines = [l.strip() for l in command.splitlines() if l.strip() and not l.strip().startswith("#")]
        if not lines:
            return "No command given."
        if self.confirm and self.cfg.get("confirm_commands"):
            if not self.confirm("\n".join(lines)):
                return "The user declined to run: " + " | ".join(lines)
        out = []
        for line in lines:
            before = self._log_text()
            status = "OK"
            try:
                self.siril.cmd(line)
            except s.CommandError as e:
                status = f"FAILED: {e}"
            except s.SirilError as e:
                status = f"ERROR: {e}"
            after = self._log_text()
            new = after[len(before):] if after.startswith(before[:2000]) and len(after) >= len(before) \
                else "\n".join(after.splitlines()[-40:])
            out.append(f"$ {line}\nstatus: {status}\nlog:\n{new.strip() or '(no log output)'}")
            if status != "OK":
                break
        return _trunc("\n\n".join(out))

    def t_siril_status(self):
        si = self.siril
        info = {}
        with contextlib.suppress(Exception):
            info["working_directory"] = si.get_siril_wd()
        info["image_loaded"] = bool(si.is_image_loaded())
        info["sequence_loaded"] = bool(si.is_sequence_loaded())
        if info["image_loaded"]:
            with contextlib.suppress(Exception):
                info["image_file"] = si.get_image_filename()
            with contextlib.suppress(Exception):
                c, h, w = self._dims()
                info["image_size"] = {"channels": c, "height": h, "width": w}
            with contextlib.suppress(Exception):
                fit = si.get_image(with_pixels=False)
                info["bitpix"] = getattr(fit, "bitpix", None)
                kw = getattr(fit, "keywords", None)
                if kw is not None:
                    for k in ("exposure", "livetime", "stackcnt", "focal_length", "pixel_size_x",
                              "binning_x", "gain", "offset", "filter", "object", "instrume",
                              "telescop", "date_obs", "bayer_pattern", "ccd_temp"):
                        v = getattr(kw, k, None)
                        if v not in (None, "", 0, 0.0):
                            info.setdefault("keywords", {})[k] = str(v)
            with contextlib.suppress(Exception):
                hist = si.get_image_history() or []
                info["history_entries"] = len(hist)
                info["last_history"] = hist[-5:]
        if info["sequence_loaded"]:
            with contextlib.suppress(Exception):
                seq = si.get_seq()
                info["sequence"] = {"name": seq.seqname, "frames": seq.number, "selected": seq.selnum,
                                    "layers": seq.nb_layers, "width": seq.rx, "height": seq.ry,
                                    "reference_image": seq.reference_image, "current": seq.current,
                                    "type": str(seq.type)}
        wd = info.get("working_directory")
        if wd and os.path.isdir(wd):
            exts = (".fit", ".fits", ".fts", ".fz", ".seq", ".ser", ".tif", ".tiff", ".png", ".jpg",
                    ".cr2", ".cr3", ".nef", ".arw", ".raf", ".dng", ".xisf", ".ssf")
            files = sorted(os.listdir(wd))
            imgs = [f for f in files if f.lower().endswith(exts)]
            info["wd_image_files"] = imgs[:60] + ([f"... +{len(imgs) - 60} more"] if len(imgs) > 60 else [])
            info["wd_subdirectories"] = [f for f in files if os.path.isdir(os.path.join(wd, f))][:40]
        return json.dumps(info, indent=1, default=str)

    def t_image_stats(self):
        self._require_image()
        names = ["R", "G", "B"] if self._channels() == 3 else ["mono"]
        res = {}
        for ch, nm in enumerate(names):
            st = self.siril.get_image_stats(ch)
            if st is None:
                continue
            d = {k: _f(getattr(st, k)) for k in ("mean", "median", "sigma", "avgDev", "mad", "sqrtbwmv",
                                                  "location", "scale", "min", "max", "bgnoise")}
            d["ngoodpix"] = st.ngoodpix
            d["total"] = st.total
            if st.bgnoise:
                d["median_over_bgnoise"] = _f(st.median / st.bgnoise, 4)
            res[nm] = d
        # clipping fractions from real data
        with contextlib.suppress(Exception):
            data = self.siril.get_image_pixeldata()
            arr = np.asarray(data)
            if arr.dtype == np.uint16:
                arr = arr.astype(np.float32) / 65535.0
            arr = arr.reshape((-1,) + arr.shape[-2:]) if arr.ndim == 3 else arr[None]
            for ch, nm in enumerate(names):
                a = arr[ch]
                res[nm]["frac_clipped_low(<=0)"] = _f(np.mean(a <= 0.0), 3)
                res[nm]["frac_clipped_high(>=0.999)"] = _f(np.mean(a >= 0.999), 3)
        res["note"] = "Values are in [0,1] for 32-bit images, [0,65535] for 16-bit (stats from Siril)."
        return json.dumps(res, indent=1)

    def t_image_header(self):
        self._require_image()
        hdr = self.siril.get_image_fits_header() or ""
        hist = []
        with contextlib.suppress(Exception):
            hist = self.siril.get_image_history() or []
        return _trunc("FITS HEADER:\n" + hdr + "\n\nHISTORY:\n" + "\n".join(hist))

    def t_analyze_stars(self, channel=None):
        self._require_image()
        self.notify("Mierzę gwiazdy...")
        stars = self.siril.get_image_stars(channel) if channel is not None else self.siril.get_image_stars()
        if not stars:
            return "No stars detected."
        c, h, w = self._dims()
        fx = np.array([st.fwhmx for st in stars], float)
        fy = np.array([st.fwhmy for st in stars], float)
        fxa = np.array([st.fwhmx_arcsec for st in stars], float)
        xs = np.array([st.xpos for st in stars], float)
        ys = np.array([st.ypos for st in stars], float)
        rnd = np.where(fx > 0, fy / np.maximum(fx, 1e-9), np.nan)
        sat = int(sum(1 for st in stars if st.has_saturated))
        ang = np.array([st.angle for st in stars], float)
        good = ~np.array([st.has_saturated for st in stars])
        res = {
            "stars": len(stars), "saturated": sat,
            "fwhm_px_median": _f(np.nanmedian(fx[good] if good.any() else fx), 4),
            "fwhm_px_p10_p90": [_f(np.nanpercentile(fx, 10), 4), _f(np.nanpercentile(fx, 90), 4)],
            "roundness_median(fwhmy/fwhmx)": _f(np.nanmedian(rnd), 3),
            "roundness_p10": _f(np.nanpercentile(rnd, 10), 3),
            "elongation_angle_median_deg": _f(np.nanmedian(ang), 3),
            "elongation_angle_spread_deg(std)": _f(np.nanstd(ang), 3),
            "profile": str(stars[0].profile),
        }
        if np.nanmax(fxa) > 0:
            res["fwhm_arcsec_median"] = _f(np.nanmedian(fxa[fxa > 0]), 4)
        zones = {}
        labels = [["top-left", "top", "top-right"], ["left", "center", "right"],
                  ["bottom-left", "bottom", "bottom-right"]]
        for zy in range(3):
            for zx in range(3):
                # Siril star ypos is in display orientation for sirilpy >=1.0; label as such
                m = (xs >= zx * w / 3) & (xs < (zx + 1) * w / 3) & (ys >= zy * h / 3) & (ys < (zy + 1) * h / 3)
                if m.sum() >= 3:
                    zones[labels[zy][zx]] = {"n": int(m.sum()), "fwhm_px": _f(np.nanmedian(fx[m]), 3),
                                             "roundness": _f(np.nanmedian(rnd[m]), 3)}
        res["zones_3x3"] = zones
        res["note"] = ("Zone labels assume star y coordinates in display orientation; if in doubt, "
                       "confirm visually with view_image regions.")
        return json.dumps(res, indent=1)

    def t_analyze_background(self, grid=5):
        self._require_image()
        grid = int(max(2, min(grid or 5, 12)))
        arr = np.asarray(self.siril.get_image_pixeldata(), dtype=np.float32)
        if arr.ndim == 2:
            arr = arr[None]
        arr = arr[:, ::-1, :]   # FITS bottom-up -> display top-down
        c, h, w = arr.shape
        names = ["R", "G", "B"] if c == 3 else ["mono"]
        out = {"grid": grid, "orientation": "row 0 = top of the displayed image"}
        meds = np.zeros((c, grid, grid), np.float32)
        for ch in range(c):
            for gy in range(grid):
                for gx in range(grid):
                    cell = arr[ch, gy * h // grid:(gy + 1) * h // grid, gx * w // grid:(gx + 1) * w // grid]
                    sub = cell[::4, ::4].ravel()
                    med = np.median(sub)
                    mad = np.median(np.abs(sub - med)) + 1e-12
                    bg = sub[sub < med + 2.5 * 1.4826 * mad]   # reject stars/nebula
                    meds[ch, gy, gx] = np.median(bg) if bg.size else med
        for ch, nm in enumerate(names):
            m = meds[ch]
            lo, hi, med = float(m.min()), float(m.max()), float(np.median(m))
            gyv, gxv = np.gradient(m)
            out[nm] = {
                "cell_medians": [[_f(v, 4) for v in row] for row in m],
                "min": _f(lo, 4), "max": _f(hi, 4),
                "gradient_peak_to_peak_pct_of_median": _f(100 * (hi - lo) / max(abs(med), 1e-9), 3),
                "brightest_cell": list(map(int, np.unravel_index(np.argmax(m), m.shape))),
                "darkest_cell": list(map(int, np.unravel_index(np.argmin(m), m.shape))),
                "mean_dx_dy": [_f(gxv.mean(), 3), _f(gyv.mean(), 3)],
            }
        if c == 3:
            bgs = [float(np.median(meds[ch])) for ch in range(3)]
            out["background_rgb_median"] = [_f(v, 4) for v in bgs]
            g = max(bgs[1], 1e-9)
            out["background_ratio_R/G,B/G"] = [_f(bgs[0] / g, 3), _f(bgs[2] / g, 3)]
        return json.dumps(out, indent=1)

    def t_view_image(self, region=None, linked=False):
        self._require_image()
        si = self.siril
        c, h, w = self._dims()
        shape = None
        if region:
            if len(region) != 4:
                raise RuntimeError("region must be [x, y, w, h]")
            x, y, rw, rh = [int(v) for v in region]
            x = max(0, min(x, w - 1)); y = max(0, min(y, h - 1))
            rw = max(1, min(rw, w - x)); rh = max(1, min(rh, h - y))
            # display y (top-down) -> FITS y (bottom-up)
            shape = [x, h - y - rh, rw, rh]
        data = si.get_image_pixeldata(shape=shape, preview=True, linked=bool(linked))
        arr = np.asarray(data)
        if arr.ndim == 3:
            arr = np.transpose(arr, (1, 2, 0))
            arr = arr[:, :, ::-1]          # RGB -> BGR for cv2
        arr = np.ascontiguousarray(arr[::-1])   # bottom-up -> top-down
        if arr.dtype != np.uint8:
            arr = np.clip(arr, 0, 255).astype(np.uint8)
        max_px = int(self.cfg.get("max_image_px", 1568))
        ih, iw = arr.shape[:2]
        scale = min(1.0, max_px / max(ih, iw))
        if scale < 1.0:
            arr = cv2.resize(arr, (max(1, int(iw * scale)), max(1, int(ih * scale))), interpolation=cv2.INTER_AREA)
        ok, buf = cv2.imencode(".jpg", arr, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
        if not ok:
            raise RuntimeError("JPEG encoding failed")
        desc = (f"Autostretched preview ({'linked' if linked else 'unlinked'}) of "
                f"{'region ' + str(region) if region else 'full image'}; image size {w}x{h}x{c}; "
                f"shown at scale {scale:.3f} ({arr.shape[1]}x{arr.shape[0]} px). Note: the stretch is "
                f"display-only and exaggerates noise/gradients of linear data.")
        return [{"type": "text", "text": desc},
                {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg",
                                             "data": base64.standard_b64encode(buf.tobytes()).decode()}}]

    def t_sequence_info(self, max_frames=400):
        if not self.siril.is_sequence_loaded():
            raise RuntimeError("No sequence loaded (use 'cd <dir>' and 'load_seq <name>' or 'convert').")
        seq = self.siril.get_seq()
        layer = None
        for L in ([1, 0, 2] if seq.nb_layers == 3 else [0]):
            if L < len(seq.regparam) and seq.regparam[L] and any(r and r.fwhm > 0 for r in seq.regparam[L]):
                layer = L
                break
        rows, fwhms, wf, rnd, bg, nst, qual = [], [], [], [], [], [], []
        for i in range(seq.number):
            im = seq.imgparam[i] if i < len(seq.imgparam) else None
            r = seq.regparam[layer][i] if layer is not None and i < len(seq.regparam[layer]) else None
            row = {"i": i, "file": im.filenum if im else i, "incl": bool(im.incl) if im else None}
            if im and im.date_obs:
                row["date"] = str(im.date_obs)
            if r and r.fwhm > 0:
                row.update(fwhm=_f(r.fwhm, 4), wfwhm=_f(r.weighted_fwhm, 4), round=_f(r.roundness, 3),
                           quality=_f(r.quality, 4), bg=_f(r.background_lvl, 4), stars=r.number_of_stars)
                fwhms.append(r.fwhm); wf.append(float(r.weighted_fwhm)); rnd.append(float(r.roundness))
                bg.append(float(r.background_lvl)); nst.append(r.number_of_stars); qual.append(r.quality)
            rows.append(row)
        out = {"name": seq.seqname, "frames": seq.number, "selected": seq.selnum,
               "reference_image": seq.reference_image, "registration_layer": layer}
        if fwhms:
            def summ(v):
                v = np.array(v, float)
                med = np.median(v); mad = 1.4826 * np.median(np.abs(v - med))
                return {"median": _f(med, 4), "min": _f(v.min(), 4), "max": _f(v.max(), 4), "robust_sigma": _f(mad, 3)}
            out["summary"] = {"fwhm": summ(fwhms), "wfwhm": summ(wf), "roundness": summ(rnd),
                              "background": summ(bg), "stars": summ(nst)}
            f = np.array(wf); med = np.median(f); mad = 1.4826 * np.median(np.abs(f - med)) + 1e-9
            st = np.array(nst, float); smed = np.median(st)
            out["suspect_frames(wfwhm>med+2.5σ or stars<50% median)"] = [
                rr["i"] for rr in rows if "wfwhm" in rr and (rr["wfwhm"] > med + 2.5 * mad or rr["stars"] < 0.5 * smed)]
        else:
            out["note"] = "No registration data yet: run 'register <seq>' (or 'seqfindstar') to get FWHM/roundness."
        out["frames_detail"] = rows[:int(max_frames or 400)]
        return _trunc(json.dumps(out, default=str), 30000)

    def t_list_files(self, path=None, pattern=None):
        path = os.path.expanduser(path or self.siril.get_siril_wd() or ".")
        if not os.path.isdir(path):
            raise RuntimeError(f"Not a directory: {path}")
        lines = [f"{path}:"]
        for name in sorted(os.listdir(path)):
            if pattern and not fnmatch.fnmatch(name.lower(), pattern.lower()):
                continue
            p = os.path.join(path, name)
            if os.path.isdir(p):
                lines.append(f"  [dir] {name}/")
            else:
                lines.append(f"  {name}  ({os.path.getsize(p) / 1e6:.1f} MB)")
        return _trunc("\n".join(lines))

    def t_read_log(self, lines=80):
        return _trunc("\n".join(self._log_text().splitlines()[-int(lines or 80):]))

    def t_run_python(self, code):
        if not self.cfg.get("allow_python", True):
            return "Python execution is disabled by the user (settings / -python off)."
        if self.confirm and self.cfg.get("confirm_commands"):
            if not self.confirm("Python:\n" + code):
                return "The user declined to run this Python code."
        buf = io.StringIO()
        try:
            with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(buf):
                exec(compile(code, "<claude>", "exec"), self.py_ns)
        except Exception:
            buf.write("\n" + traceback.format_exc())
        return _trunc(buf.getvalue() or "(no output)")


# --------------------------------------------------------------------------- #
# Agent loop
# --------------------------------------------------------------------------- #

class Agent:
    """Runs a conversation turn with tool use. UI callbacks:
       on_text(str), on_status(str), on_tool(name, input_dict)."""

    def __init__(self, siril, store, cfg, on_text, on_status, on_tool, confirm=None):
        self.siril, self.store, self.cfg = siril, store, cfg
        self.on_text, self.on_status, self.on_tool = on_text, on_status, on_tool
        self.tools = SirilTools(siril, cfg, confirm=confirm, notify=on_status)
        self.cancel = threading.Event()
        key = cfg.get("api_key") or None
        self.client = anthropic.Anthropic(api_key=key) if key else anthropic.Anthropic()

    def _tool_defs(self):
        return [t for t in TOOLS if t["name"] != "run_python" or self.cfg.get("allow_python", True)]

    def ask(self, user_text):
        history = self.store.load_history()
        new_block = {"type": "text", "text": user_text}
        if history and history[-1]["role"] == "user":
            # previous turn was interrupted after tool results: continue the same user turn
            history[-1]["content"].append(new_block)
        else:
            history.append({"role": "user", "content": [new_block]})
        self.store.save_history(history)
        for _ in range(int(self.cfg.get("max_tool_loops", 40))):
            if self.cancel.is_set():
                self.on_status("Przerwano.")
                break
            self.on_status("Claude myśli...")
            resp = self.client.beta.messages.create(
                model=self.cfg["model"],
                max_tokens=16000,
                system=SYSTEM_PROMPT,
                tools=self._tool_defs(),
                messages=history,
                thinking={"type": "adaptive", "display": "updates"},
                output_config={"effort": self.cfg.get("effort", "high")},
                cache_control={"type": "ephemeral"},
                fallbacks="default",
                betas=BETAS,
            )
            content = [b.model_dump(mode="json", by_alias=True, exclude_none=True) for b in resp.content]
            history.append({"role": "assistant", "content": content})
            self.store.save_history(history)

            for b in resp.content:
                if b.type == "text" and b.text.strip():
                    self.on_text(b.text)
                elif b.type == "thinking" and getattr(b, "thinking", ""):
                    self.on_status(b.thinking.strip())

            if resp.stop_reason == "refusal":
                det = getattr(resp, "stop_details", None)
                self.on_text("[Claude odmówił odpowiedzi"
                             + (f": {det.explanation}" if det and getattr(det, "explanation", None) else "") + "]")
                break
            if resp.stop_reason == "pause_turn":
                continue
            if resp.stop_reason == "max_tokens":
                self.on_text("[Odpowiedź ucięta - limit tokenów. Napisz 'kontynuuj'.]")
                break
            uses = [b for b in resp.content if b.type == "tool_use"]
            if resp.stop_reason != "tool_use" or not uses:
                break
            results = []
            for u in uses:
                self.on_tool(u.name, u.input)
                try:
                    out = self.tools.run(u.name, u.input)
                    results.append({"type": "tool_result", "tool_use_id": u.id,
                                    "content": out if isinstance(out, list) else str(out)})
                except Exception as e:
                    results.append({"type": "tool_result", "tool_use_id": u.id, "is_error": True,
                                    "content": f"{type(e).__name__}: {e}"})
            history.append({"role": "user", "content": results})
            self.store.save_history(history)
        else:
            self.on_text("[Osiągnięto limit kroków narzędzi w tej turze.]")


# --------------------------------------------------------------------------- #
# Claude Code backend (uses the user's Claude.ai subscription via `claude -p`)
# --------------------------------------------------------------------------- #
#
# The plugin runs a tiny HTTP bridge on 127.0.0.1 that executes SirilTools
# inside this (Siril-connected) process. A stdlib-only MCP stdio proxy, written
# to the config dir and started by Claude Code, forwards tool calls to it.

MCP_PROXY_SRC = r'''#!/usr/bin/env python3
# MCP stdio proxy -> Claude Assistant for Siril bridge. Stdlib only.
import json, os, sys, urllib.request
URL = os.environ["SIRIL_BRIDGE"]; TOKEN = os.environ["SIRIL_BRIDGE_TOKEN"]
def bridge(path, payload=None):
    req = urllib.request.Request(URL + path, data=json.dumps(payload or {}).encode(),
                                 headers={"Content-Type": "application/json", "X-Token": TOKEN})
    with urllib.request.urlopen(req, timeout=None) as r:
        return json.loads(r.read().decode())
def send(msg):
    sys.stdout.write(json.dumps(msg) + "\n"); sys.stdout.flush()
for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    try:
        msg = json.loads(line)
    except Exception:
        continue
    mid, method = msg.get("id"), msg.get("method")
    if mid is None:
        continue  # notification
    try:
        if method == "initialize":
            res = {"protocolVersion": msg.get("params", {}).get("protocolVersion", "2025-06-18"),
                   "capabilities": {"tools": {}},
                   "serverInfo": {"name": "siril", "version": "1.0"}}
        elif method == "tools/list":
            res = {"tools": bridge("/tools")["tools"]}
        elif method == "tools/call":
            p = msg.get("params", {})
            res = bridge("/call", {"name": p.get("name"), "arguments": p.get("arguments") or {}})
        elif method == "ping":
            res = {}
        else:
            send({"jsonrpc": "2.0", "id": mid, "error": {"code": -32601, "message": "Method not found"}})
            continue
        send({"jsonrpc": "2.0", "id": mid, "result": res})
    except Exception as e:
        send({"jsonrpc": "2.0", "id": mid, "result": {"isError": True,
              "content": [{"type": "text", "text": "Bridge error: %s" % e}]}})
'''


def find_claude_cli(cfg=None):
    import shutil
    cands = []
    if cfg and cfg.get("claude_path"):
        cands.append(os.path.expanduser(cfg["claude_path"]))
    w = shutil.which("claude")
    if w:
        cands.append(w)
    home = os.path.expanduser("~")
    cands += [os.path.join(home, ".local/bin/claude"), "/opt/homebrew/bin/claude", "/usr/local/bin/claude",
              os.path.join(home, ".claude/local/claude"), os.path.join(home, ".npm-global/bin/claude")]
    for c in cands:
        if c and os.path.isfile(c) and os.access(c, os.X_OK):
            return c
    return None


def pick_backend(cfg):
    b = cfg.get("backend", "auto")
    if b in ("api", "claude_code"):
        return b
    if cfg.get("api_key") or os.environ.get("ANTHROPIC_API_KEY"):
        return "api"
    if find_claude_cli(cfg):
        return "claude_code"
    return "api"


class ToolBridge:
    def __init__(self, tools):
        import http.server
        import secrets
        self.tools = tools
        self.token = secrets.token_hex(16)
        self.lock = threading.Lock()
        bridge = self

        class H(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_POST(self):
                if self.headers.get("X-Token") != bridge.token:
                    self.send_response(403); self.end_headers(); return
                n = int(self.headers.get("Content-Length") or 0)
                body = json.loads(self.rfile.read(n) or b"{}")
                if self.path == "/tools":
                    out = {"tools": [{"name": t["name"], "description": t["description"],
                                      "inputSchema": t["input_schema"]} for t in bridge.tool_defs()]}
                else:
                    out = bridge.call(body.get("name", ""), body.get("arguments") or {})
                data = json.dumps(out).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def tool_defs(self):
        return [t for t in TOOLS if t["name"] != "run_python" or self.tools.cfg.get("allow_python", True)]

    def call(self, name, args):
        with self.lock:
            try:
                out = self.tools.run(name, args)
            except Exception as e:
                return {"isError": True, "content": [{"type": "text", "text": f"{type(e).__name__}: {e}"}]}
        if isinstance(out, list):
            content = []
            for b in out:
                if b.get("type") == "image":
                    content.append({"type": "image", "data": b["source"]["data"],
                                    "mimeType": b["source"]["media_type"]})
                else:
                    content.append({"type": "text", "text": b.get("text", "")})
            return {"content": content}
        return {"content": [{"type": "text", "text": str(out)}]}

    def close(self):
        with contextlib.suppress(Exception):
            self.server.shutdown()


class ClaudeCodeAgent:
    """Same interface as Agent, but runs the conversation through `claude -p`."""

    def __init__(self, siril, store, cfg, on_text, on_status, on_tool, confirm=None):
        self.siril, self.store, self.cfg = siril, store, cfg
        self.on_text, self.on_status, self.on_tool = on_text, on_status, on_tool
        self.cli = find_claude_cli(cfg)
        if not self.cli:
            raise RuntimeError("Nie znaleziono Claude Code ('claude'). Zainstaluj go albo ustaw klucz API.")
        self.tools = SirilTools(siril, cfg, confirm=confirm, notify=on_status)
        self.cancel = threading.Event()
        self.proc = None

    def _session(self):
        try:
            with open(self.store.session_path) as f:
                return json.load(f).get("session_id")
        except Exception:
            return None

    def _save_session(self, sid):
        if sid:
            with open(self.store.session_path, "w") as f:
                json.dump({"session_id": sid}, f)

    def ask(self, user_text):
        self.store.add_transcript("user", text=user_text)
        bridge = ToolBridge(self.tools)
        try:
            proxy = os.path.join(self.store.dir, "siril_mcp_proxy.py")
            with open(proxy, "w") as f:
                f.write(MCP_PROXY_SRC)
            py = "/usr/bin/python3" if os.path.exists("/usr/bin/python3") else (sys.executable or "python3")
            mcp_cfg = os.path.join(self.store.dir, "mcp.json")
            with open(mcp_cfg, "w") as f:
                json.dump({"mcpServers": {"siril": {
                    "command": py, "args": [proxy],
                    "env": {"SIRIL_BRIDGE": bridge.url, "SIRIL_BRIDGE_TOKEN": bridge.token}}}}, f)
            os.chmod(mcp_cfg, 0o600)
            sid = self._session()
            ok = self._run(user_text, mcp_cfg, sid)
            if not ok and sid and not self.cancel.is_set():
                # session could not be resumed: start a fresh one
                self.on_status("Nowa sesja Claude Code...")
                self._run(user_text, mcp_cfg, None)
        finally:
            bridge.close()

    def _run(self, user_text, mcp_cfg, sid):
        import subprocess
        cmd = [self.cli, "-p", user_text,
               "--output-format", "stream-json", "--verbose",
               "--mcp-config", mcp_cfg, "--strict-mcp-config",
               "--tools", "",
               "--allowedTools", "mcp__siril",
               "--permission-mode", "dontAsk",
               "--system-prompt", SYSTEM_PROMPT + CC_PROMPT_SUFFIX]
        if self.cfg.get("cc_model"):
            cmd += ["--model", self.cfg["cc_model"]]
        if self.cfg.get("effort"):
            cmd += ["--effort", self.cfg["effort"]]
        if sid:
            cmd += ["--resume", sid]
        env = dict(os.environ)
        env.setdefault("MCP_TOOL_TIMEOUT", "7200000")     # long Siril jobs (stacking...)
        env.setdefault("MCP_TIMEOUT", "60000")
        env["PATH"] = env.get("PATH", "") + ":/usr/local/bin:/opt/homebrew/bin:" + os.path.expanduser("~/.local/bin")
        try:
            wd = self.siril.get_siril_wd() or os.path.expanduser("~")
        except Exception:
            wd = os.path.expanduser("~")
        if not os.path.isdir(wd):
            wd = os.path.expanduser("~")
        self.on_status("Claude Code myśli...")
        self.proc = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                     stderr=subprocess.PIPE, text=True, cwd=wd, env=env, bufsize=1)
        result_seen, ok, err_lines = False, False, []
        threading.Thread(target=lambda: err_lines.extend(self.proc.stderr.readlines()), daemon=True).start()
        for line in self.proc.stdout:
            if self.cancel.is_set():
                self.proc.terminate()
                self.on_status("Przerwano.")
                break
            try:
                ev = json.loads(line)
            except Exception:
                continue
            t = ev.get("type")
            if ev.get("session_id"):
                self._save_session(ev["session_id"])
            if t == "assistant":
                for b in ev.get("message", {}).get("content", []):
                    if b.get("type") == "text" and b.get("text", "").strip():
                        self.on_text(b["text"])
                        self.store.add_transcript("assistant", text=b["text"])
                    elif b.get("type") == "tool_use":
                        name = b.get("name", "").replace("mcp__siril__", "")
                        self.on_tool(name, b.get("input") or {})
                        self.store.add_transcript("tool", name=name, detail=tool_detail(name, b.get("input") or {}))
                        self.on_status(f"Wykonuję {name}...")
                    elif b.get("type") == "thinking" and b.get("thinking", "").strip():
                        self.on_status(b["thinking"].strip())
            elif t == "result":
                result_seen = True
                ok = not ev.get("is_error")
                if ev.get("is_error"):
                    msg = ev.get("result") or ev.get("subtype") or "błąd"
                    if sid and "session" in str(msg).lower():
                        return False
                    self.on_text(f"[Claude Code: {msg}]")
        self.proc.wait()
        if not result_seen and not self.cancel.is_set():
            err = "".join(err_lines).strip()
            if sid and ("session" in err.lower() or "resume" in err.lower()):
                return False
            self.on_text("[Claude Code zakończył się bez odpowiedzi"
                         + (f": {err[-800:]}" if err else "") + ". Czy jesteś zalogowany? Uruchom w terminalu: claude]")
            return True
        return ok or self.cancel.is_set() or result_seen

    def stop(self):
        self.cancel.set()
        if self.proc and self.proc.poll() is None:
            with contextlib.suppress(Exception):
                self.proc.terminate()


CC_PROMPT_SUFFIX = """
You run inside Claude Code in non-interactive mode. Your only tools are the Siril tools \
(mcp__siril__*); there is no shell or file editor - use siril_command / run_python for everything.
"""


def create_agent(siril, store, cfg, on_text, on_status, on_tool, confirm=None):
    if pick_backend(cfg) == "claude_code":
        return ClaudeCodeAgent(siril, store, cfg, on_text, on_status, on_tool, confirm)
    return Agent(siril, store, cfg, on_text, on_status, on_tool, confirm)


def describe_api_error(e):
    if isinstance(e, anthropic.AuthenticationError):
        return ("Brak/niepoprawny klucz API. Ustaw go: w oknie (Ustawienia) albo w konsoli "
                "'pyscript claude.py -key sk-ant-...'.")
    if isinstance(e, anthropic.PermissionDeniedError):
        return f"Brak uprawnień klucza API: {e.message}"
    if isinstance(e, anthropic.NotFoundError):
        return f"Nieznany model lub endpoint: {e.message}"
    if isinstance(e, anthropic.RateLimitError):
        return "Limit zapytań API - spróbuj za chwilę."
    if isinstance(e, anthropic.BadRequestError):
        return f"Błędne zapytanie API: {e.message}"
    if isinstance(e, anthropic.APIStatusError):
        return f"Błąd API ({e.status_code}): {e.message}"
    if isinstance(e, anthropic.APIConnectionError):
        return "Brak połączenia z API Anthropic - sprawdź internet."
    if isinstance(e, TypeError) and ("credentials" in str(e).lower() or "api_key" in str(e).lower()):
        return ("Brak klucza API. Ustaw go w Ustawieniach okna albo 'pyscript claude.py -key sk-ant-...'.")
    return f"{type(e).__name__}: {e}"


# --------------------------------------------------------------------------- #
# Console (pyscript) mode
# --------------------------------------------------------------------------- #

def siril_print(siril, text, color=s.LogColor.DEFAULT):
    for para in text.splitlines() or [""]:
        b = para.encode("utf-8")
        while len(b) > 1000:
            cut = 1000
            while cut > 0 and (b[cut] & 0xC0) == 0x80:
                cut -= 1
            siril.log(b[:cut].decode("utf-8"), color)
            b = b[cut:]
        siril.log(b.decode("utf-8") if b else " ", color)


def console_main(siril, argv):
    store = Store(siril)
    cfg = store.load_config()
    args = list(argv)

    def onoff(v):
        return str(v).lower() in ("1", "on", "true", "yes", "tak")

    changed = False
    while args and args[0].startswith("-"):
        opt = args.pop(0).lower()
        if opt == "-new":
            store.reset_history()
            siril_print(siril, "Claude: nowa rozmowa.", s.LogColor.GREEN)
        elif opt == "-key" and args:
            cfg["api_key"] = args.pop(0); changed = True
            siril_print(siril, "Claude: klucz API zapisany.", s.LogColor.GREEN)
        elif opt == "-model" and args:
            cfg["model"] = args.pop(0); changed = True
        elif opt == "-effort" and args:
            cfg["effort"] = args.pop(0).lower(); changed = True
        elif opt == "-confirm" and args:
            cfg["confirm_commands"] = onoff(args.pop(0)); changed = True
        elif opt == "-backend" and args:
            cfg["backend"] = args.pop(0).lower(); changed = True
        elif opt == "-python" and args:
            cfg["allow_python"] = onoff(args.pop(0)); changed = True
        elif opt == "-gui":
            return gui_main(siril)
        elif opt == "-status":
            siril_print(siril, f"Claude Assistant {VERSION}: backend={pick_backend(cfg)} "
                               f"(claude cli: {find_claude_cli(cfg) or 'brak'}) model={cfg['model']} effort={cfg['effort']} "
                               f"python={'on' if cfg['allow_python'] else 'off'} "
                               f"key={'zapisany' if cfg.get('api_key') else ('env' if os.environ.get('ANTHROPIC_API_KEY') else 'brak')} "
                               f"rozmowa={len(store.load_history())} wiadomości", s.LogColor.BLUE)
        elif opt in ("-h", "-help", "--help"):
            siril_print(siril, __doc__, s.LogColor.BLUE)
            return
        else:
            siril_print(siril, f"Claude: nieznana opcja {opt}", s.LogColor.RED)
            return
    if changed:
        store.save_config(cfg)
        siril_print(siril, f"Claude: ustawienia zapisane (model={cfg['model']}, effort={cfg['effort']}, "
                           f"confirm={cfg['confirm_commands']}, python={cfg['allow_python']}).", s.LogColor.GREEN)
    question = " ".join(args).strip()
    if not question:
        return
    siril_print(siril, f"Ty: {question}", s.LogColor.BLUE)

    def on_tool(name, inp):
        if name == "siril_command":
            siril_print(siril, f"Claude -> {inp.get('command', '')}", s.LogColor.SALMON)
        elif name == "run_python":
            siril_print(siril, "Claude -> [python]\n" + inp.get("code", "")[:800], s.LogColor.SALMON)
        else:
            siril_print(siril, f"Claude -> {name} {json.dumps(inp, ensure_ascii=False) if inp else ''}", s.LogColor.SALMON)

    try:
        agent = create_agent(siril, store, cfg,
                             on_text=lambda t: siril_print(siril, "Claude: " + t, s.LogColor.GREEN),
                             on_status=lambda t: siril_print(siril, "  … " + t, s.LogColor.DEFAULT),
                             on_tool=on_tool)
        agent.ask(question)
    except Exception as e:
        siril_print(siril, "Claude: " + describe_api_error(e), s.LogColor.RED)


# --------------------------------------------------------------------------- #
# GUI mode (PyQt6)
# --------------------------------------------------------------------------- #

def gui_main(siril):
    s.ensure_installed("PyQt6")
    from PyQt6.QtCore import Qt, QThread, pyqtSignal, QObject
    from PyQt6.QtGui import QTextCursor, QKeySequence, QShortcut, QFont
    from PyQt6.QtWidgets import (QApplication, QWidget, QVBoxLayout, QHBoxLayout, QTextBrowser,
                                 QPlainTextEdit, QPushButton, QLabel, QDialog, QFormLayout, QLineEdit,
                                 QComboBox, QCheckBox, QDialogButtonBox, QMessageBox)

    app = QApplication.instance() or QApplication(sys.argv)
    store = Store(siril)

    class Bridge(QObject):
        text = pyqtSignal(str)
        status = pyqtSignal(str)
        tool = pyqtSignal(str, str)
        done = pyqtSignal(str)
        confirm_req = pyqtSignal(str)

    class Worker(QThread):
        def __init__(self, agent, question, bridge):
            super().__init__()
            self.agent, self.question, self.bridge = agent, question, bridge

        def run(self):
            err = ""
            try:
                self.agent.ask(self.question)
            except Exception as e:
                err = describe_api_error(e)
            self.bridge.done.emit(err)

    class Settings(QDialog):
        def __init__(self, cfg, parent=None):
            super().__init__(parent)
            self.setWindowTitle("Ustawienia Claude")
            f = QFormLayout(self)
            self.key = QLineEdit(cfg.get("api_key", ""))
            self.key.setEchoMode(QLineEdit.EchoMode.Password)
            self.key.setPlaceholderText("sk-ant-... (puste = ANTHROPIC_API_KEY / ant auth login)")
            self.model = QComboBox(); self.model.setEditable(True)
            self.model.addItems(["claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2", "claude-haiku-5-5"])
            self.model.setCurrentText(cfg["model"])
            self.effort = QComboBox(); self.effort.addItems(["low", "medium", "high", "xhigh", "max"])
            self.effort.setCurrentText(cfg.get("effort", "high"))
            self.confirm = QCheckBox("Pytaj przed każdą komendą Siril / kodem Python")
            self.confirm.setChecked(bool(cfg.get("confirm_commands")))
            self.py = QCheckBox("Pozwól Claude uruchamiać kod Python (pełny dostęp do sirilpy)")
            self.py.setChecked(bool(cfg.get("allow_python", True)))
            self.backend = QComboBox()
            for label, val in [("Zalogowany (Claude.ai / Claude Code)", "claude_code"),
                               ("Klucz API Anthropic", "api"), ("Automatycznie", "auto")]:
                self.backend.addItem(label, val)
            self.backend.setCurrentIndex(max(0, self.backend.findData(cfg.get("backend", "auto"))))
            self.cc_model = QLineEdit(cfg.get("cc_model", ""))
            self.cc_model.setPlaceholderText("puste = domyślny model Claude Code (np. opus, sonnet)")
            f.addRow("Backend:", self.backend)
            f.addRow("Model (Claude Code):", self.cc_model)
            f.addRow("Klucz API:", self.key)
            f.addRow("Model (API):", self.model)
            f.addRow("Effort:", self.effort)
            f.addRow(self.confirm)
            f.addRow(self.py)
            bb = QDialogButtonBox(QDialogButtonBox.StandardButton.Ok | QDialogButtonBox.StandardButton.Cancel)
            bb.accepted.connect(self.accept); bb.rejected.connect(self.reject)
            f.addRow(bb)

    class Window(QWidget):
        def __init__(self):
            super().__init__()
            self.setWindowTitle(f"Claude Assistant for Siril {VERSION}")
            self.resize(640, 820)
            self.cfg = store.load_config()
            self.worker = None
            self.agent = None
            self.bridge = Bridge()
            self.bridge.text.connect(self.add_claude)
            self.bridge.status.connect(self.set_status)
            self.bridge.tool.connect(self.add_tool)
            self.bridge.done.connect(self.finished)
            self.bridge.confirm_req.connect(self.ask_confirm, Qt.ConnectionType.QueuedConnection)
            self._confirm_ev = threading.Event()
            self._confirm_ok = False

            lay = QVBoxLayout(self)
            self.view = QTextBrowser(); self.view.setOpenExternalLinks(True)
            top = QHBoxLayout()
            top.addWidget(QLabel("Połączenie:"))
            self.mode = QComboBox()
            for label, val in [("Zalogowany (Claude.ai / Claude Code)", "claude_code"),
                               ("Klucz API Anthropic", "api"),
                               ("Automatycznie", "auto")]:
                self.mode.addItem(label, val)
            self.mode.setCurrentIndex(max(0, self.mode.findData(self.cfg.get("backend", "auto"))))
            self.mode.currentIndexChanged.connect(self.mode_changed)
            top.addWidget(self.mode, 1)
            lay.addLayout(top)
            lay.addWidget(self.view, 1)
            quick = QHBoxLayout()
            for label, prompt in [
                ("Oceń obraz", "Oceń jakość aktualnie wczytanego obrazu (szum, gradienty, gwiazdy, kolory, "
                               "etap linear/nielinear) i zaproponuj kolejne kroki obróbki."),
                ("Oceń sekwencję", "Przeanalizuj wczytaną sekwencję: jakość klatek, które odrzucić i dlaczego, "
                                   "i jak najlepiej ją zestackować."),
                ("Zaplanuj obróbkę", "Sprawdź katalog roboczy i zaplanuj pełną obróbkę moich danych "
                                     "(kalibracja, rejestracja, stack, post-processing). Najpierw zapytaj o to, "
                                     "czego nie da się ustalić z plików."),
            ]:
                b = QPushButton(label); b.clicked.connect(lambda _=False, p=prompt: self.send(p))
                quick.addWidget(b)
            lay.addLayout(quick)
            self.input = QPlainTextEdit(); self.input.setFixedHeight(90)
            self.input.setPlaceholderText("Napisz do Claude... (Ctrl+Enter wysyła)")
            lay.addWidget(self.input)
            row = QHBoxLayout()
            self.status = QLabel(""); self.status.setWordWrap(True)
            row.addWidget(self.status, 1)
            self.btn_new = QPushButton("Nowa rozmowa"); self.btn_new.clicked.connect(self.new_chat)
            self.btn_set = QPushButton("Ustawienia"); self.btn_set.clicked.connect(self.settings)
            self.btn_stop = QPushButton("Stop"); self.btn_stop.clicked.connect(self.stop); self.btn_stop.setEnabled(False)
            self.btn_send = QPushButton("Wyślij"); self.btn_send.clicked.connect(lambda: self.send())
            for b in (self.btn_new, self.btn_set, self.btn_stop, self.btn_send):
                row.addWidget(b)
            lay.addLayout(row)
            self._sc = QShortcut(QKeySequence("Ctrl+Return"), self)
            self._sc.activated.connect(lambda: self.send())
            self.render_history()

        # ---- transcript -------------------------------------------------- #
        def _append_md(self, md):
            cur = self.view.textCursor()
            cur.movePosition(QTextCursor.MoveOperation.End)
            cur.insertMarkdown(md + "\n\n")
            self.view.moveCursor(QTextCursor.MoveOperation.End)

        def _append_html(self, html):
            self.view.moveCursor(QTextCursor.MoveOperation.End)
            self.view.insertHtml(html + "<br>")
            self.view.moveCursor(QTextCursor.MoveOperation.End)

        def add_user(self, t):
            self._append_html("<p style='color:#4a90d9'><b>Ty:</b></p>")
            self._append_md(t)

        def add_claude(self, t):
            self._append_html("<p style='color:#3aa655'><b>Claude:</b></p>")
            self._append_md(t)

        def add_tool(self, name, detail):
            from html import escape
            self._append_html(f"<p style='color:#c07030;font-family:monospace'>⚙ {escape(name)}"
                              f"{': ' + escape(detail) if detail else ''}</p>")

        def set_status(self, t):
            self.status.setText(t[:300])

        def render_history(self):
            self.view.clear()
            if pick_backend(self.cfg) == "claude_code":
                hist = store.load_transcript()
                for m in hist:
                    if m["role"] == "user":
                        self.add_user(m.get("text", ""))
                    elif m["role"] == "assistant":
                        self.add_claude(m.get("text", ""))
                    elif m["role"] == "tool":
                        self.add_tool(m.get("name", ""), m.get("detail", ""))
            else:
                hist = store.load_history()
            for m in (hist if pick_backend(self.cfg) == "api" else []):
                for b in m.get("content", []) if isinstance(m.get("content"), list) else []:
                    if m["role"] == "user" and b.get("type") == "text":
                        self.add_user(b["text"])
                    elif m["role"] == "assistant" and b.get("type") == "text" and b.get("text", "").strip():
                        self.add_claude(b["text"])
                    elif m["role"] == "assistant" and b.get("type") == "tool_use":
                        self.add_tool(b["name"], tool_detail(b["name"], b.get("input", {})))
            if not hist:
                self._append_md("**Claude Assistant dla Siril.** Mam dostęp do Siril: mogę uruchamiać komendy, "
                                "mierzyć gwiazdy, tło i szum, oglądać obraz i oceniać klatki sekwencji. "
                                "Napisz, co chcesz zrobić, albo użyj przycisków powyżej.")

        # ---- actions ----------------------------------------------------- #
        def make_agent(self):
            return create_agent(siril, store, self.cfg,
                         on_text=self.bridge.text.emit,
                         on_status=self.bridge.status.emit,
                         on_tool=lambda n, i: self.bridge.tool.emit(n, tool_detail(n, i)),
                         confirm=self.confirm_from_worker)

        def send(self, text=None):
            if self.worker and self.worker.isRunning():
                return
            text = (text or self.input.toPlainText()).strip()
            if not text:
                return
            self.input.clear()
            self.add_user(text)
            try:
                self.agent = self.make_agent()
            except Exception as e:
                self.add_claude("⚠ " + describe_api_error(e))
                return
            self.worker = Worker(self.agent, text, self.bridge)
            self.btn_send.setEnabled(False); self.btn_stop.setEnabled(True); self.btn_new.setEnabled(False)
            self.worker.start()

        def finished(self, err):
            if err:
                self.add_claude("⚠ " + err)
            self.status.setText("")
            self.btn_send.setEnabled(True); self.btn_stop.setEnabled(False); self.btn_new.setEnabled(True)

        def stop(self):
            if self.agent:
                if hasattr(self.agent, "stop"):
                    self.agent.stop()
                else:
                    self.agent.cancel.set()
                self.status.setText("Zatrzymuję po bieżącym kroku...")

        def new_chat(self):
            store.reset_history()
            self.render_history()

        def mode_changed(self, _idx=None):
            if self.worker and self.worker.isRunning():
                return
            self.cfg["backend"] = self.mode.currentData()
            store.save_config(self.cfg)
            if self.cfg["backend"] == "api" and not (self.cfg.get("api_key") or os.environ.get("ANTHROPIC_API_KEY")):
                QMessageBox.information(self, "Klucz API", "Wpisz klucz API Anthropic w Ustawieniach.")
                self.settings()
            elif self.cfg["backend"] == "claude_code" and not find_claude_cli(self.cfg):
                QMessageBox.warning(self, "Claude Code", "Nie znaleziono programu 'claude' (Claude Code). "
                                    "Zainstaluj go i zaloguj się, albo wybierz klucz API.")
            self.render_history()

        def settings(self):
            d = Settings(self.cfg, self)
            if d.exec():
                self.cfg.update(api_key=d.key.text().strip(), model=d.model.currentText().strip(),
                                effort=d.effort.currentText(), confirm_commands=d.confirm.isChecked(),
                                allow_python=d.py.isChecked(), backend=d.backend.currentData(),
                                cc_model=d.cc_model.text().strip())
                store.save_config(self.cfg)
                self.mode.blockSignals(True)
                self.mode.setCurrentIndex(max(0, self.mode.findData(self.cfg.get("backend", "auto"))))
                self.mode.blockSignals(False)
                self.render_history()

        # ---- confirmation (called from worker thread) -------------------- #
        def confirm_from_worker(self, what):
            self._confirm_ev.clear()
            self.bridge.confirm_req.emit(what)
            self._confirm_ev.wait()
            return self._confirm_ok

        def ask_confirm(self, what):
            r = QMessageBox.question(self, "Claude chce wykonać", what[:3000])
            self._confirm_ok = (r == QMessageBox.StandardButton.Yes)
            self._confirm_ev.set()

        def closeEvent(self, ev):
            if self.agent:
                if hasattr(self.agent, "stop"):
                    self.agent.stop()
                else:
                    self.agent.cancel.set()
            if self.worker and self.worker.isRunning():
                self.worker.wait(3000)
            ev.accept()

    w = Window()
    w.show()
    app.exec()


def tool_detail(name, inp):
    if name == "siril_command":
        return inp.get("command", "").replace("\n", " ; ")
    if name == "run_python":
        code = inp.get("code", "")
        return f"[{len(code.splitlines())} linii kodu] " + code.splitlines()[0][:80] if code else ""
    return json.dumps(inp, ensure_ascii=False) if inp else ""


# --------------------------------------------------------------------------- #

def main():
    siril = s.SirilInterface()
    try:
        siril.connect()
    except s.SirilConnectionError:
        print("Claude Assistant: nie udało się połączyć z Siril.")
        return
    try:
        if siril.is_cli() and len(sys.argv) > 1:
            console_main(siril, sys.argv[1:])
        elif siril.is_headless():
            print(__doc__)
        else:
            gui_main(siril)
    finally:
        with contextlib.suppress(Exception):
            siril.disconnect()


if __name__ == "__main__":
    main()
