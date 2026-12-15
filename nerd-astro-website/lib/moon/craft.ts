// Spacecraft orbiting the Moon: JPL Horizons state vectors (scripts/moon/fetch-lunar-craft.mjs), two-body motion between rows,
// turned into axes fixed in the Moon with the IAU rotation model (astronomy-engine). Nothing is fetched from a third party at run time.
import { MakeTime } from 'astronomy-engine';
import { asset } from './asset';
import { axes, RM, type V3 } from './astro';
import type { Lang } from '../site';

const GM = 4902.800118;                      // km³/s², the Moon (JPL DE440)
export type Track = { id: string; code: number; name: string; spk: string; t0: number; step: number; rows: number[][] };
export type CraftData = { made: string; craft: Track[] };
let wait: Promise<CraftData> | null = null;
export const loadCraft = () => (wait ??= fetch(asset('craft-v1.json')).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<CraftData>; }).catch((e) => { wait = null; throw e; }));

/** First and last moment with data, ms UTC. */
export const span = (c: Track) => [c.t0, c.t0 + (c.rows.length - 1) * c.step * 6e4] as const;

/** Two-body motion from a state (km, km/s) over dt seconds; elliptic orbits only. */
function kepler(r: V3, v: V3, dt: number): { p: V3; a: number; e: number } {
  const r0 = Math.hypot(...r), v2 = v[0] ** 2 + v[1] ** 2 + v[2] ** 2, a = 1 / (2 / r0 - v2 / GM), rv = r[0] * v[0] + r[1] * v[1] + r[2] * v[2];
  const h: V3 = [r[1] * v[2] - r[2] * v[1], r[2] * v[0] - r[0] * v[2], r[0] * v[1] - r[1] * v[0]], e = Math.sqrt(Math.max(0, 1 - (h[0] ** 2 + h[1] ** 2 + h[2] ** 2) / (GM * a)));
  const n = Math.sqrt(GM / a ** 3), s0 = rv / Math.sqrt(GM * a), c0 = 1 - r0 / a, M = n * dt;
  let E = M;
  for (let i = 0; i < 30; i++) { const f = E - c0 * Math.sin(E) + s0 * (1 - Math.cos(E)) - M, d = 1 - c0 * Math.cos(E) + s0 * Math.sin(E); const k = f / d; E -= k; if (Math.abs(k) < 1e-12) break; }
  const f = 1 - a / r0 * (1 - Math.cos(E)), g = dt + (Math.sin(E) - E) / n;
  return { p: [f * r[0] + g * v[0], f * r[1] + g * v[1], f * r[2] + g * v[2]], a, e };
}
/** Position in Moon radii, axes of the globe (X to 0 N 90 E, Y to the north pole, Z to 0 N 0 E), or null outside the data. */
export function placeAt(c: Track, t: number): { at: V3; lat: number; lon: number; alt: number; km: number; a: number; e: number; period: number } | null {
  const k = Math.round((t - c.t0) / (c.step * 6e4));
  if (k < 0 || k >= c.rows.length) return null;
  const row = c.rows[k], r: V3 = [row[0] / 1e3, row[1] / 1e3, row[2] / 1e3], v: V3 = [row[3] / 1e6, row[4] / 1e6, row[5] / 1e6];
  const o = kepler(r, v, (t - (c.t0 + k * c.step * 6e4)) / 1e3), [x, y, z] = axes(MakeTime(new Date(t)));
  const b: V3 = [o.p[0] * x[0] + o.p[1] * x[1] + o.p[2] * x[2], o.p[0] * y[0] + o.p[1] * y[1] + o.p[2] * y[2], o.p[0] * z[0] + o.p[1] * z[1] + o.p[2] * z[2]], km = Math.hypot(...b);
  return { at: [b[1] / RM, b[2] / RM, b[0] / RM], lat: Math.asin(b[2] / km) * 180 / Math.PI, lon: Math.atan2(b[1], b[0]) * 180 / Math.PI, alt: km - RM, km, a: o.a, e: o.e, period: 2 * Math.PI * Math.sqrt(o.a ** 3 / GM) };
}
/** The real path over one revolution around t (half before, half after), fixed to the Moon. */
export function pathAt(c: Track, t: number, period: number, n = 180): Float32Array | null {
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const p = placeAt(c, t + (i / (n - 1) - 0.5) * period * 1e3);
    if (!p) return i > 2 ? out.slice(0, i * 3) : null;
    out.set(p.at, i * 3);
  }
  return out;
}

/** What we say about each one, with a source for its state at the end of 2026. Dates UTC. */
export type CraftInfo = { id: string; short: string; name: string; who: string; up: string; orbit: string; color: number; src: string; srcName: string; t: Record<Lang, string> };
export const CRAFT: CraftInfo[] = [
  { id: 'lro', short: 'LRO', name: 'Lunar Reconnaissance Orbiter (LRO)', who: 'NASA', up: '2009-06-18', orbit: '2009-06-23', color: 0x6cb6ff, src: 'https://science.nasa.gov/solar-system/moon/nasas-lro-images-falcon-9-crater-on-moon-learns-new-details/', srcName: 'NASA, 2026',
    t: { en: 'Maps the whole Moon: the camera behind most detailed pictures of the surface, the laser altimeter behind the heights of this globe. In August 2026 it photographed the crater of a Falcon 9 stage.', pl: 'Mapuje cały Księżyc: jego kamera zrobiła najdokładniejsze zdjęcia powierzchni, a laserowy wysokościomierz zmierzył wysokości tego globusa. W sierpniu 2026 sfotografował krater po członie rakiety Falcon 9.', de: 'Kartiert den ganzen Mond: Seine Kamera lieferte die genauesten Bilder der Oberfläche, sein Laser-Höhenmesser die Höhen dieses Globus. Im August 2026 fotografierte er den Krater einer Falcon-9-Stufe.' } },
  { id: 'danuri', short: 'Danuri', name: 'Danuri (KPLO)', who: 'KARI', up: '2022-08-04', orbit: '2022-12-16', color: 0x7ee787, src: 'https://satnews.com/2026/05/19/intuitive-machines-secures-prime-contracts-to-operate-key-nasa-and-kari-lunar-imaging-instruments/', srcName: 'SatNews, May 2026',
    t: { en: 'The first Korean lunar orbiter. Its NASA camera ShadowCam looks into craters at the poles that never see the Sun.', pl: 'Pierwsza koreańska sonda wokół Księżyca. Jej kamera ShadowCam od NASA zagląda do kraterów przy biegunach, do których nigdy nie dociera Słońce.', de: 'Die erste koreanische Mondsonde. Ihre NASA-Kamera ShadowCam blickt in Polkrater, die nie Sonnenlicht sehen.' } },
  { id: 'chandrayaan-2', short: 'Chandrayaan-2', name: 'Chandrayaan-2 Orbiter', who: 'ISRO', up: '2019-07-22', orbit: '2019-08-20', color: 0xffa657, src: 'https://www.isro.gov.in/Chandrayaan2_Dual_Frequency_Synthetic_Aperture_Radar.html', srcName: 'ISRO, May 2026',
    t: { en: 'Indian orbiter whose lander Vikram crashed in 2019. Its radar found signs of ice under the surface near the south pole (ISRO, May 2026).', pl: 'Indyjska sonda, której lądownik Vikram rozbił się w 2019 roku. Jej radar znalazł ślady lodu pod powierzchnią przy biegunie południowym (ISRO, maj 2026).', de: 'Indische Sonde, deren Lander Vikram 2019 abstürzte. Ihr Radar fand Hinweise auf Eis unter der Oberfläche am Südpol (ISRO, Mai 2026).' } },
  { id: 'artemis-p1', short: 'ARTEMIS P1', name: 'ARTEMIS P1 (THEMIS-B)', who: 'NASA', up: '2007-02-17', orbit: '2011-07-02', color: 0xd2a8ff, src: 'https://science.nasa.gov/mission/themis-artemis/', srcName: 'NASA',
    t: { en: 'One of two former THEMIS probes moved from the Earth to the Moon. On long, stretched orbits it measures the solar wind and the Moon’s wake in it.', pl: 'Jedna z dwóch dawnych sond THEMIS przeniesionych z orbity Ziemi do Księżyca. Na długich, wydłużonych orbitach mierzy wiatr słoneczny i cień, jaki rzuca w nim Księżyc.', de: 'Eine von zwei früheren THEMIS-Sonden, die von der Erde zum Mond verlegt wurden. Auf langen, gestreckten Bahnen misst sie den Sonnenwind und den Schatten des Mondes darin.' } },
  { id: 'artemis-p2', short: 'ARTEMIS P2', name: 'ARTEMIS P2 (THEMIS-C)', who: 'NASA', up: '2007-02-17', orbit: '2011-07-17', color: 0xf778ba, src: 'https://science.nasa.gov/mission/themis-artemis/', srcName: 'NASA',
    t: { en: 'The twin of P1, on a similar orbit. Together they measure the space around the Moon at two points at once.', pl: 'Bliźniaczka P1 na podobnej orbicie. Razem mierzą otoczenie Księżyca w dwóch miejscach naraz.', de: 'Der Zwilling von P1 auf einer ähnlichen Bahn. Zusammen messen sie die Umgebung des Mondes an zwei Orten zugleich.' } },
];
/** In orbit, but JPL publishes no trajectory for them (or none after a date). */
export const UNTRACKED: { name: string; who: string; src: string; t: Record<Lang, string> }[] = [
  { name: 'CAPSTONE', who: 'Advanced Space / NASA', src: 'https://www.nasa.gov/technology/space-comms/nasas-capstone-completes-extended-mission-testing-lunar-technologies/',
    t: { en: 'NASA’s work with it ended in June 2026; the owner, Advanced Space, keeps it as a test bed. JPL’s trajectory ends on 14 August 2026.', pl: 'Praca NASA z tą sondą skończyła się w czerwcu 2026; właściciel, firma Advanced Space, używa jej dalej do testów. Trajektoria JPL kończy się 14 sierpnia 2026.', de: 'Die Arbeit der NASA mit ihr endete im Juni 2026; der Eigentümer Advanced Space nutzt sie weiter für Tests. Die JPL-Bahn endet am 14. August 2026.' } },
  { name: 'Queqiao-2, Tiandu-1, Tiandu-2, DRO-A, DRO-B', who: 'CNSA, CAS', src: 'https://en.wikipedia.org/wiki/List_of_extraterrestrial_orbiters',
    t: { en: 'Chinese relay and test satellites (since 2024). No public trajectory, so they are not drawn.', pl: 'Chińskie satelity przekaźnikowe i testowe (od 2024). Ich trajektorie nie są publiczne, więc ich nie rysujemy.', de: 'Chinesische Relais- und Testsatelliten (seit 2024). Ihre Bahnen sind nicht öffentlich, daher zeichnen wir sie nicht.' } },
];
