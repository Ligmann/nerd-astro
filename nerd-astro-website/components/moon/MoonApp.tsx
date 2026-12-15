'use client';
// The Moon now: a globe under the real Sun, search, guided walks and the view from the surface.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { asset } from '@/lib/moon/asset';
import { DAY, MEAN_DISTANCE, RM, apart, apsides, moonAt, nextRiseSet, quarters, sunAtHeight, sunHeight, type MoonNow, type Site } from '@/lib/moon/astro';
import { best, entries, gear, isLong, isPlain, loadNames, loadOrigins, loadSmall, search, zone, type Entry, type Feature, type Names } from '@/lib/moon/data';
import { coord, day, dayTime, fill, num, time, zoneName } from '@/lib/moon/format';
import { GREAT_STOPS, ROUTES, STOPS, type RouteId, type Stop } from '@/lib/moon/places';
import { usePlace } from '@/lib/moon/place';
import { RESULT, SITES, type LandSite } from '@/lib/moon/sites';
import { FACING, MOON_TEXT } from '@/lib/moon/text';
import type { Mark, MoonScene, Placed, View } from '@/lib/moon/scene';
import type { Patch } from '@/lib/moon/walk';
import type { Lang } from '@/lib/site';
import Phase from './Phase';
import Place from './Place';
import Landings from './Landings';
import Bodies from './Bodies';
import { blocked } from '@/lib/moon/labels';
import { CRAFT, UNTRACKED, loadCraft, pathAt, placeAt, span, type CraftData } from '@/lib/moon/craft';
import { BODIES, PLANET, type BodyId } from '@/lib/moon/bodies';
import { MORE } from '@/lib/moon/text-more';

type Sel = { kind: 'name'; f: Feature } | { kind: 'site'; s: LandSite } | { kind: 'stop'; s: Stop } | { kind: 'point'; lat: number; lon: number } | { kind: 'craft'; id: string; lat: number; lon: number; alt: number };
type Tour = { id: RouteId; stops: string[]; at: number; note: '' | 'full' | 'thin' };
type Tab = 'now' | 'walks' | 'info';
const RAD = Math.PI / 180, MEAN_SIZE = 2 * Math.asin(RM / MEAN_DISTANCE) / RAD;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const where = (s: Sel) => (s.kind === 'name' ? { lat: s.f.lat, lon: s.f.lon, km: s.f.km } : s.kind === 'point' || s.kind === 'craft' ? { lat: s.lat, lon: s.lon, km: 0 } : s.kind === 'site' ? { lat: s.s.lat, lon: s.s.lon, km: 12 } : s.s);
const LANDED = new Set(['crew', 'rover', 'sample', 'soft', 'tipped']);
const icon = { craft: 'M9.5 9.5l5 5M7 12l-3-3 3-3 3 3M17 12l3 3-3 3-3-3M12 7l2-2M5 19c1-3 3-5 6-6', in: 'M12 5v14M5 12h14', out: 'M5 12h14', names: 'M4 7h10M4 12h16M4 17h7', sky: 'M20 12a8 8 0 1 1-2.5-5.8M20 3v4h-4', full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', tilt: 'M3 17l6-9 4 6 2-3 6 6z', light: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z' };
const Svg = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const compass = (az: number) => Math.round(((az % 360) + 360) % 360 / 45) % 8;
const local = (t: number) => { const d = new Date(t - new Date(t).getTimezoneOffset() * 60e3); return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 16); };

/** Walk along the edge of night: great craters with a low Sun, as seen from the Earth at that moment. */
function tonight(m: MoonNow): Tour {
  const rows = GREAT_STOPS.map((id) => { const s = STOPS.get(id)!; return { id, h: sunHeight(s.lat, s.lon, m.sun), a: apart(s, m.lib) }; }).filter((r) => r.a < 82);
  const low = rows.filter((r) => r.h > 2.5 && r.h < 22).sort((a, b) => a.h - b.h).slice(0, 7);
  if (m.fraction > 0.93) return { id: 'tonight', stops: ['tycho', 'copernicus', 'aristarchus', 'plato', 'grimaldi', 'crisium'], at: 0, note: 'full' };
  if (low.length >= 3) return { id: 'tonight', stops: low.map((r) => r.id), at: 0, note: m.fraction < 0.04 ? 'thin' : '' };
  const lit = rows.filter((r) => r.h > 2.5).sort((a, b) => a.h - b.h).slice(0, 6);
  return { id: 'tonight', stops: lit.length ? lit.map((r) => r.id) : ['crisium'], at: 0, note: m.fraction < 0.04 ? 'thin' : '' };
}

export default function MoonApp({ lang, archive }: { lang: Lang; archive: Record<string, string> }) {
  const x = MOON_TEXT[lang], site = usePlace();
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLDivElement>(null), frame = useRef<HTMLDivElement>(null), side = useRef<HTMLDivElement>(null);
  const scene = useRef<MoonScene | null>(null), labels = useRef(new Map<string, HTMLElement>()), viewRef = useRef<View | null>(null);
  const [t, setT] = useState<number | null>(null), [live, setLive] = useState(true), [playing, setPlaying] = useState(false), [anchor, setAnchor] = useState(0);
  const [ready, setReady] = useState(false), [failed, setFailed] = useState<'' | 'webgl' | 'lost' | 'load' | 'map'>(''), [loading, setLoading] = useState(1), [notice, setNotice] = useState('');
  const [names, setNames] = useState<Names | null>(null), [small, setSmall] = useState<Feature[] | null>(null), [origin, setOrigin] = useState<string[] | null>(null), [patches, setPatches] = useState<Record<string, Patch> | null>(null);
  const [tab, setTab] = useState<Tab>('now'), [sel, setSel] = useState<Sel | null>(null), [tour, setTour] = useState<Tour | null>(null), [study, setStudy] = useState(false), [showNames, setShowNames] = useState(true);
  const [marks, setMarks] = useState<(Mark & { text: string; cls: string; color?: string })[]>([]), [inWalk, setInWalk] = useState<Patch | null>(null), [walkBusy, setWalkBusy] = useState(false), [hud, setHud] = useState<{ lat: number; lon: number; alt: number; height: number; heading: number } | null>(null), [copied, setCopied] = useState(false), [hint, setHint] = useState(false);
  const y = MORE[lang], [body, setBody] = useState<BodyId>('moon'), [craftOn, setCraftOn] = useState(true), [craft, setCraft] = useState<CraftData | null>(null), [clock, setClock] = useState(0);
  const widths = useRef(new Map<string, number>()), boxes = useRef<[string, number, number, number][]>([]), tapRef = useRef<(x: number, y: number) => boolean>(() => false);
  const [view, setView] = useState<{ range: number; lat: number; lon: number } | null>(null), follow = useRef(true), [far, setFar] = useState(false), skyTurn = useRef(false), [sky, setSky] = useState(false);

  /* ---------- time ---------- */
  useEffect(() => { const n = Date.now(); setT(n); setAnchor(n); }, []);
  useEffect(() => { if (!live) return; const id = setInterval(() => { if (!document.hidden) { const n = Date.now(); setT(n); setAnchor(n); } }, 20e3); return () => clearInterval(id); }, [live]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now();
    const step = (n: number) => { raf = requestAnimationFrame(step); if (n - last < 45) return; const d = Math.min(0.15, (n - last) / 1000); last = n; setT((v) => (v === null ? v : v + d * 5 * 36e5)); };   // 5 hours a second
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  const jump = useCallback((v: number, keep = false) => { setLive(false); setPlaying(false); setT(v); if (!keep) setAnchor(v); }, []);
  const m = useMemo(() => (t === null ? null : moonAt(t, site)), [t, site]);
  const hour = t === null ? 0 : Math.floor(t / 36e5);
  const rs = useMemo(() => (site && hour ? nextRiseSet(site, hour * 36e5) : null), [site, hour]);
  const day0 = Math.floor(hour / 6);
  const next = useMemo(() => (day0 ? quarters(day0 * 6 * 36e5, day0 * 6 * 36e5 + 30 * DAY).slice(0, 4) : []), [day0]);
  const aps = useMemo(() => (day0 ? apsides(day0 * 6 * 36e5, day0 * 6 * 36e5 + 29 * DAY).slice(0, 2) : []), [day0]);

  /* ---------- scene ---------- */
  useEffect(() => {
    let dead = false, s: MoonScene | null = null, ro: ResizeObserver | null = null, io: IntersectionObserver | null = null, timer = 0, lastHud = 0;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches, net = (navigator as { connection?: { saveData?: boolean } }).connection;
    const weak = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4;
    const onFrame = (list: Placed[]) => {
      const used: [number, number, number][] = [], width = stage.current?.clientWidth ?? 0, out: typeof boxes.current = [];
      // widths are read once per label, before anything is moved, so that the browser does not lay out the page for every label
      for (const p of list) { if (!widths.current.has(p.id)) { const el = labels.current.get(p.id); if (el) widths.current.set(p.id, el.offsetWidth); } }
      const block = blocked(stage.current, '.mn-tools, .mn-sides, .mn-find, .mn-walkbar, .mn-hud, .mn-stick, .mn-study');
      for (const p of list) {
        const el = labels.current.get(p.id);
        if (!el) continue;
        const w = widths.current.get(p.id) ?? 80, flip = p.x + w > width - 4 && p.x - w > 0 && !el.classList.contains('is-sel'), left = flip ? p.x - w : p.x;
        const clash = p.visible && (used.some(([a, b, c]) => Math.abs(p.y - b) < 17 && left - 3 < a + c && left + w + 3 > a) || (!el.classList.contains('is-sel') && block(left, p.y, w)));
        if (p.visible && !clash) { used.push([left, p.y, w]); out.push([p.id, left, p.y, w]); el.toggleAttribute('data-flip', flip); el.style.transform = `translate(${left.toFixed(1)}px, ${p.y.toFixed(1)}px)`; el.style.visibility = 'visible'; } else el.style.visibility = 'hidden';
      }
      boxes.current = out;
      if (s?.walk && performance.now() - lastHud > 120) { lastHud = performance.now(); setHud(s.walk.where()); }
    };
    import('@/lib/moon/scene').then(({ MoonScene: Scene }) => {
      if (dead || !canvas.current || !stage.current) return;
      try {
        s = new Scene({
          canvas: canvas.current, asset, quality: weak ? 'light' : 'high', still, saveData: !!net?.saveData, onFrame,
          onView: (v) => { viewRef.current = v; if (!timer) timer = window.setTimeout(() => { timer = 0; const n = viewRef.current; if (n) setView({ range: n.range, lat: n.lat, lon: n.lon }); }, 180); },
          onPick: (lat, lon, reach) => pick.current(lat, lon, reach), onTap: (px, py) => tapRef.current(px, py), onMove: () => { follow.current = false; }, onLoading: setLoading, onLost: (l) => setFailed(l ? 'lost' : ''), onMissing: () => setFailed('map'),
        });
      } catch { setFailed('webgl'); setLoading(0); return; }
      scene.current = s;
      ro = new ResizeObserver(([e]) => s?.resize(e.contentRect.width, e.contentRect.height)); ro.observe(stage.current);
      io = new IntersectionObserver(([e]) => s?.setPaused(!e.isIntersecting)); io.observe(stage.current);
      setReady(true);
    }, () => { setFailed('load'); setLoading(0); }); // the 3D code did not download (offline, or a deploy removed it)
    return () => { dead = true; clearTimeout(timer); ro?.disconnect(); io?.disconnect(); s?.dispose(); scene.current = null; setReady(false); };
  }, []);
  // names and terrain list after the first picture
  useEffect(() => {
    if (!ready && failed !== 'webgl' && failed !== 'load') return;
    loadNames(lang).then(setNames, () => setNotice(x.err.names));
    fetch(asset('p/index-v1.json')).then((r) => r.json()).then((d: Record<string, Omit<Patch, 'name'>>) => setPatches(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, { ...v, name: k }]))), () => {});
  }, [ready, failed, lang, x]);

  // the side of the Moon turned to the observer, with its libration
  const home = useCallback((fly: boolean, back = false) => {
    const s = scene.current;
    if (!s || !m) return;
    const roll = skyTurn.current && m.zenith !== null && !back ? m.axis - m.zenith : 0;
    const v = { lat: back ? -m.lib.lat : m.lib.lat, lon: back ? m.lib.lon + 180 : m.lib.lon, range: 3.95, tilt: 0, heading: 0, roll };
    if (fly) s.fly(v); else s.setView(v);
    follow.current = true; setFar(back);
  }, [m]);
  useEffect(() => { if (ready && m && follow.current && !far && !scene.current?.walk && !scene.current?.moving) home(false); }, [ready, m, far, home]);
  useEffect(() => {
    const s = scene.current;
    if (!s || !m) return;
    const toWorld = (lat: number, lon: number): [number, number, number] => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];
    let sun = toWorld(m.sun.lat, m.sun.lon);
    if (study) { const v = inWalk ? { lat: inWalk.lat, lon: inWalk.lon } : sel ? where(sel) : view ?? { lat: 0, lon: 0 }; sun = toWorld(clamp(v.lat + (v.lat > 0 ? -12 : 12), -75, 75), v.lon + (Math.abs(v.lat) > 70 ? 0 : 62)); if (Math.abs(v.lat) > 70) sun = toWorld(Math.sign(v.lat) * 14, v.lon + 50); }
    s.setLight(sun, [m.earth[1], m.earth[2], m.earth[0]], 1 - m.fraction);
  }, [ready, m, study, inWalk, study && !inWalk ? view : null, sel]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- spacecraft ---------- */
  useEffect(() => { if (craftOn && (ready || failed) && !craft) loadCraft().then(setCraft, () => {}); }, [craftOn, ready, failed, craft]);
  useEffect(() => {
    if (!craftOn || !live || body !== 'moon') return;
    const f = () => { if (!document.hidden) setClock(Date.now()); };
    f(); const id = setInterval(f, 1000); return () => clearInterval(id);
  }, [craftOn, live, body]);
  const ct = live ? clock || t : t;
  const craftNow = useMemo(() => {
    if (!craftOn || !craft || ct === null) return [];
    return CRAFT.flatMap((c) => { const tr = craft.craft.find((k) => k.id === c.id), p = tr && placeAt(tr, ct); return p ? [{ ...p, id: c.id, short: c.short, color: `#${c.color.toString(16).padStart(6, '0')}`, hex: c.color }] : []; });
  }, [craftOn, craft, ct]);
  const pathMinute = ct === null ? 0 : Math.floor(ct / 6e4);
  useEffect(() => {
    const s = scene.current;
    if (!s) return;
    if (!craftOn || !craft || !pathMinute) { s.setPaths([]); return; }
    const at = pathMinute * 6e4, list = CRAFT.flatMap((c) => {
      const tr = craft.craft.find((k) => k.id === c.id), p = tr && placeAt(tr, at), pts = p && tr ? pathAt(tr, at, p.period) : null;
      return pts ? [{ id: c.id, pts, color: c.color, strong: sel?.kind === 'craft' && sel.id === c.id }] : [];
    });
    s.setPaths(list);
  }, [ready, craftOn, craft, pathMinute, sel]);
  const craftSpan = craft?.craft.length ? [Math.max(...craft.craft.map((c) => span(c)[0])), Math.min(...craft.craft.map((c) => span(c)[1]))] : null;

  /* ---------- names on the globe ---------- */
  const route = tour?.stops;
  useEffect(() => {
    const s = scene.current;
    if (!s) return;
    const out: typeof marks = [], seen = new Set<string>();
    const add = (id: string, lat: number, lon: number, text: string, cls: string, up = 0, at?: [number, number, number], color?: string) => { if (!seen.has(text)) { seen.add(text); out.push({ id, lat, lon, text, cls, up, ...(at ? { at, r: Math.hypot(...at) } : {}), color }); } };
    if (sel && sel.kind !== 'point' && sel.kind !== 'craft') { const p = where(sel); add('sel', p.lat, p.lon, sel.kind === 'name' ? sel.f.name : sel.s.name, 'is-sel'); }
    if (inWalk) add('earth', 0, 0, { en: 'Earth', pl: 'Ziemia', de: 'Erde' }[lang], 'is-sea');
    route?.forEach((id, i) => { const p = STOPS.get(id)!; add(`r${id}`, p.lat, p.lon, `${i + 1}. ${p.name}`, 'is-stop'); });
    for (const c of craftNow) add(`c${c.id}`, 0, 0, c.short, 'is-craft', 0, c.at, c.color);
    if (showNames) {
      // The labels are chosen by size on the screen: a feature gets a label when it would be at least about 12 pixels wide.
      // They come in order of importance (seas, then landing sites, then the larger features); the drawing step then drops every label that would overlap one placed before it.
      const c = inWalk ?? view, range = inWalk ? 0 : (view?.range ?? 4), h = stage.current?.clientHeight || 600;
      if (c) {
        const pxKm = h / 2 / Math.tan(15 * RAD) / (Math.max(range, 0.03) * RM);                      // screen pixels per km near the middle
        const reach = inWalk ? inWalk.w / 2 / RM / RAD * 1.15 : Math.min(Math.acos(1 / (1 + range)) / RAD + 4, range * 34 + 2);
        const minKm = inWalk ? 0.25 : 12 / pxKm, rows: { f: Feature; k: string; w: number }[] = [];
        for (const l of SITES) if ((range < 1.6 || inWalk || l.result === 'crew' || (LANDED.has(l.result) && l.date > '2013')) && apart(l, c) < reach) add(`s${l.id}`, l.lat, l.lon, l.name, 'is-site');
        for (const f of names?.list ?? []) {
          if ((f.type === 'LF' && !inWalk) || f.type === 'ST' || apart(f, c) > reach) continue;
          const plain = isPlain(f.type), size = f.km || 1;
          if (size < (plain ? minKm * 0.35 : f.type === 'LF' ? 0 : minKm)) continue;
          rows.push({ f, k: `n${f.i}`, w: size * (plain ? 6 : isLong(f.type) ? 0.8 : 1) });
        }
        if (small && (inWalk || range < 0.7)) for (const f of small) if (f.km >= minKm * 1.3 && apart(f, c) < reach) rows.push({ f, k: `m${f.i}`, w: f.km * 0.7 });
        rows.sort((a, b) => b.w - a.w);
        for (const r of rows.slice(0, inWalk ? 70 : 160)) add(r.k, r.f.lat, r.f.lon, r.f.local || r.f.name, isPlain(r.f.type) ? 'is-sea' : r.f.small ? 'is-small' : '');
      }
    }
    setMarks(out); s.setMarks(out);
  }, [ready, names, small, showNames, sel, route, inWalk, view, lang, craftNow]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { widths.current.clear(); }, [lang]);
  // lettered craters once the view comes close
  useEffect(() => { if (!small && (inWalk || (view && view.range < 0.7))) loadSmall().then(setSmall, () => {}); }, [small, inWalk, view]);
  useEffect(() => { scene.current?.select(sel && sel.kind !== 'point' && sel.kind !== 'site' && sel.kind !== 'craft' ? where(sel) : null); }, [sel, ready]);


  /* ---------- choosing ---------- */
  const rangeFor = (km: number) => clamp(km / RM * 2.9, 0.06, 2.6);
  const bring = useCallback((s: Sel, fly = true) => {
    const sc = scene.current, p = where(s);
    setSel(s); setTab('info'); follow.current = false; setFar(false);
    if (fly && sc) { const r = rangeFor(p.km || 60); sc.fly({ lat: p.lat, lon: p.lon, range: r, tilt: r < 0.6 ? 38 : 0, heading: 0, roll: 0 }); setInWalk(null); }
    if (!origin) loadOrigins(lang).then(setOrigin, () => {});
  }, [lang, origin]);
  tapRef.current = (px, py) => {
    const pad = matchMedia('(pointer: coarse)').matches ? 8 : 3, box = boxes.current.find(([, a, b, w]) => px >= a - pad && px <= a + w + pad && Math.abs(py - b) <= 9 + pad);
    if (!box) return false;
    const id = box[0], k = id[0], rest = id.slice(1);
    if (k === 'n' && names) { bring({ kind: 'name', f: names.list[+rest] }, false); return true; }
    if (k === 'm' && small) { bring({ kind: 'name', f: small[+rest] }, false); return true; }
    if (k === 's' && id !== 'sel') { const l = SITES.find((q) => q.id === rest); if (l) { bring({ kind: 'site', s: l }, false); return true; } }
    if (k === 'r') { const st = STOPS.get(rest); if (st) { bring({ kind: 'stop', s: st }, false); return true; } }
    if (k === 'c') { const c = craftNow.find((q) => q.id === rest); if (c) { setSel({ kind: 'craft', id: c.id, lat: c.lat, lon: c.lon, alt: c.alt }); setTab('info'); return true; } }
    return false;
  };
  const showCraft = (id: string) => {
    const c = craftNow.find((q) => q.id === id), sc = scene.current;
    if (!c) return;
    setSel({ kind: 'craft', id, lat: c.lat, lon: c.lon, alt: c.alt }); setTab('info'); follow.current = false; setFar(false);
    // a high orbit is seen from the side, a low one from above
    if (sc) { const high = c.alt > 1500; sc.fly({ lat: high ? clamp(c.lat * 0.5, -60, 60) : c.lat, lon: high ? c.lon + 75 : c.lon, range: high ? clamp(c.km / RM * 2.6, 4, 38) : 3.2, tilt: 0, heading: 0, roll: 0 }); setInWalk(null); }
  };
  const pick = useRef<(lat: number, lon: number, reach: number) => void>(() => {});
  pick.current = (lat, lon, reach) => {
    const near = (p: { lat: number; lon: number }) => apart(p, { lat, lon }) * RAD * RM;
    const landing = SITES.map((s) => ({ s, d: near(s) })).filter((r) => r.d < reach * 1.2).sort((a, b) => a.d - b.d)[0];
    let hit: { f: Feature; score: number } | null = null;
    for (const f of [...(names?.list ?? []), ...(small ?? [])]) {
      if (f.type === 'LF' || f.type === 'ST') continue;
      const d = near(f), r = isLong(f.type) ? Math.min(f.km / 6, 40) : f.km / 2;
      if (d > Math.max(r, reach)) continue;
      const score = Math.max(r, reach * 0.6) * (isPlain(f.type) ? 3 : 1) * (0.5 + d / Math.max(r, reach));          // the smallest feature around the finger wins, seas last
      if (!hit || score < hit.score) hit = { f, score };
    }
    if (landing && (!hit || hit.f.km > 25 || isLong(hit.f.type))) bring({ kind: 'site', s: landing.s }, false);
    else if (hit) bring({ kind: 'name', f: hit.f }, false);
    else bring({ kind: 'point', lat, lon }, false);
    if (!small) loadSmall().then(setSmall, () => {});
  };
  const go = useCallback((id: RouteId, at = 0) => {
    if (!m) return;
    const r: Tour = id === 'tonight' ? { ...tonight(m), at } : { id, stops: ROUTES[id], at, note: '' };
    setTour(r); bring({ kind: 'stop', s: STOPS.get(r.stops[clamp(at, 0, r.stops.length - 1)])! }); setTab('walks');
  }, [m, bring]);
  const step = (d: number) => { if (!tour) return; const at = clamp(tour.at + d, 0, tour.stops.length - 1); setTour({ ...tour, at }); bring({ kind: 'stop', s: STOPS.get(tour.stops[at])! }); setTab('walks'); };

  /* ---------- address ---------- */
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !names || !m || (!ready && failed !== 'webgl' && failed !== 'load')) return;
    opened.current = true;
    const q = new URLSearchParams(location.search), obj = q.get('obj'), bd = q.get('body');
    if (bd && BODIES.some((b) => b.id === bd)) setBody(bd as BodyId);
    const r = q.get('route') as RouteId | null, when = Date.parse(q.get('t') ?? '');
    if (!Number.isNaN(when) && Math.abs(when) < 5e12) jump(when);
    const l = obj && SITES.find((s) => s.id === obj), f = obj && !l ? names.list.find((n) => n.name === obj) : null;
    if (l) bring({ kind: 'site', s: l }); else if (f) bring({ kind: 'name', f }); else if (r && (r === 'tonight' || Object.hasOwn(ROUTES, r))) go(r, Math.max(0, (parseInt(q.get('stop') ?? '1', 10) || 1) - 1));
  }, [names, m, ready, failed, bring, go, jump]);
  const share = async () => {
    const q = new URLSearchParams();
    if (tour && tab === 'walks') { q.set('route', tour.id); q.set('stop', String(tour.at + 1)); } else if (sel?.kind === 'site') q.set('obj', sel.s.id); else if (sel?.kind === 'name') q.set('obj', sel.f.name); else if (sel?.kind === 'stop') q.set('obj', sel.s.iau ?? sel.s.id);
    if (!live && t) q.set('t', new Date(t).toISOString().slice(0, 16) + 'Z');
    try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}?${q}`); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* no clipboard */ }
  };

  /* ---------- on the surface ---------- */
  const patchFor = useCallback((s: Sel): Patch | null => {
    if (!patches) return null;
    if (s.kind === 'stop' && s.s.patch) return patches[s.s.patch] ?? null;
    const p = where(s);
    return Object.values(patches).filter((q) => apart(p, q) * RAD * RM < q.w * 0.42).sort((a, b) => a.w - b.w)[0] ?? null;
  }, [patches]);
  const descend = async (s: Sel) => {
    const p = patchFor(s), sc = scene.current;
    if (!p || !sc || walkBusy) return;
    setWalkBusy(true); setNotice('');
    try {
      const w = await sc.enterWalk(p, null), at = where(s);
      if (w) {
        // stand so that the Sun comes from the side, unless the stop has its own best side
        const from = s.kind === 'stop' && s.s.from !== undefined ? s.s.from : 180;
        w.view(at.lat, at.lon, clamp((at.km || 14) * 0.62, 3, p.w * 0.42), from);
        setInWalk(p); setHud(w.where()); canvas.current?.focus({ preventScroll: true });
      }
    } catch { setNotice(x.err.walk); }
    setWalkBusy(false);
  };
  useEffect(() => { if (!inWalk) return; setHint(true); const id = setTimeout(() => setHint(false), 9000); return () => clearTimeout(id); }, [inWalk]);
  const ascend = () => { scene.current?.leaveWalk(); setInWalk(null); setHud(null); };
  const findEarth = () => {
    const w = scene.current?.walk;
    if (!w) return;
    setNotice(w.faceEarth() ? '' : x.walk.noEarth);
  };

  const pickBody = (b: BodyId) => {
    setBody(b);
    const q = new URLSearchParams(location.search);
    if (b === 'moon') q.delete('body'); else q.set('body', b);
    history.replaceState(history.state, '', `${location.pathname}${q.size ? `?${q}` : ''}`);
    if (b !== 'moon' && inWalk) ascend();
  };

  /* ---------- panel ---------- */
  const nowPhase = m ? (m.fraction < 0.005 ? 0 : m.fraction > 0.995 ? 4 : Math.abs(m.phase - 90) < 4 ? 2 : Math.abs(m.phase - 270) < 4 ? 6 : m.phase < 90 ? 1 : m.phase < 180 ? 3 : m.phase < 270 ? 5 : 7) : 0;
  const selSun = sel && m ? sunHeight(where(sel).lat, where(sel).lon, m.sun) : null;
  const dark = selSun !== null && selSun < 0.3;
  const wake = (p: { lat: number; lon: number }) => { if (t === null) return; const s = sunAtHeight(p.lat, p.lon, Math.abs(p.lat) > 83 ? 0.9 : 9, true, t); if (s) { setStudy(false); jump(s); } };
  const tiltNow = () => { const s = scene.current; if (!s || s.walk) return; const v = s.getView(); s.fly({ range: v.range > 0.7 ? 0.5 : v.range, tilt: v.tilt > 20 ? 0 : 60 }); follow.current = false; };
  const full = () => { const f = frame.current; if (!f) return; if (document.fullscreenElement) document.exitFullscreen(); else f.requestFullscreen?.().catch(() => {}); };
  const tabs: [Tab, string][] = [['now', x.side.now], ['walks', x.side.walks], ['info', x.side.info]];
  const spread = m ? (m.diameter / MEAN_SIZE - 1) * 100 : 0;

  return (
    <>
      <section className="mn-hero section">
        <div className="wrap wrap--wide">
          <h1>{x.title}</h1>
          <p className="lead">{x.lead}</p>
        </div>
      </section>
      <section className="mn-sec section" aria-label={x.side.now}>
        <div className="wrap wrap--wide">
          <div className="mn-bodies" role="group" aria-label={y.pick}>
            <button type="button" aria-pressed={body === 'moon'} onClick={() => pickBody('moon')}>{y.moon}<small>{y.ours}</small></button>
            {BODIES.map((b, i) => <button key={b.id} type="button" aria-pressed={body === b.id} className={i && BODIES[i - 1].planet !== b.planet ? 'is-next' : ''} onClick={() => pickBody(b.id)}>{b.name[lang]}<small>{PLANET[b.planet][lang]}</small></button>)}
          </div>
          {body !== 'moon' && <Bodies lang={lang} id={body} />}
          <div className={`mn${inWalk ? ' is-walk' : ''}`} ref={frame} hidden={body !== 'moon'}>
            <div className="mn-stage" ref={stage}>
              <canvas ref={canvas} tabIndex={0} role="application" aria-label={inWalk ? x.canvasWalk : x.canvas} />
              <div className="mn-marks" aria-hidden="true">{marks.map((k) => <span key={k.id} className={k.cls} style={k.color ? { color: k.color } : undefined} ref={(e) => { if (e) labels.current.set(k.id, e); else labels.current.delete(k.id); }}><i />{k.text}</span>)}</div>
              {failed !== 'webgl' && failed !== 'load' && !ready && <p className="mn-load"><i />{x.loading}</p>}
              {ready && loading > 0 && !walkBusy && <p className="mn-busy"><i />{x.finer}</p>}
              {walkBusy && <p className="mn-load"><i />{x.walk.loading}</p>}
              {failed && <p className="mn-msg" role="status">{x.err[failed]}</p>}
              {notice && <p className="mn-msg mn-msg--low" role="status">{notice} <button type="button" onClick={() => setNotice('')}>{x.err.close}</button></p>}

              {!inWalk && <Finder lang={lang} names={names} small={small} origin={origin} onOpen={() => { loadSmall().then(setSmall, () => {}); loadOrigins(lang).then(setOrigin, () => {}); }} onPick={(e) => bring(e.site ? { kind: 'site', s: SITES.find((s) => s.id === e.site)! } : { kind: 'name', f: e.f! })} />}
              {ready && <div className={`mn-tools${inWalk ? '' : ' mn-tools--globe'}`}>
                {!inWalk ? <>
                  <button type="button" title={x.tools.in} aria-label={x.tools.in} onClick={() => scene.current?.zoom(1 / 1.5)}><Svg d={icon.in} /></button>
                  <button type="button" title={x.tools.out} aria-label={x.tools.out} onClick={() => scene.current?.zoom(1.5)}><Svg d={icon.out} /></button>
                  <button type="button" title={x.tools.tilt} aria-label={x.tools.tilt} onClick={tiltNow}><Svg d={icon.tilt} /></button>
                  {site && <button type="button" title={x.tools.sky} aria-label={x.tools.sky} aria-pressed={sky} onClick={() => { skyTurn.current = !sky; setSky(!sky); home(true); }}><Svg d={icon.sky} /></button>}
                </> : <>
                  <button type="button" title={x.walk.up} aria-label={x.walk.up} onClick={() => scene.current?.walk?.rise(1.5)}><Svg d={icon.in} /></button>
                  <button type="button" title={x.walk.down} aria-label={x.walk.down} onClick={() => scene.current?.walk?.rise(1 / 1.5)}><Svg d={icon.out} /></button>
                </>}
                <button type="button" title={x.tools.names} aria-label={x.tools.names} aria-pressed={showNames} onClick={() => setShowNames(!showNames)}><Svg d={icon.names} /></button>
                {!inWalk && <button type="button" title={y.craft.tool} aria-label={y.craft.tool} aria-pressed={craftOn} onClick={() => { setCraftOn(!craftOn); if (sel?.kind === 'craft') setSel(null); }}><Svg d={icon.craft} /></button>}
                <button type="button" title={x.tools.light} aria-label={x.tools.light} aria-pressed={study} onClick={() => setStudy(!study)}><Svg d={icon.light} /></button>
                <button type="button" title={x.tools.full} aria-label={x.tools.full} className="mn-fullb" onClick={full}><Svg d={icon.full} /></button>
              </div>}
              {ready && !inWalk && <div className="mn-sides" role="group" aria-label={`${x.tools.near}, ${x.tools.far}`}>
                <button type="button" onClick={() => home(true)}>{x.tools.near}</button><button type="button" onClick={() => home(true, true)}>{x.tools.far}</button>
              </div>}
              {study && <p className="mn-study">{x.studyOn} <button type="button" onClick={() => setStudy(false)}>{x.studyOff}</button></p>}
              {inWalk && <>
                <div className="mn-walkbar"><button type="button" className="mn-btn mn-btn--on" onClick={ascend}>{x.walk.exit}</button><button type="button" className="mn-btn" onClick={findEarth}>{x.walk.earth}</button></div>
                {hud && m && <p className="mn-hud"><b>{fill(x.walk.over, { n: hud.alt < 1000 ? `${num(lang, Math.round(hud.alt / 10) * 10)} m` : `${num(lang, hud.alt / 1000, 1)} km` })}</b><span>{fill(x.walk.level, { n: `${num(lang, Math.round(hud.height / 10) * 10)} m` })}</span><span>{fill(x.walk.facing, { d: FACING[lang][compass(hud.heading)] })}</span><span>{(() => { const a = sunHeight(hud.lat, hud.lon, m.sun); return a > 0 ? fill(x.walk.sun, { a: num(lang, a, a < 10 ? 1 : 0) }) : x.walk.night; })()}</span></p>}
                <Stick label={x.walk.stick} move={(a, b) => scene.current?.walk?.setStick(a, b)} />
                {hint && <p className="mn-hint">{x.walk.hint}</p>}
              </>}
            </div>

            <div className="mn-time">
              <div className="mn-time__row">
                <button type="button" className={`mn-btn${live ? ' mn-btn--on' : ''}`} aria-pressed={live} onClick={() => { const n = Date.now(); setPlaying(false); setLive(true); setT(n); setAnchor(n); }}>{live ? x.time.live : x.time.now}</button>
                <button type="button" className="mn-btn" aria-label={x.time.back} title={x.time.back} onClick={() => t && jump(t - DAY)}>−1 d</button>
                <button type="button" className="mn-btn" aria-label={x.time.fwd} title={x.time.fwd} onClick={() => t && jump(t + DAY)}>+1 d</button>
                <button type="button" className="mn-btn" onClick={() => { if (playing) { setPlaying(false); if (t) setAnchor(t); } else { setLive(false); setPlaying(true); } }}>{playing ? x.time.pause : x.time.play}</button>
                <label className="mn-date"><span className="sr-only">{x.time.pick}</span><input type="datetime-local" value={t === null ? '' : local(t)} min="1900-01-01T00:00" max="2100-12-31T23:59" onChange={(e) => { const v = new Date(e.target.value).getTime(); if (!Number.isNaN(v) && v > -2.3e12 && v < 4.2e12) jump(v); }} /></label>
              </div>
              <input type="range" min={-15 * 144} max={15 * 144} step={1} value={t === null ? 0 : clamp(Math.round((t - anchor) / 6e5), -2160, 2160)} aria-label={x.time.scrub} aria-valuetext={t === null ? '' : dayTime(lang, t, true)} onChange={(e) => jump(anchor + +e.target.value * 6e5, true)} onPointerUp={() => undefined} />
            </div>

            <div className="mn-side" ref={side}>
              <div className="mn-side__tabs" role="tablist">{tabs.map(([k, n]) => <button key={k} type="button" role="tab" id={`mn-t-${k}`} aria-selected={tab === k} aria-controls="mn-panel" onClick={() => setTab(k)}>{n}</button>)}</div>
              <div className="mn-panel" id="mn-panel" role="tabpanel" aria-labelledby={`mn-t-${tab}`}>
                {tab === 'now' && (m && t !== null ? <>
                  <div className="mn-now"><Phase phase={m.phase} size={58} south={!!site && site.lat < 0} /><div><h2>{x.phases[nowPhase]}</h2><p>{fill(x.now.lit, { n: num(lang, m.fraction * 100, m.fraction < 0.1 || m.fraction > 0.9 ? 1 : 0) })}, {fill(x.now.age, { n: Math.floor(m.age) })}</p></div></div>
                  <p className="mn-when">{dayTime(lang, t, true)}</p>
                  <dl className="mn-rows">
                    <div><dt>{x.now.dist}</dt><dd>{num(lang, m.kmTopo ?? m.km)} km<small>{m.kmTopo ? x.now.distTopo : x.now.distGeo}</small></dd></div>
                    <div><dt>{x.now.size}</dt><dd>{num(lang, m.diameter * 60, 1)}′<small>{Math.abs(spread) < 0.5 ? x.now.average : fill(spread > 0 ? x.now.bigger : x.now.smaller, { n: num(lang, Math.abs(spread), 0) })}</small></dd></div>
                    <div><dt>{x.now.lib}</dt><dd>{num(lang, apart(m.lib, { lat: 0, lon: 0 }), 1)}°<small>{apart(m.lib, { lat: 0, lon: 0 }) < 1.5 ? x.now.libNone : x.now.libText[Math.abs(m.lib.lon) > Math.abs(m.lib.lat) ? (m.lib.lon > 0 ? 'e' : 'w') : m.lib.lat > 0 ? 'n' : 's']}</small></dd></div>
                    {m.alt !== null && m.az !== null && <div><dt>{x.now.alt}</dt><dd>{m.alt > 0 ? fill(x.now.up, { a: num(lang, m.alt), d: x.dirs[compass(m.az)] }) : x.now.down}</dd></div>}
                    {rs && [['rise', rs.rise], ['set', rs.set]].sort((a, b) => ((a[1] as number) ?? 9e15) - ((b[1] as number) ?? 9e15)).map(([k, v]) => <div key={k as string}><dt>{x.now[k as 'rise' | 'set']}</dt><dd>{v ? dayTime(lang, v as number) : x.now.none}</dd></div>)}
                  </dl>
                  <Place lang={lang} hint={x.now.place} />
                  <h3>{x.now.next}</h3>
                  <ul className="mn-next">{next.map((q) => <li key={q.t}><button type="button" onClick={() => { jump(q.t); home(true); }}><Phase phase={q.q * 90} size={24} south={!!site && site.lat < 0} /><b>{x.phases[q.q * 2]}</b><span>{dayTime(lang, q.t)}</span></button></li>)}</ul>
                  <dl className="mn-rows">{aps.map((a) => <div key={a.t}><dt>{x.now.apsis[a.near ? 'near' : 'far']}</dt><dd>{dayTime(lang, a.t)}<small>{num(lang, a.km)} km</small></dd></div>)}</dl>
                  <p className="mn-small">{fill(x.now.zone, { z: zoneName() })}</p>
                  {craftOn && CraftList()}
                  <Link className="mn-btn" href={`/${lang}/moon/events/`} prefetch={false}>{x.now.events}</Link>
                </> : <p className="mn-small">{x.loading}</p>)}

                {tab === 'walks' && (tour && sel?.kind === 'stop' ? <>
                  <p className="mn-crumb"><b>{x.routes[tour.id][0]}</b><span>{fill(x.tour.of, { i: tour.at + 1, n: tour.stops.length })}</span></p>
                  {tour.note && tour.at === 0 && <p className="mn-small">{x.tour[tour.note]}</p>}
                  <StopText s={sel.s} lang={lang} />
                  <div className="mn-acts mn-acts--tour"><button type="button" className="mn-btn" disabled={tour.at === 0} onClick={() => step(-1)}>{x.tour.prev}</button><button type="button" className="mn-btn mn-btn--on" disabled={tour.at === tour.stops.length - 1} onClick={() => step(1)}>{x.tour.next}</button></div>
                  {Ground()}
                  <ol className="mn-stops">{tour.stops.map((id, i) => <li key={id}><button type="button" aria-current={i === tour.at ? 'step' : undefined} onClick={() => step(i - tour.at)}>{STOPS.get(id)!.name}</button></li>)}</ol>
                  <div className="mn-acts"><button type="button" className="mn-btn" onClick={share}>{copied ? x.info.copied : x.info.share}</button><button type="button" className="mn-btn" onClick={() => { setTour(null); setSel(null); home(true); setInWalk(null); }}>{x.tour.end}</button></div>
                </> : <ul className="mn-routes">{(['tonight', 'apollo', 'seas', 'sights', 'far', 'south'] as RouteId[]).map((id) => <li key={id}><button type="button" onClick={() => go(id)}><b>{x.routes[id][0]}</b><span>{x.routes[id][1]}</span>{id !== 'tonight' && <small>{fill(x.tour.stops, { n: ROUTES[id].length })}</small>}</button></li>)}</ul>)}

                {tab === 'info' && (!sel ? <><p className="mn-small">{x.info.empty}</p>{craftOn && CraftList()}</> : sel.kind === 'craft' ? CraftPanel(sel.id) : <>
                  {sel.kind === 'stop' ? <StopText s={sel.s} lang={lang} /> : sel.kind === 'site' ? <SiteText s={sel.s} lang={lang} archive={archive} /> : <h2>{sel.kind === 'name' ? sel.f.name : coord(lang, sel.lat, sel.lon)}</h2>}
                  {sel.kind === 'name' && sel.f.local && <p className="mn-local">{sel.f.local}</p>}
                  {Facts({ sel })}
                  <div className="mn-acts"><button type="button" className="mn-btn" onClick={() => bring(sel)}>{x.info.fly}</button>{sel.kind !== 'point' && <button type="button" className="mn-btn" onClick={share}>{copied ? x.info.copied : x.info.share}</button>}</div>
                  {Ground()}
                  <See s={sel} lang={lang} t={t ?? 0} site={site} jump={jump} />
                </>)}
              </div>
            </div>
          </div>
        </div>
      </section>
      <Landings lang={lang} archive={archive} onShow={(s) => { bring({ kind: 'site', s }); frame.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }} />
    </>
  );

  /** Night at the chosen place, and the way down to it. Plain functions of the same state. */
  function Ground() {
    if (!sel || sel.kind === 'craft') return null;
    const p = patchFor(sel);
    return <>
      {inWalk && <p className="mn-small">{fill(x.walk.note, { n: num(lang, Math.round(inWalk.w / 512 * 1000)) })}</p>}
      {dark && !study && <div className="mn-dark"><p>{x.tour.dark}</p><div className="mn-acts"><button type="button" className="mn-btn" onClick={() => wake(where(sel))}>{x.tour.wake}</button><button type="button" className="mn-btn" onClick={() => setStudy(true)}>{x.tour.study}</button></div></div>}
      {p && !inWalk && ready && <button type="button" className="mn-btn mn-btn--walk" onClick={() => descend(sel)} disabled={walkBusy}>{walkBusy ? x.walk.loading : sel.kind === 'stop' ? x.tour.down : x.info.walk}</button>}
    </>;
  }
  function CraftList() {
    return <div className="mn-craft">
      <h3>{y.craft.title}</h3>
      {craft && !craftNow.length && craftSpan && <p className="mn-small">{fill(y.craft.none, { a: day(lang, craftSpan[0]), b: day(lang, craftSpan[1]) })}</p>}
      <ul className="mn-next">{CRAFT.map((c) => { const n = craftNow.find((q) => q.id === c.id); return <li key={c.id}><button type="button" disabled={!n} onClick={() => showCraft(c.id)}><i className="mn-sw" style={{ background: `#${c.color.toString(16).padStart(6, '0')}` }} /><b>{c.short}</b><span>{n ? `${num(lang, Math.round(n.alt))} km` : '–'}</span></button></li>; })}</ul>
      <p className="mn-small">{y.craft.list} {y.craft.far}</p>
    </div>;
  }
  function CraftPanel(id: string) {
    const c = CRAFT.find((q) => q.id === id)!, n = craftNow.find((q) => q.id === id), tr = craft?.craft.find((q) => q.id === id);
    const per = n ? n.period / 60 : 0;
    return <>
      <h2>{c.name}</h2>
      <p className="mn-story">{c.t[lang]}</p>
      <dl className="mn-rows">
        {n ? <>
          <div><dt>{y.craft.alt}</dt><dd>{num(lang, Math.round(n.alt))} km</dd></div>
          <div><dt>{y.craft.pos}</dt><dd>{coord(lang, n.lat, n.lon)}</dd></div>
          <div><dt>{y.craft.speed}</dt><dd>{per < 600 ? fill(y.craft.min, { n: num(lang, per, 0) }) : fill(y.craft.h, { n: num(lang, per / 60, 1) })}</dd></div>
          <div><dt>{y.craft.orbit}</dt><dd>{fill(y.craft.peri, { lo: num(lang, Math.round(n.a * (1 - n.e) - RM)), hi: num(lang, Math.round(n.a * (1 + n.e) - RM)) })}</dd></div>
        </> : craftSpan && <div><dt>{y.craft.alt}</dt><dd><small>{fill(y.craft.none, { a: day(lang, craftSpan[0]), b: day(lang, craftSpan[1]) })}</small></dd></div>}
        <div><dt>{y.craft.who}</dt><dd>{c.who}</dd></div>
        <div><dt>{y.craft.up}</dt><dd>{day(lang, Date.parse(`${c.up}T12:00:00Z`))}</dd></div>
        <div><dt>{y.craft.arrived}</dt><dd>{day(lang, Date.parse(`${c.orbit}T12:00:00Z`))}</dd></div>
        <div><dt>{y.craft.state}</dt><dd><a href={c.src} rel="noopener">{c.srcName}</a></dd></div>
        {tr && craft && <div><dt>{y.craft.data}</dt><dd className="mn-origin">{fill(y.craft.dataNote, { s: tr.spk, n: tr.step, e: num(lang, tr.step <= 30 ? 0.5 : 2, tr.step <= 30 ? 1 : 0), d: day(lang, Date.parse(`${craft.made}T12:00:00Z`)) })}</dd></div>}
      </dl>
      <div className="mn-acts"><button type="button" className="mn-btn" onClick={() => showCraft(id)}>{x.info.fly}</button><button type="button" className="mn-btn" onClick={() => setSel(null)}>{x.err.close}</button></div>
      <h3>{y.craft.untracked}</h3>
      <ul className="mn-plainlist">{UNTRACKED.map((u) => <li key={u.name}><b>{u.name}</b> <span>({u.who})</span> {u.t[lang]} <a href={u.src} rel="noopener">{new URL(u.src).hostname.replace(/^www\./, '')}</a></li>)}</ul>
    </>;
  }
  function Facts({ sel: s }: { sel: Sel }) {
    const f = s.kind === 'name' ? s.f : null, p = where(s), h = scene.current?.elevation(p.lat, p.lon), o = f && !f.small ? origin?.[f.i] : null;
    return <dl className="mn-rows">
      {f && <div><dt>{x.info.kind}</dt><dd>{x.types[f.type]}</dd></div>}
      {o && <div><dt>{x.info.origin}</dt><dd className="mn-origin">{o.replace(/^~/, '')}{o.startsWith('~') && <small>{x.info.originEn}</small>}</dd></div>}
      {f?.small && <div><dt>{x.info.origin}</dt><dd className="mn-origin">{x.info.letter}</dd></div>}
      {f && f.km > 0 && <div><dt>{isLong(f.type) ? x.info.length : x.info.size}</dt><dd>{num(lang, f.km, f.km < 20 ? 1 : 0)} km</dd></div>}
      {f && f.depth > 0 && <div><dt>{x.info.depth}</dt><dd>{num(lang, f.depth / 1000, 1)} km<small>{x.info.depthNote}</small></dd></div>}
      {f?.age && <div><dt>{x.info.age}</dt><dd>{x.ages[f.age]}</dd></div>}
      {typeof h === 'number' && <div><dt>{x.info.height}</dt><dd>{num(lang, Math.round(h / 10) * 10)} m<small>{x.info.heightNote}</small></dd></div>}
      <div><dt>{x.info.pos}</dt><dd>{coord(lang, p.lat, p.lon, f && f.id > 0 ? 2 : 1)}</dd></div>
      {selSun !== null && <div><dt>{x.info.sun}</dt><dd>{selSun < 0 ? x.info.sunDown : fill(selSun < 15 ? x.info.sunLow : x.info.sunUp, { a: num(lang, selSun, selSun < 10 ? 1 : 0) })}</dd></div>}
      {f && f.id > 0 && <div><dt>{x.info.named}</dt><dd>{f.year || ''} <a href={`https://planetarynames.wr.usgs.gov/Feature/${f.id}`} rel="noopener">{x.info.gaz}</a></dd></div>}
    </dl>;
  }
}

function See({ s, lang, t, site, jump }: { s: Sel; lang: Lang; t: number; site: Site | null; jump: (t: number) => void }) {
  const x = MOON_TEXT[lang];
    const p = where(s), type = s.kind === 'name' ? s.f.type : s.kind === 'site' ? 'LF' : s.kind === 'stop' && /^(Mare|Oceanus)/.test(s.s.iau ?? '') ? 'ME' : 'AA', z = zone(p.lat, p.lon), g = gear({ ...p, type });
    const day1 = Math.floor(t / DAY) * DAY, b = useBest(p, z === 'far' ? null : day1, site);
    if (s.kind === 'point' || s.kind === 'craft') return null;
    return <div className="mn-see"><h3>{x.info.see}</h3>
      {x.info.zone[z] && <p>{x.info.zone[z]}</p>}
      {z !== 'far' && <p><b>{x.info.gear[g]}.</b> {!['none', 'orbit', 'thin'].includes(g) && x.info.gearNote}</p>}
      {z !== 'far' && g !== 'orbit' && <>
        <p>{isPlain(type) ? x.info.plain : x.info.lowSun}</p>
        {b && <dl className="mn-rows">
          {b.morning && <div><dt>{x.info.best}</dt><dd>{dayTime(lang, b.morning)} <button type="button" className="mn-link" onClick={() => jump(b.morning!)}>{x.info.wake}</button></dd></div>}
          {b.evening && <div><dt>{x.info.evening}</dt><dd>{dayTime(lang, b.evening)} <button type="button" className="mn-link" onClick={() => jump(b.evening!)}>{x.info.wake}</button></dd></div>}
          {site && b.morning && <div><dt>{x.info.bestSee}</dt><dd>{b.see ? `${dayTime(lang, b.see[0])} – ${time(lang, b.see[1])}` : <small>{x.info.noSee}</small>}</dd></div>}
        </dl>}
      </>}
    </div>;
  }

function useBest(p: { lat: number; lon: number }, from: number | null, site: Site | null) {
  return useMemo(() => (from === null ? null : best({ lat: p.lat, lon: p.lon }, site, from)), [p.lat, p.lon, from, site]);
}
function StopText({ s, lang }: { s: Stop; lang: Lang }) {
  const x = MOON_TEXT[lang];
  return <><h2>{s.name}</h2><p className="mn-story">{s.t[lang]}</p><p className="mn-src">{x.info.sources}: {s.src.map((u, i) => <span key={u}>{i > 0 && ', '}<a href={u} rel="noopener">{new URL(u).hostname.replace(/^www\./, '')}</a></span>)}</p></>;
}
function SiteText({ s, lang, archive }: { s: LandSite; lang: Lang; archive: Record<string, string> }) {
  const x = MOON_TEXT[lang].info.site;
  return <><h2>{s.name}</h2><dl className="mn-rows">
    <div><dt>{x.result}</dt><dd>{RESULT[lang][s.result]}</dd></div><div><dt>{x.date}</dt><dd>{day(lang, Date.parse(`${s.date}T12:00:00`))}</dd></div><div><dt>{x.who}</dt><dd>{s.who}<small>{s.seen ? x.pos.seen : x.pos.calc}</small></dd></div>
  </dl>{archive[s.id] && <p><Link className="mn-btn" href={`/${lang}/launches/archive/${archive[s.id]}`} prefetch={false}>{x.archive}</Link></p>}</>;
}

/** Search box with a list, keyboard friendly. */
function Finder({ lang, names, small, origin, onOpen, onPick }: { lang: Lang; names: Names | null; small: Feature[] | null; origin: string[] | null; onOpen: () => void; onPick: (e: Entry) => void }) {
  const x = MOON_TEXT[lang], [q, setQ] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0), box = useRef<HTMLDivElement>(null);
  const all = useMemo(() => (names && open ? entries(names, small, origin, (k) => x.types[k]) : null), [names, small, origin, open, x]);
  const found = useMemo(() => (all && q.trim() ? search(all, q) : null), [all, q]);
  useEffect(() => { const f = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener('pointerdown', f); return () => document.removeEventListener('pointerdown', f); }, []);
  const take = (e: Entry) => { setQ(''); setOpen(false); (document.activeElement as HTMLElement | null)?.blur(); onPick(e); };
  const show = open && found;
  return (
    <div className="mn-find" ref={box}>
      <input type="text" role="combobox" inputMode="search" aria-label={x.search.label} aria-expanded={!!show} aria-controls="mn-found" aria-autocomplete="list" aria-activedescendant={show && found.list.length ? `mn-o-${at}` : undefined} placeholder={x.search.ph} value={q} autoComplete="off" spellCheck={false}
        onFocus={() => { setOpen(true); onOpen(); }} onChange={(e) => { setQ(e.target.value); setAt(0); setOpen(true); }}
        onKeyDown={(e) => {
          const n = found?.list.length ?? 0;
          if (e.key === 'ArrowDown' && n) { e.preventDefault(); setAt((at + 1) % n); } else if (e.key === 'ArrowUp' && n) { e.preventDefault(); setAt((at + n - 1) % n); } else if (e.key === 'Enter' && n) { e.preventDefault(); take(found!.list[at]); } else if (e.key === 'Escape') { setQ(''); setOpen(false); }
        }} />
      {q && <button type="button" aria-label={x.search.clear} onClick={() => setQ('')}>×</button>}
      {show && <div className="mn-found">
        <p role="status" className={found.list.length && !found.fuzzy ? 'sr-only' : ''}>{!found.list.length ? x.search.none : found.fuzzy ? x.search.fuzzy : found.list.length}</p>
        <ul id="mn-found" role="listbox" aria-label={x.search.label}>{found.list.map((e, i) => <li key={e.key} id={`mn-o-${i}`} role="option" aria-selected={i === at} onPointerEnter={() => setAt(i)} onClick={() => take(e)}><b>{e.label}</b><small>{e.sub}{e.f && e.f.km > 0 ? `, ${num(lang, e.f.km, e.f.km < 20 ? 1 : 0)} km` : ''}</small></li>)}</ul>
      </div>}
    </div>
  );
}
/** Round pad for a thumb. Keyboard users have W, A, S and D. */
function Stick({ move, label }: { move: (x: number, y: number) => void; label: string }) {
  const el = useRef<HTMLDivElement>(null), [p, setP] = useState([0, 0]);
  const at = (e: React.PointerEvent) => { const r = el.current!.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2, l = Math.max(1, Math.hypot(x, y)); setP([x / l, y / l]); move(x / l, y / l); };
  const end = () => { setP([0, 0]); move(0, 0); };
  return <div className="mn-stick" ref={el} aria-hidden="true" title={label} onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Safari can refuse */ } at(e); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e); }} onPointerUp={end} onPointerCancel={end}><i style={{ '--x': p[0], '--y': -p[1] } as CSSProperties} /></div>;
}
