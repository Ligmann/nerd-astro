#!/usr/bin/env python3
"""Nerd Astro, Moon section: pieces of real terrain for the walk near the surface.

    python scripts/moon/make_patches.py <cache folder> public/moon [name ...]

The cache folder holds ldem_64_uint.tif and lroc_color_poles_16k.tif (see make_globe.py). Only the needed parts of the bigger elevation
models are downloaded: SLDEM2015 (LOLA + Kaguya, within 60 degrees of the equator) and the LOLA polar maps.
Every piece is 513 x 513 points on a plane touching the Moon in its centre (x east, y north, azimuthal equidistant).
Writes p/<name>-v1.bin.gz (heights, pack() in make_globe.py), p/<name>-v1.webp (colour) and p/index-v1.json.
"""
import json, re, sys, urllib.request
from pathlib import Path
import numpy as np
import tifffile
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from make_globe import pack

Image.MAX_IMAGE_PIXELS = None
R = 1737.4
N = 513
IMB = 'https://imbrium.mit.edu/DATA'
# name: latitude, longitude, width in km, source
SITES = {
    'apollo-11': (0.674, 23.473, 30, 512), 'apollo-12': (-3.013, -23.422, 30, 512), 'apollo-14': (-3.646, -17.472, 30, 512),
    'apollo-15': (26.132, 3.633, 44, 512), 'apollo-16': (-8.973, 15.501, 44, 512), 'apollo-17': (20.191, 30.772, 44, 512),
    'copernicus': (9.62, -20.08, 150, 256), 'tycho': (-43.31, -11.36, 140, 256), 'plato': (51.62, -9.38, 160, 256), 'aristarchus': (24.9, -49.2, 200, 256),
    'theophilus': (-11.45, 26.28, 170, 256), 'vallis-alpes': (49.2, 3.6, 200, 256), 'clavius': (-57.6, -14.5, 290, 0), 'alphonsus': (-11.6, -2.5, 290, 128),
    'rupes-recta': (-21.7, -7.8, 170, 256), 'gassendi': (-17.5, -40.0, 170, 256), 'sinus-iridum': (44.5, -31.7, 330, 128), 'messier': (-1.9, 47.3, 60, 256),
    'reiner-gamma': (7.4, -59.0, 140, 256), 'tsiolkovskiy': (-20.4, 129.1, 260, 128), 'moscoviense': (27.3, 148.1, 420, 0), 'orientale': (-19.4, -92.8, 960, 0),
    'change-4': (-45.456, 177.589, 220, 256), 'schrodinger': (-74.9, 132.9, 380, 0), 'korolev': (-4.2, -157.5, 480, 0), 'south-pole': (-89.9, 0.0, 130, 'S'),
    'mons-mouton': (-84.79, 29.2, 90, 'S'), 'hortensius': (7.2, -28.4, 90, 256),
}


def frame(lat, lon, w):
    """Latitude and longitude of every point of the piece, row 0 = south."""
    a, o = np.radians([lat, lon])
    c = np.array([np.cos(a) * np.cos(o), np.cos(a) * np.sin(o), np.sin(a)])
    e = np.array([-np.sin(o), np.cos(o), 0])
    n = np.array([-np.sin(a) * np.cos(o), -np.sin(a) * np.sin(o), np.cos(a)])
    g = (np.arange(N) / (N - 1) - .5) * w
    x, y = np.meshgrid(g, g)
    d = np.hypot(x, y) / R
    k = np.where(d > 0, np.sin(d) / np.maximum(d, 1e-12), 1) / R
    p = np.cos(d)[..., None] * c + (k * x)[..., None] * e + (k * y)[..., None] * n
    return np.degrees(np.arcsin(np.clip(p[..., 2], -1, 1))), np.degrees(np.arctan2(p[..., 1], p[..., 0]))


def ranges(url, spans):
    req = urllib.request.Request(url, headers={'Range': 'bytes=' + ','.join(f'{a}-{b - 1}' for a, b in spans)})
    with urllib.request.urlopen(req, timeout=120) as r:
        body, kind = r.read(), r.headers['Content-Type']
    if len(spans) == 1:
        return [body]
    mark, out, at = b'--' + re.search('boundary=(.*)', kind)[1].encode(), [], 0
    for a, b in spans:
        at = body.index(b'\r\n\r\n', body.index(mark, at)) + 4
        out.append(body[at:at + b - a]); at += b - a
    return out


def sldem(ppd, lat, lon):
    """Window of SLDEM2015 in metres around the given points, and the pixel coordinates of the points in it."""
    lon = lon % 360
    if lon.max() - lon.min() > 180: lon = np.where(lon < 180, lon + 360, lon)
    r, c = (60 - lat) * ppd - .5, lon * ppd - .5
    r0, r1, c0, c1 = int(r.min()) - 3, int(r.max()) + 4, int(c.min()) - 3, int(c.max()) + 4
    win = np.full((r1 - r0, c1 - c0), np.nan, np.float32)
    TH, TW = {512: (30, 45), 256: (60, 120), 128: (120, 360)}[ppd]
    th, tw = TH * ppd, TW * ppd
    for ty in range(r0 // th, (r1 - 1) // th + 1):
        for tx in range(c0 // tw, (c1 - 1) // tw + 1):
            top, west = 60 - ty * TH, tx * TW % 360
            band = {512: {60: '30N_60N', 30: '00N_30N', 0: '30S_00S', -30: '60S_30S'}, 256: {60: '0N_60N', 0: '60S_0S'}}.get(ppd, {}).get(top)
            url = (f'{IMB}/SLDEM2015/TILES/FLOAT_IMG/SLDEM2015_{ppd}_{band}_{west:03d}_{west + TW:03d}_FLOAT.IMG' if band
                   else f'{IMB}/SLDEM2015/GLOBAL/FLOAT_IMG/SLDEM2015_128_60S_60N_000_360_FLOAT.IMG')
            y0, y1, x0, x1 = max(r0, ty * th), min(r1, (ty + 1) * th), max(c0, tx * tw), min(c1, (tx + 1) * tw)
            for y in range(y0, y1, 60):
                rows = range(y, min(y + 60, y1))
                got = ranges(url, [(((q - ty * th) * tw + x0 - tx * tw) * 4, ((q - ty * th) * tw + x1 - tx * tw) * 4) for q in rows])
                for q, b in zip(rows, got): win[q - r0, x0 - c0:x1 - c0] = np.frombuffer(b, '<f4') * 1000
    return win, r - r0, c - c0


def main(src, out, only):
    (out / 'p').mkdir(exist_ok=True)
    ldem = tifffile.imread(src / 'ldem_64_uint.tif')
    colour = np.asarray(Image.open(src / 'lroc_color_poles_16k.tif'))
    index_file = out / 'p/index-v1.json'
    index = json.loads(index_file.read_text()) if index_file.exists() else {}

    def coarse(lat, lon, blur):
        r, c = (90 - lat) * 64 - .5, ((lon + 180) % 360) * 64 - .5
        r0, r1 = max(0, int(r.min()) - 8), min(11520, int(r.max()) + 9)
        w = np.pad(ldem[r0:r1], ((0, 0), (8, 8)), 'wrap').astype(np.float32) / 2 - 10000
        if blur > .5: w = gaussian_filter(w, (blur, blur))
        return map_coordinates(w, [r - r0, c + 8], order=1, mode='nearest')

    for name, (lat0, lon0, w, how) in SITES.items():
        if only and name not in only: continue
        lat, lon = frame(lat0, lon0, w)
        step = w / (N - 1)                                   # km between points
        ref = coarse(lat, lon, 0)
        if how == 'S':
            f = src / 'LDEM_80S_80M.IMG'
            if not f.exists(): urllib.request.urlretrieve(f'{IMB}/LOLA_GDR/POLAR/IMG/LDEM_80S_80M.IMG', f)
            n = int((f.stat().st_size // 2) ** .5)
            a = np.fromfile(f, '<i2').reshape(n, n)
            q = 2 * R * np.tan(np.radians(90 + lat) / 2) / .08
            h = map_coordinates(gaussian_filter(a.astype(np.float32) / 2, step / .08 * .4), [(n - 1) / 2 - q * np.cos(np.radians(lon)), (n - 1) / 2 + q * np.sin(np.radians(lon))], order=1)
            made = 'LOLA LDEM_80S_80M'
        elif how:
            px = np.pi * R / 180 / how
            win, r, c = sldem(how, lat, lon)
            if step > px * 1.2: win = gaussian_filter(win, step / px * .4)
            h = map_coordinates(win, [r, c], order=1, mode='nearest')
            made = f'SLDEM2015_{how}'
        else:
            h, made = coarse(lat, lon, step / .474 * .4 if step > .57 else 0), 'LOLA LDEM_64'
        q = .5 if step < .1 else 1 if step < .3 else 2 if step < .6 else 5
        data = pack(h, q)
        (out / f'p/{name}-v1.bin.gz').write_bytes(data)
        M = 1024 if w > 250 else 512
        g = np.linspace(0, N - 1, M)
        yy, xx = np.meshgrid(g, g, indexing='ij')
        u = np.unwrap(np.radians(lon), axis=1) if abs(lat0) < 80 else None
        if u is None:                                        # near the pole interpolate the direction, not the angle
            v = [map_coordinates(m, [yy, xx], order=1) for m in (np.cos(np.radians(lon)) * (90 + lat), np.sin(np.radians(lon)) * (90 + lat))]
            lo, la = np.degrees(np.arctan2(v[1], v[0])), np.hypot(*v) - 90
        else:
            lo, la = np.degrees(map_coordinates(np.unwrap(u, axis=0), [yy, xx], order=1)), map_coordinates(lat, [yy, xx], order=1)
        r, c = (90 - la) * 8192 / 180 - .5, ((lo + 180) % 360) * 16384 / 360 - .5
        img = np.stack([map_coordinates(colour[..., i], [r, c], order=1, mode='nearest') for i in range(3)], -1)
        Image.fromarray(img[::-1].astype(np.uint8)).save(out / f'p/{name}-v1.webp', 'WEBP', quality=80, method=6)
        index[name] = {'lat': lat0, 'lon': lon0, 'w': w, 'q': q, 'src': made, 'min': round(float(h.min())), 'max': round(float(h.max()))}
        print(f'{name:14} {step * 1000:5.0f} m  {len(data) // 1024:4} KB + {(out / f"p/{name}-v1.webp").stat().st_size // 1024:3} KB  {h.min():7.0f} {h.max():7.0f}  vs LDEM_64: mean {np.mean(h - ref):+.1f} m, rms {np.std(h - ref):.0f} m', flush=True)
        index_file.write_text(json.dumps({k: index[k] for k in SITES if k in index}, separators=(',', ':')))


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3:])
