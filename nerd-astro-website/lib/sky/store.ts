// Everything the visitor sets or writes stays in this browser (localStorage). Nothing here is ever sent anywhere.
import { useSyncExternalStore } from 'react';
import type { Place } from './ephem';
import { LAYERS, type Field, type Layers } from './engine';
import type { Land } from './skyline';
import { RAD } from './vec';

export type Scope = { id: string; name: string; ap: number; fl: number };            // aperture and focal length, mm
export type Eyepiece = { id: string; name: string; fl: number; afov: number };       // focal length mm, apparent field in degrees
export type Camera = { id: string; name: string; w: number; h: number; px: number }; // sensor mm, pixel µm
export type Kit = { scopes: Scope[]; eyes: Eyepiece[]; cams: Camera[]; scope: string; eye: string; cam: string; k: number; rot: number; nx: number; ny: number; overlap: number; show: 'none' | 'eye' | 'cam' | 'bino' | 'finder' };
export type Item = { key: string; name: string; ra: number; de: number; note: string; seen: string };
export type List = { id: string; name: string; items: Item[] };
export type Saved = { v: 1; place: Place | null; bortle: number; land: Land; layers: Layers; eq: boolean; kit: Kit; lists: List[]; weather: boolean };
export const DEFAULTS: Saved = {
  v: 1, place: null, bortle: 4, land: { kind: 'hills' }, layers: LAYERS, eq: false, lists: [], weather: false,
  kit: { scopes: [{ id: 's1', name: '200/1000', ap: 200, fl: 1000 }, { id: 's2', name: '80/480', ap: 80, fl: 480 }], eyes: [{ id: 'e1', name: '25 mm', fl: 25, afov: 52 }, { id: 'e2', name: '10 mm', fl: 10, afov: 52 }], cams: [{ id: 'c1', name: 'APS-C', w: 23.5, h: 15.6, px: 3.76 }, { id: 'c2', name: '36 × 24 mm', w: 36, h: 24, px: 3.76 }], scope: 's1', eye: 'e1', cam: 'c1', k: 1, rot: 0, nx: 1, ny: 1, overlap: 0.15, show: 'none' },
};
const KEY = 'na-sky';
let now: Saved = DEFAULTS, ready = false; const subs = new Set<() => void>();
const obj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown, d: number, a: number, b: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : d), str = (x: unknown, n = 200) => (typeof x === 'string' ? x.slice(0, n) : '');
/** Reads foreign data (an old version, an imported file) into a correct state; unknown parts fall back to the defaults. */
export function clean(x: unknown): Saved {
  const d = structuredClone(DEFAULTS); if (!obj(x)) return d;
  const p = x.place; if (obj(p) && typeof p.lat === 'number' && typeof p.lon === 'number') { let tz = str(p.tz, 60); try { new Intl.DateTimeFormat('en', { timeZone: tz || undefined }); } catch { tz = 'UTC'; } d.place = { lat: num(p.lat, 0, -90, 90), lon: num(p.lon, 0, -180, 180), alt: num(p.alt, 0, -450, 9000), name: str(p.name, 80), tz: tz || 'UTC', ...(p.guess ? { guess: true } : {}) }; }
  d.bortle = Math.round(num(x.bortle, 4, 1, 9)); d.eq = x.eq === true; d.weather = x.weather === true;
  if (obj(x.land)) { const k = x.land.kind; if (k === 'own' && Array.isArray(x.land.alt)) d.land = { kind: 'own', alt: Array.from({ length: 16 }, (_, i) => num((x.land as { alt: unknown[] }).alt[i], 0, 0, 85)) }; else if (k === 'flat' || k === 'hills' || k === 'forest' || k === 'city') d.land = { kind: k }; }
  if (obj(x.layers)) for (const k of Object.keys(LAYERS) as (keyof Layers)[]) if (typeof x.layers[k] === 'boolean') d.layers[k] = x.layers[k] as boolean;
  if (obj(x.kit)) { const k = x.kit, K = d.kit, arr = (a: unknown) => (Array.isArray(a) ? a.filter(obj).slice(0, 60) : null);
    K.scopes = arr(k.scopes)?.map((s) => ({ id: str(s.id, 40), name: str(s.name, 60), ap: num(s.ap, 100, 10, 20000), fl: num(s.fl, 500, 10, 99999) })) ?? K.scopes; K.eyes = arr(k.eyes)?.map((s) => ({ id: str(s.id, 40), name: str(s.name, 60), fl: num(s.fl, 25, 1, 100), afov: num(s.afov, 50, 10, 120) })) ?? K.eyes; K.cams = arr(k.cams)?.map((s) => ({ id: str(s.id, 40), name: str(s.name, 60), w: num(s.w, 23.5, 0.5, 300), h: num(s.h, 15.6, 0.5, 300), px: num(s.px, 3.76, 0.5, 50) })) ?? K.cams;
    K.scope = str(k.scope, 40); K.eye = str(k.eye, 40); K.cam = str(k.cam, 40); K.k = num(k.k, 1, 0.2, 5); K.rot = num(k.rot, 0, -180, 180); K.nx = Math.round(num(k.nx, 1, 1, 9)); K.ny = Math.round(num(k.ny, 1, 1, 9)); K.overlap = num(k.overlap, 0.15, 0, 0.5); if (['none', 'eye', 'cam', 'bino', 'finder'].includes(k.show as string)) K.show = k.show as Kit['show']; }
  if (Array.isArray(x.lists)) d.lists = x.lists.filter(obj).slice(0, 200).map((l) => ({ id: str(l.id, 40) || uid(), name: str(l.name, 80), items: (Array.isArray(l.items) ? l.items : []).filter(obj).slice(0, 5000).map((i) => ({ key: str(i.key, 120), name: str(i.name, 120), ra: num(i.ra, 0, 0, 360), de: num(i.de, 0, -90, 90), note: str(i.note, 5000), seen: str(i.seen, 40) })) }));
  return d;
}
export const uid = () => Math.random().toString(36).slice(2, 10);
function read() { if (ready || typeof window === 'undefined') return; ready = true; try { const s = localStorage.getItem(KEY); if (s) now = clean(JSON.parse(s)); } catch { /* private mode or damaged data */ } window.addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { try { now = clean(JSON.parse(e.newValue)); subs.forEach((f) => f()); } catch { /* ignore */ } } }); }
export const getSaved = () => { read(); return now; };
/** Returns false when the browser could not store the change (full or private mode). */
export function save(p: Partial<Saved>): boolean { read(); now = { ...now, ...p }; let ok = true; try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { ok = false; } subs.forEach((f) => f()); return ok; }
export const useSaved = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getSaved, () => DEFAULTS);

/* ---------- optics */
export const pickOf = <T extends { id: string }>(l: T[], id: string): T | undefined => l.find((x) => x.id === id) ?? l[0];
const side = (mm: number, f: number) => 2 * Math.atan(mm / 2 / f) / RAD;
export type Optics = { mag: number; exit: number; tfov: number; w: number; h: number; scale: number; ratio: number; dawes: number; limit: number };
export function optics(k: Kit): Optics | null {
  const s = pickOf(k.scopes, k.scope), e = pickOf(k.eyes, k.eye), c = pickOf(k.cams, k.cam); if (!s) return null; const f = s.fl * k.k, mag = e ? f / e.fl : 0;
  return { mag, exit: mag ? s.ap / mag : 0, tfov: mag && e ? e.afov / mag : 0, w: c ? side(c.w, f) : 0, h: c ? side(c.h, f) : 0, scale: c ? 206.265 * c.px / f : 0, ratio: f / s.ap, dawes: 116 / s.ap, limit: 2.7 + 5 * Math.log10(s.ap) };
}
export function fieldsOf(k: Kit, label: { bino: string; finder: string }): Field[] {
  const o = optics(k), e = pickOf(k.eyes, k.eye), c = pickOf(k.cams, k.cam), s = pickOf(k.scopes, k.scope);
  if (k.show === 'bino') return [{ shape: 'circle', d: 6.5, label: label.bino }];
  if (k.show === 'finder') return [0.5, 2, 4].map((d) => ({ shape: 'circle', d, label: d === 4 ? label.finder : '' }));
  if (k.show === 'eye' && o && e && s) return [{ shape: 'circle', d: o.tfov, label: `${s.name} · ${e.name} · ${Math.round(o.mag)}×` }];
  if (k.show === 'cam' && o && c && s) return [{ shape: 'rect', w: o.w, h: o.h, rot: k.rot, nx: k.nx, ny: k.ny, overlap: k.overlap, label: `${s.name} · ${c.name}` }];
  return [];
}
/** Copy of lists, notes and equipment for a file. The place is left out on purpose. */
export const exportText = () => { const { lists, kit, bortle, land } = getSaved(); return JSON.stringify({ app: 'SkyNightStar', v: 1, saved: new Date().toISOString(), lists, kit, bortle, land }, null, 1); };
/** Adds the lists and equipment of a file to what is here; the same list (id) is replaced. Returns the number of lists, or -1 for a foreign file. */
export function importText(s: string): number {
  try { const x = JSON.parse(s) as Record<string, unknown>; if (x.app !== 'SkyNightStar') return -1; const c = clean(x), n = getSaved(), join = <T extends { id: string }>(a: T[], b: T[]) => [...a.filter((p) => !b.some((q) => q.id === p.id)), ...b];
    save({ lists: join(n.lists, c.lists), kit: { ...n.kit, scopes: join(n.kit.scopes, c.kit.scopes), eyes: join(n.kit.eyes, c.kit.eyes), cams: join(n.kit.cams, c.kit.cams) } }); return c.lists.length; } catch { return -1; }
}
