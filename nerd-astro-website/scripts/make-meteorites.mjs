#!/usr/bin/env node
// Meteorites for the page /solar-system/meteors/ -> public/data/smallbodies/meteorites.json. Run by hand, once or twice a year.
//   falls   every meteorite that was seen falling, up to 2013: name, class, grams, year, latitude, longitude, number in the Meteoritical Bulletin
//           (NASA Open Data "Meteorite Landings", collected by The Meteoritical Society)
//   orbits  orbits before the impact as published, with the code of the paper (list of M. M. M. Meier, meteoriteorbits.info)
// node scripts/make-meteorites.mjs [--offline]   answers stay in .cache/meteorites
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const CACHE = new URL('../.cache/meteorites/', import.meta.url), OUT = new URL('../public/data/smallbodies/', import.meta.url); mkdirSync(CACHE, { recursive: true });
const OFF = process.argv.includes('--offline');
async function get(name, url) {
  const f = new URL(name, CACHE); if (OFF && existsSync(f)) return readFileSync(f, 'utf8');
  const r = await fetch(url, { headers: { 'User-Agent': 'data-mirror/1.0' }, signal: AbortSignal.timeout(180000) }); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); const t = await r.text(); writeFileSync(f, t); return t;
}
const csv = (l) => { const o = []; let s = '', q = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (c === '"') { if (q && l[i + 1] === '"') { s += '"'; i++; } else q = !q; } else if (c === ',' && !q) { o.push(s); s = ''; } else s += c; } o.push(s); return o; };
const land = (await get('landings.csv', 'https://data.nasa.gov/docs/legacy/meteorite_landings/Meteorite_Landings.csv')).split(/\r?\n/).filter(Boolean).map(csv), h = Object.fromEntries(land[0].map((x, i) => [x, i]));
const falls = land.slice(1).filter((r) => r[h.fall] === 'Fell' && r[h.reclat] !== '' && !(Number(r[h.reclat]) === 0 && Number(r[h.reclong]) === 0)).map((r) => [r[h.name], r[h.recclass], Math.round(Number(r[h['mass (g)']]) || 0), Number(r[h.year]) || null, Number(Number(r[h.reclat]).toFixed(2)), Number(Number(r[h.reclong]).toFixed(2)), Number(r[h.id])]);
// the year of Ensisheim is one too early in the file (it fell on 7 November 1492)
for (const f of falls) if (f[0] === 'Ensisheim') f[3] = 1492;
if (falls.length < 1000) throw new Error(`only ${falls.length} falls`);

const html = await get('orbits.html', 'https://www.meteoriteorbits.info/');
const clean = (s) => s.replace(/<[^>]+>/g, '').replace(/&#8211;|&ndash;/g, '-').replace(/&#8217;|&rsquo;|&#8216;/g, '’').replace(/&nbsp;/g, ' ').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const CC = { Austria: 'AT', USA: 'US', Germany: 'DE', France: 'FR', Slovakia: 'SK', Oman: 'OM', Canada: 'CA', Morocco: 'MA', Poland: 'PL', 'United Kingdom': 'GB', Spain: 'ES', Sweden: 'SE', Brazil: 'BR', Australia: 'AU', Slovenia: 'SI', Italy: 'IT', 'Costa Rica': 'CR', Cuba: 'CU', Russia: 'RU', Botswana: 'BW', 'Czech Republic': 'CZ', 'Czech Rep.': 'CZ', Denmark: 'DK', Turkey: 'TR', Croatia: 'HR', Sudan: 'SD' };
const value = (s) => { const m = /^([\d.]+)/.exec(s.trim()); return m ? Number(m[1]) : null; }, orbits = [], left = [];
for (const tr of html.match(/<tr[\s\S]*?<\/tr>/g) ?? []) {
  const c = (tr.match(/<td[\s\S]*?<\/td>/g) ?? []).map(clean); if (c.length < 14) continue; const name = c[1].replace(/\*/g, '').replace('Neuschwan- stein', 'Neuschwanstein'), a = value(c[8]), e = value(c[9]), i = value(c[10]), w = value(c[11]), o = value(c[12]), time = /^\d\d:\d\d/.test(c[5]) ? c[5] : null;
  if (!CC[c[3]]) throw new Error(`country ${c[3]}`); const found = value((c[7].split('/')[1] ?? '').replace(/ca\.|~/g, '')), big = /ca\. 1k/.test(c[7]) ? 1000 : found;
  if (a === null || e === null || w === null || o === null || !time) { left.push(name); continue; }
  orbits.push({ name, type: c[2].replace(/\*/g, '').replace('Eurcite', 'Eucrite'), cc: CC[c[3]], t: `${c[4].replace(/\//g, '-')}T${time.slice(0, 5)}`, kg: big, el: [a, e, i, w, o], ref: c[13] });
}
if (orbits.length < 50) throw new Error(`only ${orbits.length} orbits`);
// places that are not in the list of falls: the fireball seen from orbit in the same minutes (NASA/JPL CNEOS), or Wikidata (CC0)
const WIKIDATA = { Antonin: [51.51, 17.9], Winchcombe: [51.95, -1.98], 'Aguas Zarcas': [10.21, -84.34], 'Dingle Dell': [-29.21, 116.22], Murrili: [-29.26, 137.54] };
const fire = JSON.parse(gunzipSync(readFileSync(new URL('live.json.gz', OUT)))).fireballs;
const place = new Map(falls.map((f) => [f[0].normalize('NFD').replace(/[̀-ͯ’']/g, ''), f])); let on = 0;
for (const o of orbits) { const f = place.get(o.name.normalize('NFD').replace(/[̀-ͯ’']/g, '')); const b = fire.find((x) => Math.abs(Date.parse(`${x[0].replace(' ', 'T')}Z`) - Date.parse(`${o.t}:00Z`)) < 3 * 6e4 && x[3] !== null); if (f || WIKIDATA[o.name] || b) { o.at = f ? [f[4], f[5]] : WIKIDATA[o.name] ?? [b[3], b[4]]; on++; } }
const text = JSON.stringify({ made: new Date().toISOString(), falls, orbits, without: left }); writeFileSync(new URL('meteorites.json', OUT), text);
console.log(`${falls.length} falls, ${orbits.length} orbits (${on} with a place), left out: ${left.join(', ')}; ${(text.length / 1024).toFixed(0)} KB, packed ${(gzipSync(text).length / 1024).toFixed(0)} KB`);
console.log(orbits.filter((o) => !o.at).map((o) => `${o.name} ${o.t}`).join('; '));
