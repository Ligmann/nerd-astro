#!/usr/bin/env python3
"""Flights that Horizons does not have, read from the SPICE kernels of NASA's NAIF archive (https://naif.jpl.nasa.gov/pub/naif/).
   Old flights that do not change: run once. The result goes to .cache/trajectories/spice.json (not in the repository); fetch-trajectories.mjs
   makes the small files for the page from it and keeps those files when it is missing.
     pip install spiceypy && python3 scripts/trajectories/spice.py <folder for the kernels, about 600 MB>
   Positions: km and km/s, ecliptic J2000, from the Sun or the Earth; time: minutes TDB since 1950-01-01."""
import json, math, os, sys, urllib.request
import spiceypy as s
DIR, NAIF = sys.argv[1], 'https://naif.jpl.nasa.gov/pub/naif/'
PDS = 'pds/data/'
# id: kernels, NAIF number, centre of the path, step in minutes (smaller steps near a planet)
F = {
  'helios-1': (['HELIOS/kernels/spk/100528R_helios1_74345_81272.bsp', 'HELIOS/kernels/spk/160707AP_helios1_81272_86074.bsp'], -301, 'SUN', 360),
  'helios-2': (['HELIOS/kernels/spk/100607R_helios2_76016_80068.bsp'], -302, 'SUN', 360),
  'mariner-10': (['M10/kernels/spk/M10_archive_1.bsp'], -76, 'SUN', 60),
  'mgs': ([PDS + 'mgs-m-spice-6-v1.0/mgsp_1000/data/spk/mgs_crus.bsp'], -94, 'SUN', 180),
  'mco': (['MCO/kernels/spk/mco_cruise.bsp'], -127, 'SUN', 180),
  'mpl': (['MPL/kernels/spk/mpl_cruise.bsp'], -116, 'SUN', 180),
  'smart-1': (['SMART1/kernels/spk/ORES_______________00125.BSP', 'SMART1/kernels/spk/ORMS__041111020517_00206.BSP'], -238, 'EARTH', 15),
}
STOP = {'mgs': '1997-09-12T01:30', 'mco': '1999-09-23T09:00', 'smart-1': '2004-11-15T17:00', 'mpl': '1999-12-03T19:50', 'helios-1': '1986-02-10', 'helios-2': '1980-03-03'}
O = {
  'mariner-9': ('M9/kernels/spk/m9.bsp', -9, 4, '1971-11-20', '1972-04-10'),
  'viking-1': ('VIKING/kernels/spk/vo1_sedr.bsp', -27, 499, '1976-06-25', '1980-07-20'),
  'viking-2': ('VIKING/kernels/spk/vo2_sedr.bsp', -30, 499, '1976-08-12', '1978-07-20'),
  'mgs': (PDS + 'mgs-m-spice-6-v1.0/mgsp_1000/data/spk/mgs_ext1.bsp', -94, 4, None, None),
  'fobos-2': ('PHOBOS88/kernels/spk/p88mrg.bsp', -58, 4, '1989-02-01', '1989-03-26'),
  'pioneer-venus-1': ('PIONEER12/kernels/spk/pvo_781209_820908_ssd1999.bsp', -12, 2, '1978-12-20', '1982-09-01'),
  'magellan': ('MGN/kernels/spk/nav/CYCLE1.BSP', -18, 2, '1990-09-16', '1991-05-10'),
  'lunar-orbiter-1': ('LUNARORBITER/kernels/spk/lo1_ssd_lp150q.bsp', -531, 301, None, None),
  'lunar-orbiter-2': ('LUNARORBITER/kernels/spk/lo2_ssd_lp150q.bsp', -532, 301, None, None),
  'lunar-orbiter-3': ('LUNARORBITER/kernels/spk/lo3_ssd_lp150q.bsp', -533, 301, None, None),
  'lunar-orbiter-4': ('LUNARORBITER/kernels/spk/lo4_ssd_lp150q_v2.bsp', -534, 301, None, None),
  'lunar-orbiter-5': ('LUNARORBITER/kernels/spk/lo5_ssd_lp150q.bsp', -535, 301, None, None),
  'smart-1': ('SMART1/kernels/spk/ORMS__041111020517_00206.BSP', -238, 301, '2004-11-20', None),
  'clementine': (PDS + 'clem1-l-spice-6-v1.0/clsp_1000/data/spk/clem_nrl.bsp', -40, 301, '1994-02-27', '1994-05-02'),
}
GM = {4: 42828.375, 499: 42828.375, 2: 324858.59, 301: 4902.800}

def kernel(p):
  f = os.path.join(DIR, os.path.basename(p))
  if not os.path.exists(f) or not os.path.getsize(f): print('  loading', p); urllib.request.urlretrieve(NAIF + p, f)
  return f
def segments(f, body):
  """Times a craft is covered: [[first, last], ...] in seconds."""
  c = s.spkcov(f, body, s.cell_double(60000)); return [list(s.wnfetd(c, i)) for i in range(s.wncard(c))]
minute = lambda et: round(et / 60 + 18262.5 * 1440, 4)  # 2000-01-01 12:00 TDB is 18262.5 days after 1950
def state(body, et, c):
  for _ in range(4):
    try: return s.spkezr(body, et, 'ECLIPJ2000', 'NONE', c)[0]
    except s.utils.exceptions.SpiceyError: et += 1
  return None

s.furnsh(kernel('generic_kernels/lsk/naif0012.tls')); s.furnsh(kernel('generic_kernels/spk/planets/de440s.bsp'))
out = {'made': 'NAIF SPICE kernels', 'paths': {}, 'orbits': {}}
for k, (files, n, center, step) in F.items():
  for p in files: s.furnsh(kernel(p))
  s.furnsh(kernel('generic_kernels/spk/planets/de440s.bsp'))  # last loaded wins: planets always from DE440
  stop = s.str2et(STOP[k]) if k in STOP else 1e12
  cov = sorted(sum((segments(kernel(p), n) for p in files), []))
  win = []
  for a, b in cov:
    if win and a <= win[-1][1] + 60: win[-1][1] = max(b, win[-1][1])
    else: win.append([a, b])
  rows, NEAR = [], [('VENUS', 4e6), ('MERCURY', 2e6), ('EARTH', 3e6), ('4', 4e6)] if center == 'SUN' else [('MOON', 6e4), ('EARTH', 5e4)]
  for a, b in win:
    t, b = a + 2, min(b, stop) - 2
    while t <= b:
      v = state(str(n), t, center)
      if v is not None: rows.append([minute(t)] + [round(float(x), 3) for x in v[:3]] + [round(float(x), 8) for x in v[3:]])
      near = min(math.dist(v[:3], s.spkpos(q, t, 'ECLIPJ2000', 'NONE', center)[0]) / r for q, r in NEAR) if v is not None else 1
      d = step if near > 1 else max(2 if center == 'SUN' else 1, step * near)
      if t == b: break
      t = min(b, t + d * 60)
  out['paths'][k] = {'view': center.lower(), 'files': files, 'rows': rows, 'windows': [[minute(a), minute(b)] for a, b in win]}
  print(k, len(rows), [(s.et2utc(a, 'C', 0), s.et2utc(b, 'C', 0)) for a, b in win][:4])
  for p in files: s.unload(kernel(p))
for k, (p, n, center, a, b) in O.items():
  f = kernel(p); ids = [int(x) for x in s.spkobj(f)]
  if n not in ids: print('  ', k, 'objects', ids); n = [x for x in ids if x < 0][0]
  s.furnsh(f); s.furnsh(kernel('generic_kernels/spk/planets/de440s.bsp'))
  cov = segments(f, n); a = s.str2et(a) if a else cov[0][0] + 7200; b = s.str2et(b) if b else cov[-1][1] - 7200
  row, c = [], str(center)
  for i in range(16):
    et = a + (b - a) * (i + .5) / 16
    inside = [w for w in cov if w[0] + 60 < et < w[1] - 60] or [min(cov, key=lambda w: abs((w[0] + w[1]) / 2 - et))]
    if not inside[0][0] < et < inside[0][1]: et = sum(inside[0]) / 2
    try: v = s.spkezr(str(n), et, 'ECLIPJ2000', 'NONE', c)[0]
    except s.utils.exceptions.SpiceyError as e: continue
    rp, e, inc, node, w, M = [float(x) for x in s.oscelt(v, et, GM[center])[:6]]
    if e < 1: row.append([round(minute(et) / 1440), round(rp / (1 - e)), round(e, 4)] + [round(math.degrees(x), 1) for x in (inc, node, w)])
  out['orbits'][k] = {'file': p, 'rows': sorted({r[0]: r for r in row}.values())}
  print(k, len(row), row[:1], row[-1:]); s.unload(f)
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../.cache/trajectories/spice.json'), 'w'), separators=(',', ':'))
