'use client';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Lang } from '@/lib/site';
import type { OrbitText } from '@/lib/orbit/text';
import { CATS, CAT_COLOR, type Catalog } from '@/lib/orbit/catalog';
import type { PassPoint, PassResult } from '@/lib/orbit/astro';

export type Site = { lat: number; lon: number };
type Props = { t: OrbitText; lang: Lang; nf: Intl.NumberFormat; c: Catalog | null; index: number; site: Site | null; onSite: (s: Site | null) => void; compute: (i: number, s: Site, done: (r: PassResult) => void) => void; children?: ReactNode };

/** Next passes over the visitor. The location is asked for only after a click and stays in memory. */
export default function OrbitPasses({ t, lang, nf, c, index, site, onSite, compute, children }: Props) {
  const p = t.passes;
  const [lat, setLat] = useState(''), [lon, setLon] = useState('');
  const [state, setState] = useState<'' | 'busy' | 'denied' | 'failed' | 'bad'>('');
  const [res, setRes] = useState<PassResult | null>(null);

  useEffect(() => {
    setRes(null);
    if (!site || index < 0 || !c) return;
    const run = () => compute(index, site, setRes);
    run();
    const k = setInterval(run, 5 * 60e3);
    return () => clearInterval(k);
  }, [site, index, c, compute]);

  const locate = () => {
    if (!navigator.geolocation) { setState('failed'); return; }
    setState('busy');
    navigator.geolocation.getCurrentPosition(
      (g) => { const s = { lat: g.coords.latitude, lon: g.coords.longitude }; setLat(s.lat.toFixed(3)); setLon(s.lon.toFixed(3)); setState(''); onSite(s); },
      (e) => setState(e.code === 1 ? 'denied' : 'failed'), { timeout: 15000, maximumAge: 600000 });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const rd = (s: string) => (s.trim() ? Number(s.trim().replace(',', '.').replace('−', '-')) : NaN), a = rd(lat), b = rd(lon);
    if (!(Math.abs(a) <= 90 && Math.abs(b) <= 180)) { setState('bad'); return; }
    setState(''); onSite({ lat: a, lon: b });
  };
  const day = (ms: number) => new Intl.DateTimeFormat(lang, { weekday: 'short', day: 'numeric', month: 'short' }).format(ms);
  const time = (ms: number) => new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(ms);
  const dir = (az: number) => p.dirs[Math.round(az / 22.5) % 16];
  const deg = (v: number) => `${nf.format(Math.round(v))}°`;
  const cell = (x: PassPoint, el = false) => <><b>{time(x.t)}</b><small>{el ? `${deg(x.el)} · ` : ''}{dir(x.az)} <span>({deg(x.az)})</span></small></>;

  return (
    <section className="section orb-pass" id="passes">
      <div className="wrap">
        <div className="orb-pass__head">
          <div><h2 className="h2">{p.title}</h2><p className="lead">{p.lead}</p></div>
          <form onSubmit={submit} noValidate>
            <button type="button" className="btn btn--primary" onClick={locate} disabled={state === 'busy'}>{state === 'busy' ? p.busy : p.use}</button>
            <small>{p.or}</small>
            <div>
              <label>{p.lat}<input inputMode="text" value={lat} onChange={(e) => setLat(e.target.value)} placeholder={lang === 'en' ? '52.23' : '52,23'} autoComplete="off" /></label>
              <label>{p.lon}<input inputMode="text" value={lon} onChange={(e) => setLon(e.target.value)} placeholder={lang === 'en' ? '21.01' : '21,01'} autoComplete="off" /></label>
              <button type="submit" className="btn btn--line">{p.show}</button>
            </div>
            {(state === 'denied' || state === 'failed' || state === 'bad') && <p className="orb-pass__err" role="alert">{p[state]}</p>}
          </form>
        </div>
        {children}
        {site && (
          <div className="orb-pass__out" aria-live="polite">
            {c && index >= 0 ? <p className="orb-pass__obj" style={{ ['--c' as string]: CAT_COLOR[CATS[c.cat[index]]] }}><i aria-hidden="true" />{p.object}: <b>{c.name[index]}</b></p> : <p>{p.none0}</p>}
            {res?.kind === 'always' && <p>{p.always} <b>{deg(res.el)}, {dir(res.az)} ({deg(res.az)})</b></p>}
            {res?.kind === 'never' && <p>{p.never}</p>}
            {res?.kind === 'error' && <p>{p.error}</p>}
            {res?.kind === 'list' && !res.passes.length && <p>{p.none}</p>}
            {res?.kind === 'list' && res.passes.length > 0 && (
              <table>
                <thead><tr><th /><th>{p.start}</th><th>{p.top}</th><th>{p.end}</th><th>{p.dur}</th><th>{p.how}</th></tr></thead>
                <tbody>
                  {res.passes.map((x) => (
                    <tr key={x.rise.t} className={`is-${x.visible}`}>
                      <th scope="row">{day(x.rise.t)}</th>
                      <td data-l={p.start}>{cell(x.rise)}</td><td data-l={p.top}>{cell(x.top, true)}</td><td data-l={p.end}>{cell(x.set)}</td>
                      <td data-l={p.dur}>{nf.format(Math.round((x.set.t - x.rise.t) / 6e4))} {p.minutes}</td>
                      <td><span className="orb-pass__tag">{p.vis[x.visible]}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="orb-pass__note">{p.note}</p>
          </div>
        )}
      </div>
    </section>
  );
}
