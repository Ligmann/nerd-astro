// Files in public/data/, made from the data of the Nerd Astro website in this repository (no network):
//   node tools/make-data.mjs <constellations.lines.json of npm d3-celestial>
// stars.bin   stars down to magnitude 6.5 that rise in Poland: right ascension u16, declination i16, magnitude u8 (Bright Star Catalogue)
// sky.json    lines of constellations, turned to the same date as the stars (d3-celestial, BSD 3-Clause)
// probes.json paths of five probes on their way out of the Solar System (NASA/JPL Horizons)
// home.json   copy used until the server writes its own (server/make-home-data.mjs)
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { AU, ROUGH, Reader, at, readPath, tdb, utc } from '../../nerd-astro-website/lib/trajectory/path.mjs';
import { near } from '../server/make-home-data.mjs';

const site = new URL('../../nerd-astro-website/', import.meta.url), out = new URL('../public/data/', import.meta.url);
const read = (f) => readFileSync(new URL(f, site)), json = (b) => JSON.parse(b), put = (f, b) => { writeFileSync(new URL(f, out), b); console.log(f.padEnd(14), b.length); };
const rad = Math.PI / 180;

const s = read('public/orbit/stars-v1.bin'), stars = [];
for (let i = 0; i < s.length; i += 8) stars.push([s.readUInt16LE(i), s.readInt16LE(i + 2), s.readInt16LE(i + 4) / 100]);
const keep = stars.filter((x) => x[2] <= 6.5 && x[1] / 32767 * 90 > -41).sort((a, b) => a[2] - b[2]), n = keep.length, b = Buffer.alloc(n * 5);
keep.forEach(([ra, de, m], i) => { b.writeUInt16LE(ra, i * 2); b.writeInt16LE(de, n * 2 + i * 2); b.writeUInt8(Math.round((m + 2) * 28), n * 4 + i); });
put('stars.bin', b);

// J2000 -> 2026.95, like the stars (IAU 1976 precession, first terms)
const T = .2695, z1 = 2306.2181 * T / 3600, th = 2004.3109 * T / 3600;
const turn = ([ra, de]) => {
  const a = (ra + z1) * rad, d = de * rad, t = th * rad, A = Math.cos(d) * Math.sin(a), B = Math.cos(t) * Math.cos(d) * Math.cos(a) - Math.sin(t) * Math.sin(d), C = Math.sin(t) * Math.cos(d) * Math.cos(a) + Math.cos(t) * Math.sin(d);
  return [Math.round((((Math.atan2(A, B) / rad + z1) % 360) + 360) % 360 * 10) / 10, Math.round(Math.asin(C) / rad * 10) / 10];
};
const lines = json(readFileSync(process.argv[2])).features.flatMap((f) => f.geometry.coordinates).filter((l) => l.some((p) => p[1] > -41)).map((l) => l.flatMap(turn));
put('sky.json', JSON.stringify(lines));

const ix = json(read('public/data/trajectories/index.json')), r = new Reader(gunzipSync(read('public/data/trajectories/all.bin.gz'))), probes = [];
for (const id of ix.bundle) {
  const p = readPath(r, ROUGH[ix.flights[id].view]);
  if (!['voyager-1', 'voyager-2', 'pioneer-10', 'pioneer-11', 'new-horizons'].includes(id)) continue;
  const a = p.t[0], z = tdb(Date.UTC(2032, 0, 1)), pts = [], day = 1440;
  for (let t = a; t < z; t += t - a < 6000 * day ? 60 * day : 365 * day) { const q = at(p, t); pts.push(Math.round(utc(t) / 864e5), ...q.map((v) => Math.round(v / AU * 1000) / 1000)); }
  probes.push({ id, p: pts });
}
put('probes.json', JSON.stringify(probes));

const live = json(gunzipSync(read('public/data/smallbodies/live.json.gz'))), iss = json(gunzipSync(read('public/orbit/telescopes-snapshot.json.gz'))).iss, meta = json(read('data/launches/meta.json')), now = Date.parse(meta.synced);
const list = json(read('data/launches/snapshot.json')).filter((l) => l.net * 1000 > now && ['go', 'tbc', 'tbd'].includes(l.status))
  .map((l) => ({ name: l.mission, rocket: l.rocket.name, h: l.rocket.length, d: l.rocket.diameter, t: l.net * 1000, prec: l.prec, ok: l.status === 'go' ? 1 : 0, place: l.pad.place }));
put('home.json', JSON.stringify({ v: 1, made: now, launches: { at: now, list: list.slice(0, 20) }, near: near(live, now), iss: { at: iss.at, crew: iss.crew.length }, sats: null }));
