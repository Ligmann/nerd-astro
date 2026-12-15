import { AU, LY, moon } from './astro.js';
import { makeGlobe } from './globe.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], root = document.documentElement;
const W = JSON.parse($('#words').textContent), { t, lang } = W, loc = lang === 'en' ? 'en-GB' : lang, still = matchMedia('(prefers-reduced-motion: reduce)'), calm = () => still.matches;
const store = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage is off */ } };
const fmt = (o) => { const f = new Intl.NumberFormat(loc, o); return (x) => f.format(x); };
const num = fmt({ maximumFractionDigits: 0, useGrouping: 'always' });
/** 413 km, 379 400 km, 1,58 mln km, 25,83 mld km */
export const dist = (km) => (km < 1e6 ? `${num(km)} ${t.units.km}` : km < 1e9 ? `${fmt({ maximumSignificantDigits: 3 })(km / 1e6)} ${t.units.mln}` : km < LY / 10 ? `${fmt({ minimumFractionDigits: 2, maximumFractionDigits: 2 })(km / 1e9)} ${t.units.mld}` : '');
export const put = (k, v, live = true) => $$(`[data-v="${k}"]`).forEach((e) => { if (e.textContent !== v) e.textContent = v; e.hidden = false; if (live) e.classList.add('is-live'); });
export const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);

const rules = new Intl.PluralRules(lang);
/** "{n} gwiazda|{n} gwiazdy|{n} gwiazd": one, few, many; two forms: one, other. */
export const many = (s, n) => { const f = s.split('|'), r = rules.select(n); return fill(f[r === 'one' ? 0 : r === 'few' ? Math.min(1, f.length - 1) : f.length - 1], { n: num(n) }); };

/* ---------- colours of the page for the drawings ---------- */
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
const rgb = (c) => { probe.fillStyle = c; probe.fillRect(0, 0, 1, 1); return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3).map((x) => x / 255); };
export const theme = { now: {}, css: {}, subs: new Set(), of(el) { const s = getComputedStyle(el), css = {}; for (const k of ['bg', 'ink', 'dim', 'line', 'blue', 'now', 'soft']) css[k] = s.getPropertyValue(`--${k}`).trim(); css.dark = s.getPropertyValue('--dark').trim() === '1'; return css; },
  read() { this.css = this.of(root); for (const [k, v] of Object.entries(this.css)) this.now[k] = k === 'dark' ? v : rgb(v); $('meta[name="theme-color"]').content = this.css.bg; this.subs.forEach((f) => f()); } };
theme.read(); new MutationObserver(() => theme.read()).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-night'] });

/* ---------- top bar ---------- */
const bt = $('.tool--theme'), bn = $('.tool--night'); bt.hidden = bn.hidden = false; bn.setAttribute('aria-pressed', String(!!root.dataset.night));
const night = (on) => { if (on) root.dataset.night = '1'; else delete root.dataset.night; store('na-night', on ? '1' : '0'); bn.setAttribute('aria-pressed', String(on)); };
bt.onclick = () => { if (root.dataset.night) night(false); const v = root.dataset.theme === 'dark' ? 'light' : 'dark'; root.dataset.theme = v; store('na-theme', v); };
bn.onclick = () => night(!root.dataset.night);
$$('.langs a').forEach((a) => a.addEventListener('click', () => { store('nl-lang', a.lang); if (location.hash) a.hash = location.hash; }));

/* ---------- height of the page above the Earth ---------- */
const legs = $$('.leg'), meter = $('.meter'), out = $('b', meter), top = $('.top'); let marks = [], asked = false;
export const heights = Object.fromEntries(legs.map((l) => [l.id, Number(l.dataset.km)]));
const tops = () => { marks = legs.map((l) => [l.id, l.offsetTop + l.offsetHeight * .4]); };
const far = (km) => (km < LY / 10 ? dist(km < 1000 ? Math.round(km) : Number(km.toPrecision(3))) : `${fmt({ maximumSignificantDigits: 2 })(km / LY)} ${t.ly}`);
function rail() {
  asked = false; const y = scrollY + innerHeight / 2; top.classList.toggle('is-on', scrollY > 40); if (!marks.length || scrollY > 100 !== top.classList.contains('is-far')) tops();
  const on = y > marks[0][1] - innerHeight * .6; top.classList.toggle('is-far', on); meter.hidden = !on; if (!on) return;
  let i = marks.findIndex((m) => m[1] > y); if (i < 0) i = marks.length; const a = marks[Math.max(0, i - 1)], b = marks[Math.min(marks.length - 1, i)], x = a === b ? 0 : (y - a[1]) / (b[1] - a[1]), k = Math.min(1, Math.max(0, (x - .25) / .5));
  const l = (id) => Math.log10(heights[id] + 1), km = 10 ** (l(a[0]) + (l(b[0]) - l(a[0])) * k * k * (3 - 2 * k)) - 1; out.textContent = far(km);
}
const ask = () => { if (!asked) { asked = true; requestAnimationFrame(rail); } };
addEventListener('scroll', ask, { passive: true }); addEventListener('resize', () => { marks = []; ask(); }); rail();

/* ---------- numbers that can be calculated at once ---------- */
const m = moon(Date.now()); heights.moon = m.km; for (const k of ['moon-stop', 'moon-km']) put(k, dist(Math.round(m.km / 100) * 100));

/* ---------- first view ---------- */
const texture = { img: new Image(), done: false }; texture.img.src = W.f.earth;
const deck = $('.deck'), clock = $('[data-v="clock"]'), tag = $('.tag--ring'), say = $('.deck [data-v="now"]'), time = fmt2({ hour: '2-digit', minute: '2-digit', second: '2-digit' }), dated = fmt2({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function fmt2(o) { const f = new Intl.DateTimeFormat(loc, o); return (x) => f.format(x); }
let shown = '';
const globe = makeGlobe($('#globe'), {
  theme, texture, calm,
  onTime(g) {
    const s = Math.abs(g.sim - Date.now()) < 5e3 ? time(g.sim) : dated(g.sim); if (s !== shown) clock.textContent = shown = s;
    if (g.n && g.reveal > 8 && g.w > 560) { // label on the ring of geostationary satellites, at its right end
      const a = g.lam + Math.PI / 2 - .62, [x, y] = g.project([6.61 * Math.cos(a), 6.61 * Math.sin(a), 0]), q = Math.min(x, g.w - 235); tag.hidden = false; tag.style.transform = `translate(${q.toFixed(1)}px, ${(y + 14).toFixed(1)}px)`;
    } else tag.hidden = true;
  },
});
let swarm = null, waiting = [];
/** The orbits of all objects, loaded once for the first view and the chart of heights. */
export const orbits = () => (swarm ??= new Promise((ok, no) => {
  const w = new Worker(W.f.swarm), t0 = Date.now(); say.textContent = `${t.loading}…`;
  w.onmessage = ({ data }) => { if (data.part !== undefined) { if (say.dataset.p !== String(Math.round(data.part * 10))) { say.dataset.p = Math.round(data.part * 10); say.textContent = `${t.loading}: ${say.dataset.p}0%`; } return; } w.terminate(); if (data.error) no(new Error(data.error)); else ok({ ...data, t0 }); };
  w.onerror = (e) => { w.terminate(); no(new Error(e.message || 'worker')); }; w.postMessage({ live: new URL(W.live, location.href).href, t0 });
}));
if (globe) {
  deck.hidden = false; theme.subs.add(() => globe.draw()); texture.img.decode().then(() => { texture.done = true; globe.image(); }, () => {});
  new IntersectionObserver(([e]) => globe.run(e.isIntersecting)).observe($('#globe'));
  $$('.seg button').forEach((b) => { b.onclick = () => { globe.show = Number(b.dataset.show); $$('.seg button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); count(); globe.draw(); }; });
  const fast = $('.tool--fast'), name = (on) => { fast.setAttribute('aria-pressed', String(on)); fast.title = on ? t.slow : t.fast; }; fast.onclick = () => { globe.speed = globe.speed > 1 ? 1 : 300; name(globe.speed > 1); globe.go(); if (calm() && globe.speed === 1) { globe.sim = Date.now(); globe.draw(); } };
  let data = null; const count = () => { if (!data) return; let n = 0; for (let i = 0; i < data.n; i++) { const junk = data.f[i * 8 + 3] > 6; n += globe.show === 0 || (globe.show === 2) === junk ? 1 : 0; } say.textContent = many(t.nowCount, n); };
  const load = () => orbits().then((d) => { data = d; globe.load(d); count(); }, () => { say.textContent = t.failed; $('.deck__keys').hidden = true; });
  const net = navigator.connection;
  if (net && (net.saveData || /2g/.test(net.effectiveType ?? ''))) { const b = document.createElement('button'); b.type = 'button'; b.className = 'loadbtn'; b.textContent = t.load; b.onclick = () => { b.remove(); load(); }; say.after(b); } else load();
} else { $('.globe').remove(); }

/* ---------- the rest comes when the first view is ready ---------- */
const later = () => import(W.f.scenes).then((s) => s.start({ loc, many, rgb, W, t, lang, theme, calm, num, fmt, dist, put, fill, heights, orbits, $, $$, AU, LY, ask: () => { marks = []; ask(); } })).catch((e) => console.warn(e));
if (document.readyState === 'complete') setTimeout(later, 60); else addEventListener('load', () => setTimeout(later, 60));
