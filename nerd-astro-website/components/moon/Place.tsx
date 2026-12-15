'use client';
import { useId, useState } from 'react';
import { coord } from '@/lib/moon/format';
import { findCity, loadCities, type City } from '@/lib/moon/data';
import { savePlace, usePlace } from '@/lib/moon/place';
import { MOON_TEXT } from '@/lib/moon/text';
import type { Lang } from '@/lib/site';

/** The visitor's place: GPS of the device, a city from a local list, or coordinates. Nothing leaves the browser. */
export default function Place({ lang, hint }: { lang: Lang; hint?: string }) {
  const p = MOON_TEXT[lang].place, site = usePlace(), id = useId();
  const [open, setOpen] = useState(false), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const [cities, setCities] = useState<City[] | null>(null), [q, setQ] = useState(''), [lat, setLat] = useState(''), [lon, setLon] = useState('');
  const cityName = (c: City) => (lang === 'pl' && c[1]) || (lang === 'de' && c[2]) || c[0];
  const found = cities && q.trim().length > 1 ? findCity(cities, q) : null;
  const done = (s: { lat: number; lon: number; name?: string }) => { savePlace(s); setOpen(false); setMsg(''); setQ(''); };
  const locate = () => {
    if (!navigator.geolocation || !window.isSecureContext) { setMsg(p.denied); return; }
    setBusy(true); setMsg('');
    navigator.geolocation.getCurrentPosition((g) => { setBusy(false); done({ lat: Math.round(g.coords.latitude * 100) / 100, lon: Math.round(g.coords.longitude * 100) / 100, name: p.here }); }, () => { setBusy(false); setMsg(p.denied); }, { timeout: 12000, maximumAge: 6e5 });
  };
  const typed = () => {
    const a = parseFloat(lat.replace(',', '.').replace('−', '-')), b = parseFloat(lon.replace(',', '.').replace('−', '-'));
    if (!(Math.abs(a) <= 90 && Math.abs(b) <= 180)) { setMsg(p.bad); return; }
    done({ lat: a, lon: b });
  };
  return (
    <div className="mn-place">
      <div className="mn-place__row">
        <p>{site ? <><b>{site.name ?? coord(lang, site.lat, site.lon)}</b>{site.name && <small>{coord(lang, site.lat, site.lon)}</small>}</> : <span>{hint ?? p.title}</span>}</p>
        <button type="button" className="mn-btn" aria-expanded={open} aria-controls={`${id}f`} onClick={() => { setOpen(!open); setMsg(''); if (!cities) loadCities().then(setCities, () => setCities([])); }}>{site ? p.change : p.set}</button>
      </div>
      {open && (
        <form id={`${id}f`} className="mn-place__form" onSubmit={(e) => { e.preventDefault(); if (found?.length && !lat && !lon) { const c = found[0]; done({ lat: c[3], lon: c[4], name: cityName(c) }); } else typed(); }}>
          <button type="button" className="mn-btn mn-btn--on" onClick={locate} disabled={busy}>{busy ? p.busy : p.use}</button>
          <label htmlFor={`${id}c`}>{p.city}<input id={`${id}c`} value={q} onChange={(e) => setQ(e.target.value)} placeholder={p.ph} autoComplete="off" /></label>
          {found && (found.length ? <ul>{found.map((c) => <li key={`${c[0]}${c[3]}${c[4]}`}><button type="button" onClick={() => done({ lat: c[3], lon: c[4], name: cityName(c) })}><b>{cityName(c)}</b><small>{c[5]}</small></button></li>)}</ul> : <p className="mn-place__msg">{p.none}</p>)}
          <div className="mn-place__ll">
            <label>{p.lat}<input value={lat} onChange={(e) => setLat(e.target.value)} inputMode="text" placeholder="52.2" /></label>
            <label>{p.lon}<input value={lon} onChange={(e) => setLon(e.target.value)} inputMode="text" placeholder="21.0" /></label>
            <button type="submit" className="mn-btn">{p.save}</button>
          </div>
          {msg && <p className="mn-place__msg" role="alert">{msg}</p>}
          <p className="mn-place__note">{p.note}{site && <> <button type="button" className="mn-link" onClick={() => { savePlace(null); setOpen(false); }}>{p.remove}</button></>}</p>
        </form>
      )}
    </div>
  );
}
