"""Textures of the engraved globes. Usage:
  python3 make-textures.py <land-50m.json of npm world-atlas> <earth-night webp> <moon base-color webp> <mw.json of npm d3-celestial> <public folder>
earth: red = land (soft edge), green = city lights. moon: near side as a disc, brightness only.
Sources: Natural Earth (public domain), NASA Black Marble 2016, NASA SVS CGI Moon Kit (LROC WAC), d3-celestial (BSD 3-Clause)."""
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
topo, night, moon, mw, out = sys.argv[1:6]
data, out = out + '/data', out + '/img'
t = json.load(open(topo)); sx, sy = t['transform']['scale']; tx, ty = t['transform']['translate']
arcs = []
for a in t['arcs']:
    x = y = 0; p = []
    for dx, dy in a: x += dx; y += dy; p.append((x * sx + tx, y * sy + ty))
    arcs.append(p)
def ring(r):
    o = []
    for i in r:
        a = arcs[i] if i >= 0 else arcs[~i][::-1]
        o += a if not o else a[1:]
    return o
W, H = 4096, 2048
im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im)
def polys(g):
    if g['type'] == 'GeometryCollection':
        for x in g['geometries']: yield from polys(x)
    elif g['type'] == 'Polygon': yield g['arcs']
    elif g['type'] == 'MultiPolygon': yield from g['arcs']
for poly in polys(t['objects']['land']):
    for k, r in enumerate(poly):
        d.polygon([((lo + 180) / 360 * W, (90 - la) / 180 * H) for lo, la in ring(r)], fill=0 if k else 255)
land = im.filter(ImageFilter.GaussianBlur(5)).resize((1024, 512), Image.LANCZOS)
n = np.asarray(Image.open(night).convert('RGB')).astype(float)
# city lights are yellow-white; moonlit land is blue: keep what is bright in red
l = np.clip((n[..., 0] - 52) / 120, 0, 1) ** .7 * 255
lights = Image.fromarray(l.astype('uint8')).filter(ImageFilter.GaussianBlur(.6)).resize((1024, 512), Image.LANCZOS)
Image.merge('RGB', (land, lights, Image.new('L', (1024, 512)))).save(f'{out}/earth-v1.webp', quality=62, method=6)
src = np.asarray(Image.open(moon).convert('L')).astype(float); h, w = src.shape; N, k = 512, 2
g = (np.arange(N * k) + .5) / (N * k) * 2 - 1; x, y = np.meshgrid(g, -g)
z = np.sqrt(np.clip(1 - np.hypot(x, y) ** 2, 0, 1)); la, lo = np.arcsin(np.clip(y, -1, 1)), np.arctan2(x, z)
c = src[np.clip(((.5 - la / np.pi) * h).astype(int), 0, h - 1), np.clip(((lo / (2 * np.pi) + .5) * w).astype(int), 0, w - 1)]
lo_, hi = np.percentile(c, 2), np.percentile(c, 99.5)
Image.fromarray((np.clip((c - lo_) / (hi - lo_), 0, 1) * 255).astype('uint8')).resize((N, N), Image.LANCZOS).save(f'{out}/moon-v1.webp', quality=60, method=6)

# Milky Way as points, denser where it is brighter: right ascension u16, declination i16
sw, sh = 1440, 720; level = np.zeros((sh, sw))
for f in json.load(open(mw))['features']:
    for poly in f['geometry']['coordinates']:
        im = Image.new('L', (sw, sh), 0); d = ImageDraw.Draw(im)
        for k, r in enumerate(poly): d.polygon([((lo % 360) / 360 * sw, (90 - la) / 180 * sh) for lo, la in r], fill=0 if k else 1) if max(abs((a[0] % 360) - (b[0] % 360)) for a, b in zip(r, r[1:])) < 180 else [d.polygon([(((lo + 180) % 360 - 180 + q) / 360 * sw, (90 - la) / 180 * sh) for lo, la in r], fill=0 if k else 1) for q in (0, 360)]
        level += np.asarray(im)
rng = np.random.default_rng(7); n = 260000
u, v = rng.random(n), rng.random(n); ra, de = u * 360, np.degrees(np.arcsin(2 * v - 1)); lv = level[((90 - de) / 180 * sh).astype(int).clip(0, sh - 1), (ra / 360 * sw).astype(int).clip(0, sw - 1)]
pts = []; cell = {}
for a, b_, l in zip(ra, de, lv):
    if l < 1 or b_ < -41: continue
    gap = [0, 1.5, 1.1, .85, .66, .52][int(min(l, 5))]; c = np.cos(np.radians(b_)); key = (int(a * c / 2.5), int((b_ + 90) / 2.5))
    if any((((a - x + 180) % 360 - 180) * c) ** 2 + (b_ - y) ** 2 < gap * gap for i in (-1, 0, 1) for j in (-1, 0, 1) for x, y in cell.get((key[0] + i, key[1] + j), ())): continue
    cell.setdefault(key, []).append((a, b_)); pts.append((a, b_))
p = np.array(pts); open(f'{data}/milky.bin', 'wb').write((p[:, 0] / 360 * 65536).astype('<u2').tobytes() + (p[:, 1] / 90 * 32767).astype('<i2').tobytes()); print(len(pts), 'points of the Milky Way')
