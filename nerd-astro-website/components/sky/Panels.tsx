'use client';
import { Fragment, useMemo, useRef, useState } from 'react';
import type { Layers, SkyEngine, Snapshot, Target } from '@/lib/sky/engine';
import { compass, num, sig } from '@/lib/sky/fmt';
import { download } from '@/lib/sky/ics';
import type { Catalog } from '@/lib/sky/objects';
import { LANDS, type Land } from '@/lib/sky/skyline';
import { exportText, importText, optics, save, uid, useSaved, type Kit } from '@/lib/sky/store';
import type { SkyText } from '@/lib/sky/text';
import { upNow } from '@/lib/sky/upnow';
import type { Lang } from '@/lib/site';
import { zoneAt } from '@/lib/lightpollution';
import { Btn, Check, Head, Icon, Seg } from './ui';

type P = { e: SkyEngine; lang: Lang; t: SkyText; onClose: () => void };
export function Up({ e, s, cat, lang, t, onClose, onPick }: P & { s: Snapshot; cat: Catalog; onPick: (x: Target) => void }) {
  const b = useSaved().bortle, min = Math.floor(s.ms / 6e4), rows = useMemo(() => upNow(e, cat, lang, b), [e, cat, lang, b, min, e.place]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = [['planet', t.layers.planets], ['star', t.layers.stars], ['dso', t.layers.dso], ['con', t.info.con]] as const;
  return <section className="sk-panel"><Head title={t.up.title} close={t.close} onClose={onClose} /><p className="sk-dim">{t.up.lead}</p>{!rows.length && <p>{t.up.none}</p>}
    {groups.map(([g, l]) => { const r = rows.filter((x) => x.g === g).slice(0, g === 'dso' ? 30 : 40); return r.length > 0 && <div key={g}><h3>{l}</h3><ul className="sk-rows">{r.map((x) => <li key={x.name}><button type="button" onClick={() => onPick(x.t)}><b>{x.name}</b><small>{x.mag !== null ? `${num(x.mag, lang, 1)} mag` : ''}</small><span>{Math.round(x.alt)}° {compass(x.az, lang)}</span></button></li>)}</ul></div>; })}</section>;
}

const DSO_KINDS = ['dsoG', 'dsoNeb', 'dsoOCl', 'dsoGCl', 'dsoPN'] as const;
const GROUPS: (keyof Layers)[][] = [['stars', 'lines', 'names', 'milky', 'planets', 'dso', 'small', 'sats', 'meteors'], ['air', 'land'], ['borders', 'gridHor', 'gridEq', 'ecliptic', 'meridian']];
export function LayersPanel({ e, lang, t, onClose, night, onNight }: P & { night: boolean; onNight: () => void }) {
  const s = useSaved(), x = t.layers, [look, setLook] = useState<'' | 'busy' | 'no'>('');
  const ask = async () => { setLook('busy'); const z = await zoneAt(e.place.lat, e.place.lon).catch(() => null); if (z) { save({ bortle: Math.max(1, Math.min(9, z.bortle)) }); setLook(''); } else setLook('no'); };
  const land = (k: string) => save({ land: k === 'own' ? { kind: 'own', alt: s.land.kind === 'own' ? s.land.alt : Array.from({ length: 16 }, (_, i) => Math.round(e.ground(i * 22.5))) } : { kind: k } as Land });
  return <section className="sk-panel"><Head title={x.title} close={t.close} onClose={onClose} />
    {GROUPS.map((g, i) => <fieldset key={i} className="sk-set"><legend>{x.groups[i]}</legend>{g.map((k) => <Fragment key={k}><Check label={x[k as 'stars']} on={s.layers[k]} onChange={(v) => save({ layers: { ...s.layers, [k]: v } })} />{k === 'dso' && s.layers.dso && <div className="sk-sub">{DSO_KINDS.map((d) => <Check key={d} label={x[d]} on={s.layers[d]} onChange={(v) => save({ layers: { ...s.layers, [d]: v } })} />)}</div>}</Fragment>)}
      {i === 1 && <><label className="sk-field"><span>{x.landKind}</span><select value={s.land.kind} onChange={(v) => land(v.target.value)}>{[...LANDS, 'own' as const].map((k) => <option key={k} value={k}>{x.lands[k]}</option>)}</select></label>
        {s.land.kind === 'own' && <><p className="sk-dim">{x.own}</p><div className="sk-own">{s.land.alt.map((a, k) => <label key={k}><span>{compass(k * 22.5, lang)}</span><input type="number" min={0} max={85} value={a} onChange={(v) => { const alt = [...(s.land as { alt: number[] }).alt]; alt[k] = Math.max(0, Math.min(85, Number(v.target.value) || 0)); save({ land: { kind: 'own', alt } }); }} /></label>)}</div></>}
        <label className="sk-field"><span>{x.bortle}: <b>{x.bortleClass(s.bortle)}</b>, {x.bortles[s.bortle]}</span><input type="range" min={1} max={9} step={1} value={s.bortle} aria-valuetext={`${x.bortleClass(s.bortle)}, ${x.bortles[s.bortle]}`} onChange={(v) => save({ bortle: +v.target.value })} /></label>
        <button type="button" className="sk-do" onClick={() => void ask()} disabled={look === 'busy'}>{x.look}</button><p className="sk-dim">{x.lookNote}</p>{look === 'no' && <p className="sk-err" role="alert">{x.lookFail}</p>}</>}
      {i === 2 && <Check label={x.eq} on={s.eq} onChange={(v) => save({ eq: v })} />}</fieldset>)}
    <Check label={t.red} on={night} onChange={onNight} /><p><a href="#sky-about" onClick={onClose}>{t.about.title}</a></p></section>;
}

export function KitPanel({ e, lang, t, onClose }: P) {
  const { kit } = useSaved(), x = t.kit, o = optics(kit), set = (p: Partial<Kit>) => save({ kit: { ...kit, ...p } }), [edit, setEdit] = useState(false);
  const Sel = ({ l, v, items, f }: { l: string; v: string; items: { id: string; name: string }[]; f: (id: string) => void }) => <label className="sk-field"><span>{l}</span><select value={items.some((i) => i.id === v) ? v : items[0]?.id} onChange={(q) => f(q.target.value)}>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>;
  const size = kit.show === 'bino' ? 6.5 : kit.show === 'finder' ? 4 : kit.show === 'eye' ? o?.tfov ?? 1 : Math.max((o?.w ?? 1) * (1 + (kit.nx - 1) * (1 - kit.overlap)), (o?.h ?? 1) * (1 + (kit.ny - 1) * (1 - kit.overlap))), dd = (a: number) => (a >= 1 ? `${sig(a, lang, 3)}°` : `${sig(a * 60, lang, 3)}′`);
  type Row = { id: string; name: string } & Record<string, string | number>;
  const Table = ({ k, cols }: { k: 'scopes' | 'eyes' | 'cams'; cols: [string, string][] }) => <div className="sk-kit">{(kit[k] as unknown as Row[]).map((r, i) => <div key={r.id} className="sk-kit__row"><label className="sk-field sk-field--name"><span>{x.name}</span><input defaultValue={r.name} onBlur={(q) => { const a = [...(kit[k] as unknown as Row[])]; a[i] = { ...r, name: q.target.value || r.name }; set({ [k]: a } as unknown as Partial<Kit>); }} /></label>{cols.map(([c, l]) => <label key={c} className="sk-field"><span>{l}</span><input inputMode="decimal" defaultValue={String(r[c])} onBlur={(q) => { const n = Number(q.target.value.replace(',', '.')); if (!(n > 0)) { q.target.value = String(r[c]); return; } const a = [...(kit[k] as unknown as Row[])]; a[i] = { ...r, [c]: n }; set({ [k]: a } as unknown as Partial<Kit>); }} /></label>)}{kit[k].length > 1 && <Btn icon="close" label={`${x.del}: ${r.name}`} onClick={() => set({ [k]: (kit[k] as unknown as Row[]).filter((q) => q.id !== r.id) } as unknown as Partial<Kit>)} />}</div>)}
    <button type="button" className="sk-do" onClick={() => set({ [k]: [...(kit[k] as unknown as Row[]), { ...(kit[k].at(-1) as unknown as Row), id: uid() }] } as unknown as Partial<Kit>)}><Icon n="plus" size={16} />{x.add}</button></div>;
  return <section className="sk-panel"><Head title={x.title} close={t.close} onClose={onClose} /><Seg label={x.title} value={kit.show} items={(['none', 'eye', 'cam', 'bino', 'finder'] as const).map((k) => [k, x.show[k]])} onChange={(show) => set({ show })} />
    {(kit.show === 'eye' || kit.show === 'cam') && <>{Sel({ l: x.scope, v: kit.scope, items: kit.scopes, f: (scope) => set({ scope }) })}{kit.show === 'eye' ? Sel({ l: x.eye, v: kit.eye, items: kit.eyes, f: (eye) => set({ eye }) }) : Sel({ l: x.cam, v: kit.cam, items: kit.cams, f: (cam) => set({ cam }) })}
      <label className="sk-field"><span>{x.factor}</span><select value={kit.k} onChange={(q) => set({ k: +q.target.value })}>{[0.5, 0.63, 0.7, 0.8, 1, 1.5, 2, 2.5, 3, 5].map((k) => <option key={k} value={k}>{num(k, lang, k % 1 ? (k * 10 % 1 ? 2 : 1) : 0)}×</option>)}</select></label></>}
    {kit.show === 'cam' && <><label className="sk-field"><span>{x.rot}: {kit.rot}°</span><input type="range" min={-90} max={90} step={1} value={kit.rot} onChange={(q) => set({ rot: +q.target.value })} /></label>
      <div className="sk-two">{(['nx', 'ny'] as const).map((k) => <label key={k} className="sk-field"><span>{x.mosaic} {k === 'nx' ? '↔' : '↕'}</span><select value={kit[k]} onChange={(q) => set({ [k]: +q.target.value } as Partial<Kit>)}>{[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <option key={n}>{n}</option>)}</select></label>)}<label className="sk-field"><span>{x.overlap}</span><select value={kit.overlap} onChange={(q) => set({ overlap: +q.target.value })}>{[0, 0.1, 0.15, 0.2, 0.25, 0.3].map((n) => <option key={n} value={n}>{Math.round(n * 100)}%</option>)}</select></label></div></>}
    {o && kit.show === 'eye' && <dl className="sk-facts"><div><dt>{x.power}</dt><dd>{Math.round(o.mag)}×</dd></div><div><dt>{x.field}</dt><dd>{dd(o.tfov)}</dd></div><div><dt>{x.exit}</dt><dd>{num(o.exit, lang, 1)} mm</dd></div><div><dt>{x.ratio}</dt><dd>f/{num(o.ratio, lang, 1)}</dd></div><div><dt>{x.dawes}</dt><dd>{num(o.dawes, lang, 1)}″</dd></div><div><dt>{x.limit}</dt><dd>{num(o.limit, lang, 1)} mag</dd></div></dl>}
    {o && kit.show === 'cam' && <dl className="sk-facts"><div><dt>{x.field}</dt><dd>{dd(o.w)} × {dd(o.h)}</dd></div><div><dt>{x.scale}</dt><dd>{num(o.scale, lang, 2)}″/px</dd></div><div><dt>{x.ratio}</dt><dd>f/{num(o.ratio, lang, 1)}</dd></div>{kit.nx * kit.ny > 1 && <div><dt>{x.mosaic}</dt><dd>{x.panels(kit.nx * kit.ny)}</dd></div>}</dl>}
    {kit.show !== 'none' && <><p className="sk-dim">{x.note}</p><button type="button" className="sk-do sk-do--main" onClick={() => e.zoom(size * 1.35 / e.fov)}>{x.fit}</button></>}
    <button type="button" className="sk-more" aria-expanded={edit} onClick={() => setEdit(!edit)}>{x.edit}<Icon n="down" size={16} /></button>
    {edit && <><h3>{x.scope}</h3>{Table({ k: 'scopes', cols: [['ap', x.ap], ['fl', x.fl]] })}<h3>{x.eye}</h3>{Table({ k: 'eyes', cols: [['fl', x.fl], ['afov', x.afov]] })}<h3>{x.cam}</h3>{Table({ k: 'cams', cols: [['w', x.w], ['h', x.h], ['px', x.px]] })}</>}
  </section>;
}

export function ListsPanel({ e, t, onClose, onKey, say }: P & { onKey: (k: string) => void; say: (m: string) => void }) {
  const { lists } = useSaved(), x = t.lists, [cur, setCur] = useState(lists[0]?.id ?? ''), l = lists.find((q) => q.id === cur) ?? lists[0], [name, setName] = useState(''), file = useRef<HTMLInputElement>(null), [open, setOpen] = useState('');
  const put = (L: typeof lists) => { if (!save({ lists: L })) say(x.full); }, upd = (key: string, p: object) => put(lists.map((q) => (q.id === l!.id ? { ...q, items: q.items.map((i) => (i.key === key ? { ...i, ...p } : i)) } : q)));
  return <section className="sk-panel"><Head title={x.title} close={t.close} onClose={onClose} />{!lists.length && <p>{x.empty}</p>}
    {lists.length > 1 && <label className="sk-field"><span className="sr-only">{x.title}</span><select value={l?.id} onChange={(q) => setCur(q.target.value)}>{lists.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}</select></label>}
    {l && <><h3>{l.name}</h3><p className="sk-dim">{x.count(l.items.length, l.items.filter((i) => i.seen).length)}</p><ul className="sk-items">{l.items.map((i) => <li key={i.key}><div><button type="button" className="sk-items__n" onClick={() => onKey(i.key)} title={x.mark}><b>{i.name}</b></button><label className="sk-check"><input type="checkbox" checked={!!i.seen} onChange={(q) => upd(i.key, { seen: q.target.checked ? new Date(e.ms).toISOString() : '' })} /><span>{x.seen}</span></label><Btn icon="down" label={`${x.note}: ${i.name}`} aria-expanded={open === i.key} onClick={() => setOpen(open === i.key ? '' : i.key)} /><Btn icon="close" label={`${x.del}: ${i.name}`} onClick={() => put(lists.map((q) => (q.id === l.id ? { ...q, items: q.items.filter((y) => y.key !== i.key) } : q)))} /></div>
      {open === i.key ? <textarea rows={3} defaultValue={i.note} aria-label={`${x.note}: ${i.name}`} placeholder={x.note} onBlur={(q) => upd(i.key, { note: q.target.value })} /> : i.note && <p>{i.note}</p>}</li>)}</ul>
      <button type="button" className="sk-more" onClick={() => { if (confirm(x.delQ(l.name))) put(lists.filter((q) => q.id !== l.id)); }}>{x.del}: {l.name}</button></>}
    <form className="sk-new" onSubmit={(q) => { q.preventDefault(); const id = uid(); put([...lists, { id, name: name.trim() || x.def, items: [] }]); setCur(id); setName(''); }}><label className="sk-field"><span>{x.make}</span><input value={name} maxLength={80} placeholder={x.name} onChange={(q) => setName(q.target.value)} /></label><button type="submit" className="sk-do">{t.kit.add}</button></form>
    <div className="sk-acts"><button type="button" className="sk-do" onClick={() => download(`skynightstar-${new Date().toISOString().slice(0, 10)}.json`, exportText(), 'application/json')}>{x.exp}</button><button type="button" className="sk-do" onClick={() => file.current?.click()}>{x.imp}</button><input ref={file} type="file" accept=".json,application/json" hidden onChange={(q) => { const f = q.target.files?.[0]; q.target.value = ''; if (f) void f.text().then((s) => { const n = importText(s); say(n < 0 ? x.impBad : x.impOk(n)); }); }} /></div>
    <p className="sk-dim">{x.stored}</p></section>;
}
