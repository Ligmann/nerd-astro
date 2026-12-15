'use client';
// Another moon of the Solar System: globe from a NASA/USGS map, the IAU names on it, key numbers with sources.
import { useEffect, useMemo, useRef, useState } from 'react';
import { BODIES, PLANET, TYPE, loadBodyNames, mapOf, type Body, type BodyFeature, type BodyNames } from '@/lib/moon/bodies';
import type { BodyScene, BodyView } from '@/lib/moon/body-scene';
import type { Placed } from '@/lib/moon/scene';
import { coord, fill, num } from '@/lib/moon/format';
import { MORE } from '@/lib/moon/text-more';
import { MOON_TEXT } from '@/lib/moon/text';
import type { Lang } from '@/lib/site';
import { blocked } from '@/lib/moon/labels';

const RAD = Math.PI / 180;
const apart = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.acos(Math.min(1, Math.sin(a.lat * RAD) * Math.sin(b.lat * RAD) + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((a.lon - b.lon) * RAD))) / RAD;
const Svg = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
type Sel = { kind: 'f'; f: BodyFeature } | { kind: 'p'; lat: number; lon: number };

export default function Bodies({ lang, id }: { lang: Lang; id: Body['id'] }) {
  const b = BODIES.find((x) => x.id === id)!, x = MORE[lang].body, mx = MOON_TEXT[lang];
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLDivElement>(null), scene = useRef<BodyScene | null>(null), labels = useRef(new Map<string, HTMLElement>()), widths = useRef(new Map<string, number>()), boxes = useRef<[string, number, number, number][]>([]);
  const [ready, setReady] = useState(false), [failed, setFailed] = useState(false), [loading, setLoading] = useState(true), [names, setNames] = useState<BodyNames | null>(null), [view, setView] = useState<BodyView>({ lat: 10, lon: 0, range: 4.4 }), [sel, setSel] = useState<Sel | null>(null), [show, setShow] = useState(true);
  const tap = useRef<(x: number, y: number, h: { lat: number; lon: number } | null) => void>(() => {});

  useEffect(() => {
    let dead = false, s: BodyScene | null = null, ro: ResizeObserver | null = null, io: IntersectionObserver | null = null, timer = 0;
    const onFrame = (list: Placed[]) => {
      const used: [number, number, number][] = [], out: typeof boxes.current = [];
      for (const p of list) { const el = labels.current.get(p.id); if (el && !widths.current.has(p.id)) widths.current.set(p.id, el.offsetWidth); }
      const block = blocked(stage.current, '.mn-tools, .mn-bodylight');
      for (const p of list) {
        const el = labels.current.get(p.id); if (!el) continue;
        const w = widths.current.get(p.id) ?? 60, clash = p.visible && (used.some(([a, y, c]) => Math.abs(p.y - y) < 17 && p.x - 4 < a + c && p.x + w + 4 > a) || (!el.classList.contains('is-sel') && block(p.x, p.y, w)));
        if (p.visible && !clash) { used.push([p.x, p.y, w]); out.push([p.id, p.x - 6, p.y, w + 6]); el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`; el.style.visibility = 'visible'; } else el.style.visibility = 'hidden';
      }
      boxes.current = out;
    };
    import('@/lib/moon/body-scene').then(({ BodyScene: S }) => {
      if (dead || !canvas.current || !stage.current) return;
      try { s = new S({ canvas: canvas.current, onFrame, onTap: (a, c, h) => tap.current(a, c, h), onView: (v) => { if (!timer) timer = window.setTimeout(() => { timer = 0; if (s) setView(s.getView()); }, 160); } }); } catch { setFailed(true); return; }
      scene.current = s;
      ro = new ResizeObserver(([e]) => s?.resize(e.contentRect.width, e.contentRect.height)); ro.observe(stage.current);
      io = new IntersectionObserver(([e]) => s?.setPaused(!e.isIntersecting)); io.observe(stage.current);
      setReady(true);
    }, () => setFailed(true));
    return () => { dead = true; clearTimeout(timer); ro?.disconnect(); io?.disconnect(); s?.dispose(); scene.current = null; };
  }, []);
  // a new moon: its shape, map and names
  useEffect(() => {
    const s = scene.current; if (!s) return;
    const r = b.abc ? b.abc.map((v) => v / b.r) as [number, number, number] : [1, 1, 1] as [number, number, number];
    s.shape(r); s.setView({ lat: 10, lon: 0, range: 4.4 * Math.max(...r) });   // the whole globe in view setSel(null); setNames(null); setLoading(true); setFailed(false); widths.current.clear();
    s.load(mapOf(b.id)).then(() => setLoading(false), () => { setLoading(false); setFailed(true); });
    loadBodyNames(b.id).then(setNames, () => {});
  }, [b, ready]);

  // labels: big features first; how many depends on the zoom; the selected one always
  const marks = useMemo(() => {
    if (!names) return [];
    const out: (BodyFeature & { cls: string })[] = [], c = { lat: view.lat, lon: view.lon }, px = 400 / Math.tan(15 * RAD) / (view.range - 0.9);   // pixels per mean radius, about
    if (sel?.kind === 'f') out.push({ ...sel.f, cls: 'is-sel' });
    if (show) for (const f of names.list) {
      if (out.length > 90) break;
      if (sel?.kind === 'f' && f.i === sel.f.i) continue;
      if (apart(f, c) > 80) continue;
      if (f.km > 0 && f.km / b.r * px < 7 && out.length > 12) continue;
      out.push({ ...f, cls: ['PL', 'ME', 'LC', 'RE', 'TA', 'MA', 'SI'].includes(f.code) ? 'is-sea' : '' });
    }
    return out;
  }, [names, view, sel, show, b]);
  useEffect(() => { scene.current?.setMarks(marks.map((m) => ({ id: `f${m.i}`, lat: m.lat, lon: m.lon }))); }, [marks]);

  tap.current = (px, py, h) => {
    const box = boxes.current.find(([, a, y, w]) => px >= a - 4 && px <= a + w + 4 && Math.abs(py - y) <= 14);
    const byLabel = box ? names?.list[+box[0].slice(1)] : null;
    if (byLabel) { setSel({ kind: 'f', f: byLabel }); return; }
    if (!h) return;
    let best: BodyFeature | null = null, score = 1e9;
    for (const f of names?.list ?? []) { const d = apart(f, h) * RAD * b.r, r = Math.max(f.km / 2, 4); if (d < r * 1.1 && r < score) { best = f; score = r; } }
    setSel(best ? { kind: 'f', f: best } : { kind: 'p', lat: h.lat, lon: h.lon });
  };
  const typeName = (f: BodyFeature) => (lang === 'en' ? names?.types[f.code]?.split(',')[0] : TYPE[lang][f.code]) ?? names?.types[f.code] ?? f.code;
  const P = PLANET[b.planet][lang];

  return (
    <div className="mn mn--body">
      <div className="mn-stage" ref={stage}>
        <canvas ref={canvas} tabIndex={0} role="application" aria-label={b.name[lang]} />
        <div className="mn-marks" aria-hidden="true">{marks.map((k) => <span key={k.i} className={k.cls} ref={(e) => { const id = `f${k.i}`; if (e) labels.current.set(id, e); else labels.current.delete(id); }}><i />{k.name}</span>)}</div>
        {(loading || !ready) && !failed && <p className="mn-load"><i />{x.loading}</p>}
        {failed && <p className="mn-msg" role="status">{x.err}</p>}
        {ready && <div className="mn-tools mn-tools--globe">
          <button type="button" title={mx.tools.in} aria-label={mx.tools.in} onClick={() => scene.current?.zoom(1 / 1.5)}><Svg d="M12 5v14M5 12h14" /></button>
          <button type="button" title={mx.tools.out} aria-label={mx.tools.out} onClick={() => scene.current?.zoom(1.5)}><Svg d="M5 12h14" /></button>
          <button type="button" title={mx.tools.names} aria-label={mx.tools.names} aria-pressed={show} onClick={() => setShow(!show)}><Svg d="M4 7h10M4 12h16M4 17h7" /></button>
        </div>}
        <p className="mn-bodylight">{x.light}</p>
      </div>
      <div className="mn-side">
        <div className="mn-panel">
          {sel ? <>
            <p className="mn-crumb"><button type="button" className="mn-link" onClick={() => setSel(null)}>{fill(x.back, { b: b.name[lang] })}</button></p>
            {sel.kind === 'f' ? <>
              <h2>{sel.f.name}</h2>
              <dl className="mn-rows">
                <div><dt>{x.type}</dt><dd>{typeName(sel.f)}</dd></div>
                {sel.f.origin && <div><dt>{x.origin}</dt><dd className="mn-origin">{sel.f.origin}{lang !== 'en' && <small>{mx.info.originEn}</small>}</dd></div>}
                {sel.f.km > 0 && <div><dt>{x.size}</dt><dd>{num(lang, sel.f.km, sel.f.km < 20 ? 1 : 0)} km</dd></div>}
                <div><dt>{x.pos}</dt><dd>{coord(lang, sel.f.lat, sel.f.lon, 2)}<small>{fill(x.posNote, { w: num(lang, ((360 - sel.f.lon) % 360 + 360) % 360, 2) })}</small></dd></div>
                {sel.f.id > 0 && <div><dt>{x.named}</dt><dd>{sel.f.year || ''} <a href={`https://planetarynames.wr.usgs.gov/Feature/${sel.f.id}`} rel="noopener">{x.gaz}</a></dd></div>}
              </dl>
            </> : <><h2>{x.point}</h2><dl className="mn-rows"><div><dt>{x.pos}</dt><dd>{coord(lang, sel.lat, sel.lon)}</dd></div></dl></>}
          </> : <>
            <h2>{b.name[lang]}</h2>
            <p className="mn-local">{P}</p>
            <h3>{x.facts}</h3>
            <dl className="mn-rows">
              <div><dt>{x.radius}</dt><dd>{num(lang, b.r, b.r < 100 ? 2 : 1)} km</dd></div>
              {b.abc && <div><dt>{x.shape}</dt><dd>{b.abc.map((v) => num(lang, v, 1)).join(' × ')} km</dd></div>}
              <div><dt>{x.gm}</dt><dd>{b.gm.replace('.', lang === 'en' ? '.' : ',')} km³/s²</dd></div>
              <div><dt>{x.density}</dt><dd>{b.density.replace('.', lang === 'en' ? '.' : ',')} g/cm³</dd></div>
              <div><dt>{fill(x.a, { p: P })}</dt><dd>{num(lang, b.a)} km</dd></div>
              <div><dt>{x.p}</dt><dd>{b.p < 2 ? fill(x.h, { n: num(lang, b.p * 24, 2) }) : fill(x.days, { n: num(lang, b.p, 2) })}</dd></div>
              <div><dt>{x.e}</dt><dd>{num(lang, b.e, 3)}</dd></div>
              <div><dt>{x.i}</dt><dd>{num(lang, b.i, 1)}°</dd></div>
              <div><dt>{x.found}</dt><dd>{b.found[0]}, {b.found[1]}</dd></div>
            </dl>
            <h3>{x.names}</h3>
            <p className="mn-small">{names ? fill(x.nameCount, { n: names.list.length }) : '…'}. {x.tap}</p>
            <h3>{x.map}</h3>
            <p className="mn-small">{b.map}. {fill(x.mapLic, { c: 'planetarymaps.usgs.gov' })}.{b.mapNote && <> {b.mapNote[lang]}</>}</p>
            <p className="mn-src">{x.src}</p>
          </>}
        </div>
      </div>
    </div>
  );
}
