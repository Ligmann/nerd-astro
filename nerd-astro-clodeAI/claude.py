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
       pyscript claude.py -goal <link|plik> opis efektu   (pracuj aż do rezultatu)
       pyscript claude.py -best [życzenia]                 (najlepszy możliwy rezultat)
       pyscript claude.py -learn jak działa rejestracja?    (tryb nauki)
       pyscript claude.py -errors                           (pokaż log błędów)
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
    "journal": True,          # save every image change to process-nerd-astro-code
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
- The user can type messages while you are working. They are appended to a tool result after a line "=== USER MESSAGE (typed while you were working) ===". Treat that text as a genuine message from the user: acknowledge it briefly and adapt your plan (stop, change parameters, answer the question) before continuing.
- Every change of the image is automatically saved by the plugin as a numbered file in <working dir>/process-nerd-astro-code (000_start, 001_crop, ...) with historia.md and kroki.ssf. Always pass a short Polish `description` (what and why) to siril_command when it changes the image. To go back to an earlier state, load the file from that folder. You do not need to save intermediate checkpoints yourself.
- Hot pixels: if the script nerd_hotpixels.py is installed, prefer `pyscript nerd_hotpixels.py -run -sigma=5 -iso=0.5 -cfa=auto` (single image, star-safe, isolated hot pixels; add -cold for dead pixels) or `pyscript nerd_hotpixels.py -seq` (whole sequence -> new sequence hp_<name>). Best on raw CFA frames before debayering. It journals its own step, so pass -nojournal when you call it.
- Gradient removal: if nerd_background.py is installed, you can use `pyscript nerd_background.py -run -nojournal -method=rbf|poly -degree=2 -smooth=0.5 -grid=16 -tol=2 -mode=sub|div [-neutral]` (sample grid with star/nebula rejection; logs gradient % before/after) as an alternative to subsky; `-seq` processes a whole sequence.
- If a request starts with "[TRYB NAUKI]", act as a patient teacher: before each step explain what the tool/command does, why it is used at this stage, which parameters matter and what to look for in the result; afterwards show what changed (numbers or view_image) and give one tip. Use plain language and define jargon (FWHM, SNR, linear data, MTF, rejection...).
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
     "input_schema": _schema({"command": {"type": "string", "description": "Siril command line(s)"},
                              "description": {"type": "string",
                                              "description": "One short sentence in the user's language: what this "
                                                             "step does and why. Written to the processing journal "
                                                             "(historia.md). Always provide it for image changes."}},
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
         "linked": {"type": "boolean", "description": "Linked autostretch (default false)"},
         "stretch": {"type": "string", "enum": ["auto", "none"],
                     "description": "auto = Siril autostretch preview (for linear data); none = actual pixel "
                                    "values, i.e. how the image really looks (use for stretched/final images "
                                    "and when comparing with a reference). Also returns look metrics."}})},
    {"name": "view_reference",
     "description": "Load and look at a reference image the user likes (local file path or URL; for web pages "
                    "the og:image is used). Returns the image and look metrics (background level, contrast, "
                    "saturation, background colour, clipping) to compare with view_image(stretch='none').",
     "input_schema": _schema({"source": {"type": "string", "description": "path or http(s) URL"}}, ["source"])},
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
        self.errors_path = os.path.join(self.dir, "errors.log")

    def log_error(self, context, text):
        try:
            if os.path.exists(self.errors_path) and os.path.getsize(self.errors_path) > 5_000_000:
                os.replace(self.errors_path, self.errors_path + ".1")
            with open(self.errors_path, "a", encoding="utf-8") as f:
                f.write(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {context}\n{str(text).rstrip()}\n{'-' * 60}\n")
        except Exception:
            pass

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

    @staticmethod
    def _safe_dump(obj, path):
        """Atomic JSON write that never crashes the conversation (e.g. disk full)."""
        tmp = path + ".tmp"
        try:
            with open(tmp, "w") as f:
                json.dump(obj, f)
            os.replace(tmp, path)
            return True
        except OSError:
            with contextlib.suppress(OSError):
                os.remove(tmp)
            return False

    def save_history(self, history):
        self._safe_dump(history, self.hist_path)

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
        self._safe_dump(tr[-1500:], self.transcript_path)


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


# --------------------------------------------------------------------------- #
# Progress / ETA estimation for long Siril commands
# --------------------------------------------------------------------------- #
# sirilpy serialises all requests, so Siril cannot be queried while a command
# runs. Instead we watch the files Siril writes: sequence commands write one
# output frame per input frame, so (new frames / frames in sequence) gives the
# progress and an ETA.

USER_NOTE_FMT = "\n\n=== USER MESSAGE (typed while you were working) ===\n{}\n=== END USER MESSAGE ==="

SEQ_COMMANDS = {
    "calibrate": "Kalibracja", "register": "Rejestracja", "seqapplyreg": "Aplikowanie rejestracji",
    "convert": "Konwersja", "convertraw": "Konwersja", "seqsubsky": "Usuwanie tła (sekwencja)",
    "seqextract_ha": "Ekstrakcja Ha", "seqextract_haoiii": "Ekstrakcja Ha/OIII", "seqextract_green": "Ekstrakcja G",
    "seqcrop": "Kadrowanie sekwencji", "seqresample": "Skalowanie sekwencji", "seqcosme": "Cosmetic",
    "seqcosme_cfa": "Cosmetic CFA", "seqfind_cosme": "Cosmetic", "seqfind_cosme_cfa": "Cosmetic CFA",
    "seqplatesolve": "Plate solving", "seqsplit_cfa": "Podział CFA", "seqmtf": "MTF sekwencji",
    "seqght": "GHT sekwencji", "seqasinh": "Asinh sekwencji", "seqlinstretch": "Rozciąganie sekwencji",
    "seqfixbanding": "Banding sekwencji", "seqrl": "Dekonwolucja sekwencji", "seqsb": "Dekonwolucja sekwencji",
    "seqwiener": "Dekonwolucja sekwencji", "seqstarnet": "StarNet sekwencji", "seqmerge_cfa": "Łączenie CFA",
}
OTHER_COMMANDS = {
    "stack": "Stackowanie", "denoise": "Odszumianie", "starnet": "StarNet", "spcc": "SPCC",
    "pcc": "PCC", "platesolve": "Plate solving", "subsky": "Usuwanie tła", "rl": "Dekonwolucja",
    "sb": "Dekonwolucja", "wiener": "Dekonwolucja", "makepsf": "PSF", "graxpert_bg": "GraXpert tło",
    "graxpert_deconv": "GraXpert dekonwolucja", "graxpert_denoise": "GraXpert odszumianie",
    "pyscript": "Skrypt Python", "preprocess": "Preprocessing",
}
FRAME_EXT = (".fit", ".fits", ".fts", ".fz", ".fit.fz", ".fits.fz")
IMG_EXT = FRAME_EXT + (".cr2", ".cr3", ".nef", ".arw", ".raf", ".dng", ".orf", ".rw2", ".pef", ".tif",
                       ".tiff", ".ser", ".xisf", ".png", ".jpg")


def _fmt_dur(sec):
    sec = int(max(0, sec))
    h, r = divmod(sec, 3600)
    m, s_ = divmod(r, 60)
    return f"{h}:{m:02d}:{s_:02d}" if h else f"{m}:{s_:02d}"


def _seq_frame_count(path):
    """Number of frames from a Siril .seq file ('S 'name' beg number selnum ...')."""
    try:
        with open(path, errors="replace") as f:
            for line in f:
                if line.startswith("S "):
                    parts = line.split("'")
                    nums = parts[2].split() if len(parts) > 2 else []
                    return int(nums[1]), int(nums[2])     # number, selnum
    except Exception:
        pass
    return None


class ProgressMonitor:
    def __init__(self, wd, line, callback):
        self.wd, self.line, self.cb = wd or ".", line, callback
        toks = line.split()
        self.cmd = toks[0].lower() if toks else ""
        self.label = SEQ_COMMANDS.get(self.cmd) or OTHER_COMMANDS.get(self.cmd) or self.cmd
        self.total = None
        self.dirs = [self.wd]
        for t in toks[1:]:
            if t.startswith("-out=") or t.startswith("-outdir="):
                d = t.split("=", 1)[1].strip("'\"")
                d = d if os.path.isabs(d) else os.path.join(self.wd, d)
                if os.path.isdir(d):
                    self.dirs.append(d)
        if self.cmd in SEQ_COMMANDS:
            if self.cmd in ("convert", "convertraw"):
                with contextlib.suppress(Exception):
                    self.total = sum(1 for f in os.listdir(self.wd) if f.lower().endswith(IMG_EXT)
                                     and os.path.isfile(os.path.join(self.wd, f)))
            elif len(toks) > 1:
                name = toks[1].strip("'\"")
                if name.endswith(".seq"):
                    name = name[:-4]
                cnt = _seq_frame_count(os.path.join(self.wd, name + ".seq"))
                if cnt:
                    # register -2pass / filter-included work on selected frames
                    self.total = cnt[1] if ("-filter" in line or "seqapplyreg" == self.cmd) and cnt[1] else cnt[0]
        self.stop_ev = threading.Event()
        self.start = time.time()
        self.thread = threading.Thread(target=self._loop, daemon=True)

    def __enter__(self):
        self.cb(self.label, 0.0 if self.total else None, 0.0, None)
        self.thread.start()
        return self

    def __exit__(self, *exc):
        self.stop_ev.set()
        self.thread.join(timeout=2)
        self.cb(None, None, time.time() - self.start, None)

    def _count_new(self):
        n = 0
        for d in self.dirs:
            with contextlib.suppress(Exception):
                for e in os.scandir(d):
                    if e.name.lower().endswith(FRAME_EXT) and e.stat().st_mtime >= self.start - 1:
                        n += 1
        return n

    def _loop(self):
        while not self.stop_ev.wait(1.0):
            el = time.time() - self.start
            frac, eta = None, None
            if self.total:
                done = min(self._count_new(), self.total)
                frac = done / self.total
                if done >= 2 and frac < 1:
                    eta = el * (1 - frac) / frac
            self.cb(self.label, frac, el, eta)


# --------------------------------------------------------------------------- #
# Processing journal: every change of the image is saved as a numbered file
# in <working dir>/process-nerd-astro-code, with previews, historia.md and a
# replayable Siril script (kroki.ssf).
# --------------------------------------------------------------------------- #

JOURNAL_DIR = "process-nerd-astro-code"
REPLAY_SKIP = ("load", "open", "cd", "save", "savetif", "savetif8", "savetif32", "savejpg", "savepng",
               "savebmp", "savepnm", "close", "help", "stat", "findstar", "psf", "ls", "dumpheader")


def _slug(text, n=24):
    out = "".join(ch if ch.isalnum() else "_" for ch in text.lower()).strip("_")
    while "__" in out:
        out = out.replace("__", "_")
    return out[:n] or "krok"


class Journal:
    def __init__(self, siril, cfg, errlog, on_step=None):
        self.siril, self.cfg, self.errlog = siril, cfg, errlog
        self.on_step = on_step or (lambda step, prev: None)

    def enabled(self):
        return self.cfg.get("journal", True)

    # ---- state ---------------------------------------------------------- #
    def folder(self):
        wd = self.siril.get_siril_wd()
        if not wd or not os.path.isdir(wd):
            return None
        # if Siril's working dir is already the journal folder, do not nest another one inside
        d = wd if os.path.basename(os.path.normpath(wd)) == JOURNAL_DIR else os.path.join(wd, JOURNAL_DIR)
        os.makedirs(os.path.join(d, "podglad"), exist_ok=True)
        return d

    @staticmethod
    def load_steps(d):
        try:
            with open(os.path.join(d, "journal.json"), encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return []

    def signature(self):
        """Cheap fingerprint of the loaded image (shape + per-channel stats)."""
        try:
            if not self.siril.is_image_loaded():
                return None
            shape = tuple(self.siril.get_image_shape())
            c = shape[0] if len(shape) == 3 else 1
            sig = [shape]
            for ch in range(c):
                st = self.siril.get_image_stats(ch)
                if st is not None:
                    sig.append((round(float(st.mean), 9), round(float(st.sigma), 9), round(float(st.max), 9)))
            return tuple(sig)
        except Exception:
            return None

    # ---- recording ------------------------------------------------------- #
    def ensure_start(self):
        if not self.enabled():
            return
        try:
            if not self.siril.is_image_loaded():
                return
            d = self.folder()
            if d and not self.load_steps(d):
                self._record(d, [], "start", "Stan wyjściowy przed obróbką", "start")
        except Exception:
            self.errlog("journal start", traceback.format_exc())

    def record(self, command, description, kind="siril"):
        if not self.enabled():
            return None
        try:
            d = self.folder()
            if not d:
                return None
            steps = self.load_steps(d)
            return self._record(d, steps, command, description, kind)
        except Exception:
            self.errlog(f"journal record: {command}", traceback.format_exc())
            return None

    def _record(self, d, steps, command, description, kind):
        n = len(steps)
        name = "start" if kind == "start" else ("python" if kind == "python" else command.split()[0])
        base = f"{n:03d}_{_slug(name)}"
        before_files = set(os.listdir(d))
        self.siril.cmd(f'save "{os.path.relpath(os.path.join(d, base), self.siril.get_siril_wd())}"')
        saved = sorted(f for f in os.listdir(d) if f.startswith(base + ".") and f not in before_files) or \
            sorted(f for f in os.listdir(d) if f.startswith(base + "."))
        preview = os.path.join("podglad", base + ".jpg")
        try:
            jpg = self._preview_jpeg()
            with open(os.path.join(d, preview), "wb") as f:
                f.write(jpg)
        except Exception:
            self.errlog(f"journal preview {base}", traceback.format_exc())
            preview = None
        step = {"n": n, "time": time.strftime("%Y-%m-%d %H:%M:%S"), "kind": kind, "command": command,
                "description": description or "", "file": saved[0] if saved else base,
                "preview": preview, "folder": d}
        steps.append(step)
        tmp = os.path.join(d, "journal.json.tmp")
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(steps, f, ensure_ascii=False, indent=1)
        os.replace(tmp, os.path.join(d, "journal.json"))
        self._write_history(d, steps)
        self._write_script(d, steps)
        self.on_step(step, steps[-2] if len(steps) > 1 else None)
        return step

    def _preview_jpeg(self, max_px=900):
        """Display-like preview: real pixels for stretched data, Siril autostretch for linear data."""
        stretched = False
        with contextlib.suppress(Exception):
            st = self.siril.get_image_stats(0)
            norm = 65535.0 if st.max > 1.5 else 1.0
            stretched = (st.median / norm) > 0.06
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
        h, w = arr.shape[:2]
        sc = min(1.0, max_px / max(h, w))
        if sc < 1:
            arr = cv2.resize(arr, (int(w * sc), int(h * sc)), interpolation=cv2.INTER_AREA)
        ok, buf = cv2.imencode(".jpg", arr, [int(cv2.IMWRITE_JPEG_QUALITY), 88])
        return buf.tobytes()

    @staticmethod
    def _write_history(d, steps):
        lines = ["# Historia obróbki (Claude dla Siril)", "",
                 f"Folder: `{d}`", "",
                 "Każdy krok to osobny plik: wynik po kroku. Stan *przed* krokiem to plik z poprzedniego kroku.",
                 "Skrypt `kroki.ssf` pozwala powtórzyć komendy Siril na innym obrazie.", ""]
        for i, st in enumerate(steps):
            lines.append(f"## {st['n']:03d} · {st['command'].split()[0] if st['kind'] == 'siril' else st['kind']} · {st['time']}")
            if st.get("description"):
                lines.append(f"- **Co i dlaczego:** {st['description']}")
            if st["kind"] == "python":
                lines.append("- **Kod Python:**\n\n```python\n" + st["command"] + "\n```")
            elif st["kind"] != "start":
                lines.append(f"- **Komenda:** `{st['command']}`")
            lines.append(f"- **Plik po kroku:** `{st['file']}`")
            if i > 0:
                lines.append(f"- **Plik przed krokiem:** `{steps[i - 1]['file']}`")
            lines.append("")
        with open(os.path.join(d, "historia.md"), "w", encoding="utf-8") as f:
            f.write("\n".join(lines))

    @staticmethod
    def _write_script(d, steps):
        lines = ["############################################",
                 "# Kroki obróbki zapisane przez Claude dla Siril",
                 "# Wczytaj obraz w Siril i uruchom ten skrypt (Scripts lub konsola),",
                 "# żeby powtórzyć te same komendy. Kroki w Pythonie są tylko opisane.",
                 "############################################",
                 "requires 1.4.0", ""]
        for st in steps[1:]:
            desc = (st.get("description") or "").replace("\n", " ")
            lines.append(f"# {st['n']:03d} {desc}".rstrip())
            if st["kind"] == "python":
                lines.append("# (krok w Pythonie - nie da się odtworzyć komendą Siril, patrz historia.md)")
            elif st["command"].split()[0].lower() in REPLAY_SKIP:
                lines.append("# " + st["command"])
            else:
                lines.append(st["command"])
        with open(os.path.join(d, "kroki.ssf"), "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")


class SirilTools:
    def __init__(self, siril, cfg, confirm=None, notify=None, progress=None, errlog=None):
        self.siril = siril
        self.cfg = cfg
        self.confirm = confirm      # callable(str) -> bool, or None
        self.notify = notify or (lambda msg: None)
        self.progress = progress or (lambda label, frac, elapsed, eta: None)
        self.errlog = errlog or (lambda ctx, text: None)
        self.py_ns = {"siril": siril, "s": s, "np": np, "cv2": cv2}
        # messages the user typed while Claude was working; delivered with the next tool result
        self.pending = []
        self.pending_lock = threading.Lock()
        self.on_delivered = lambda texts: None
        self.journal = Journal(siril, cfg, self.errlog, on_step=lambda st, prev: self.on_step(st, prev))
        self.on_step = lambda step, prev: None

    def add_user_note(self, text):
        with self.pending_lock:
            self.pending.append(text)

    def take_user_notes(self):
        with self.pending_lock:
            notes, self.pending = self.pending, []
        return notes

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
        try:
            out = fn(**(args or {}))
        except Exception as e:
            self.errlog(f"tool {name} {json.dumps(args, ensure_ascii=False)[:300]}",
                        f"{type(e).__name__}: {e}\n{traceback.format_exc()}")
            notes = self.take_user_notes()
            if notes:
                self.on_delivered(notes)
                raise RuntimeError(f"{type(e).__name__}: {e}" + USER_NOTE_FMT.format("\n".join(notes)))
            raise
        notes = self.take_user_notes()
        if notes:
            self.on_delivered(notes)
            note = USER_NOTE_FMT.format("\n".join(notes))
            if isinstance(out, list):
                out = out + [{"type": "text", "text": note}]
            else:
                out = f"{out}{note}"
        return out

    # ---- tools -------------------------------------------------------------- #
    def t_siril_command(self, command, description=None):
        lines = [l.strip() for l in command.splitlines() if l.strip() and not l.strip().startswith("#")]
        if not lines:
            return "No command given."
        if self.confirm and self.cfg.get("confirm_commands"):
            if not self.confirm("\n".join(lines)):
                return "The user declined to run: " + " | ".join(lines)
        out = []
        for line in lines:
            self.journal.ensure_start()
            sig_before = self.journal.signature() if self.journal.enabled() else None
            before = self._log_text()
            status = "OK"
            try:
                wd = self.siril.get_siril_wd()
            except Exception:
                wd = None
            t0 = time.time()
            try:
                with ProgressMonitor(wd, line, self.progress):
                    self.siril.cmd(line)
            except s.CommandError as e:
                status = f"FAILED: {e}"
            except s.SirilError as e:
                status = f"ERROR: {e}"
            dur = time.time() - t0
            after = self._log_text()
            new = after[len(before):] if after.startswith(before[:2000]) and len(after) >= len(before) \
                else "\n".join(after.splitlines()[-40:])
            saved_note = ""
            if status == "OK" and self.journal.enabled():
                sig_after = self.journal.signature()
                if sig_after is not None and sig_after != sig_before:
                    step = self.journal.record(line, description)
                    if step:
                        saved_note = f"\njournal: image changed, saved as {JOURNAL_DIR}/{step['file']}"
            out.append(f"$ {line}\nstatus: {status} (took {_fmt_dur(dur)}){saved_note}\n"
                       f"log:\n{new.strip() or '(no log output)'}")
            if status != "OK":
                self.errlog(f"siril command: {line}", status + "\n" + new.strip()[-3000:])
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

    def _encode_jpeg(self, arr_bgr):
        max_px = int(self.cfg.get("max_image_px", 1568))
        ih, iw = arr_bgr.shape[:2]
        scale = min(1.0, max_px / max(ih, iw))
        if scale < 1.0:
            arr_bgr = cv2.resize(arr_bgr, (max(1, int(iw * scale)), max(1, int(ih * scale))),
                                 interpolation=cv2.INTER_AREA)
        ok, buf = cv2.imencode(".jpg", arr_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
        if not ok:
            raise RuntimeError("JPEG encoding failed")
        return base64.standard_b64encode(buf.tobytes()).decode(), scale, arr_bgr.shape[1], arr_bgr.shape[0]

    @staticmethod
    def _look_stats(bgr):
        """Simple 'look' metrics of an 8-bit display image, for comparing to a reference."""
        f = bgr.astype(np.float32) / 255.0
        b, g, r = f[..., 0], f[..., 1], f[..., 2]
        lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
        mx, mn = f.max(axis=2), f.min(axis=2)
        sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
        bgmask = lum <= np.percentile(lum, 30)
        return {
            "background_level(p10 lum)": _f(np.percentile(lum, 10), 3),
            "median_lum": _f(np.median(lum), 3),
            "highlights(p99.5 lum)": _f(np.percentile(lum, 99.5), 3),
            "contrast(p90-p10)": _f(np.percentile(lum, 90) - np.percentile(lum, 10), 3),
            "mean_saturation": _f(sat.mean(), 3),
            "saturation_of_bright_areas": _f(sat[lum > np.percentile(lum, 80)].mean(), 3),
            "background_rgb": [_f(r[bgmask].mean(), 3), _f(g[bgmask].mean(), 3), _f(b[bgmask].mean(), 3)],
            "frac_clipped_white": _f(np.mean(mx >= 0.995), 4),
            "frac_crushed_black": _f(np.mean(mx <= 0.005), 4),
        }

    def t_view_reference(self, source):
        """Load a reference image from a local path or URL (direct image or a web page with og:image)."""
        import urllib.request
        import urllib.parse
        import re
        src = source.strip().strip("'\"")
        data = None
        if re.match(r"^https?://", src, re.I):
            req = urllib.request.Request(src, headers={"User-Agent": "Mozilla/5.0 (Siril Claude Assistant)"})
            with urllib.request.urlopen(req, timeout=30) as r:
                ctype = r.headers.get("Content-Type", "")
                body = r.read(30_000_000)
            if "html" in ctype or body[:200].lstrip().lower().startswith((b"<!doctype", b"<html")):
                html = body.decode("utf-8", "replace")
                m = (re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)', html, re.I)
                     or re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image', html, re.I))
                if not m:
                    raise RuntimeError("The page has no og:image; ask the user for a direct image link or file.")
                import html as htmlmod
                img_url = urllib.parse.urljoin(src, htmlmod.unescape(m.group(1)))
                req = urllib.request.Request(img_url, headers={"User-Agent": "Mozilla/5.0 (Siril Claude Assistant)"})
                with urllib.request.urlopen(req, timeout=30) as r:
                    body = r.read(30_000_000)
            data = np.frombuffer(body, np.uint8)
            img = cv2.imdecode(data, cv2.IMREAD_COLOR)
        else:
            path = os.path.expanduser(src)
            if not os.path.isabs(path):
                with contextlib.suppress(Exception):
                    path = os.path.join(self.siril.get_siril_wd(), path)
            if not os.path.isfile(path):
                raise RuntimeError(f"File not found: {path}")
            img = cv2.imread(path, cv2.IMREAD_COLOR)
        if img is None:
            raise RuntimeError("Could not decode the reference image (use JPG/PNG/TIFF/WebP).")
        if img.dtype != np.uint8:
            img = cv2.convertScaleAbs(img, alpha=255.0 / max(1, img.max()))
        stats = self._look_stats(img)
        b64, scale, ow, oh = self._encode_jpeg(img)
        return [{"type": "text", "text": f"Reference image ({img.shape[1]}x{img.shape[0]}, shown {ow}x{oh}). "
                                         f"Look metrics (0-1, display space): {json.dumps(stats)}"},
                {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": b64}}]

    def t_view_image(self, region=None, linked=False, stretch="auto"):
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
        if stretch == "none":
            # real pixel values as the final image would look when saved (for already stretched data)
            arr = np.asarray(si.get_image_pixeldata(shape=shape), dtype=np.float32)
            if arr.max() > 1.5:
                arr = arr / 65535.0
            arr = (np.clip(arr, 0, 1) * 255).astype(np.uint8)
        else:
            arr = np.asarray(si.get_image_pixeldata(shape=shape, preview=True, linked=bool(linked)))
        if arr.ndim == 3:
            arr = np.transpose(arr, (1, 2, 0))
            arr = arr[:, :, ::-1]          # RGB -> BGR for cv2
        arr = np.ascontiguousarray(arr[::-1])   # bottom-up -> top-down
        if arr.dtype != np.uint8:
            arr = np.clip(arr, 0, 255).astype(np.uint8)
        if arr.ndim == 2:
            arr = cv2.cvtColor(arr, cv2.COLOR_GRAY2BGR)
        b64, scale, ow, oh = self._encode_jpeg(arr)
        if stretch == "none":
            desc = (f"Actual pixel values (no display stretch) of {'region ' + str(region) if region else 'full image'}; "
                    f"image size {w}x{h}x{c}; shown at scale {scale:.3f} ({ow}x{oh} px). "
                    f"Look metrics (0-1): {json.dumps(self._look_stats(arr))}")
        else:
            desc = (f"Autostretched preview ({'linked' if linked else 'unlinked'}) of "
                    f"{'region ' + str(region) if region else 'full image'}; image size {w}x{h}x{c}; "
                    f"shown at scale {scale:.3f} ({ow}x{oh} px). Note: the stretch is display-only and "
                    f"exaggerates noise/gradients of linear data; use stretch='none' for stretched images.")
        return [{"type": "text", "text": desc},
                {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": b64}}]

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
        self.journal.ensure_start()
        sig_before = self.journal.signature() if self.journal.enabled() else None
        buf = io.StringIO()
        try:
            with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(buf):
                exec(compile(code, "<claude>", "exec"), self.py_ns)
        except Exception:
            buf.write("\n" + traceback.format_exc())
        res = buf.getvalue() or "(no output)"
        if self.journal.enabled():
            sig_after = self.journal.signature()
            if sig_after is not None and sig_after != sig_before:
                first = next((l.strip("# ").strip() for l in code.splitlines() if l.strip()), "")
                step = self.journal.record(code, first if code.lstrip().startswith("#") else "Krok w Pythonie",
                                           kind="python")
                if step:
                    res += f"\njournal: image changed, saved as {JOURNAL_DIR}/{step['file']}"
        return _trunc(res)


# --------------------------------------------------------------------------- #
# Agent loop
# --------------------------------------------------------------------------- #

class Agent:
    """Runs a conversation turn with tool use. UI callbacks:
       on_text(str), on_status(str), on_tool(name, input_dict)."""

    def __init__(self, siril, store, cfg, on_text, on_status, on_tool, confirm=None, on_progress=None):
        self.siril, self.store, self.cfg = siril, store, cfg
        self.on_text, self.on_status, self.on_tool = on_text, on_status, on_tool
        self.tools = SirilTools(siril, cfg, confirm=confirm, notify=on_status, progress=on_progress,
                                errlog=store.log_error)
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
        loops = 250 if ("[CEL]" in user_text[:30] or "[NAJLEPSZY]" in user_text[:30]) else int(self.cfg.get("max_tool_loops", 40))
        for _ in range(loops):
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

    def __init__(self, siril, store, cfg, on_text, on_status, on_tool, confirm=None, on_progress=None):
        self.siril, self.store, self.cfg = siril, store, cfg
        self.on_text, self.on_status, self.on_tool = on_text, on_status, on_tool
        self.cli = find_claude_cli(cfg)
        if not self.cli:
            raise RuntimeError("Nie znaleziono Claude Code ('claude'). Zainstaluj go albo ustaw klucz API.")
        self.tools = SirilTools(siril, cfg, confirm=confirm, notify=on_status, progress=on_progress,
                                errlog=store.log_error)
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
                    self.store.log_error("claude code result error", msg)
                    self.on_text(f"[Claude Code: {msg}]")
        self.proc.wait()
        if not result_seen and not self.cancel.is_set():
            err = "".join(err_lines).strip()
            if sid and ("session" in err.lower() or "resume" in err.lower()):
                return False
            self.store.log_error("claude code exited without result",
                                 f"exit={self.proc.returncode}\n{err[-4000:]}")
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


def create_agent(siril, store, cfg, on_text, on_status, on_tool, confirm=None, on_progress=None):
    cls = ClaudeCodeAgent if pick_backend(cfg) == "claude_code" else Agent
    return cls(siril, store, cfg, on_text, on_status, on_tool, confirm, on_progress)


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
        elif opt == "-errors":
            try:
                with open(store.errors_path, encoding="utf-8") as f:
                    tail = f.read()[-6000:]
            except FileNotFoundError:
                tail = "(brak błędów)"
            siril_print(siril, f"Log błędów ({store.errors_path}):\n{tail}", s.LogColor.SALMON)
            return
        elif opt == "-goal" and args:
            src = args.pop(0)
            args = GOAL_PROMPT.format(src=src, desc=" ".join(args) or "(kieruj się wzorem)", n=8).split(" ")
            break
        elif opt == "-best":
            args = BEST_PROMPT.format(desc=" ".join(args) or "(brak, zdecyduj sam)", n=12).split(" ")
            break
        elif opt == "-learn":
            args = ["[TRYB NAUKI]"] + args
            break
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
    siril_print(siril, f"Ty: {short_display(question)}", s.LogColor.BLUE)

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
        store.log_error("console turn", traceback.format_exc())
        siril_print(siril, "Claude: " + describe_api_error(e), s.LogColor.RED)


# --------------------------------------------------------------------------- #
# GUI mode (PyQt6)
# --------------------------------------------------------------------------- #

ACTIONS = {
    "Ocena": [
        ("Oceń zdjęcie", "Oceń jakość aktualnie wczytanego obrazu: szum/SNR, gradienty, gwiazdy (FWHM, okrągłość, "
                         "pole), kolory, obcięcia, etap linear/nielinear. Daj werdykt i listę kolejnych kroków."),
        ("Gwiazdy i optyka", "Przeanalizuj gwiazdy w całym polu: FWHM, okrągłość, różnice między rogami i środkiem. "
                             "Czy widać tilt, komę, krzywiznę pola, błędy prowadzenia lub ostrości? Obejrzyj rogi 1:1."),
        ("Tło i gradienty", "Oceń tło: gradienty, winietowanie, zafarb kolorystyczny. Zaproponuj metodę i parametry "
                            "usuwania gradientu, ale niczego jeszcze nie zmieniaj."),
        ("Szum i SNR", "Oceń poziom szumu i SNR obrazu. Czy warto odszumiać teraz, czy po rozciągnięciu? Jakie "
                       "narzędzie i siła?"),
        ("Oceń sekwencję", "Przeanalizuj wczytaną sekwencję: jakość każdej klatki (FWHM, okrągłość, tło, liczba "
                           "gwiazd), które odrzucić i dlaczego, jak najlepiej ją zestackować."),
    ],
    "Obróbka": [
        ("Nadzoruj stackowanie", "Nadzoruj stackowanie moich danych od początku do końca: sprawdź katalog roboczy "
                                 "i pliki (lights/darks/flats/biases), zaplanuj kroki, wykonaj kalibrację, "
                                 "rejestrację i stack. Po każdym etapie sprawdź wynik i log, oceń klatki i odrzuć "
                                 "słabe, a na końcu oceń stack i podsumuj. Przed startem pokaż plan i zapytaj o "
                                 "rzeczy, których nie da się ustalić z plików."),
        ("Usuń gradient", "Usuń gradient z obrazu: oceń tło, dobierz metodę i parametry, wykonaj, sprawdź wynik "
                          "i porównaj przed/po."),
        ("Kalibracja kolorów", "Wykonaj kalibrację kolorów (najlepiej SPCC po plate solvingu), sprawdź wynik i balans tła."),
        ("Odszumianie", "Odszum obraz: oceń szum i etap obróbki, dobierz narzędzie i siłę, wykonaj i porównaj przed/po."),
        ("Rozciągnij", "Rozciągnij obraz z danych liniowych do nieliniowych (np. GHT/asinh), dbając o gwiazdy i "
                       "tło. Pokaż wynik."),
        ("Pełna obróbka", "Przeprowadź pełny post-processing wczytanego stacka krok po kroku (kadrowanie, gradient, "
                          "kolor, dekonwolucja/odszumianie, rozciąganie, nasycenie), weryfikując każdy krok. "
                          "Zapisuj etapy pod nowymi nazwami."),
    ],
    "Nauka": [
        ("Podstawy Siril", "Naucz mnie podstaw Siril: katalog roboczy, sekwencje, konsola i skrypty, typowy workflow."),
        ("Kalibracja klatek", "Naucz mnie kalibracji: bias, dark, flat, dark-flat, master frames, kiedy co jest potrzebne."),
        ("Rejestracja i stack", "Naucz mnie rejestracji i stackowania: metody, normalizacja, odrzucanie pikseli, "
                                "wybór klatek, ważenie."),
        ("Gradienty", "Naucz mnie usuwania gradientów: skąd się biorą, subsky/RBF/GraXpert, próbki tła."),
        ("Kolor (SPCC)", "Naucz mnie kalibracji kolorów: plate solving, PCC vs SPCC, neutralizacja tła."),
        ("Rozciąganie", "Naucz mnie rozciągania histogramu: dane liniowe, autostretch vs GHT vs asinh, punkt czerni."),
        ("Szum i dekonwolucja", "Naucz mnie odszumiania i dekonwolucji: kiedy i jak, PSF, artefakty."),
        ("Gwiazdy (StarNet)", "Naucz mnie pracy z gwiazdami: StarNet, redukcja gwiazd, rekombinacja."),
        ("Ocena jakości", "Naucz mnie oceniać zdjęcia: FWHM, okrągłość, SNR, tło, jak czytać statystyki Siril."),
    ],
}

STYLE = """
QWidget { background:#1e1f22; color:#e6e6e6; font-size:13px; }
QTextBrowser { background:#17181a; border:1px solid #2e3035; border-radius:8px; padding:6px; }
QPlainTextEdit, QLineEdit { background:#2b2d31; border:1px solid #3a3d44; border-radius:8px; padding:6px; }
QPlainTextEdit:focus, QLineEdit:focus { border:1px solid #d97757; }
QPushButton { background:#2b2d31; border:1px solid #3a3d44; border-radius:7px; padding:6px 10px; }
QPushButton:hover { background:#34373d; border-color:#d97757; }
QPushButton:disabled { color:#6b6f78; }
QPushButton#primary { background:#d97757; color:#1b1b1b; border:none; font-weight:bold; }
QPushButton#primary:hover { background:#e88a6b; }
QPushButton#danger { background:#5a2a2a; border:1px solid #7a3a3a; }
QComboBox { background:#2b2d31; border:1px solid #3a3d44; border-radius:7px; padding:4px 8px; }
QTabWidget::pane { border:1px solid #2e3035; border-radius:8px; top:-1px; }
QTabBar::tab { background:#25272b; padding:6px 14px; border-top-left-radius:7px; border-top-right-radius:7px; margin-right:2px; }
QTabBar::tab:selected { background:#2f3136; color:#d97757; }
QProgressBar { background:#2b2d31; border:none; border-radius:5px; height:10px; text-align:center; font-size:10px; }
QProgressBar::chunk { background:#d97757; border-radius:5px; }
QLabel#title { font-size:15px; font-weight:bold; color:#d97757; }
QLabel#muted { color:#9aa0a6; }
QCheckBox { spacing:6px; }
"""


GOAL_PROMPT = """[CEL] Doprowadź mój obraz do rezultatu podobnego do wzoru.
Wzór: {src}
Opis celu: {desc}
Zasady pracy:
1. Najpierw obejrzyj wzór (view_reference) i mój obraz (siril_status, view_image: stretch='auto' dla danych liniowych, 'none' dla rozciągniętych). Opisz różnice (tło, kontrast, kolor, nasycenie, gwiazdy, szczegół, szum) i plan.
2. Pracuj iteracyjnie, maksymalnie {n} rund. Każda runda: jedna przemyślana zmiana (lub kilka powiązanych), porównanie ze wzorem (view_image stretch='none' + metryki vs metryki wzoru) i krótka ocena postępu w %.
3. Jeśli krok pogorszył wynik, wróć do poprzedniego kroku (load pliku z folderu process-nerd-astro-code) i spróbuj inaczej.
4. Jeśli czegoś nie da się osiągnąć z tych danych (np. SNR, czas naświetlania, ogniskowa, pole widzenia, filtry, rozdzielczość), powiedz wprost czego i dlaczego, a potem spróbuj najlepszej alternatywy.
5. Pracuj tak długo, aż wynik będzie wystarczająco blisko celu albo skończą się rundy. Na końcu podsumuj: co zrobiłeś, ocena podobieństwa w %, nazwa pliku wyniku i co jeszcze dałoby się poprawić (np. więcej klatek).
Nigdy nie nadpisuj oryginalnych plików."""


BEST_PROMPT = """[NAJLEPSZY] Doprowadź mój obraz do najlepszego możliwego rezultatu z tych danych.
Dodatkowe życzenia: {desc}
Zasady pracy:
1. Oceń stan wyjściowy (etap linear/nieliniowy, szum, tło, gwiazdy, kolor, szczegół) i wystaw ocenę 0-100 według kryteriów: tło (neutralne, równe, bez gradientów), kolor, szczegół i ostrość, szum, gwiazdy (rozmiar, kolor, brak halo), zakres tonalny (bez obcięć), artefakty. Użyj pomiarów, nie zgaduj.
2. Pracuj w rundach, maksymalnie {n}. Każda runda: najważniejsza poprawka według oceny, ponowna ocena 0-100 z krótkim uzasadnieniem.
3. Gdy runda obniżyła ocenę, wróć do najlepszego kroku (load pliku z folderu process-nerd-astro-code) i spróbuj innej metody lub parametrów.
4. Kończ dopiero wtedy, gdy 2 kolejne rundy nie poprawiły oceny o więcej niż 2 punkty albo skończą się rundy.
5. Mów wprost, czego nie da się poprawić z tych danych i dlaczego oraz co by pomogło (więcej klatek, flaty, dithering...).
6. Na końcu wczytaj najlepszy krok, zapisz go jako best_final (FITS i TIFF 16-bit) i podsumuj historię ocen.
Nigdy nie nadpisuj oryginalnych plików."""


def short_display(text):
    """Hide the long internal instructions of goal/best prompts in the chat view."""
    if text.startswith(("[CEL]", "[NAJLEPSZY]", "[TRYB NAUKI] [CEL]", "[TRYB NAUKI] [NAJLEPSZY]")):
        head = text.split("Zasady pracy:")[0].strip()
        head = head.replace("[TRYB NAUKI] ", "🎓 ").replace("[CEL] ", "🎯 ").replace("[NAJLEPSZY] ", "⭐ ")
        return head
    if text.startswith("[TRYB NAUKI] "):
        return "🎓 " + text[len("[TRYB NAUKI] "):]
    return text


def gui_main(siril):
    s.ensure_installed("PyQt6")
    from html import escape
    from PyQt6.QtCore import Qt, QThread, pyqtSignal, QObject, QTimer, QUrl
    from PyQt6.QtGui import QTextCursor, QTextDocument, QDesktopServices, QPixmap
    from PyQt6.QtWidgets import (QApplication, QWidget, QVBoxLayout, QHBoxLayout, QGridLayout, QTextBrowser,
                                 QPlainTextEdit, QPushButton, QLabel, QDialog, QFormLayout, QLineEdit,
                                 QComboBox, QCheckBox, QDialogButtonBox, QMessageBox, QTabWidget,
                                 QProgressBar, QSizePolicy, QSpinBox, QFileDialog)

    app = QApplication.instance() or QApplication(sys.argv)
    store = Store(siril)

    class Bridge(QObject):
        text = pyqtSignal(str)
        status = pyqtSignal(str)
        tool = pyqtSignal(str, str)
        progress = pyqtSignal(str, float, float, float)
        delivered = pyqtSignal(int)
        step = pyqtSignal(str)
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
                store.log_error("conversation turn", f"{err}\n{traceback.format_exc()}")
            self.bridge.done.emit(err)

    class ChatInput(QPlainTextEdit):
        submitted = pyqtSignal()

        def keyPressEvent(self, ev):
            if ev.key() in (Qt.Key.Key_Return, Qt.Key.Key_Enter) and \
                    not (ev.modifiers() & Qt.KeyboardModifier.ShiftModifier):
                self.submitted.emit()
                return
            super().keyPressEvent(ev)

    class Settings(QDialog):
        def __init__(self, cfg, parent=None):
            super().__init__(parent)
            self.setWindowTitle("Ustawienia Claude")
            self.setMinimumWidth(460)
            f = QFormLayout(self)
            self.backend = QComboBox()
            for label, val in [("Zalogowany (Claude.ai / Claude Code)", "claude_code"),
                               ("Klucz API Anthropic", "api"), ("Automatycznie", "auto")]:
                self.backend.addItem(label, val)
            self.backend.setCurrentIndex(max(0, self.backend.findData(cfg.get("backend", "auto"))))
            self.cc_model = QLineEdit(cfg.get("cc_model", ""))
            self.cc_model.setPlaceholderText("puste = domyślny (np. opus, sonnet)")
            self.key = QLineEdit(cfg.get("api_key", ""))
            self.key.setEchoMode(QLineEdit.EchoMode.Password)
            self.key.setPlaceholderText("sk-ant-...")
            self.model = QComboBox(); self.model.setEditable(True)
            self.model.addItems(["claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2", "claude-haiku-5-5"])
            self.model.setCurrentText(cfg["model"])
            self.effort = QComboBox(); self.effort.addItems(["low", "medium", "high", "xhigh", "max"])
            self.effort.setCurrentText(cfg.get("effort", "high"))
            self.confirm = QCheckBox("Pytaj przed każdą komendą Siril / kodem Python")
            self.confirm.setChecked(bool(cfg.get("confirm_commands")))
            self.py = QCheckBox("Pozwól uruchamiać kod Python (pełny dostęp do sirilpy)")
            self.py.setChecked(bool(cfg.get("allow_python", True)))
            self.journal = QCheckBox("Zapisuj każdą zmianę jako plik w process-nerd-astro-code (+ historia)")
            self.journal.setChecked(bool(cfg.get("journal", True)))
            f.addRow("Połączenie:", self.backend)
            f.addRow("Model (Claude Code):", self.cc_model)
            f.addRow("Klucz API:", self.key)
            f.addRow("Model (API):", self.model)
            f.addRow("Wysiłek (effort):", self.effort)
            f.addRow(self.confirm)
            f.addRow(self.py)
            f.addRow(self.journal)
            bb = QDialogButtonBox(QDialogButtonBox.StandardButton.Ok | QDialogButtonBox.StandardButton.Cancel)
            bb.accepted.connect(self.accept); bb.rejected.connect(self.reject)
            f.addRow(bb)

    def md_to_html(md):
        doc = QTextDocument()
        doc.setMarkdown(md)
        h = doc.toHtml()
        a, b = h.find("<body"), h.rfind("</body>")
        if a >= 0 and b > a:
            h = h[h.find(">", a) + 1:b]
        return h

    class Window(QWidget):
        def __init__(self):
            super().__init__()
            self.setWindowTitle(f"Claude dla Siril {VERSION}")
            self.resize(720, 900)
            self.setStyleSheet(STYLE)
            self.cfg = store.load_config()
            self.worker = None
            self.agent = None
            self.turn_start = None
            self.bridge = Bridge()
            self.bridge.text.connect(self.add_claude)
            self.bridge.status.connect(self.set_status)
            self.bridge.tool.connect(self.add_tool)
            self.bridge.progress.connect(self.on_progress)
            self.bridge.delivered.connect(self.on_delivered)
            self.bridge.step.connect(self.on_step)
            self.ba_folder = self.cfg.get("journal_folder") or None
            self.ba_index = -1
            self.bridge.done.connect(self.finished)
            self.bridge.confirm_req.connect(self.ask_confirm, Qt.ConnectionType.QueuedConnection)
            self._confirm_ev = threading.Event()
            self._confirm_ok = False

            lay = QVBoxLayout(self)
            lay.setContentsMargins(10, 10, 10, 10)
            lay.setSpacing(8)

            # header
            top = QHBoxLayout()
            title = QLabel("✦ Claude dla Siril"); title.setObjectName("title")
            top.addWidget(title)
            top.addStretch(1)
            self.mode = QComboBox()
            for label, val in [("Zalogowany (Claude.ai)", "claude_code"), ("Klucz API", "api"),
                               ("Automatycznie", "auto")]:
                self.mode.addItem(label, val)
            self.mode.setCurrentIndex(max(0, self.mode.findData(self.cfg.get("backend", "auto"))))
            self.mode.currentIndexChanged.connect(self.mode_changed)
            self.mode.setToolTip("Sposób łączenia z Claude")
            top.addWidget(self.mode)
            self.btn_ba = QPushButton("🖼 Przed/Po"); self.btn_ba.setCheckable(True)
            self.btn_ba.setToolTip("Pokaż/ukryj porównanie przed i po dla kroków obróbki")
            self.btn_ba.toggled.connect(lambda on: self.ba_panel.setVisible(on))
            top.addWidget(self.btn_ba)
            for text, tip, slot in [("Nowa", "Nowa rozmowa", self.new_chat),
                                    ("Błędy", "Otwórz plik z logiem błędów", self.open_errors),
                                    ("⚙", "Ustawienia", self.settings)]:
                b = QPushButton(text); b.setToolTip(tip); b.clicked.connect(slot)
                top.addWidget(b)
                if text == "Nowa":
                    self.btn_new = b
            lay.addLayout(top)

            # action tabs
            self.tabs = QTabWidget()
            self.tabs.setSizePolicy(QSizePolicy.Policy.Preferred, QSizePolicy.Policy.Maximum)
            self.tabs.setMaximumHeight(185)
            self.learn = QCheckBox("Tryb nauki: Claude tłumaczy każdy krok, zanim go wykona")
            self.learn.setChecked(bool(self.cfg.get("learn_mode", False)))
            self.learn.toggled.connect(self.learn_toggled)
            for tab, items in ACTIONS.items():
                w = QWidget(); g = QGridLayout(w); g.setContentsMargins(6, 6, 6, 6); g.setSpacing(6)
                g.setAlignment(Qt.AlignmentFlag.AlignTop)
                cols = 3
                for i, (label, prompt) in enumerate(items):
                    b = QPushButton(label); b.setToolTip(prompt)
                    learn = tab == "Nauka"
                    b.clicked.connect(lambda _=False, p=prompt, l=learn: self.send(p, force_learn=l))
                    g.addWidget(b, i // cols, i % cols)
                if tab == "Nauka":
                    g.addWidget(self.learn, (len(items) + cols - 1) // cols, 0, 1, cols)
                self.tabs.addTab(w, tab)
            self.tabs.addTab(self._goal_tab(), "Cel 🎯")
            lay.addWidget(self.tabs)

            # before / after panel
            self.ba_panel = self._before_after_panel()
            lay.addWidget(self.ba_panel)

            # chat
            self.view = QTextBrowser(); self.view.setOpenExternalLinks(True)
            lay.addWidget(self.view, 1)

            # progress panel
            prog = QHBoxLayout()
            self.bar = QProgressBar(); self.bar.setMaximumWidth(220); self.bar.setTextVisible(True); self.bar.hide()
            self.prog_label = QLabel(""); self.prog_label.setObjectName("muted")
            self.timer_label = QLabel(""); self.timer_label.setObjectName("muted")
            prog.addWidget(self.bar)
            prog.addWidget(self.prog_label, 1)
            prog.addWidget(self.timer_label)
            lay.addLayout(prog)
            self.status = QLabel(""); self.status.setObjectName("muted"); self.status.setWordWrap(True)
            lay.addWidget(self.status)

            # input
            row = QHBoxLayout()
            self.input = ChatInput(); self.input.setFixedHeight(74)
            self.input.setPlaceholderText("Napisz do Claude… (Enter wysyła, Shift+Enter nowa linia). "
                                          "Możesz pisać także w trakcie pracy.")
            self.input.submitted.connect(lambda: self.send())
            row.addWidget(self.input, 1)
            col = QVBoxLayout()
            self.btn_send = QPushButton("Wyślij"); self.btn_send.setObjectName("primary")
            self.btn_send.clicked.connect(lambda: self.send())
            self.btn_stop = QPushButton("Stop"); self.btn_stop.setObjectName("danger")
            self.btn_stop.clicked.connect(self.stop); self.btn_stop.setEnabled(False)
            col.addWidget(self.btn_send); col.addWidget(self.btn_stop)
            row.addLayout(col)
            lay.addLayout(row)

            self.tick = QTimer(self); self.tick.timeout.connect(self.update_timer); self.tick.start(1000)
            self.ba_show_last(show=False)
            self.render_history()
            self.input.setFocus()

        # ---- before / after ---------------------------------------------- #
        def _before_after_panel(self):
            w = QWidget()
            v = QVBoxLayout(w); v.setContentsMargins(0, 0, 0, 0); v.setSpacing(4)
            hdr = QHBoxLayout()
            self.ba_title = QLabel("Brak zapisanych kroków"); self.ba_title.setObjectName("muted")
            self.ba_title.setWordWrap(True)
            hdr.addWidget(self.ba_title, 1)
            for text, tip, slot in [("◀", "Poprzedni krok", lambda: self.ba_go(-1)),
                                    ("▶", "Następny krok", lambda: self.ba_go(1)),
                                    ("Wczytaj w Siril", "Wczytaj w Siril obraz po tym kroku", self.ba_load),
                                    ("Folder", "Otwórz folder process-nerd-astro-code", self.ba_open_folder),
                                    ("Historia", "Otwórz historia.md", self.ba_open_history)]:
                b = QPushButton(text); b.setToolTip(tip); b.clicked.connect(slot)
                hdr.addWidget(b)
            v.addLayout(hdr)
            imgs = QHBoxLayout()
            self.ba_labels = []
            for cap in ("PRZED", "PO"):
                col = QVBoxLayout()
                c = QLabel(cap); c.setObjectName("muted"); c.setAlignment(Qt.AlignmentFlag.AlignCenter)
                im = QLabel(); im.setMinimumHeight(200); im.setAlignment(Qt.AlignmentFlag.AlignCenter)
                im.setStyleSheet("background:#111214;border:1px solid #2e3035;border-radius:6px")
                im.setSizePolicy(QSizePolicy.Policy.Ignored, QSizePolicy.Policy.Ignored)
                col.addWidget(c); col.addWidget(im, 1)
                imgs.addLayout(col)
                self.ba_labels.append(im)
            v.addLayout(imgs, 1)
            w.setMinimumHeight(250); w.setMaximumHeight(330)
            w.setVisible(False)
            return w

        def _ba_steps(self):
            return Journal.load_steps(self.ba_folder) if self.ba_folder else []

        def _ba_set_img(self, label, step):
            if step and step.get("preview"):
                pm = QPixmap(os.path.join(self.ba_folder, step["preview"]))
                if not pm.isNull():
                    label.setPixmap(pm.scaled(label.width() or 300, label.height() or 200,
                                              Qt.AspectRatioMode.KeepAspectRatio,
                                              Qt.TransformationMode.SmoothTransformation))
                    label.setToolTip(step.get("file", ""))
                    return
            label.clear(); label.setText("—")

        def ba_render(self):
            steps = self._ba_steps()
            if not steps:
                self.ba_title.setText("Brak zapisanych kroków. Każda zmiana obrazu pojawi się tutaj.")
                for l in self.ba_labels:
                    l.clear()
                return
            i = max(0, min(self.ba_index if self.ba_index >= 0 else len(steps) - 1, len(steps) - 1))
            self.ba_index = i
            cur = steps[i]
            prev = steps[i - 1] if i > 0 else None
            name = cur["command"].split()[0] if cur["kind"] == "siril" else cur["kind"]
            self.ba_title.setText(f"Krok {cur['n']:03d}/{len(steps) - 1:03d} · {name} · "
                                  f"{cur.get('description') or cur['command'][:80]}")
            self._ba_set_img(self.ba_labels[0], prev)
            self._ba_set_img(self.ba_labels[1], cur)

        def ba_go(self, d):
            steps = self._ba_steps()
            if steps:
                self.ba_index = max(0, min(self.ba_index + d, len(steps) - 1))
                self.ba_render()

        def ba_show_last(self, show=True):
            self.ba_index = -1
            self.ba_render()
            if show and self._ba_steps() and not self.btn_ba.isChecked():
                self.btn_ba.setChecked(True)

        def on_step(self, payload):
            step = json.loads(payload)
            self.ba_folder = step.get("folder")
            if self.cfg.get("journal_folder") != self.ba_folder:
                self.cfg["journal_folder"] = self.ba_folder
                store.save_config(self.cfg)
            self.add_info(f"💾 zapisano krok {step['n']:03d}: {step['file']}", "#7fb2bf")
            self.ba_show_last()

        def ba_load(self):
            steps = self._ba_steps()
            if not steps or self.busy():
                return
            path = os.path.join(self.ba_folder, steps[self.ba_index]["file"])
            try:
                siril.cmd(f'load "{path}"')
                self.add_info(f"Wczytano w Siril: {steps[self.ba_index]['file']}")
            except Exception as e:
                store.log_error("load step", str(e))
                QMessageBox.warning(self, "Wczytaj", f"Nie udało się wczytać: {e}")

        def ba_open_folder(self):
            if self.ba_folder and os.path.isdir(self.ba_folder):
                QDesktopServices.openUrl(QUrl.fromLocalFile(self.ba_folder))

        def ba_open_history(self):
            if self.ba_folder:
                p = os.path.join(self.ba_folder, "historia.md")
                if os.path.exists(p):
                    QDesktopServices.openUrl(QUrl.fromLocalFile(p))

        def resizeEvent(self, ev):
            super().resizeEvent(ev)
            if hasattr(self, "ba_labels") and self.ba_panel.isVisible():
                self.ba_render()

        # ---- goal tab --------------------------------------------------- #
        def _goal_tab(self):
            w = QWidget(); g = QGridLayout(w); g.setContentsMargins(6, 6, 6, 6); g.setSpacing(6)
            g.setAlignment(Qt.AlignmentFlag.AlignTop)
            self.goal_src = QLineEdit()
            self.goal_src.setPlaceholderText("Link albo plik ze zdjęciem, które Ci się podoba (opcjonalnie)")
            pick = QPushButton("Plik…"); pick.clicked.connect(self._pick_goal_file)
            self.goal_desc = QPlainTextEdit(); self.goal_desc.setFixedHeight(54)
            self.goal_desc.setPlaceholderText("Opisz efekt, np. ciemne neutralne tło, mocne kolory mgławicy, "
                                              "mniejsze gwiazdy, bez szumu…")
            self.goal_rounds = QSpinBox(); self.goal_rounds.setRange(1, 30); self.goal_rounds.setValue(8)
            self.goal_rounds.setPrefix("max rund: ")
            go = QPushButton("🎯 Doprowadź do wzoru"); go.clicked.connect(self.start_goal)
            go.setToolTip("Pracuje runda po rundzie, porównując z wzorem/opisem, aż dojdzie do celu")
            cmp_ = QPushButton("Tylko porównaj"); cmp_.clicked.connect(lambda: self.start_goal(compare_only=True))
            best = QPushButton("⭐ Doprowadź do najlepszego rezultatu"); best.setObjectName("primary")
            best.setToolTip("Bez wzoru: ocenia obraz 0-100 i poprawia go tak długo, aż kolejne rundy "
                            "przestaną cokolwiek poprawiać")
            best.clicked.connect(self.start_best)
            g.addWidget(self.goal_src, 0, 0, 1, 3); g.addWidget(pick, 0, 3)
            g.addWidget(self.goal_desc, 1, 0, 1, 4)
            g.addWidget(self.goal_rounds, 2, 0); g.addWidget(cmp_, 2, 1); g.addWidget(go, 2, 2, 1, 2)
            g.addWidget(best, 3, 0, 1, 4)
            return w

        def start_best(self):
            desc = self.goal_desc.toPlainText().strip()
            n = max(self.goal_rounds.value(), 12) if self.goal_rounds.value() == 8 else self.goal_rounds.value()
            self.send(BEST_PROMPT.format(desc=desc or "(brak, zdecyduj sam)", n=n))

        def _pick_goal_file(self):
            fn, _ = QFileDialog.getOpenFileName(self, "Zdjęcie wzorcowe", os.path.expanduser("~"),
                                                "Obrazy (*.jpg *.jpeg *.png *.tif *.tiff *.webp);;Wszystkie (*)")
            if fn:
                self.goal_src.setText(fn)

        def start_goal(self, compare_only=False):
            src = self.goal_src.text().strip()
            desc = self.goal_desc.toPlainText().strip()
            if not src and not desc:
                QMessageBox.information(self, "Cel", "Podaj link/plik wzorcowy albo opisz efekt, który chcesz uzyskać.")
                return
            if compare_only:
                prompt = ("Porównaj mój aktualny obraz ze wzorem i opisem, bez zmieniania czegokolwiek. "
                          f"Wzór: {src or '(brak, tylko opis)'}. Opis: {desc or '(brak)'}. Pokaż różnice "
                          "(tło, kontrast, kolor, nasycenie, gwiazdy, szczegół, szum), ocenę podobieństwa w % "
                          "i plan, jak dojść do wzoru, oraz czego nie da się osiągnąć z tymi danymi.")
            else:
                prompt = GOAL_PROMPT.format(src=src or "(brak, tylko opis)", desc=desc or "(brak, kieruj się wzorem)",
                                            n=self.goal_rounds.value())
            self.send(prompt)

        # ---- transcript ------------------------------------------------- #
        def _append(self, html):
            self.view.moveCursor(QTextCursor.MoveOperation.End)
            self.view.insertHtml(html)
            self.view.insertHtml("<br>")
            self.view.moveCursor(QTextCursor.MoveOperation.End)
            sb = self.view.verticalScrollBar(); sb.setValue(sb.maximum())

        def _bubble(self, who, color, bg, body_html, align_right=False):
            ml, mr = ("60", "0") if align_right else ("0", "40")
            return (f"<table width='100%' cellspacing='0' cellpadding='0' style='margin-left:{ml}px;margin-right:{mr}px'>"
                    f"<tr><td style='background:{bg};padding:8px 10px;border-radius:8px'>"
                    f"<span style='color:{color};font-weight:bold'>{who}</span><br>{body_html}</td></tr></table>")

        def add_user(self, t, note=False):
            who = "Ty · dopisane w trakcie" if note else "Ty"
            self._append(self._bubble(who, "#9ec3ff", "#243449", escape(short_display(t)).replace("\n", "<br>"), True))

        def add_claude(self, t):
            self._append(self._bubble("Claude", "#e5936f", "#26282c", md_to_html(t)))

        def add_tool(self, name, detail):
            icon = {"siril_command": "▶", "view_image": "👁", "run_python": "🐍"}.get(name, "⚙")
            d = escape(detail[:220]) if detail else ""
            self._append(f"<div style='color:#8b9099;font-family:Menlo,monospace;font-size:11px'>"
                         f"{icon} {escape(name)}{' · ' + d if d else ''}</div>")

        def add_info(self, t, color="#8b9099"):
            self._append(f"<div style='color:{color};font-size:11px'>{escape(t)}</div>")

        def set_status(self, t):
            self.status.setText("💭 " + t[:300] if t else "")

        def render_history(self):
            self.view.clear()
            n = 0
            if pick_backend(self.cfg) == "claude_code":
                for m in store.load_transcript():
                    n += 1
                    if m["role"] == "user":
                        self.add_user(m.get("text", ""), note=m.get("note", False))
                    elif m["role"] == "assistant":
                        self.add_claude(m.get("text", ""))
                    elif m["role"] == "tool":
                        self.add_tool(m.get("name", ""), m.get("detail", ""))
            else:
                for m in store.load_history():
                    for b in m.get("content", []) if isinstance(m.get("content"), list) else []:
                        n += 1
                        if m["role"] == "user" and b.get("type") == "text":
                            self.add_user(b["text"])
                        elif m["role"] == "assistant" and b.get("type") == "text" and b.get("text", "").strip():
                            self.add_claude(b["text"])
                        elif m["role"] == "assistant" and b.get("type") == "tool_use":
                            self.add_tool(b["name"], tool_detail(b["name"], b.get("input", {})))
            if not n:
                self.add_claude("**Cześć!** Jestem połączony z Siril: uruchamiam komendy, mierzę gwiazdy, tło i szum, "
                                "oglądam obraz i oceniam klatki sekwencji.\n\n"
                                "- **Ocena**: werdykt o zdjęciu lub sekwencji\n"
                                "- **Obróbka**: np. *Nadzoruj stackowanie* od surowych klatek do stacka\n"
                                "- **Nauka**: tłumaczę narzędzia na Twoich danych\n\n"
                                "Możesz też pisać w trakcie mojej pracy, a uwzględnię to przy następnym kroku.")

        # ---- progress ---------------------------------------------------- #
        def on_progress(self, label, frac, elapsed, eta):
            if not label:
                self.bar.hide(); self.prog_label.setText("")
                return
            parts = [label]
            if frac >= 0:
                self.bar.show(); self.bar.setRange(0, 1000); self.bar.setValue(int(frac * 1000))
                self.bar.setFormat(f"{frac * 100:.0f}%")
            else:
                self.bar.show(); self.bar.setRange(0, 0)   # busy indicator
            parts.append(f"minęło {_fmt_dur(elapsed)}")
            if eta >= 0:
                parts.append(f"zostało ~{_fmt_dur(eta)}")
            elif frac < 0:
                parts.append("czas nieznany")
            self.prog_label.setText(" · ".join(parts))

        def update_timer(self):
            if self.turn_start:
                self.timer_label.setText(f"⏱ {_fmt_dur(time.time() - self.turn_start)}")

        # ---- actions ----------------------------------------------------- #
        def busy(self):
            return bool(self.worker and self.worker.isRunning())

        def make_agent(self):
            ag = create_agent(siril, store, self.cfg,
                              on_text=self.bridge.text.emit,
                              on_status=self.bridge.status.emit,
                              on_tool=lambda n, i: self.bridge.tool.emit(n, tool_detail(n, i)),
                              confirm=self.confirm_from_worker,
                              on_progress=lambda l, f, e, t: self.bridge.progress.emit(
                                  l or "", -1.0 if f is None else float(f), float(e or 0), -1.0 if t is None else float(t)))
            ag.tools.on_delivered = lambda notes: self.bridge.delivered.emit(len(notes))
            ag.tools.on_step = lambda st, prev: self.bridge.step.emit(json.dumps(st))
            return ag

        def send(self, text=None, force_learn=False):
            text = (text if text is not None else self.input.toPlainText()).strip()
            if not text:
                return
            if text == self.input.toPlainText().strip():
                self.input.clear()
            if self.busy():
                # mid-turn message: delivered with the next tool result
                self.agent.tools.add_user_note(text)
                self.add_user(text, note=True)
                if pick_backend(self.cfg) == "claude_code":
                    store.add_transcript("user", text=text, note=True)
                self.add_info("⏳ Claude dostanie to po bieżącym kroku")
                return
            if force_learn or self.learn.isChecked():
                text_to_send = "[TRYB NAUKI] " + text
            else:
                text_to_send = text
            self.add_user(text)
            try:
                self.agent = self.make_agent()
            except Exception as e:
                store.log_error("create agent", traceback.format_exc())
                self.add_claude("⚠ " + describe_api_error(e))
                return
            self.worker = Worker(self.agent, text_to_send, self.bridge)
            self.turn_start = time.time()
            self.btn_send.setText("Dopisz"); self.btn_stop.setEnabled(True); self.btn_new.setEnabled(False)
            self.mode.setEnabled(False)
            self.worker.start()

        def on_delivered(self, n):
            self.add_info("✓ Claude dostał Twoją wiadomość", "#7fbf7f")

        def finished(self, err):
            if err:
                self.add_claude("⚠ " + err)
            took = time.time() - self.turn_start if self.turn_start else 0
            self.turn_start = None
            self.timer_label.setText(f"✓ {_fmt_dur(took)}" if not err else "")
            self.status.setText("")
            self.on_progress("", -1, 0, -1)
            self.btn_send.setText("Wyślij"); self.btn_stop.setEnabled(False); self.btn_new.setEnabled(True)
            self.mode.setEnabled(True)
            leftover = self.agent.tools.take_user_notes() if self.agent else []
            if leftover and not (self.agent and self.agent.cancel.is_set()):
                self.add_info("↪ wysyłam to, co dopisałeś w trakcie")
                QTimer.singleShot(200, lambda: self._send_leftover("\n".join(leftover)))

        def _send_leftover(self, text):
            self.agent = self.make_agent()
            self.worker = Worker(self.agent, text, self.bridge)
            self.turn_start = time.time()
            self.btn_send.setText("Dopisz"); self.btn_stop.setEnabled(True); self.btn_new.setEnabled(False)
            self.mode.setEnabled(False)
            self.worker.start()

        def stop(self):
            if self.agent:
                if hasattr(self.agent, "stop"):
                    self.agent.stop()
                else:
                    self.agent.cancel.set()
                self.status.setText("Zatrzymuję po bieżącym kroku… (komendy Siril w toku nie da się przerwać stąd)")

        def new_chat(self):
            if self.busy():
                return
            store.reset_history()
            self.render_history()

        def open_errors(self):
            if not os.path.exists(store.errors_path):
                with open(store.errors_path, "a", encoding="utf-8"):
                    pass
            QDesktopServices.openUrl(QUrl.fromLocalFile(store.errors_path))
            self.add_info(f"Log błędów: {store.errors_path}")

        def learn_toggled(self, on):
            self.cfg["learn_mode"] = bool(on)
            store.save_config(self.cfg)

        def mode_changed(self, _idx=None):
            if self.busy():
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
                                cc_model=d.cc_model.text().strip(), journal=d.journal.isChecked())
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
