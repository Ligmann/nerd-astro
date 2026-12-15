// Compares public/js/astro.js with astronomy-engine and satellite.js:
//   node tools/check-astro.mjs <folder with the npm packages> <telescopes.json.gz>
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createRequire } from 'node:module';
import * as A from '../public/js/astro.js';
const [, , dir, tel] = process.argv, need = createRequire(import.meta.url), E = need(`${dir}/astronomy-engine-2.1.19/package/astronomy.js`), S = need(`${dir}/satellite.js-5.0.0/package/dist/satellite.js`);
const max = {}, see = (k, v) => { max[k] = Math.max(max[k] ?? 0, Math.abs(v)); }, turn = (x) => A.mod(x + 180) - 180;
for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2031, 0, 1); t += 17.3 * A.DAY) {
  const at = new E.AstroTime(new Date(t)), m = A.moon(t), g = E.GeoMoon(at), q = E.EclipticGeoMoon(at);
  see('moon km', m.km - Math.hypot(g.x, g.y, g.z) * A.AU); see('moon lon deg', turn(m.lon - q.lon)); see('moon lat deg', m.lat - q.lat);
  see('moon lit', m.lit - E.Illumination('Moon', at).phase_fraction); see('gmst deg', turn(A.gmst(t) - E.SiderealTime(at) * 15));
  see('new moon minutes', (A.nextPhase(0, t) - E.SearchMoonPhase(0, at, 40).date.getTime()) / 6e4);
  for (const p of A.PLANETS) {
    const n = p[0].toUpperCase() + p.slice(1), v = E.GeoVector(n, at, false), f = A.fromEarth(p, t), ec = E.Ecliptic(v);
    see(`${p} %`, (f.au / Math.hypot(v.x, v.y, v.z) - 1) * 100); see(`${p} lon deg`, turn(f.lon - ec.elon));
  }
}
const gp = JSON.parse(gunzipSync(readFileSync(tel))).gp, o = A.satellites(gp);
gp.epoch.reduce((s, d, i) => {
  const ep = s + d, sec = Math.floor(ep / 1e6), iso = new Date(Date.UTC(2000, 0, 1) + sec * 1000).toISOString().slice(0, 19); if (gp.mm[i] < 14e8) return ep;
  const jd = (Date.UTC(2000, 0, 1) + ep / 1000) / A.DAY + 2440587.5, yr = new Date(o[i].t).getUTCFullYear(), doy = (o[i].t - Date.UTC(yr, 0, 1)) / A.DAY + 1, f = (x, w, k) => x.toFixed(k).padStart(w);
  const e0 = (x) => { if (!x) return ' 00000+0'; const p = Math.floor(Math.log10(Math.abs(x))) + 1; return `${x < 0 ? '-' : ' '}${String(Math.round(Math.abs(x) / 10 ** p * 1e5)).padStart(5, '0')}${p > 0 ? '+' : '-'}${Math.abs(p)}`; };
  const l1 = `1 ${String(o[i].id).padStart(5, '0')}U 98067A   ${String(yr % 100).padStart(2, '0')}${doy.toFixed(8).padStart(12, '0')}  .00000000  00000+0 ${e0(gp.bstar[i])} 0  9990`;
  const l2 = `2 ${String(o[i].id).padStart(5, '0')} ${f(gp.inc[i] / 1e4, 8, 4)} ${f(gp.raan[i] / 1e4, 8, 4)} ${String(Math.round(gp.ecc[i] / 10)).padStart(7, '0')} ${f(gp.argp[i] / 1e4, 8, 4)} ${f(gp.ma[i] / 1e4, 8, 4)} ${f(gp.mm[i] / 1e8, 11, 8)}000010`;
  const rec = S.twoline2satrec(l1, l2);
  for (let h = 0; h <= 24; h += .37) { const t = o[i].t + h * 3600e3, p = S.propagate(rec, new Date(t)).position; if (!p) continue; const v = A.place(o[i], t), g = S.eciToGeodetic(p, S.gstime(new Date(t))), b = A.below(v, t);
    see(`${o[i].name} km off in a day`, Math.hypot(v[0] - p.x, v[1] - p.y, v[2] - p.z)); see(`${o[i].name} height km`, b.km - g.height); }
  return ep;
}, 0);
console.table(max);
