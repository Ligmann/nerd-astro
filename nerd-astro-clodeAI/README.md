# Nerd Astro clodeAI · Claude assistant for Siril

**English** · [Polski](README.pl.md)

A Siril ≥ 1.4 Python plugin that gives Claude full access to your running Siril: it runs commands, reads statistics, FITS headers and sequence data, measures stars and background, looks at the image and, when needed, runs Python code through `sirilpy`. It helps you process and evaluate astrophotos.

## Install

From the repository root: `sh install.sh` (macOS / Linux) or double-click `install.bat` (Windows). Then in Siril: **Scripts → Reload scripts**. On first start Siril installs the `anthropic` package into its own Python environment.

## Connect: Claude.ai subscription (no API key)

If **Claude Code** (`claude`) is installed and logged in, the plugin uses it, so it runs on your Claude.ai subscription and needs no API key. Siril's tools reach Claude Code through a local, token-protected MCP bridge (127.0.0.1); the conversation continues between questions.
Choose the connection in the **Connection** list at the top of the window (Logged in / API key / Automatic), in Settings, or with `pyscript claude.py -backend auto|claude_code|api`.

## API key (optional)

- in the window: **Settings → API key**,
- in the Siril console: `pyscript claude.py -key sk-ant-...` (note: the command stays in the Siril log),
- the `ANTHROPIC_API_KEY` variable or `ant auth login` (only if Siril sees your environment).

The key is stored in Siril's config folder (`claude-assistant/config.json`, permissions 600).

## Use

**Chat window:** Scripts → `claude`.

**Siril console:**
```
pyscript claude.py evaluate the loaded stack and suggest the next steps
pyscript claude.py which frames of this sequence should I reject?
pyscript claude.py -new                 # new conversation
pyscript claude.py -gui                 # open the window
pyscript claude.py -model claude-opus-5-5 -effort high
pyscript claude.py -confirm on          # the window asks before every command
pyscript claude.py -python off          # disable Python code execution
pyscript claude.py -cleanup off         # keep temporary files
pyscript claude.py -lang=pl             # Polish interface (remembered)
pyscript claude.py -goal <link|file> description | -best [wishes] | -learn question
pyscript claude.py -status | -errors
```
The console and the window share **one conversation**.

## Window

- **Evaluate**: image, stars and optics, background and gradients, noise and SNR, sequence.
- **Process**: *Supervise stacking* (raw frames to stack, checking every stage and rejecting weak frames), gradient removal, colour calibration, denoising, stretching, full processing.
- **Learn**: lessons about the tools on your own data, plus *Learning mode* where Claude explains each step before doing it.
- **Goal 🎯**: *Match the reference* (paste a link or pick a picture you like and describe the look; Claude works round after round until it gets there, or tells you plainly what this data cannot do and tries another way), *Best possible result* (0–100 scoring, keeps improving until rounds stop helping, saves `best_final`), *Compare only*.
- **Write while it works**: the button turns into *Add*; your note reaches Claude after the current step.
- **Progress and time left** for sequence commands (estimated from frames written).
- **Errors** go to `claude-assistant/errors.log` (*Errors* button or `-errors`).
- **Language**: Settings → Language / Język (English or Polski).

## Step history and before/after

Every change of the image is saved as a numbered file in `process-nerd-astro-code` in Siril's working directory (`000_start.fit`, `001_crop.fit`, …), together with `history.md` (what and why), `steps.ssf` (a Siril script that repeats the steps on another image) and `previews/`. The **🖼 Before/After** button shows the comparison.

## Disk space: automatic cleanup

Long sessions used to fill the disk. Now:
- when a task ends, the plugin deletes the **intermediate sequences created during that task** (`pp_`, `r_`, `bkg_`, converted frames…). Original files, stack results, masters and images saved as single files stay. A sequence still loaded in Siril is kept;
- the step history keeps full FITS files only for the starting image and the **5 latest steps**; older steps keep their preview;
- below 5 GB free space Claude is warned and the history stops saving new FITS files.

Turn cleanup off in Settings or with `-cleanup off`.

## Tools Claude uses

| tool | what it does |
|---|---|
| `siril_command` | any Siril command; Claude reads its log output |
| `siril_status` | working directory, loaded image or sequence, files |
| `image_stats` | channel statistics, background noise, clipped pixels |
| `image_header` | FITS header and processing history |
| `analyze_stars` | FWHM (px and ″), roundness, saturation, 3×3 field map (tilt, coma) |
| `analyze_background` | grid of background medians: gradients and colour cast |
| `view_image` | autostretched or real-pixel preview, full image or a 1:1 region |
| `view_reference` | reference picture from a file or link, with look metrics |
| `sequence_info` | per-frame FWHM, wFWHM, roundness, background, star count and outliers |
| `list_files`, `read_log` | files and log |
| `run_python` | Python code with full `sirilpy` access (can be disabled) |

## Safety

Claude has full access, so it can change the image and write files. Its instructions forbid overwriting or deleting originals; if you want to approve every step, enable "Ask before every Siril command" in Settings. Image changes can be undone with Siril's Undo.

## Platforms

macOS, Windows and Linux. On Windows and Linux the plugin looks for Claude Code in the usual install locations (`claude.exe`, `%APPDATA%\npm\claude.cmd`, `~/.local/bin/claude`…); set a custom path in the config (`claude_path`) if needed.
