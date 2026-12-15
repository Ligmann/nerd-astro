'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Place } from '@/lib/sky/ephem';
import { findTowns, loadTowns, loadWorld, placeAt, townLine, townPlace, type Towns, type World } from '@/lib/sky/places';
import { save } from '@/lib/sky/store';
import { SKY } from '@/lib/sky/text';
import type { Lang } from '@/lib/site';
import { num } from '@/lib/sky/fmt';
import { Btn, Icon } from './ui';

/** Place by GPS, town, map or numbers. Nothing here leaves the browser. */
export default function PlaceDialog({ lang, place, onClose }: { lang: Lang; place: Place; onClose: () => void }) {
  const t = SKY[lang].place, box = useRef<HTMLDialogElement>(null), cv = useRef<HTMLCanvasElement>(null), [towns, setTowns] = useState<Towns | null>(null), [world, setWorld] = useState<World | null>(null), [q, setQ] = useState(''), [p, setP] = useState<Place>(place), [gps, setGps] = useState<'' | 'busy' | 'no'>(''), [fail, setFail] = useState(false);
  const [txt, setTxt] = useState({ lat: place.lat.toFixed(3), lon: place.lon.toFixed(3), alt: String(Math.round(place.alt)) });
  const put = (x: Place) => { setP(x); setTxt({ lat: x.lat.toFixed(3), lon: x.lon.toFixed(3), alt: String(Math.round(x.alt)) }); };
  useEffect(() => { const d = box.current!; if (!d.open) d.showModal(); loadTowns().then(setTowns, () => setFail(true)); loadWorld().then(setWorld, () => {}); }, []);
  const list = useMemo(() => (towns && q.trim() ? findTowns(towns, q) : []), [towns, q]);
  useEffect(() => {
    const c = cv.current; if (!c || !world) return; const w = c.clientWidth, h = w / 2, px = Math.min(2, devicePixelRatio || 1); c.width = w * px; c.height = h * px; const g = c.getContext('2d')!; g.scale(px, px); const X = (lo: number) => (lo + 180) / 360 * w, Y = (la: number) => (90 - la) / 180 * h, s = getComputedStyle(c);
    g.fillStyle = s.getPropertyValue('--sea'); g.fillRect(0, 0, w, h); const trace = (P: Float32Array[]) => { g.beginPath(); for (const a of P) for (let i = 0; i < a.length; i += 2) { const x = X(a[i]), y = Y(a[i + 1]); if (i && Math.abs(a[i] - a[i - 2]) < 180) g.lineTo(x, y); else g.moveTo(x, y); } };
    trace(world.land); g.fillStyle = s.getPropertyValue('--land'); g.fill('evenodd'); trace(world.edge); g.strokeStyle = s.getPropertyValue('--sea'); g.lineWidth = 0.6; g.stroke();
    const x = X(p.lon), y = Y(p.lat); g.strokeStyle = '#fff'; g.fillStyle = '#e5534b'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.stroke();
  }, [world, p]);
  const choose = (x: Place) => { save({ place: x }); onClose(); };
  const at = (lat: number, lon: number, alt: number | null) => placeAt(lat, lon, alt, lang, t.near, t.mine).then(put).catch(() => setFail(true));
  const byNumbers = () => { const la = Number(txt.lat.replace(',', '.').replace('−', '-')), lo = Number(txt.lon.replace(',', '.').replace('−', '-')), al = Number(txt.alt.replace(',', '.').replace('−', '-')); return Math.abs(la) <= 90 && Math.abs(lo) <= 180 && txt.lat.trim() && txt.lon.trim() ? { la, lo, al: Number.isFinite(al) ? Math.max(-450, Math.min(9000, al)) : 0 } : null; };
  const locate = () => { if (!navigator.geolocation) { setGps('no'); return; } setGps('busy'); navigator.geolocation.getCurrentPosition((r) => { setGps(''); void at(Math.round(r.coords.latitude * 1e4) / 1e4, Math.round(r.coords.longitude * 1e4) / 1e4, r.coords.altitude); }, () => setGps('no'), { enableHighAccuracy: false, timeout: 15000, maximumAge: 6e5 }); };
  const sure = async () => { const n = byNumbers(); if (!n) return; const same = Math.abs(n.la - p.lat) < 6e-4 && Math.abs(n.lo - p.lon) < 6e-4; if (same) choose({ lat: p.lat, lon: p.lon, alt: n.al, name: p.name, tz: p.tz }); else choose(await placeAt(n.la, n.lo, n.al, lang, t.near, t.mine)); };
  return (
    <dialog ref={box} className="sk-dialog" aria-labelledby="sk-place-h" onClose={onClose} onClick={(e) => { if (e.target === box.current) onClose(); }}>
      <div className="sk-dialog__in">
        <header className="sk-head"><h2 id="sk-place-h">{t.title}</h2><Btn icon="close" label={SKY[lang].close} onClick={onClose} /></header>
        {place.guess && <p className="sk-note">{t.guessNote}</p>}
        <div className="sk-dialog__row"><label className="sk-field"><span>{t.search}</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.ph} autoComplete="off" spellCheck={false} autoFocus /></label>
          <button type="button" className="sk-do" onClick={locate} disabled={gps === 'busy'}><Icon n="target" size={18} />{gps === 'busy' ? t.gpsBusy : t.gps}</button></div>
        {gps === 'no' && <p className="sk-err" role="alert">{t.gpsNo}</p>}{fail && <p className="sk-err" role="alert">{SKY[lang].offline}</p>}
        {q.trim() && (!towns ? !fail && <p className="sk-dim">{t.loading}</p> : list.length ? <ul className="sk-towns">{list.map((i) => <li key={i}><button type="button" onClick={() => choose(townPlace(towns, i, lang))}><b>{townPlace(towns, i, lang).name}</b><small>{townLine(towns, i, lang)}</small></button></li>)}</ul> : <p className="sk-dim" role="status">{t.none}</p>)}
        <p className="sk-dialog__l">{t.map}</p>
        <canvas ref={cv} className="sk-world" tabIndex={0} role="application" aria-label={`${t.mapLabel} ${num(p.lat, lang, 1)}°, ${num(p.lon, lang, 1)}°`} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); void at(+(90 - (e.clientY - r.top) / r.height * 180).toFixed(2), +((e.clientX - r.left) / r.width * 360 - 180).toFixed(2), null); }}
          onKeyDown={(e) => { const d = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); const k = e.shiftKey ? 10 : 1; void at(Math.max(-90, Math.min(90, Math.round(p.lat) + d[0] * k)), ((Math.round(p.lon) + d[1] * k + 540) % 360) - 180, null); }} />
        <p className="sk-dialog__l">{t.coords}</p>
        <form className="sk-coords" onSubmit={(e) => { e.preventDefault(); void sure(); }}>
          {(['lat', 'lon', 'alt'] as const).map((k) => <label key={k} className="sk-field"><span>{{ lat: t.lat, lon: t.lon, alt: t.height }[k]}</span><input inputMode="text" value={txt[k]} onChange={(e) => setTxt({ ...txt, [k]: e.target.value })} /></label>)}
          <button type="submit" className="sk-do sk-do--main" disabled={!byNumbers()}>{t.save}</button>
        </form>
        <p className="sk-dim" aria-live="polite">{p.name} · {p.tz.replace(/_/g, ' ')}</p>
        <p className="sk-dim">{t.priv}</p>
      </div>
    </dialog>
  );
}
