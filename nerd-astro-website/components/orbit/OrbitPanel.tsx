'use client';
import { useEffect, useReducer, useRef, useState } from 'react';
import type { SatRec } from 'satellite.js';
import { u, type Lang } from '@/lib/site';
import type { OrbitText } from '@/lib/orbit/text';
import { CATS, CAT_COLOR, epochMs, type Catalog } from '@/lib/orbit/catalog';
import { RAD, RE, geodetic, orbitOffsets, stateAt, subsolar, sunDir, sunlit } from '@/lib/orbit/astro';
import { GROUP_TEXT } from '@/lib/orbit/groups-text';
import { ownerName } from '@/lib/orbit/owners';
import type { Clock } from '@/lib/orbit/clock';
import { ago } from './format';

type Props = { t: OrbitText; lang: Lang; nf: Intl.NumberFormat; c: Catalog; index: number; rec: SatRec; clock: Clock; follow: boolean; onFollow: (v: boolean) => void; onClose: () => void;
  /** objects joined with this one */ twins: number[]; onPick: (i: number) => void; onList?: () => void };

/** Live data of the selected object. */
export default function OrbitPanel({ t, lang, nf, c, index: i, rec, clock, follow, onFollow, onClose, twins, onPick, onList }: Props) {
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const [copied, setCopied] = useState(false);
  useEffect(() => { const k = setInterval(() => { if (!document.hidden) bump(); }, 250); return () => clearInterval(k); }, []);
  const p = t.panel, now = clock.now(), st = stateAt(rec, now), g = st && geodetic(st.position, now);
  const num = (v: number, d = 0) => new Intl.NumberFormat(lang, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const period = (2 * Math.PI) / rec.no;                                    // minutes
  const a = Math.cbrt(398600.8 / ((rec.no / 60) ** 2)), e = rec.ecco;       // km, WGS72 gravity constant like SGP4
  const age = now - epochMs(c, i), owner = ownerName(c.owners[c.own[i]], lang), cat = CATS[c.cat[i]];
  const launch = c.launch[i];
  const share = async () => {
    const url = new URL(window.location.href); url.searchParams.set('sat', String(c.id[i])); url.hash = '';
    try { await navigator.clipboard.writeText(url.toString()); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { window.prompt(p.share, url.toString()); }
  };
  const rows: [string, string][] = [
    [p.period, period >= 300 ? `${num(period / 60, 1)} ${t.time.h}` : `${num(period, 1)} ${p.min}`], [p.inc, `${num(c.inc[i], 2)}°`],
    [p.perigee, `${nf.format(Math.round(a * (1 - e) - RE))} km`], [p.apogee, `${nf.format(Math.round(a * (1 + e) - RE))} km`],
    ...(owner ? [[p.owner, owner] as [string, string]] : []),
    ...(Number.isFinite(launch) ? [[p.launch, new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(launch)] as [string, string]] : []),
    [p.norad, String(c.id[i])], ...(c.intl[i] ? [[p.intl, c.intl[i]] as [string, string]] : []),
    ...(c.rcs[i] > 0 ? [[p.rcs, `${new Intl.NumberFormat(lang, { maximumSignificantDigits: 2 }).format(c.rcs[i])} m²`] as [string, string]] : []),
    [p.epoch, ago(age, t.ago, nf)],
  ];
  return (
    <aside className="orb__panel" aria-label={c.name[i]} style={{ ['--c' as string]: CAT_COLOR[cat] }}>
      <header>
        <p><i aria-hidden="true" />{t.one[cat]}</p>
        <button type="button" className="orb__x" aria-label={p.close} onClick={onClose}>×</button>
        <h2>{c.name[i]}</h2>
      </header>
      {onList && <button type="button" className="orb__tolist" onClick={onList}>{GROUP_TEXT[lang].toList}</button>}
      <div className="orb__acts">
        <button type="button" aria-pressed={follow} onClick={() => onFollow(!follow)}>{p.follow}</button>
        <button type="button" onClick={share}>{copied ? p.copied : p.share}</button>
        <a href="#passes">{p.passes}</a>
      </div>
      {st && g ? (
        <dl className="orb__live4">
          <div><dt>{p.alt}</dt><dd>{num(g.alt, g.alt < 10000 ? 1 : 0)}<small> km</small></dd></div>
          <div><dt>{p.speed}</dt><dd>{num(Math.hypot(st.velocity.x, st.velocity.y, st.velocity.z), 2)}<small> km/s</small></dd></div>
          <div><dt>{p.lat}</dt><dd>{num(Math.abs(g.lat), 2)}° <small>{g.lat >= 0 ? 'N' : 'S'}</small></dd></div>
          <div><dt>{p.lon}</dt><dd>{num(Math.abs(g.lon), 2)}° <small>{g.lon >= 0 ? (lang === 'de' ? 'O' : 'E') : 'W'}</small></dd></div>
        </dl>
      ) : <p className="orb__warn">{p.lost}</p>}
      <MiniMap rec={rec} now={now} color={CAT_COLOR[cat]} />
      <p className="orb__key"><span><i className="is-past" />{p.past}</span><span><i className="is-next" />{p.future}</span>{st && <span className={sunlit(st.position, sunDir(now)) ? 'is-lit' : 'is-dark'}>{sunlit(st.position, sunDir(now)) ? p.sun : p.shadow}</span>}</p>
      {Math.abs(age) > 7 * 864e5 && <p className="orb__warn">{p.old}</p>}
      <dl className="orb__rows">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {twins.length > 0 && (
        <div className="orb__twins">
          <b>{GROUP_TEXT[lang].together}</b>
          <ul>{twins.map((k) => <li key={k}><button type="button" onClick={() => onPick(k)}>{c.name[k]}</button></li>)}</ul>
        </div>
      )}
    </aside>
  );
}

/** Flat map with the ground track (one revolution back, one ahead) and the night side. */
/** k: sharpness of the canvas, 2 for a large map. Give it a `key` per object, the drawn track is kept between updates. */
export function MiniMap({ rec, now, color, k = 1 }: { rec: SatRec; now: number; color: string; k?: number }) {
  const ref = useRef<HTMLCanvasElement>(null), img = useRef<HTMLImageElement | null>(null);
  const track = useRef<{ at: number; pts: { lat: number; lon: number; d: number }[] }>({ at: NaN, pts: [] });
  useEffect(() => { const i = new Image(); i.src = u('/orbit/earth-map-v1.webp'); i.onload = () => { img.current = i; }; }, []);
  useEffect(() => {
    const el = ref.current, x = el?.getContext('2d'); if (!el || !x) return;
    const W = 640, H = 320, X = (lon: number) => ((lon + 180) / 360) * W, Y = (lat: number) => ((90 - lat) / 180) * H;
    const period = (2 * Math.PI / rec.no) * 60e3;
    if (!(Math.abs(now - track.current.at) < period / 200)) {
      const pts: { lat: number; lon: number; d: number }[] = [];
      orbitOffsets(rec, now, 240, 1).forEach((d) => { const s = stateAt(rec, now + d); if (s) { const g = geodetic(s.position, now + d); pts.push({ lat: g.lat, lon: g.lon, d }); } });
      track.current = { at: now, pts };
    }
    x.setTransform(k, 0, 0, k, 0, 0);
    x.globalAlpha = 1; x.fillStyle = '#0b1524'; x.fillRect(0, 0, W, H);
    if (img.current) x.drawImage(img.current, 0, 0, W, H);
    // night side: below or above the terminator, depending on the season
    const s = subsolar(now), tl = Math.tan(s.lat * RAD || 1e-6);
    x.beginPath();
    for (let lon = -180; lon <= 180; lon += 3) { const la = Math.atan(-Math.cos((lon - s.lon) * RAD) / tl) / RAD; if (lon === -180) x.moveTo(X(lon), Y(la)); else x.lineTo(X(lon), Y(la)); }
    const dark = s.lat >= 0 ? H : 0;
    x.lineTo(W, dark); x.lineTo(0, dark); x.closePath(); x.fillStyle = 'rgba(2, 5, 14, .62)'; x.fill();
    const line = (past: boolean) => {
      x.beginPath(); let prev: number | null = null;
      for (const p of track.current.pts) {
        if (past ? p.d > 0 : p.d < 0) continue;
        if (prev === null || Math.abs(p.lon - prev) > 180) x.moveTo(X(p.lon), Y(p.lat)); else x.lineTo(X(p.lon), Y(p.lat));
        prev = p.lon;
      }
      x.stroke();
    };
    x.lineWidth = 2.4; x.lineJoin = 'round';
    x.strokeStyle = 'rgba(255,255,255,.5)'; x.setLineDash([]); line(true);
    x.strokeStyle = color; x.lineWidth = 3; x.setLineDash([9, 6]); line(false); x.setLineDash([]);
    const st = stateAt(rec, now);
    if (st) { const g = geodetic(st.position, now); x.beginPath(); x.arc(X(g.lon), Y(g.lat), 7, 0, 7); x.fillStyle = color; x.fill(); x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke(); }
  });
  return <canvas ref={ref} className="orb__map" width={640 * k} height={320 * k} aria-hidden="true" />;
}
