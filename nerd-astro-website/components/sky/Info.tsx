'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { SkyEngine, Snapshot, Target } from '@/lib/sky/engine';
import { starInfo } from '@/lib/sky/data';
import { compass, isoLocal, num, sig, time } from '@/lib/sky/fmt';
import { facts } from '@/lib/sky/info';
import { storeKey, type Catalog } from '@/lib/sky/objects';
import { curve, noonBefore, riseSet } from '@/lib/sky/plan';
import type { Sats } from '@/lib/sky/sats';
import { save, uid, useSaved, type Item } from '@/lib/sky/store';
import type { SkyText } from '@/lib/sky/text';
import { lonlat } from '@/lib/sky/vec';
import type { Lang } from '@/lib/site';
import Graph from './Graph';
import { Btn, Icon } from './ui';

export function itemOf(t: Target, name: string, dir: [number, number, number]): Item { const [ra, de] = lonlat(dir); return { key: storeKey(t), name, ra: +ra.toFixed(4), de: +de.toFixed(4), note: '', seen: '' }; }
export default function Info({ e, s, sel, cat, sats, lang, t, onClose, say }: { e: SkyEngine; s: Snapshot; sel: Target; cat: Catalog | null; sats: Sats; lang: Lang; t: SkyText; onClose: () => void; say: (m: string) => void }) {
  const saved = useSaved(), i = t.info, [more, setMore] = useState(false), [star, setStar] = useState<{ k: Target; v: Awaited<ReturnType<typeof starInfo>> } | null>(null), [adding, setAdding] = useState(false);
  const [txt, setTxt] = useState<typeof import('@/lib/sky/dso-text') | null>(null);
  useEffect(() => { if (sel.kind === 'dso' && !txt) import('@/lib/sky/dso-text').then(setTxt, () => {}); }, [sel, txt]);
  useEffect(() => { setAdding(false); if (sel.kind !== 'star' || sel.i < 0) return; let on = true; starInfo(sel.tier, sel.tile, sel.i).then((v) => { if (on) setStar({ k: sel, v }); }, () => {}); return () => { on = false; }; }, [sel]);
  const tz = e.place.tz, tick = Math.abs(s.rate) > 5 ? s.ms : Math.floor(s.ms / 1000), f = useMemo(() => facts(e, sel, lang, t, { bortle: saved.bortle, cat, sats, star: star?.k === sel ? star.v : null, tz }), [e, sel, lang, t, saved.bortle, cat, sats, star, tz, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const noon = noonBefore(s.ms, e.place.lon), where = f?.where, night = useMemo(() => (where ? { c: curve(e.place, where, noon, 97), r: riseSet(e.place, where, where.kind === 'solar' && where.name === 'Sun' ? s.ms : noon + 36e5) } : null), [e.place, sel, noon, where?.kind === 'solar' && where.name === 'Sun' && Math.floor(s.ms / 36e5)]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return null;
  const about = sel.kind === 'dso' && txt ? { type: txt.typeText(sel.o, lang), own: txt.aboutDso(sel.o, lang) } : null, lit = about?.own?.ly && !(sel.kind === 'dso' && sel.o.px) ? about.own.ly : 0;
  const plan = sel.kind !== 'sat' && sel.kind !== 'meteor' && sel.kind !== 'point' && !(sel.kind === 'solar' && sel.name === 'Sun'), nightOf = isoLocal(noon, tz).date;
  const key = storeKey(sel), on = saved.lists.find((l) => l.items.some((x) => x.key === key)), dir = e.dirOf(sel);
  const add = (id: string) => { if (!dir) return; const it = itemOf(sel, f.title, 'dir' in sel ? sel.dir : dir); let L = saved.lists; if (!L.length) L = [{ id: uid(), name: t.lists.def, items: [] }]; const to = id || L[0].id; L = L.map((l) => (l.id === to && !l.items.some((x) => x.key === key) ? { ...l, items: [...l.items, it] } : l)); say(save({ lists: L }) ? t.lists.added : t.lists.full); setAdding(false); };
  const r = night?.r, at = (ms: number | null) => (ms ? time(ms, tz, lang) : '–');
  return (
    <section className="sk-info" aria-label={f.title}>
      <header className="sk-head"><div><h2>{f.title}</h2><p>{about?.type.label ? f.sub.replace(t.kind[f.kind], about.type.label) : f.sub}</p></div><Btn icon="close" label={t.close} onClick={onClose} /></header>
      {f.need && <p className={`sk-need sk-need--${f.need.level}`}><b>{f.need.level === 'scope' ? i.need.scope(f.need.ap) : i.need[f.need.level]}</b><small>{i.needAt(saved.bortle)}</small></p>}
      {f.warn && <p className="sk-note" role="note">{f.warn}</p>}
      <div className="sk-acts"><button type="button" className={`sk-do${s.follow ? ' is-on' : ' sk-do--main'}`} aria-pressed={s.follow} onClick={() => (s.follow ? e.unfollow() : e.goTo(sel))}><Icon n="target" size={18} />{s.follow ? i.following : i.centre}</button>
        <button type="button" className="sk-do" onClick={() => e.goTo(sel, s.fov > f.fov * 1.4 ? f.fov : s.fov / 2)}><Icon n="zoom" size={18} />{i.zoom}</button>
        <button type="button" className={`sk-do${on ? ' is-on' : ''}`} aria-expanded={saved.lists.length > 1 ? adding : undefined} onClick={() => (saved.lists.length > 1 ? setAdding(!adding) : on ? say(t.lists.has) : add(''))}><Icon n="star" size={18} />{on ? t.lists.has : i.list}</button></div>
      {adding && <div className="sk-addto">{saved.lists.map((l) => <button key={l.id} type="button" className="sk-do" onClick={() => add(l.id)}>{t.lists.add(l.name)}</button>)}</div>}
      <p className={`sk-now${f.alt > 0 ? ' is-up' : ''}`}><b>{f.alt > 0 ? i.above : i.below}</b> {num(f.alt, lang, f.alt > 10 ? 0 : 1)}°, {num(f.az, lang)}° {compass(f.az, lang)}</p>
      {r && <dl className="sk-rts"><div><dt>{i.rise}</dt><dd>{r.up === 'some' ? at(r.rise) : '–'}</dd></div><div><dt>{i.top}</dt><dd>{at(r.top)}<small>{Math.round(r.topAlt)}° {compass(r.topAz, lang)}</small></dd></div><div><dt>{i.set}</dt><dd>{r.up === 'some' ? at(r.set) : '–'}</dd></div></dl>}
      {r && r.up !== 'some' && <p className="sk-dim">{r.up === 'always' ? i.always : i.never}</p>}
      {night && <Graph c={night.c} rts={night.r} now={s.ms} tz={tz} lang={lang} t={t} moon={!(sel.kind === 'solar' && sel.name === 'Moon')} />}
      {f.main.length > 0 && <dl className="sk-facts">{f.main.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>}
      {lit > 0 && <dl className="sk-facts"><div><dt>{i.dist}</dt><dd>≈ {sig(lit, lang, 2)} {i.ly}<small>{i.distLit}</small></dd></div></dl>}
      {about && <div className="sk-desc">{about.own && <p>{about.own.text}</p>}<p className="sk-dim">{about.type.text}</p></div>}
      {f.notes.map((n) => <p key={n} className="sk-dim">{n}</p>)}
      {plan && <p className="sk-links"><Link href={`/${lang}/sky/tonight/#d=${nightOf}`} prefetch={false} className="sk-link">{i.tonight}</Link>{(sel.kind === 'solar' || sel.kind === 'moon') && <Link href={`/${lang}/sky/calendar/`} prefetch={false} className="sk-link">{i.calendar}</Link>}</p>}
      {f.all.length > 0 && <><button type="button" className="sk-more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? i.less : i.more}<Icon n="down" size={16} /></button>{more && <dl className="sk-facts sk-facts--all">{f.all.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>}</>}
    </section>
  );
}
