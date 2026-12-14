#!/usr/bin/env node
/**
 * Nerd Astro - "what is below" map: countries, seas and oceans on a half-degree grid, one small file.
 * Only needed again when borders or names change:
 *
 *   node scripts/make-places.mjs <folder with Natural Earth files> public/orbit/places-v1.json
 *
 * The folder holds ne_50m_admin_0_countries.geojson and ne_50m_geography_marine_polys.geojson without the "ne_" prefix
 * (https://github.com/nvkelso/natural-earth-vector, public domain). Country names are not stored: browsers know them in
 * every language (Intl.DisplayNames). When a picture of the grid changes, change the version in the file name.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [dir, out] = process.argv.slice(2);
if (!dir || !out) { console.error('usage: make-places.mjs <dir> <output.json>'); process.exit(2); }
const W = 720, H = 360;
const grid = new Int16Array(W * H).fill(-1), names = [], at = new Map();
const key = (n) => { const k = JSON.stringify(n); if (!at.has(k)) { at.set(k, names.length); names.push(n); } return at.get(k); };

/** Cells whose centre lies inside the polygon (even-odd rule, so holes work). */
function fill(geometry, index) {
  for (const poly of geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates) {
    for (let j = 0; j < H; j++) {
      const lat = 90 - (j + 0.5) / 2, xs = [];
      for (const ring of poly) for (let i = 0; i + 1 < ring.length; i++) {
        const [x1, y1] = ring[i], [x2, y2] = ring[i + 1];
        if ((y1 > lat) !== (y2 > lat)) xs.push(x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let i = Math.max(0, Math.ceil((xs[k] + 180) * 2 - 0.5)); i < W && (i + 0.5) / 2 - 180 < xs[k + 1]; i++) grid[j * W + i] = index;
    }
  }
}
const read = (n) => JSON.parse(readFileSync(join(dir, `${n}.geojson`), 'utf8')).features;

// seas first, countries over them; large water bodies before small ones
const sea = read('50m_geography_marine_polys').sort((a, b) => a.properties.scalerank - b.properties.scalerank);
for (const { properties: p, geometry } of sea) if (p.name_en && p.name_pl && p.name_de) fill(geometry, key([p.name_en, p.name_pl, p.name_de]));
const ISO = { Somaliland: 'SO', 'Northern Cyprus': 'CY' };
for (const { properties: p, geometry } of read('50m_admin_0_countries')) {
  const iso = p.ISO_A2_EH === '-99' ? ISO[p.ADMIN] : p.ISO_A2_EH;
  if (iso) fill(geometry, key(iso));
}
// the source shows who controls Crimea; internationally it is Ukraine
const ru = key('RU'), ua = key('UA');
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const lat = 90 - (j + 0.5) / 2, lon = (i + 0.5) / 2 - 180;
  if (grid[j * W + i] === ru && lat > 44.2 && lat < 46.2 && lon > 32.3 && lon < 36.6) grid[j * W + i] = ua;
}
// gaps between the shapes take the name of the nearest neighbour
for (let left = true; left;) {
  left = false;
  const old = grid.slice();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (old[j * W + i] < 0) {
    const n = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([a, b]) => (j + a < 0 || j + a >= H ? -1 : old[(j + a) * W + ((i + b + W) % W)])).find((v) => v >= 0);
    if (n === undefined) left = true; else grid[j * W + i] = n;
  }
}
const runs = [];
for (let i = 0; i < grid.length;) { let n = i; while (n < grid.length && grid[n] === grid[i]) n++; runs.push(grid[i], n - i); i = n; }
writeFileSync(out, JSON.stringify({ v: 1, w: W, h: H, names, runs }));
console.log(`${names.length} names, ${runs.length / 2} runs`);
