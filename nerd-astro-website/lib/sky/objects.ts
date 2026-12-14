// Search over everything on the map, and the way from a stored key back to an object.
import { findHip, loadBright, loadCore, loadDso, loadDsoAll, loadSmall, type Core, type Dso, type Stars } from './data';
import { SOLAR, MOONS, type Small, type SolarName } from './ephem';
import type { Target } from './engine';
import { CONS, DSO_NAMES, bodyName, bodyNames, conName, designation, starName, starNames } from './names';
import { SHOWERS, showerName } from './meteors';
import { angle, lonlat, sph, type V } from './vec';
import type { Lang } from '../site';

export const fold = (s: string) => s.toLowerCase().replace(/ł/g, 'l').replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ'’´`]/g, '');
const GREEK = 'αalpha βbeta γgamma δdelta εepsilon ζzeta ηeta θtheta ιiota κkappa λlambda μmu νnu ξxi οomicron πpi ρrho σsigma τtau υupsilon φphi χchi ψpsi ωomega'.split(' ').map((x) => [x[0], x.slice(1)]);
const tight = (s: string) => { let t = fold(s); for (const [a, b] of GREEK) t = t.replaceAll(a, b); return t.replace(/[^a-z0-9]+/g, ''); };

export type Kind = 'planet' | 'star' | 'moon' | 'con' | 'G' | 'OCl' | 'GCl' | 'PN' | 'Neb' | 'Dark' | 'Double' | 'Other' | 'ast' | 'com' | 'meteor' | 'sat' | 'point';
export type Entry = { name: (l: Lang) => string; sub: string; kind: Kind; keys: string[]; rank: number; make: () => Target; own?: string[] };
export const dsoKind = (t: string): Kind => (t === 'G' || t === 'GPair' || t === 'GTrpl' || t === 'GGroup' ? 'G' : t === 'OCl' || t === '*Ass' ? 'OCl' : t === 'GCl' ? 'GCl' : t === 'PN' ? 'PN' : t === 'DrkN' ? 'Dark' : t === '**' ? 'Double' : t === '*' || t === 'Other' || t === 'Nova' ? 'Other' : 'Neb');
export const dsoNames = (o: Dso, l: Lang): string[] => { const n = DSO_NAMES.get(`M ${o.m}`) ?? DSO_NAMES.get(o.id) ?? (o.c ? DSO_NAMES.get(`C ${o.c}`) : undefined); return n ? n[l] : o.n ? o.n.split(',') : []; };
export const dsoTitle = (o: Dso, l: Lang) => { const id = o.m ? `M${o.m}` : o.id, n = dsoNames(o, l)[0]; return n && !n.includes(id) ? `${id} · ${n}` : n || id; };
export const targetName = (t: Target, l: Lang): string => {
  switch (t.kind) {
    case 'solar': case 'moon': return bodyName(t.name, l);
    case 'star': return t.name ? starName(t.name, l) : '';
    case 'dso': return dsoTitle(t.o, l);
    case 'small': return t.s.kind === 'ast' ? `(${t.s.num}) ${t.s.name}` : t.s.name;
    case 'con': return conName(t.id, l);
    case 'meteor': return showerName(t.code, l);
    case 'sat': return t.name; case 'point': return '';
  }
};

export class Catalog {
  private list: Entry[] = []; private all = false; stars!: Stars; core!: Core; small: Small[] = []; smallDate = ''; dso: Dso[] = []; onMore: (d: Dso[]) => void = () => {};
  static async open(star: (i: number) => Target): Promise<Catalog> {
    const c = new Catalog(); const [s, core, dso] = await Promise.all([loadBright(), loadCore(), loadDso()]); c.stars = s; c.core = core; c.dso = dso;
    const add = (e: Omit<Entry, 'keys'>, k: string[]) => c.list.push({ ...e, keys: [...new Set(k.map(tight).filter(Boolean))] });
    for (const n of SOLAR) add({ name: (l) => bodyName(n, l), sub: '', kind: 'planet', rank: 0, make: () => ({ kind: 'solar', name: n }) }, bodyNames(n));
    for (const m of MOONS) add({ name: (l) => bodyName(m.name, l), sub: m.planet, kind: 'moon', rank: 3, make: () => ({ kind: 'moon', name: m.name, planet: m.planet as SolarName }) }, bodyNames(m.name));
    for (const k of CONS) add({ name: (l) => conName(k.id, l), sub: k.la, kind: 'con', rank: 2, make: () => c.con(k.id) }, [k.la, k.pl, k.de, k.id]);
    for (const m of SHOWERS) add({ name: (l) => showerName(m.code, l), sub: m.code, kind: 'meteor', rank: 4, make: () => ({ kind: 'meteor', code: m.code, dir: sph(m.ra, m.de) }) }, [m.code, ...(['en', 'pl', 'de'] as const).map((l) => showerName(m.code, l))]);
    const named = new Map(core.names);
    core.bf.forEach((bf, i) => { const d = designation(bf), n = named.get(i); if (!n && !d.long) return; add({ name: (l) => (n ? starName(n, l) : d.long), sub: n ? d.long : '', kind: 'star', rank: 1 + Math.max(0, s.mag[i]) / 2 + (n ? 0 : 1), make: () => star(i) }, [...(n ? starNames(n) : []), d.long, ...d.find.split('|')]); });
    for (const [n, ra, de, mag] of core.faint) add({ name: (l) => starName(n, l), sub: '', kind: 'star', rank: 6, make: () => ({ kind: 'star', i: -1, tier: 9, tile: 0, dir: sph(ra, de), mag, ci: NaN, name: n }) }, starNames(n));
    c.addDso(dso); for (const [id, n] of [[25544, 'ISS'], [48274, 'Tiangong'], [20580, 'Hubble']] as const) add({ name: () => n, sub: id === 25544 ? 'International Space Station' : id === 48274 ? 'CSS' : 'HST', kind: 'sat', rank: 2, make: () => ({ kind: 'sat', id, name: n }) }, [n, id === 25544 ? 'Międzynarodowa Stacja Kosmiczna' : id === 48274 ? 'CSS chińska stacja' : 'HST teleskop']);
    return c;
  }
  private addDso(L: Dso[]) { for (const o of L) { const a = (['en', 'pl', 'de'] as const).flatMap((l) => dsoNames(o, l)); this.list.push({ name: (l) => dsoTitle(o, l), sub: o.m ? o.id : '', kind: dsoKind(o.t), rank: o.m ? 2 : o.c || a.length ? 3 : 5 + (o.v ?? o.bm ?? 16) / 8, make: () => ({ kind: 'dso', o, dir: o.dir }), keys: [...new Set([o.id, o.m && `M ${o.m}`, o.m && `Messier ${o.m}`, o.c && `C ${o.c}`, o.c && `Caldwell ${o.c}`, ...a, ...o.n.split(','), ...o.alt.split(',')].filter((x): x is string => !!x).map(tight))] }); } }
  addSmall(list: Small[], date: string) { this.small = list; this.smallDate = date; for (const s of list) this.list.push({ name: () => (s.kind === 'ast' ? `(${s.num}) ${s.name}` : s.name), sub: '', kind: s.kind, rank: 4 + (s.kind === 'ast' ? Math.min(s.num, 999) / 999 : 0), make: () => ({ kind: 'small', s }), keys: [tight(s.name), ...(s.kind === 'ast' ? [String(s.num)] : s.name.split(/[()/]/).map(tight).filter((x) => x.length > 2))] }); }
  async more() { if (this.all) return; this.all = true; try { const d = await loadDsoAll(); this.dso = [...this.dso, ...d]; this.addDso(d); this.onMore(d); } catch { this.all = false; } }
  con(id: string): Target { let m: V = [0, 0, 0]; for (const l of this.core.lines[id] ?? []) for (const i of l) { const p = this.stars.pos, k = i * 3; m = [m[0] + p[k], m[1] + p[k + 1], m[2] + p[k + 2]]; } const n = Math.hypot(...m) || 1; return { kind: 'con', id, dir: [m[0] / n, m[1] / n, m[2] / n] }; }

  /** Results for a typed text: exact, beginning, part, then with typing errors. */
  async find(q: string, max = 12): Promise<{ list: Entry[]; fuzzy: boolean }> {
    const co = coords(q); if (co) return { list: [{ name: () => q.trim(), sub: '', kind: 'point', keys: [], rank: 0, make: () => ({ kind: 'point', dir: sph(co[0], co[1]) }) }], fuzzy: false };
    const no = /^\s*(hip|hd)\s*(\d{1,6})\s*$/i.exec(q); if (no) { const r = await findHip(no[1].toLowerCase() as 'hip' | 'hd', +no[2]); if (r) return { list: [{ name: () => `HIP ${r.hip}`, sub: r.hd ? `HD ${r.hd}` : '', kind: 'star', keys: [], rank: 0, make: () => ({ kind: 'star', i: -1, tier: 9, tile: 0, dir: sph(r.ra, r.de), mag: r.mag, ci: NaN, name: `HIP ${r.hip}` }) }], fuzzy: false }; }
    const t = tight(q); if (!t) return { list: [], fuzzy: false };
    if (/^(ngc|ic|ugc|sh2|lbn|mel|cr|pgc|eso|hcg|arp)/.test(t)) await this.more();
    const run = () => { const out: [number, Entry][] = []; for (const e of this.list) { let s = 99; for (const k of e.keys) { const v = k === t ? 0 : k.startsWith(t) ? (/\d$/.test(t) && /^\d/.test(k.slice(t.length)) ? 2.2 : 1) : t.length > 2 && k.includes(t) ? 2.5 : 99; if (v < s) s = v; } if (s < 99) out.push([s * 10 + e.rank, e]); } return out; };
    let out = run(); if (!out.length && t.length > 2) { await this.more(); out = run(); }
    let fuzzy = false; if (!out.length && t.length > 3) { fuzzy = true; const lim = t.length < 7 ? 1 : 2; for (const e of this.list) { let s = 99; for (const k of e.keys) if (k.length >= t.length - lim && !/^\D{0,4}\d+$/.test(k)) s = Math.min(s, near(t, k, lim)); if (s <= lim) out.push([s * 10 + e.rank, e]); } }
    out.sort((a, b) => a[0] - b[0]); return { list: out.slice(0, max).map((x) => x[1]), fuzzy };
  }
  async byKey(key: string): Promise<Target | null> {
    if (!key) return null; if ((SOLAR as string[]).includes(key)) return { kind: 'solar', name: key as SolarName }; const mo = MOONS.find((m) => m.name === key); if (mo) return { kind: 'moon', name: key, planet: mo.planet as SolarName };
    const [a, b] = [key.slice(0, 4), key.slice(4)];
    if (a === 'con/') return this.core.lines[b] ? this.con(b) : null; if (a === 'met/') { const m = SHOWERS.find((s) => s.code === b); return m ? { kind: 'meteor', code: b, dir: sph(m.ra, m.de) } : null; }
    if (a === 'sat/') return { kind: 'sat', id: +b, name: b === '25544' ? 'ISS' : b === '48274' ? 'Tiangong' : `NORAD ${b}` };
    if (a === 'ast/' || a === 'com/') { if (!this.small.length) { const s = await loadSmall(); if (!this.small.length) this.addSmall(s.list, s.date); } const s = this.small.find((x) => `${x.kind}/${x.name}` === key); return s ? { kind: 'small', s } : null; }
    const st = /^\*(-?[\d.]+),(-?[\d.]+)(?:,(.*))?$/.exec(key); if (st) { const v = sph(+st[1], +st[2]); let best = -1, d = 2e-4; for (let i = 0; i < this.stars.n; i++) { const q = angle(v, [this.stars.pos[i * 3], this.stars.pos[i * 3 + 1], this.stars.pos[i * 3 + 2]]); if (q < d) { d = q; best = i; } } if (best >= 0) { const n = new Map(this.core.names).get(best) ?? designation(this.core.bf[best]).long; return { kind: 'star', i: best, tier: -1, tile: 0, dir: v, mag: this.stars.mag[best], ci: this.stars.ci[best], name: n }; } return { kind: 'point', dir: v }; }
    const m = /^M ?(\d+)$/.exec(key), hit = () => this.dso.find((o) => (m ? o.m === +m[1] : o.id === key)); let o = hit(); if (!o) { await this.more(); o = hit(); } return o ? { kind: 'dso', o, dir: o.dir } : null;
  }
}
/** Key for lists and links; works after a change of the data files too. */
export const storeKey = (t: Target): string => { const p = (v: V) => lonlat(v).map((x) => x.toFixed(4)).join(); switch (t.kind) { case 'solar': case 'moon': return t.name; case 'dso': return t.o.m ? `M${t.o.m}` : t.o.id; case 'small': return `${t.s.kind}/${t.s.name}`; case 'con': return `con/${t.id}`; case 'meteor': return `met/${t.code}`; case 'sat': return `sat/${t.id}`; default: return `*${p(t.dir)}`; } };

/** Smallest number of edits (with swapped neighbours) that turns a into a beginning of b; stops above lim. */
export function near(a: string, b: string, lim: number): number {
  const n = Math.min(b.length, a.length + lim); let p2: number[] = [], p = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { const c = [i]; let low = i; for (let j = 1; j <= n; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1); low = Math.min(low, c[j]); } if (low > lim) return 99; p2 = p; p = c; }
  let m = 99; for (let j = 0; j <= n; j++) m = Math.min(m, p[j] + (b.length > j + 3 ? 0.4 : 0)); return m;
}
/** "5h35m17s -5 23 28", "05 35.3 -05 23" or "83.82 -5.39" (degrees) */
export function coords(q: string): [number, number] | null {
  const s = q.trim().replace(/−/g, '-').replace(/,(?=\d)/g, '.'), m = /^(\d{1,3}(?:\.\d+)?)\s*[h: ]?\s*(\d{1,2}(?:\.\d+)?)?\s*[m':]?\s*(\d{1,2}(?:\.\d+)?)?\s*s?\s+([+-]\d{1,2}(?:\.\d+)?)\s*[°d: ]?\s*(\d{1,2}(?:\.\d+)?)?\s*['m:′]?\s*(\d{1,2}(?:\.\d+)?)?["″s]?$/i.exec(s); if (!m) return null;
  const deg = !m[2] && !/h/i.test(s), ra = deg ? +m[1] : (+m[1] + +(m[2] ?? 0) / 60 + +(m[3] ?? 0) / 3600) * 15, de = (m[4].startsWith('-') ? -1 : 1) * (Math.abs(+m[4]) + +(m[5] ?? 0) / 60 + +(m[6] ?? 0) / 3600); return ra < 360 && Math.abs(de) <= 90 ? [ra, de] : null;
}
