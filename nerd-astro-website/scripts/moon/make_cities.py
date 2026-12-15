"""Small offline list of cities for "your place" in the Moon section (no request leaves the visitor's browser).
Source: Natural Earth 1:10m populated places (public domain), https://www.naturalearthdata.com/
Usage: python -I make_cities.py ne_10m_populated_places.geojson out/cities-v1.json
"""
import json, sys
src, out = sys.argv[1:3]
rows = []
for f in json.load(open(src, encoding='utf8'))['features']:
    p = {k.lower(): v for k, v in f['properties'].items()}
    lon, lat = f['geometry']['coordinates'][:2]
    cc, pop = p.get('iso_a2') or '', p.get('pop_max') or 0
    if pop < (25000 if cc in ('PL', 'DE', 'AT', 'CH') else 250000) and 'capital' not in (p.get('featurecla') or ''):
        continue
    name = p['name']
    pl, de = (p.get('name_pl') or ''), (p.get('name_de') or '')
    rows.append((pop, [name, '' if pl == name else pl, '' if de == name else de, round(lat, 2), round(lon, 2), '' if cc == '-99' else cc]))
rows.sort(key=lambda r: -r[0])
json.dump({'rows': [r[1] for r in rows]}, open(out, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(rows), 'cities')
