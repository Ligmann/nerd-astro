'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { SatRec } from 'satellite.js';
import { u, type Lang } from '@/lib/site';
import { ORBIT_TEXT } from '@/lib/orbit/text';
import type { TelescopesText } from '@/lib/orbit/telescopes-text';
import type { Group, Item } from '@/lib/orbit/telescopes';
import { epochMs, satrecOf } from '@/lib/orbit/catalog';
import { RE, findPasses, geodetic, stateAt, sunDir, sunlit, type PassResult } from '@/lib/orbit/astro';
import { len, loadData, loadPlaces, pathAt, sub, type Data, type Places } from '@/lib/orbit/paths';
import { MiniMap } from '../OrbitPanel';
import OrbitPasses, { type Site } from '../OrbitPasses';
import { ago } from '../format';
import Crew from './Crew';
import FarMap from './FarMap';
import Figure, { hasFigure } from './Figure';
import Video from './Video';

// Written next to the catalogue by scripts/fetch-orbit-data.mjs; without it the copy in public/orbit/ is used.
const LIVE = (process.env.NEXT_PUBLIC_ORBIT_DATA || '').replace(/catalog(\.json\.gz)$/, 'telescopes$1');
const SNAPSHOT = u('/orbit/telescopes-snapshot.json.gz');
const GROUPS: Group[] = ['station', 'low', 'high', 'far'];
const C_KM = 299792.458, MOON = 384400;

type Props = { lang: Lang; t: TelescopesText; items: Item[]; checked: string };
type Now = { alt: number; speed: number; dist: number; lat?: number; lon?: number; lit?: boolean; sun?: number; point?: [string, number] };

export default function TelescopesApp({ lang, t, items, checked }: Props) {
  const ot = ORBIT_TEXT[lang];
  const nf = useMemo(() => new Intl.NumberFormat(lang), [lang]);
  const [data, setData] = useState<Data | null>(null);
  const [fail, setFail] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [places, setPlaces] = useState<Places | null>(null);
  const [key, setKey] = useState('iss');
  const [pass, setPass] = useState('iss');
  const [site, setSite] = useState<Site | null>(null);
  const [copied, setCopied] = useState(false);
  const [, tick] = useReducer((x: number) => x + 1, 0);
  const stage = useRef<HTMLDivElement>(null), rail = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setFail(false);
    let dead = false;
    loadData(LIVE, SNAPSHOT).then((d) => { if (!dead) setData(d); }, () => { if (!dead) setFail(true); });
    loadPlaces(u('/orbit/places-v1.json'), lang).then((p) => { if (!dead) setPlaces(() => p); }, () => { /* the line "now over" stays away */ });
    return () => { dead = true; };
  }, [lang, attempt]);
  useEffect(() => { const i = setInterval(() => { if (!document.hidden) tick(); }, 500); return () => clearInterval(i); }, []);
  useEffect(() => {
    const read = () => { const k = new URLSearchParams(window.location.search).get('obj'); setKey(k && items.some((i) => i.key === k) ? k : 'iss'); };
    read(); window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, [items]);

  const recs = useMemo(() => {
    const m = new Map<string, SatRec>();
    if (data) items.forEach((i) => { const at = i.id ? data.cat.id.indexOf(i.id) : -1; if (at >= 0) try { m.set(i.key, satrecOf(data.cat, at)); } catch { /* shown as "cannot be computed" */ } });
    return m;
  }, [data, items]);
  // the passes table shows everyday names instead of "CSS (TIANHE)"
  const cat = useMemo(() => data && { ...data.cat, name: data.cat.name.map((n, i) => items.find((x) => x.id === data.cat.id[i])?.name ?? n) }, [data, items]);

  const address = (k: string) => { const q = new URL(window.location.href); q.hash = ''; if (k === 'iss') q.searchParams.delete('obj'); else q.searchParams.set('obj', k); return q; };
  const select = useCallback((k: string, scroll = false) => {
    setKey(k);
    window.history.replaceState(window.history.state, '', address(k));
    if (items.find((i) => i.key === k)?.eye) setPass(k);
    if (scroll) stage.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }, [items]);
  // keep the chosen entry in view inside the list (phones: a row that scrolls sideways)
  useEffect(() => {
    const r = rail.current, b = r?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!r || !b) return;
    const a = b.getBoundingClientRect(), o = r.getBoundingClientRect();
    if (a.left < o.left || a.right > o.right) r.scrollLeft += a.left - o.left - 16;
    if (a.top < o.top || a.bottom > o.bottom) r.scrollTop += a.top - o.top - 60;
  }, [key, Boolean(data), Boolean(places)]); // eslint-disable-line react-hooks/exhaustive-deps
  // "finished" cards are plain HTML from the server
  useEffect(() => {
    const on = (e: MouseEvent) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-show]'); if (b) select(b.dataset.show!, true); };
    document.addEventListener('click', on);
    return () => document.removeEventListener('click', on);
  }, [select]);

  const now = data ? Date.now() : 0;
  const look = (i: Item): Now | null => {
    if (!data) return null;
    const r = recs.get(i.key), path = i.path ? data.paths[i.path] : undefined, s = path ? pathAt(path, now) : r ? stateAt(r, now) : null;
    if (!s) return null;
    const dist = len(s.position), out: Now = { alt: dist - RE, dist, speed: len(s.velocity) };
    if (r) { const g = geodetic(s.position, now); Object.assign(out, { alt: g.alt, lat: g.lat, lon: g.lon, lit: sunlit(s.position, sunDir(now)) }); }
    const sun = pathAt(data.paths.sun, now);
    if (i.view === 'sun' && sun) { out.sun = len(sub(s.position, sun.position)); out.speed = len(sub(s.velocity, sun.velocity)); }
    if (i.view === 'l2') for (const n of ['l1', 'l2']) { const p = pathAt(data.paths[n], now); if (p) { const d = len(sub(s.position, p.position)); if (!out.point || d < out.point[1]) out.point = [n, d]; } }
    return out;
  };
  const num = (v: number, d = 0) => new Intl.NumberFormat(lang, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const km = (v: number): [string, string] => (v >= 1e6 ? [num(v / 1e6, v >= 1e8 ? 1 : 2), t.unit.mln] : [num(v >= 1e4 ? Math.round(v / 100) * 100 : v), 'km']);
  const span = (s: number): [string, string] => (s < 90 ? [num(s, s < 10 ? 1 : 0), t.unit.s] : [num(s / 60, 1), t.unit.min]);

  const it = items.find((i) => i.key === key)!, v = look(it), rec = recs.get(key);
  const index = data && it.id ? data.cat.id.indexOf(it.id) : -1, age = data && index >= 0 ? now - epochMs(data.cat, index) : 0;
  const path = it.path ? data?.paths[it.path] : undefined, over = v?.lat !== undefined && places ? places(v.lat, v.lon!) : '';
  const day = (ms: number, utc = false) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', ...(utc ? { timeZone: 'UTC' } : {}) }).format(ms);
  const period = rec ? (2 * Math.PI) / rec.no : 0;
  const none = it.view === 'none' ? (it.state === 'gone' ? t.none.gone : t.none.srg) : '';
  const working = items.filter((i) => i.group !== 'ended' && i.group !== 'station' && i.state !== 'setup').length;

  const tiles: [string, string, string][] = [];
  if (v) {
    const D = km(it.group === 'ended' || it.view !== 'map' ? v.dist : v.alt), S = span(v.dist / C_KM), P = (a: string, b: [string, string]) => tiles.push([a, b[0], b[1]]);
    if (it.view === 'map') { P(t.live.height, [num(v.alt, 1), 'km']); P(t.live.speed, [num(Math.round(v.speed * 360) * 10), t.unit.kmh]); P(t.live.every, [num(period, 1), t.unit.min]); }
    if (it.view === 'moon') { P(t.live.dist, km(v.alt)); P(t.live.light, S); P(t.live.speed, [num(v.speed, 2), 'km/s']); }
    if (it.view === 'l2') { P(t.live.dist, D); P(t.live.light, S); P(t.live.moons, [num(v.dist / MOON, 1), t.live.timesMoon]); if (v.point) P(v.point[0] === 'l1' ? t.live.toL1 : t.live.toL2, km(v.point[1])); P(t.live.rel, [num(v.speed, 2), 'km/s']); }
    if (it.view === 'sun') { P(t.live.dist, D); P(t.live.light, S); if (v.sun) P(t.live.toSun, km(v.sun)); P(t.live.relSun, [num(v.speed, 1), 'km/s']); }
    if (v.lat !== undefined) P(t.live.place, [`${num(Math.abs(v.lat), 1)}° ${v.lat >= 0 ? 'N' : 'S'}, ${num(Math.abs(v.lon!), 1)}° ${v.lon! >= 0 ? (lang === 'de' ? 'O' : 'E') : 'W'}`, '']);
  }
  const brief = (i: Item) => {
    if (i.view === 'none') return t.state[i.state];
    const x = look(i); if (!x) return data ? '–' : '';
    if (i.view === 'map') return `${num(x.alt)} km${places && x.lat !== undefined ? ` · ${places(x.lat, x.lon!)}` : ''}`;
    return km(i.view === 'moon' ? x.alt : x.dist).join(' ');
  };
  const passIx = data ? data.cat.id.indexOf(items.find((i) => i.key === pass)!.id!) : -1;
  const compute = useCallback((_: number, s: Site, done: (r: PassResult) => void) => { const r = recs.get(pass); done(r ? findPasses(r, Date.now(), s) : { kind: 'error' }); }, [recs, pass]);
  const share = async () => { const url = address(key).toString(); try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { window.prompt(t.act.share, url); } };

  return (
    <>
      <section className="lhero orb-hero">
        <div className="wrap wrap--wide mhero">
          <div>
            <p className="kicker rise" style={{ ['--i' as string]: 0 }}><span className="pulse" />{t.kicker}</p>
            <h1 className="lhero__title orb-hero__title rise" style={{ ['--i' as string]: 1 }}>{t.title}</h1>
            <p className="hero__lead rise" style={{ ['--i' as string]: 2 }}>{t.lead}</p>
          </div>
          <dl className="mhero__facts rise" style={{ ['--i' as string]: 3 }}>
            <div><dt>{t.facts.count}</dt><dd>{working}</dd></div>
            <div><dt>{t.facts.age}</dt><dd>{data ? ago(now - data.cat.generated, ot.ago, nf) : '–'}</dd></div>
            <div><dt>{t.facts.status}</dt><dd>{day(Date.parse(checked), true)}</dd></div>
          </dl>
        </div>
      </section>

      <section className="section orb-sec">
        <div className="wrap wrap--wide">
          {data?.source === 'snapshot' && LIVE && <p className="orb-note" role="status">{ot.err.snapshot} {day(data.cat.generated)}.</p>}
          <div className="tel" ref={stage}>
            <div className="tel__rail" role="group" aria-label={t.list} ref={rail}>
              {GROUPS.map((g) => (
                <div key={g} className="tel__group">
                  <h2>{t.groups[g]}</h2>
                  <ul>{items.filter((i) => i.group === g).map((i) => (
                    <li key={i.key}><button type="button" aria-pressed={i.key === key} onClick={() => select(i.key)}>
                      <i className={`is-${i.state}`} aria-hidden="true" /><b>{i.key === 'iss' ? 'ISS' : i.name}</b><small>{brief(i)}</small>
                    </button></li>
                  ))}</ul>
                </div>
              ))}
            </div>

            <div className="tel__main">
              <header>
                <p className={`tel__state is-${it.state}`}><i aria-hidden="true" />{t.state[it.state]}</p>
                <h2 aria-live="polite">{it.name}</h2>
                {over && (it.view === 'map' || it.view === 'moon') && <p className="tel__over">{t.live.over}: <b>{over}</b>{it.view === 'map' && <span className={v!.lit ? 'is-lit' : 'is-dark'}>{v!.lit ? t.live.sun : t.live.shadow}</span>}</p>}
              </header>

              {tiles.length > 0 && <dl className={`tel__tiles n${tiles.length}`}>{tiles.map(([a, b, c]) => <div key={a}><dt>{a}</dt><dd>{b}{c && <small> {c}</small>}</dd></div>)}</dl>}

              {fail ? <div className="tel__msg" role="alert"><p>{t.fail}</p><button type="button" onClick={() => setAttempt((a) => a + 1)}>{t.retry}</button></div>
                : none ? <div className="tel__msg"><p>{none}</p></div>
                : !data ? <div className="tel__msg tel__msg--load" role="status"><i /><p>{t.loading}</p></div>
                : !v ? <div className="tel__msg"><p>{path && now > path.end ? `${t.ended} ${day(path.end)}. ${t.endedNote}` : t.lost}</p></div>
                : it.view === 'map' && rec ? <div className="tel__map"><MiniMap key={key} rec={rec} now={now} color="#ff7b54" k={2} /><p className="tel-note"><span className="tel-key"><i />{t.map.past}</span><span className="tel-key is-next"><i />{t.map.next}</span>{t.map.ground}</p></div>
                : <FarMap view={it.view} items={items} data={data} recs={recs} sel={key} onSel={select} now={Math.floor(now / 6e4) * 6e4} lang={lang} t={t} />}
              {Math.abs(age) > 7 * 864e5 && <p className="orb__warn">{t.old}</p>}
              {it.view === 'sun' && <p className="tel-note">{t.untracked}</p>}

              <div className="tel__acts">
                {rec && it.id && it.state !== 'off' && <Link className="is-main" href={`/${lang}/orbit/?sat=${it.id}`} prefetch={false}>{t.act.follow}</Link>}
                {it.eye && <a href="#passes" onClick={() => setPass(key)}>{t.act.passes}</a>}
                <button type="button" onClick={share}>{copied ? t.act.copied : t.act.share}</button>
              </div>
              {!it.eye && it.group !== 'ended' && <p className="tel-note">{t.eye[it.group as 'low' | 'high' | 'far']}</p>}
              {key === 'iss' && <Video t={t} lang={lang} />}
              {key === 'iss' && <Crew t={t} lang={lang} d={data?.iss} />}
            </div>

            <aside className="tel__side">
              <p className="tel__what">{it.what}</p>
              <p className="tel__status"><b>{t.facts2.status}</b>{it.status} <a href={it.src} target="_blank" rel="noopener">{t.facts2.src}: {new URL(it.src).hostname.replace(/^www\./, '')}</a></p>
              {hasFigure(key) && <figure><figcaption>{t.fig.title}</figcaption><Figure name={key} label={`${t.fig.label}: ${it.name}${it.size ? `, ${it.size}` : ''}`} nf={nf} /><small>{t.fig.note}</small></figure>}
              <dl className="tel__facts">
                {([[t.facts2.band, it.band], [t.facts2.mirror, it.mirror], [t.facts2.size, it.size], [t.facts2.launched, day(Date.parse(it.date), true)], [t.facts2.rocket, it.rocket], [t.facts2.who, it.who]] as [string, string | undefined][]).map(([a, b]) => b && <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}
              </dl>
            </aside>
          </div>
        </div>
      </section>

      <OrbitPasses t={ot} lang={lang} nf={nf} c={cat} index={passIx} site={site} onSite={setSite} compute={compute}>
        <div className="tel-pick">
          <div className="tel-seg" role="group" aria-label={t.pass.pick}>{items.filter((i) => i.eye).map((i) => <button key={i.key} type="button" aria-pressed={pass === i.key} onClick={() => setPass(i.key)}>{i.key === 'iss' ? 'ISS' : i.name}</button>)}</div>
          {pass === 'hubble' && <p>{t.pass.hubble}</p>}
        </div>
      </OrbitPasses>
    </>
  );
}
