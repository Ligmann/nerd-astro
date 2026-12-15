#!/usr/bin/env python3
"""Nerd Astro, Moon section: other moons of the Solar System (maps and names).

    pip install pillow pyshp
    python scripts/moon/make_bodies.py <cache folder> public/moon

Downloads (into the cache folder, once):
  maps   USGS Astrogeology planetary WMS, https://planetarymaps.usgs.gov (global mosaics of NASA missions, public domain),
         simple cylindrical, -180..180 degrees east, rendered at 2048 x 1024 (1024 x 512 for Phobos and Deimos)
  names  IAU/USGS Gazetteer of Planetary Nomenclature, https://planetarynames.wr.usgs.gov/GIS_Downloads
         (<BODY>_nomenclature_center_pts.zip; center_lon is planetocentric, +East, 0..360)
Writes bodies/<id>-v1.webp and bodies/<id>-names-v1.json. Pixels without images (pure white in the WMS answer) become dark grey.
"""
import io, json, sys, urllib.request, zipfile
from datetime import date
from pathlib import Path
import shapefile
from PIL import Image

WMS = 'https://planetarymaps.usgs.gov/cgi-bin/mapserv?map=/maps/{map}_simp_cyl.map&service=WMS&request=GetMap&version=1.1.1&layers={layer}&styles=&srs=EPSG:4326&bbox=-180,-90,180,90&width={w}&height={h}&format=image/png'
GAZ = 'https://asc-planetarynames-data.s3.us-west-2.amazonaws.com/{B}_nomenclature_center_pts.zip'
# id, WMS map, WMS layer, width, WebP quality
BODIES = [
    ('phobos', 'mars/phobos', 'VIKING', 1024, 80), ('deimos', 'mars/deimos', 'VIKING', 1024, 80),
    ('io', 'jupiter/io', 'SSI_VGR_color', 2048, 76), ('europa', 'jupiter/europa', 'GALILEO_VOYAGER', 2048, 72), ('ganymede', 'jupiter/ganymede', 'GALILEO_VOYAGER', 2048, 72), ('callisto', 'jupiter/callisto', 'GALILEO_VOYAGER', 2048, 72),
    ('mimas', 'saturn/mimas', 'CASSINI_MIMAS_MOSAIC', 2048, 70), ('enceladus', 'saturn/enceladus', 'CASSINI', 2048, 70), ('tethys', 'saturn/tethys', 'CASSINI', 2048, 70), ('dione', 'saturn/dione', 'CASSINI_VOYAGER', 2048, 70),
    ('rhea', 'saturn/rhea', 'CASSINI_VOYAGER', 2048, 70), ('titan', 'saturn/titan', 'CASSINI', 2048, 72), ('iapetus', 'saturn/iapetus', 'CASSINI_VOYAGER', 2048, 70),
    ('triton', 'neptune/triton', 'TRITON_VOYAGER2', 2048, 74), ('charon', 'pluto/charon', 'NEWHORIZONS_CHARON_MOSAIC', 2048, 72),
]


def fetch(url, path):
    if not path.exists():
        print('  get', url)
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'nerd-astro build script'}), timeout=300) as r:
            path.write_bytes(r.read())
    return path.read_bytes()


def main(cache, out):
    cache.mkdir(parents=True, exist_ok=True); (out / 'bodies').mkdir(parents=True, exist_ok=True)
    total = 0
    for id, m, layer, w, q in BODIES:
        png = fetch(WMS.format(map=m, layer=layer, w=w, h=w // 2), cache / f'{id}.png')
        img = Image.open(io.BytesIO(png)).convert('RGB')
        px = img.load()
        for y in range(img.height):
            for x in range(img.width):
                if px[x, y] == (255, 255, 255): px[x, y] = (38, 38, 40)
        dst = out / 'bodies' / f'{id}-v1.webp'
        img.save(dst, 'WEBP', quality=q, method=6)
        z = zipfile.ZipFile(io.BytesIO(fetch(GAZ.format(B=id.upper()), cache / f'{id}-gaz.zip')))
        base = next(n for n in z.namelist() if n.endswith('.shp'))[:-4]
        r = shapefile.Reader(shp=io.BytesIO(z.read(base + '.shp')), dbf=io.BytesIO(z.read(base + '.dbf')), shx=io.BytesIO(z.read(base + '.shx')), encoding='utf-8')
        rows, types = [], {}
        for f in r.records():
            f = f.as_dict()
            if not f['approval'].startswith('Adopted'): continue
            lon = f['center_lon'] if f['center_lon'] <= 180 else f['center_lon'] - 360
            types[f['code']] = f['type']
            year = int(f['approvaldt'][:4]) if f['approvaldt'][:4].isdigit() else 0
            fid = int(f['link'].rstrip('/').rsplit('/', 1)[-1]) if f['link'] else 0
            rows.append([f['name'], round(f['center_lat'], 3), round(lon, 3), round(f['diameter'] or 0, 2), f['code'], ' '.join((f['origin'] or '').split()), year, fid])
        rows.sort(key=lambda x: -x[3])
        (out / 'bodies' / f'{id}-names-v1.json').write_text(json.dumps({'v': 1, 'updated': date.today().isoformat(), 'types': types, 'rows': rows}, ensure_ascii=False, separators=(',', ':')))
        size = dst.stat().st_size + (out / 'bodies' / f'{id}-names-v1.json').stat().st_size
        total += size
        print(f'{id:10s} {img.width}x{img.height} {dst.stat().st_size / 1024:7.0f} KB map, {len(rows):4d} names')
    print(f'all together {total / 1024 / 1024:.2f} MB')


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
