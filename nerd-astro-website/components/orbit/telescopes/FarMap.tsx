'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SatRec } from 'satellite.js';
import type { Lang } from '@/lib/site';
import type { Item, View } from '@/lib/orbit/telescopes';
import type { TelescopesText } from '@/lib/orbit/telescopes-text';
import { orbitOffsets, stateAt, type V3 } from '@/lib/orbit/astro';
import { moon, pathAt, rotating, sub, toEcliptic, type Data } from '@/lib/orbit/paths';

const DAY = 864e5;
/** Days the slider reaches to each side. */
const REACH: Record<string, number> = { l2: 180, moon: 14, sun: 360 };
type Props = { view: View; items: Item[]; data: Data; recs: Map<string, SatRec>; sel: string; onSel: (key: string) => void; now: number; lang: Lang; t: TelescopesText };
type Pt = { x: number; y: number };

/** Distant telescopes on drawings with true distances: the Lagrange points, the surroundings of the Moon, or the Solar System inside Mars. */
export default function FarMap({ view, items, data, recs, sel, onSel, now, lang, t }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  const [side, setSide] = useState(false);
  const [shift, setShift] = useState(0);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);
  useEffect(() => setShift(0), [view]);
  const at = now + shift * DAY, reach = REACH[view] ?? 1, m = t.map;
  const H = view === 'l2' ? Math.max(270, Math.min(430, Math.round(W * 0.52))) : Math.max(280, Math.min(460, Math.round(W * 0.66)));
  const list = items.filter((i) => i.view === view && (i.path ? data.paths[i.path] : recs.has(i.key)));

  /** Position in the frame of the drawing, km. */
  const place = useMemo(() => {
    const sun = data.paths.sun;
    return (i: Item, ms: number): V3 | null => {
      const r = recs.get(i.key), s = i.path ? pathAt(data.paths[i.path], ms) : r ? stateAt(r, ms) : null, so = pathAt(sun, ms)?.position;
      if (!s) return null;
      if (view === 'moon') return i.path ? s.position : toEcliptic(s.position, ms);
      if (!so) return null;
      return view === 'l2' ? rotating(s.position, so) : sub(s.position, so);
    };
  }, [data, recs, view]);

  const sel0 = list.find((i) => i.key === sel), side0 = sel0 && place(sel0, at);
  const sunward = useRef(false);
  if (side0) sunward.current = side0.x < 0;
  // scale: pixels per km, and the middle of the picture
  const { k, cx, cy } = view === 'l2' && W < 560 ? { k: W / 2.45e6, cx: W * (sunward.current ? 0.8 : 0.2), cy: H / 2 }   // phones: only the side with the chosen telescope
    : view === 'l2' ? { k: Math.min(W / 4.3e6, H / 2.2e6), cx: W / 2 - Math.min(W / 4.3e6, H / 2.2e6) * 0.1e6, cy: H / 2 }
    : view === 'moon' ? { k: Math.min(W, H) / 2 / 4.3e5, cx: W / 2, cy: H / 2 } : { k: Math.min(W, H) / 2 / 1.75e8, cx: W / 2, cy: H / 2 };
  const flat = view === 'l2' && side;
  const scr = (p: V3): Pt => ({ x: cx + p.x * k, y: cy - (flat ? p.z : p.y) * k });

  const hour = Math.round(at / (view === 'moon' ? 36e5 : DAY));      // the lines are only redrawn when they would visibly move
  const lines = useMemo(() => {
    if (!W) return [];
    const ms = hour * (view === 'moon' ? 36e5 : DAY);
    return list.map((i) => {
      const r = recs.get(i.key);
      const off = r && !i.path ? [...orbitOffsets(r, ms, 180)] : view === 'l2' ? Array.from({ length: 91 }, (_, n) => (n - 45) * 4 * DAY) : view === 'moon' ? Array.from({ length: 165 }, (_, n) => ((n - 82) / 12) * DAY) : Array.from({ length: 73 }, (_, n) => (n - 36) * 5 * DAY);
      const draw = (xs: number[]) => {
        let d = '', pen = false;
        for (const o of xs) { const p = place(i, ms + o); if (!p) { pen = false; continue; } const s = scr(p); d += `${pen ? 'L' : 'M'}${s.x.toFixed(1)} ${s.y.toFixed(1)}`; pen = true; }
        return d;
      };
      return { key: i.key, past: draw(off.filter((o) => o <= 0)), next: draw(off.filter((o) => o >= 0)) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W, H, view, side, hour, place, sunward.current]);

  const dots = list.map((i) => { const p = place(i, at), s = p && scr(p); return { i, lost: !p, s: s && s.x > -8 && s.x < W + 8 ? s : null }; });
  const order = [...dots].sort((a, b) => Number(b.i.key === sel) - Number(a.i.key === sel));
  // fixed things first, then names wherever there is room
  const taken: [number, number, number, number][] = [];
  const free = (b: [number, number, number, number]) => b[0] >= 2 && b[2] <= W - 2 && b[1] >= 2 && b[3] <= H - 2 && taken.every((a) => b[2] < a[0] || b[0] > a[2] || b[3] < a[1] || b[1] > a[3]);
  for (const d of dots) if (d.s) taken.push([d.s.x - 6, d.s.y - 6, d.s.x + 6, d.s.y + 6]);
  const tag = (s: Pt, text: string, size = 13): (Pt & { far: boolean }) | null => {
    const w = text.length * size * 0.62 + 4, h = size + 3;
    for (const r of [12, 24, 40, 60]) for (const [ax, ay] of [[1, 0], [-1, 0], [0.7, -0.8], [0.7, 0.8], [-0.7, -0.8], [-0.7, 0.8], [0, -1], [0, 1]]) {
      const x = s.x + ax * r - (ax < 0 ? w : ax ? 0 : w / 2), y = s.y + ay * r - h / 2, b: [number, number, number, number] = [x, y, x + w, y + h];
      if (free(b)) { taken.push(b); return { x: x + 2, y: y + h - 4, far: r > 12 }; }
    }
    return null;
  };
  const au = pathAt(data.paths.sun, at)?.position, mp = moon(at);
  const E: Pt = view === 'sun' && au ? scr({ x: -au.x, y: -au.y, z: -au.z }) : { x: cx, y: cy };
  const Mo = view === 'l2' && au ? scr(rotating(mp, au)) : scr(mp);
  const L = (['l1', 'l2'] as const).map((n) => { const p = pathAt(data.paths[n], at)?.position; return { n, s: view === 'l2' && p && au ? scr(rotating(p, au)) : null }; });
  const bar = view === 'l2' ? 5e5 : view === 'moon' ? 1e5 : 5e7, nf = new Intl.NumberFormat(lang);
  if (W) { taken.push([8, H - 30, 20 + bar * k + 90, H]); taken.push([E.x - 12, E.y - 12, E.x + 12, E.y + 12]); if (view === 'sun') taken.push([cx - 12, cy - 12, cx + 12, cy + 12]); if (view === 'l2') taken.push([0, 0, 110, 26]); for (const l of L) if (l.s) taken.push([l.s.x - 5, l.s.y - 5, l.s.x + 5, l.s.y + 5]); }
  const names = W ? order.map((d) => ({ ...d, n: d.s ? tag(d.s, d.i.name, d.i.key === sel ? 14 : 13) : null })) : [];
  const el = W ? tag(E, m.earth, 12) : null, ll = L.map((l) => l.s && l.s.x > 0 && l.s.x < W && tag(l.s, l.n.toUpperCase(), 12)), ml = W && view !== 'sun' ? tag(Mo, m.moonName, 12) : null;
  const fmt = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' });
  const miss = dots.some((d) => d.i.key === sel && d.lost);

  return (
    <div className="tel-far">
      <div className="tel-far__bar">
        <b>{m[view as 'l2' | 'moon' | 'sun']}</b>
        {view === 'l2' && <div className="tel-seg" role="group" aria-label={m.l2}>
          <button type="button" aria-pressed={!side} onClick={() => setSide(false)}>{m.top}</button>
          <button type="button" aria-pressed={side} onClick={() => setSide(true)}>{m.side}</button>
        </div>}
      </div>
      <div className="tel-far__box" ref={box} style={{ height: H }}>
        {W > 0 && <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={m[view as 'l2' | 'moon' | 'sun']}>
          {view === 'l2' && <>
            <path className="d-axis" d={`M0 ${cy}H${W}`} />
            <g className="d-sun"><path d={`M10 14h20M10 14l6 -5M10 14l6 5`} /><text x="36" y="18">{m.sunward}</text></g>
            {flat ? <path className="d-moon" d={`M${cx - 384400 * k} ${cy}H${cx + 384400 * k}`} /> : <circle className="d-moon" cx={cx} cy={cy} r={384400 * k} />}
          </>}
          {view === 'moon' && <circle className="d-moon" cx={cx} cy={cy} r={384400 * k} />}
          {view === 'sun' && <><circle className="d-moon" cx={cx} cy={cy} r={1.496e8 * k} /><circle className="d-s" cx={cx} cy={cy} r="7" /></>}
          {lines.map((l) => <g key={l.key} className={`d-line${l.key === sel ? ' is-on' : ''}`}><path d={l.past} /><path className="is-next" d={l.next} /></g>)}
          {L.map((l, i) => l.s && <g key={l.n} className="d-l"><path d={`M${l.s.x - 4} ${l.s.y}h8M${l.s.x} ${l.s.y - 4}v8`} />{ll[i] && <text x={ll[i]!.x} y={ll[i]!.y}>{l.n.toUpperCase()}</text>}</g>)}
          {view !== 'sun' && <g className="d-m"><circle cx={Mo.x} cy={Mo.y} r="3.5" />{ml && <text x={ml.x} y={ml.y}>{m.moonName}</text>}</g>}
          <g className="d-e"><circle cx={E.x} cy={E.y} r={view === 'moon' ? Math.max(5, 6378 * k) : 5} />{el && <text x={el.x} y={el.y}>{m.earth}</text>}</g>
          <g className="d-bar"><path d={`M12 ${H - 16}v5h${bar * k}v-5`} /><text x={18 + bar * k} y={H - 10}>{nf.format(bar >= 1e6 ? bar / 1e6 : bar)} {bar >= 1e6 ? t.unit.mln : 'km'}</text></g>
          {names.map(({ i, s, n }) => s && (
            <g key={i.key} className={`d-dot${i.key === sel ? ' is-on' : ''}${i.state === 'off' ? ' is-off' : ''}`} role="button" tabIndex={0} aria-label={i.name} aria-pressed={i.key === sel}
               onClick={() => onSel(i.key)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSel(i.key); } }}>
              <circle className="d-hit" cx={s.x} cy={s.y} r="20" />
              {n?.far && <path d={`M${s.x} ${s.y}L${n.x + (n.x < s.x ? i.name.length * 8 : 0)} ${n.y - 5}`} />}
              {i.key === sel && <circle className="d-ring" cx={s.x} cy={s.y} r="10" />}
              <circle className="d-pt" cx={s.x} cy={s.y} r="5" />
              {n && <text x={n.x} y={n.y}>{i.name}</text>}
            </g>
          ))}
        </svg>}
      </div>
      <div className="tel-far__time">
        <label><span>{m.shift}</span>
          <input type="range" min={-reach} max={reach} step={view === 'moon' ? 0.25 : 1} value={shift} onChange={(e) => setShift(Number(e.target.value))} aria-valuetext={fmt.format(at)} style={{ ['--v' as string]: `${((shift + reach) / (2 * reach)) * 100}%` }} /></label>
        <output>{fmt.format(at)}{miss ? `: ${m.noData}` : ''}</output>
        <button type="button" disabled={!shift} onClick={() => setShift(0)}>{m.now}</button>
      </div>
      <p className="tel-note"><span className="tel-key"><i />{m.past}</span><span className="tel-key is-next"><i />{m.next}</span>{m.note[view as 'l2' | 'moon' | 'sun']}</p>
    </div>
  );
}
