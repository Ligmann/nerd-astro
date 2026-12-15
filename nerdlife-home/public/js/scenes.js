// The drawings below the first view. Each one loads its data when it comes near the screen and stops when it leaves it.
import { AU, DAY, LY, PLANETS, R, below, equatorial, fromEarth, gmst, horizontal, mod, moon, nextPhase, orbit, place, planet, satellites, sun } from './astro.js';

const TAU = 2 * Math.PI, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = (x) => 1 - (1 - clamp(x)) ** 3, smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
/** The same "random" numbers on every visit. */
const dice = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function start(X) {
  const { W, t, lang, theme, calm, num, fmt, dist, put, fill, heights, orbits, $, $$ } = X, { many } = X; let C = theme.css; // colours of the section that is being drawn
  const date = (o) => { const f = new Intl.DateTimeFormat(X.loc, o); return (x) => f.format(x); }, day = date({ day: 'numeric', month: 'long' }), short = date({ day: 'numeric', month: 'short' }), hour = date({ hour: '2-digit', minute: '2-digit' });
  const one = fmt({ maximumFractionDigits: 1 }), two = fmt({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const bytes = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); }, json = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
  const once = (f) => { let p; return () => (p ??= f()); };
  const unzip = async (b) => { const u = new Uint8Array(b); return JSON.parse(u[0] === 31 && u[1] === 139 ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(u)); };
  const picture = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });

  /* ---------- data used by more than one drawing ---------- */
  /** News written by the server; a missing part comes from the copy of the page. */
  const home = once(async () => { const copy = json(W.f.home), live = await json(`${W.live}home.json`).catch(() => null), c = await copy.catch(() => ({})); const newer = (k) => (live?.[k] && (live[k].at ?? 0) >= (c[k]?.at ?? 0) ? live[k] : c[k] ?? live?.[k]); return { launches: newer('launches'), near: newer('near'), iss: newer('iss') }; });
  const stars = once(async () => { const b = await bytes(W.f.stars), n = b.byteLength / 5, ra = new Uint16Array(b, 0, n), de = new Int16Array(b, n * 2, n), m = new Uint8Array(b, n * 4, n); return { n, ra: Float32Array.from(ra, (x) => x / 65536 * 360), de: Float32Array.from(de, (x) => x / 32767 * 90), m: Float32Array.from(m, (x) => x / 28 - 2) }; });
  const milky = once(async () => { const b = await bytes(W.f.milky), n = b.byteLength / 4; return { n, ra: Float32Array.from(new Uint16Array(b, 0, n), (x) => x / 65536 * 360), de: Float32Array.from(new Int16Array(b, n * 2, n), (x) => x / 32767 * 90) }; });
  const lines = once(() => json(W.f.sky));
  /** Land of the Earth: share of land at a place. */
  const land = once(async () => { const i = await picture(W.f.earth), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; return (lat, lon, k = 0) => d[(Math.min(c.height - 1, Math.floor((90 - lat) / 180 * c.height)) * c.width + Math.floor(mod(lon + 180) / 360 * c.width)) * 4 + k] / 255; });

  /* ---------- one drawing: size, visibility, colours, frames ---------- */
  const soon = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { soon.unobserve(e.target); e.target.scene.load(); } }), { rootMargin: '700px 0px' });
  const seen = new IntersectionObserver((es) => es.forEach((e) => e.target.scene.look(e.isIntersecting)), { threshold: [0, .12] });
  function scene(id, make) {
    const cv = $(`canvas[data-scene="${id}"]`), leg = $(`#${id}`), g = cv.getContext('2d'); let draw = null, raf = 0, last = 0, on = false, age = 0, w = 0, h = 0, area, cost = 0, scale = 1, own = theme.of(leg);
    const S = {
      leg, words: $('.words', leg), still: false, get area() { return area; }, dirty() { if (draw && on && !raf) raf = requestAnimationFrame(tick); },
      load() { Promise.resolve().then(() => make(S)).then((d) => { draw = d; fit(); if (on) S.dirty(); }).catch((e) => { console.warn(id, e); const c = $('figcaption', leg); if (c) c.textContent = t.nodata; }); },
      look(v) { on = v; last = 0; if (v) S.dirty(); },
    };
    function fit() {
      const r = cv.getBoundingClientRect(); if (!r.width) return; w = r.width; h = r.height; const q = Math.min(devicePixelRatio || 1, 2) * scale; cv.width = Math.round(w * q); cv.height = Math.round(h * q); g.setTransform(q, 0, 0, q, 0, 0);
      const wide = innerWidth >= 900, right = leg.classList.contains('leg--r'), cap = wide ? $('figcaption', leg).offsetHeight + 30 : 0; // room free of words
      area = wide ? { x: right ? 0 : w * .44, y: 0, w: w * .56, h: h - cap, wide } : { x: 0, y: 0, w, h: h - cap, wide }; S.resized?.(w, h); age ||= 0; paint(0); S.dirty();
    }
    function paint(dt) { if (!draw || !w) return; C = own; g.clearRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round'; g.globalAlpha = 1; g.setLineDash([]); draw(g, { w, h, A: area, dt, age: calm() ? 1e6 : age, now: Date.now() }); }
    function tick(x) {
      raf = 0; if (!on || document.hidden || !draw) return; const dt = last ? Math.min(100, x - last) : 16; last = x; age += dt; const a = performance.now(); paint(dt); cost = cost * .9 + (performance.now() - a) * .1; if (cost > 14 && scale > .6) { scale *= .75; cost = 0; fit(); }
      if (!calm() && !(S.still && age > 2500)) S.dirty();
    }
    cv.scene = S; new ResizeObserver(fit).observe(cv); theme.subs.add(() => { own = theme.of(leg); paint(0); }); document.addEventListener('visibilitychange', () => { last = 0; S.dirty(); }); soon.observe(cv); seen.observe(cv);
    setInterval(() => { if (on && (calm() || S.still)) paint(0); }, 30e3); return S;
  }
  const dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }, path = (g, p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
  const label = (g, s, x, y, o = {}) => { g.font = `${o.w ?? 500} ${o.s ?? 13.5}px 'Nerdlife Sans', sans-serif`; g.fontStretch = 'condensed'; g.textAlign = o.a ?? 'left'; g.textBaseline = o.b ?? 'middle'; const st = g.strokeStyle, lw = g.lineWidth; if (o.halo !== false) { g.strokeStyle = C.bg; g.lineWidth = 4; g.strokeText(s, x, y); g.strokeStyle = st; g.lineWidth = lw; } g.fillStyle = o.c ?? C.ink; g.fillText(s, x, y); };
  /** Thins out a drawing below the words. */
  const thin = (g, S, w, h, a) => { const A = S.area; if (!A.wide) return; const left = A.x > 0, q = g.createLinearGradient(left ? w * .36 : w * .64, 0, left ? w * .52 : w * .5, 0); q.addColorStop(0, `rgb(0 0 0 / ${a})`); q.addColorStop(1, 'rgb(0 0 0 / 0)'); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.fillStyle = q; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; };
  const size = (m, k = 1) => Math.max(.55, 3.5 * 10 ** (-.115 * (m + 1))) * k;

  /* ---------- 0 km: the sky of a city and of the countryside ---------- */
  const PL = { lat: 52, lon: 19 }, LIMIT = [4, 4.5, 5, 5.5, 5.8, 6.3, 6.5];
  scene('map', async (S) => {
    const [st, mw, ln] = await Promise.all([stars(), milky(), lines()]), now = Date.now();
    // the middle of the night: the Sun is in the north
    let mid = now; for (let k = 0, best = 9; k < 96; k++) { const q = now + k * 9e5, p = sun(q), a = horizontal(...equatorial(p.lon, 0, q), PL.lat, PL.lon, q)[0]; if (a < best) { best = a; mid = q; } }
    const input = $('#bortle'), dial = $('.dial'), says = [$('[data-v="bortle"]'), $('[data-v="stars"]')]; dial.hidden = false; let goal = Number(input.value), v = 0, touched = false, w0 = 0, pts = [], milk = [], segs = [];
    const set = () => { goal = Number(input.value); says[0].textContent = `Bortle ${9 - goal}, ${t.map.scale[goal]}`; let n = 0; for (const p of pts) if (p[2] <= LIMIT[goal]) n++; says[1].textContent = pts.length ? many(t.map.stars, n) : ''; input.setAttribute('aria-valuetext', `${says[0].textContent}. ${says[1].textContent}`); S.dirty(); };
    input.addEventListener('input', () => { touched = true; set(); });
    const A0 = 178, ALT = 33;
    let proj; const fitSky = (w, h) => {
      const k = Math.max(w / 2.3, h / 1.12), H = h * .88, cx = w * .5; // stereographic, looking south
      proj = (alt, az) => { const a = alt * R, d = (az - A0) * R, c0 = Math.cos(ALT * R), s0 = Math.sin(ALT * R), q = s0 * Math.sin(a) + c0 * Math.cos(a) * Math.cos(d); if (q < -.2) return null; const f = 2 / (1 + q) * k * .62; return [cx + f * Math.cos(a) * Math.sin(d), H - f * (c0 * Math.sin(a) - s0 * Math.cos(a) * Math.cos(d)) - k * .62 * 2 * Math.tan(ALT / 2 * R)]; };
      const at = (ra, de) => { const [alt, az] = horizontal(ra, de, PL.lat, PL.lon, mid); if (alt < -1) return null; const p = proj(alt, az); return p && p[0] > -20 && p[0] < w + 20 && p[1] > -20 ? p : null; };
      pts = []; for (let i = 0; i < st.n; i++) { const p = at(st.ra[i], st.de[i]); if (p) pts.push([p[0], p[1], st.m[i], (i * 7919 % 97) / 97]); } milk = []; for (let i = 0; i < mw.n; i++) { const p = at(mw.ra[i], mw.de[i]); if (p) milk.push(p); }
      segs = ln.map((l) => { const q = []; for (let i = 0; i < l.length; i += 2) q.push(at(l[i], l[i + 1])); return q; }).filter((l) => l.some(Boolean)); w0 = w; set();
    };
    S.resized = fitSky; fitSky(innerWidth, 600);
    // silhouettes: houses of a city and trees, the same on every visit
    const r = dice(11), houses = Array.from({ length: 64 }, (_, i) => ({ x: i / 64 + r() * .006, w: .009 + r() * .013, h: .05 + r() * r() * .26, win: Array.from({ length: 10 }, () => r()) })), trees = Array.from({ length: 170 }, (_, i) => ({ x: i / 170 + r() * .006, h: .018 + r() * .05 + .03 * Math.sin(i * .11) ** 2, w: .5 + r() * .4 }));
    return (g, { w, h, dt, age }) => {
      if (calm()) v = goal; else if (!touched && age < 4200) v = goal * smooth(900, 4200, age); else v += (goal - v) * Math.min(1, dt / 160);
      const i = Math.floor(v), lim = LIMIT[i] + (LIMIT[Math.min(6, i + 1)] - LIMIT[i]) * (v - i), city = 1 - v / 6, ground = h * .88;
      const sky = g.createLinearGradient(0, ground, 0, ground - h * .75); sky.addColorStop(0, C.now); sky.addColorStop(1, `${C.now}00`); g.globalAlpha = (C.dark ? .20 : .55) * city ** 1.3; g.fillStyle = sky; g.fillRect(0, 0, w, ground);
      g.fillStyle = C.blue; g.globalAlpha = smooth(3.2, 6, v) * .8; for (const p of milk) g.fillRect(p[0], p[1], 1.4, 1.4);
      g.strokeStyle = C.blue; g.lineWidth = 1; g.globalAlpha = .1 + .22 * smooth(1, 5, v); g.beginPath(); for (const l of segs) { let pen = false; for (const p of l) { if (!p) pen = false; else if (pen) g.lineTo(p[0], p[1]); else { g.moveTo(p[0], p[1]); pen = true; } } } g.stroke();
      g.fillStyle = C.ink; for (const p of pts) { if (p[2] > lim) break; const a = clamp((lim - p[2]) / .5), tw = calm() ? 1 : .86 + .14 * Math.sin(age / 420 + p[3] * 40); g.globalAlpha = (p[2] > 4.5 ? .75 : 1) * a * tw; const s = size(p[2], 1.2); if (s < 1) g.fillRect(p[0] - s, p[1] - s, s * 2, s * 2); else dot(g, p[0], p[1], s); }
      thin(g, S, w, h, .82);
      // the ground
      g.globalAlpha = 1; const up = smooth(.05, .75, city), wood = smooth(.15, .85, 1 - city); 
      const scaleY = Math.min(h, 620);
      for (const b of houses) { const H = b.h * scaleY * up, x = b.x * w, bw = Math.max(9, b.w * w); if (H < 1) continue; g.fillStyle = C.line; g.fillRect(x, ground - H, bw, H + 1); g.fillStyle = C.now; for (let q = 0; q < 10; q++) if (b.win[q] > .52) { const y = ground - H + 7 + Math.floor(q / 2) * 13; if (y < ground - 8) g.fillRect(x + 3 + (q % 2) * (bw / 2 - 1), y, 2.6, 4); } }
      g.fillStyle = C.line; for (const b of trees) { const H = b.h * scaleY * wood, x = b.x * w; if (H < 1) continue; g.beginPath(); g.moveTo(x - H * .24 * b.w * 1.3, ground + 1); g.lineTo(x, ground - H); g.lineTo(x + H * .24 * b.w * 1.3, ground + 1); g.fill(); }
      g.fillStyle = C.soft; g.fillRect(0, ground, w, h - ground); g.fillStyle = C.ink; g.fillRect(0, ground, w, 1);
      // the one who looks: a person, a tripod and a telescope
      const x = w * (w < 900 ? .7 : .62), q = Math.min(1.25, Math.max(.95, scaleY / 520)); g.save(); g.translate(x, ground); g.scale(q, q); g.strokeStyle = C.dark ? C.ink : C.ink; g.fillStyle = C.ink; g.lineWidth = 2.2; for (const a of [-13, 1, 14]) { g.beginPath(); g.moveTo(0, -30); g.lineTo(a, 0); g.stroke(); } g.save(); g.translate(0, -33); g.rotate(-.72); g.fillRect(-17, -4.5, 40, 9); g.fillRect(22, -6, 5, 12); g.fillRect(-22, -2.5, 6, 5); g.restore();
      g.lineWidth = 5; path(g, [[-29, -2], [-28, -18], [-29, -34]]); g.stroke(); g.lineWidth = 3.4; path(g, [[-29, -32], [-21, -25], [-15, -27]]); g.stroke(); path(g, [[-28, -18], [-24, -2]]); g.stroke(); dot(g, -26, -41, 5); g.restore();
    };
  });

  /* ---------- 100 km: the next rockets at one scale ---------- */
  home().then((d) => {
    const L = d.launches, box = $('[data-v="count"]'); if (!L?.list) return; box.hidden = false;
    const next = () => L.list.filter((l) => l.t > Date.now() - 6e4 && ['second', 'minute', 'hour', 'day'].includes(l.prec)), p = (x) => String(x).padStart(2, '0'); let on = null; const el = (n, c, s) => { const e = document.createElement(n); if (c) e.className = c; if (s) e.textContent = s; return e; };
    const tell = () => {
      const l = next()[0]; if (!l) { box.replaceChildren(el('p', '', t.launches.over)); clearInterval(id); return; }
      if (l !== on) { on = l; const clock = el('p', 'count__t'); clock.append(el('span')); box.replaceChildren(el('p', '', t.launches.next), clock, el('p')); const q = box.lastChild; q.append(el('b', '', l.name === 'Unknown Payload' ? l.rocket : `${l.rocket}, ${l.name}`), document.createElement('br'), el('small', '', `${day(l.t)}, ${l.prec === 'day' ? '' : `${l.prec === 'hour' ? `${t.launches.about} ` : ''}${hour(l.t)}. `}${l.place}`)); }
      const s = Math.max(0, Math.floor((l.t - Date.now()) / 1000)), q = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60], from = q.findIndex((x) => x > 0), u = t.launches.units, txt = l.prec === 'day' ? day(l.t) : q.map((x, i) => (i < Math.min(from < 0 ? 2 : from, 2) || (l.prec === 'hour' && i === 3) ? '' : `${i > from && i > 1 ? p(x) : x}\u00a0${u[i]}`)).filter(Boolean).join(' '), c = $('.count__t span', box); if (c.textContent !== txt) c.textContent = txt;
    };
    const id = setInterval(tell, 1000); tell(); put('launches-date', fill(t.byDate, { d: day(L.at) }), false);
  }).catch(() => {});
  scene('launches', async (S) => {
    const d = await home(), all = (d.launches?.list ?? []).filter((l) => l.h > 5 && l.d > .5 && l.t > Date.now() - 6e4), ol = $('[data-v="pads"]'), nameOf = (s) => s.replace(/ Block 5$/, ''); let list = [], made = 0;
    S.resized = () => { const A = S.area, n = Math.min(all.length, Math.max(3, Math.floor(A.w / 124)), 6); if (n === made) return; made = n; list = all.slice(0, n); const tall = all.find((l) => l.h > 100); if (tall && !list.includes(tall)) list[n - 1] = tall; ol.replaceChildren(...list.map((l) => { const li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span'); b.textContent = nameOf(l.rocket); s.textContent = `${num(l.h)} m, ${['second', 'minute', 'hour', 'day'].includes(l.prec) ? short(l.t) : t.launches.nodate}`; li.append(b, s); return li; })); };
    const puffs = [], r = dice(5), cv0 = $('canvas', S.leg);
    const rocket = (g, l, x, y, k, lift) => {
      const H = l.h * k, D = Math.max(3.2, l.d * k), big = l.h > 100, nose = Math.min(H * .14, D * (big ? 1.6 : 1.9)), top = y - H - lift, bot = y - lift; const b = new Path2D(); b.moveTo(x - D / 2, bot); b.lineTo(x - D / 2, top + nose); b.quadraticCurveTo(x - D / 2, top + nose * .3, x, top); b.quadraticCurveTo(x + D / 2, top + nose * .3, x + D / 2, top + nose); b.lineTo(x + D / 2, bot); b.closePath(); g.fillStyle = C.bg; g.fill(b);
      g.save(); g.clip(b); g.strokeStyle = C.ink; g.lineWidth = 1; for (let q = 0; q < D; q += 2.1) { const z = q / D, s = z ** 1.5; if (s < .1) continue; g.globalAlpha = s * .95; g.beginPath(); g.moveTo(x - D / 2 + q, top); g.lineTo(x - D / 2 + q, bot); g.stroke(); } g.restore(); g.lineWidth = 1.5; g.strokeStyle = C.ink; g.stroke(b);
      g.beginPath(); for (const f of big ? [.42] : [.3, .78]) { g.moveTo(x - D / 2, top + H * f); g.lineTo(x + D / 2, top + H * f); } g.stroke();
      g.fillStyle = C.ink; path(g, [[x - D / 2, bot], [x - D / 2 - D * .16, bot + 3], [x + D / 2 + D * .16, bot + 3], [x + D / 2, bot]]); g.fill(); if (big) { for (const s of [-1, 1]) { path(g, [[x + s * D / 2, top + H * .07], [x + s * D * .86, top + H * .1], [x + s * D * .86, top + H * .14], [x + s * D / 2, top + H * .15]]); g.fill(); } }
    };
    return (g, { w, h, A, dt, age }) => {
      const base = A.h - 62, max = Math.max(...list.map((l) => l.h)), k = (base - 46) / max, gut = A.wide ? 20 : 34, step = (A.w - gut) / list.length; g.strokeStyle = C.line; g.lineWidth = 1; // heights every 20 m
      for (let m = 20; m <= max + 4; m += 20) { g.beginPath(); g.setLineDash([2, 5]); g.moveTo(A.x + 44, base - m * k); g.lineTo(A.x + A.w, base - m * k); g.stroke(); g.setLineDash([]); label(g, `${m} m`, A.x + 38, base - m * k, { a: 'right', c: C.dim, s: 12.5 }); }
      g.strokeStyle = C.ink; g.beginPath(); g.moveTo(A.wide ? A.x : 0, base + 3.5); g.lineTo(w, base + 3.5); g.stroke();
      list.forEach((l, i) => { const x = A.x + gut + step * (i + .5), p = ease((age - i * 130) / 900); g.globalAlpha = p; rocket(g, l, x, base, k, 0); g.globalAlpha = 1; const li = ol.children[i]; if (li) { li.style.left = `${x}px`; li.style.top = `${A.h - 48 + cv0.offsetTop}px`; li.style.width = `${Math.min(132, step - 4)}px`; } });
      // cold gas around the first one
      const x0 = A.x + gut + step * .5; if (!calm()) { if (r() < dt / 70) puffs.push({ x: x0, y: base, vx: (r() - .5) * .022, r: 1, a: 0 }); for (const q of puffs) { q.a += dt; q.x += q.vx * dt; q.y -= dt * .004; q.r += dt * .0028; } while (puffs[0]?.a > 2600) puffs.shift(); g.strokeStyle = C.ink; for (const q of puffs) { g.globalAlpha = .7 * (1 - q.a / 2600); g.beginPath(); g.arc(q.x, q.y, q.r, Math.PI, TAU); g.stroke(); } g.globalAlpha = 1; }
      const px = A.x + gut + step, H = 1.8 * k; g.fillStyle = C.ink; if (H > 2) { g.fillRect(px - H * .13, base - H * .8, H * .26, H * .8 + 3); dot(g, px, base - H * .9, H * .12); }
    };
  });

  /* ---------- 90 km: the shower of these days ---------- */
  // number of the name, Sun's longitude at the peak, radiant, meteors an hour, days of activity before and after (IMO calendar 2027)
  const SHOWERS = [[0, 283.15, 230, 49, 80, 6, 9], [1, 32.32, 271, 34, 18, 8, 8], [2, 45.5, 338, -1, 50, 17, 22], [3, 128, 340, -16, 25, 19, 23], [4, 140, 48, 58, 110, 27, 11], [5, 208, 95, 16, 20, 19, 17], [6, 235.27, 152, 22, 15, 12, 12], [7, 262.2, 112, 33, 150, 10, 6], [8, 270.7, 217, 76, 10, 5, 4]];
  scene('meteors', async (S) => {
    const [st, ln] = await Promise.all([stars(), lines()]), now = Date.now(), y2000 = (ms) => (ms - Date.UTC(2000, 0, 1, 12)) / (365.25 * DAY) * .01397;
    const peak = (s, from) => { let q = from; for (let k = 0; k < 7; k++) q += (mod(s[1] - (sun(q).lon - y2000(q)) + 180) - 180) / 360 * 365.2564 * DAY; return q; };
    const all = SHOWERS.map((s) => { let p = peak(s, now); if (p + s[6] * DAY < now) p = peak(s, p + 365.2564 * DAY); return { s, p, on: now > p - s[5] * DAY }; }).sort((a, b) => a.p - b.p), cur = all.filter((a) => a.on).sort((a, b) => b.s[4] - a.s[4])[0] ?? all[0], nxt = all.find((a) => a !== cur && a.p > now);
    const box = $('[data-v="showers"]'), row = (h, a) => { const q = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd'), b = document.createElement('b'), s = document.createElement('span'); dt.textContent = h; b.textContent = t.meteors.names[a.s[0]]; s.textContent = `${fill(t.meteors.peak, { d: day(a.p) })}, ${fill(t.meteors.rate, { n: a.s[4] })}`; dd.append(b, s); q.append(dt, dd); return q; };
    box.replaceChildren(row(cur.on ? t.meteors.now : t.meteors.next, cur), ...(nxt ? [row(t.meteors.next, nxt)] : [])); box.hidden = false;
    const [, , ra, de, rate] = cur.s, c0 = Math.cos(de * R), s0 = Math.sin(de * R), proj = (a, d) => { const x = (a - ra) * R, q = s0 * Math.sin(d * R) + c0 * Math.cos(d * R) * Math.cos(x); return q < .25 ? null : [-Math.cos(d * R) * Math.sin(x) / q, -(c0 * Math.sin(d * R) - s0 * Math.cos(d * R) * Math.cos(x)) / q]; };
    const pts = []; for (let i = 0; i < st.n && st.m[i] < 5.6; i++) { const p = proj(st.ra[i], st.de[i]); if (p) pts.push([...p, st.m[i]]); } const segs = ln.map((l) => { const q = []; for (let i = 0; i < l.length; i += 2) q.push(proj(l[i], l[i + 1])); return q; }).filter((l) => l.every(Boolean));
    let next = 500; const fly = [], r = dice(Math.floor(now / 1000));
    return (g, { w, h, A, dt, age }) => {
      const cx = A.x + A.w * .5, cy = A.h * .52, k = Math.max(A.w, A.h) * (A.wide ? 1.05 : 1.25);
      g.strokeStyle = C.blue; g.globalAlpha = .55; g.lineWidth = 1; g.beginPath(); for (const l of segs) l.forEach((p, i) => (i ? g.lineTo(cx + p[0] * k, cy + p[1] * k) : g.moveTo(cx + p[0] * k, cy + p[1] * k))); g.stroke();
      g.fillStyle = C.ink; for (const p of pts) { const x = cx + p[0] * k, y = cy + p[1] * k; if (x < -5 || x > w + 5 || y < -5 || y > h + 5) continue; g.globalAlpha = p[2] > 4.5 ? .6 : 1; dot(g, x, y, size(p[2], 1.1)); } g.globalAlpha = 1;
      if (!calm()) { next -= dt; if (next < 0) { next = -Math.log(1 - r() * .98) * 6e4 / rate; const a = r() * TAU, d = .06 + r() * .34; fly.push({ a, d, len: .07 + .55 * d * (.6 + r() * .6), b: .5 + r() * .5, t: 0, life: 420 + r() * 420 }); } }
      else if (!fly.length) for (let i = 0; i < 9; i++) fly.push({ a: i * 2.4 + .4, d: .1 + (i % 4) * .09, len: .13 + (i % 3) * .06, b: .9, t: 300, life: 600 });
      for (const m of fly) { m.t += calm() ? 0 : dt; const p = m.t / m.life, head = m.d + m.len * ease(p), tail = Math.max(m.d, head - m.len * .8), f = p < 1 ? 1 : 1 - (p - 1) / 1.6; if (f <= 0) continue; const c = Math.cos(m.a), s = Math.sin(m.a), gr = g.createLinearGradient(cx + c * tail * k, cy + s * tail * k, cx + c * head * k, cy + s * head * k); gr.addColorStop(0, `${C.ink}00`); gr.addColorStop(1, C.ink); g.strokeStyle = gr; g.globalAlpha = f * m.b; g.lineWidth = 2.2 * m.b * f + .5; g.beginPath(); g.moveTo(cx + c * tail * k, cy + s * tail * k); g.lineTo(cx + c * head * k, cy + s * head * k); g.stroke(); } if (!calm()) while (fly[0] && fly[0].t > fly[0].life * 2.6) fly.shift(); g.globalAlpha = 1;
      g.strokeStyle = C.now; g.lineWidth = 2; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.beginPath(); g.moveTo(cx + Math.cos(a) * 9, cy + Math.sin(a) * 9); g.lineTo(cx + Math.cos(a) * 19, cy + Math.sin(a) * 19); g.stroke(); } thin(g, S, w, h, .8); label(g, t.meteors.names[cur.s[0]], cx + 24, cy + 1, { w: 600, s: 15 });
    };
  });

  /* ---------- 400 km: where the stations are ---------- */
  const tele = once(async () => unzip(await bytes(`${W.live}telescopes.json.gz`).catch(() => bytes(`${W.files}/orbit/telescopes-snapshot.json.gz`))));
  const places = once(async () => { const d = await json(`${W.files}/orbit/places-v1.json`), n = new Int16Array(d.w * d.h); let i = 0; for (let k = 0; k < d.runs.length; k += 2) { n.fill(d.runs[k], i, i + d.runs[k + 1]); i += d.runs[k + 1]; } const l = ['en', 'pl', 'de'].indexOf(lang); return (lat, lon) => { const v = d.names[n[Math.min(d.h - 1, Math.floor((90 - lat) / 180 * d.h)) * d.w + Math.floor(mod(lon + 180) / 360 * d.w)]]; if (Array.isArray(v)) return v[l] ?? ''; try { return v ? region.of(v) : ''; } catch { return ''; } }; }); // countries come as ISO codes
  const region = new Intl.DisplayNames([lang], { type: 'region' });
  const iss = once(async () => satellites((await tele()).gp).find((o) => o.id === 25544)), say = { over: '', crew: '' };
  Promise.all([iss(), places().catch(() => null), tele(), home().catch(() => ({}))]).then(([o, where, d, h]) => {
    if (!o) return; const c = d.iss ?? h.iss, crew = c && Date.now() - c.at < 14 * DAY ? (Array.isArray(c.crew) ? c.crew.length : c.crew) : 0, p = $('[data-v="over"]'), fresh = Date.now() - o.t < 12 * DAY; if (!fresh) return;
    const tell = () => { if (document.hidden) return; const q = Date.now(), b = below(place(o, q), q), s = `${num(b.km)} km`; heights.station = b.km; put('station-km', s); put('station-stop', s); const at = where?.(b.lat, b.lon) ?? ''; if (p.dataset.s !== at) { p.dataset.s = at; p.replaceChildren(); if (at) { const [a, z] = t.station.over.split('{p}'), e = document.createElement('b'); e.textContent = at; p.append(a, e, z); } if (crew) { const s2 = document.createElement('small'); s2.textContent = many(t.station.crew, crew); p.append(s2); } p.hidden = !p.textContent; } };
    tell(); setInterval(tell, 1000);
  }).catch((e) => console.warn(e));
  scene('station', async (S) => {
    const [is, d] = await Promise.all([land(), tele()]), sats = satellites(d.gp), pick = [[25544, 'ISS'], [48274, 'Tiangong'], [20580, 'Hubble']].map(([id, name]) => ({ o: sats.find((s) => s.id === id), name })).filter((x) => x.o && Date.now() - x.o.t < 12 * DAY); let layer = null, key = '', mid = null;
    return (g, { w, h, A, age, now }) => {
      const W1 = Math.max(w + 8, A.h * 1.72), H1 = W1 * .435, y0 = (A.h - H1) / 2 + (A.wide ? 16 : 0), LAT = 78, main0 = pick[0] ? below(place(pick[0].o, now), now).lon : 19; if (mid === null || Math.abs(mod(main0 - mid + 180) - 180) > 40) mid = main0 + 12; // the station starts in the middle of the free part
      const cx = A.x + A.w * .45, X = (lon) => mod(cx + (lon - mid) / 360 * W1, W1), Y = (lat) => y0 + (LAT - lat) / (LAT + 62) * H1;
      const id = [w, h, C.ink, C.bg, mid, Math.floor(now / 6e4)].join(); // the dotted map is drawn once a minute
      if (id !== key) {
        key = id; const q = g.getTransform().a; layer = document.createElement('canvas'); layer.width = Math.round(w * q); layer.height = Math.round(h * q); const l = layer.getContext('2d'); l.scale(q, q); const p = sun(now), [ra, de] = equatorial(p.lon, 0, now), sl = ra - gmst(now), gap = A.wide ? 8 : 5, n = Math.round(W1 / gap);
        for (let j = 0; j * gap < H1; j++) for (let i = 0; i < n; i++) { const lon = (i + (j % 2) / 2) / n * 360 - 180, lat = LAT - j * gap / H1 * (LAT + 62); const up = Math.sin(lat * R) * Math.sin(de * R) + Math.cos(lat * R) * Math.cos(de * R) * Math.cos((lon - sl) * R), dl = smooth(-.1, .15, up), v = is(lat, lon); const light = is(lat, lon, 1); if (v < .5) { if (dl > .5) { l.globalAlpha = .28 * dl; l.fillStyle = C.blue; dot(l, X(lon), Y(lat), gap * .11); } continue; } l.globalAlpha = 1; if (dl < .4 && light > .22) { l.fillStyle = C.now; dot(l, X(lon), Y(lat), gap * (.16 + .2 * light)); } else { l.fillStyle = C.ink; l.globalAlpha = .34 + .56 * dl; dot(l, X(lon), Y(lat), gap * (.15 + .21 * dl)); } }
      }
      g.drawImage(layer, 0, 0, w, h);
      const tags = []; pick.forEach(({ o, name }, i) => { if (i === 1) thin(g, S, w, h, .86); const P = TAU / o.n, main = !i, reach = Math.max(.02, ease(age / 1600)), track = (a, b, dash) => { g.setLineDash(dash); g.beginPath(); let lo = null, x = 0; for (let q = a; (b > a ? q <= b : q >= b); q += Math.sign(b - a) * P / 120) { const e = below(place(o, now + q), now + q); x = X(e.lon); if (lo === null || Math.abs(x - lo) > W1 / 2) g.moveTo(x, Y(e.lat)); else g.lineTo(x, Y(e.lat)); lo = x; } g.stroke(); };
        if (main) { for (const [c, lw] of [[C.bg, 5], [C.dark ? C.now : C.ink, 2]]) { g.strokeStyle = c; g.lineWidth = lw; track(0, -P * reach, []); g.globalAlpha = c === C.bg ? 0 : .8; track(0, P * reach, [2, 6]); g.globalAlpha = 1; } g.setLineDash([]); }
        const e = below(place(o, now), now), x = X(e.lon), y = Y(e.lat); if (main && !calm()) { const q = age / 1800 % 1; g.strokeStyle = C.dark ? C.now : C.ink; g.globalAlpha = 1 - q; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 7 + q * 20, 0, TAU); g.stroke(); g.globalAlpha = 1; }
        g.fillStyle = C.bg; dot(g, x, y, main ? 9.5 : 6.5); g.fillStyle = main ? C.now : C.ink; dot(g, x, y, main ? 7 : 4); if (main && !C.dark) { g.strokeStyle = C.ink; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.stroke(); } const end = x > (A.wide ? A.x + A.w : w) - 70, near = !main && tags.some((p) => Math.abs(p[0] - x) < 110 && Math.abs(p[1] - y) < 26); tags.push([x, y - (main ? 14 : 0)]); label(g, name, x + (end ? -14 : 14), y - (main ? 14 : 0) + (near ? 20 : 0), { a: end ? 'right' : 'left', w: main ? 650 : 500, s: main ? 16 : 13.5 });
      });
    };
  });

  /* ---------- up to 36 000 km: all objects by their height ---------- */
  scene('orbit', async (S) => {
    S.still = true; const d = await orbits(), N = 10, alt = new Float32Array(d.n), cat = new Uint8Array(d.n), counts = Array(N).fill(0), dt = (Date.now() - d.t0) / 1000;
    for (let i = 0; i < d.n; i++) { const k = i * 8, a = d.f[k], e = d.f[k + 1], M = d.f[k + 6] + d.f[k + 7] * dt; let E = M + e * Math.sin(M); for (let j = 0; j < 6; j++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); alt[i] = (a * (1 - e * Math.cos(E)) - 1) * 6378.137; cat[i] = d.f[k + 3]; counts[cat[i]]++; }
    const box = $('[data-v="cats"]'); let sel = -1, from = -1, mix = 1; const keys = t.orbit.cats.map((n, i) => { const li = document.createElement('li'), b = document.createElement('button'), c = document.createElement('b'); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); c.textContent = num(counts[i]); b.append(n, ' ', c); b.onclick = () => { sel = sel === i ? -1 : i; keys.forEach((q, j) => q.setAttribute('aria-pressed', String(j === sel))); layer = null; S.dirty(); }; li.append(b); return b; }); box.replaceChildren(...keys.map((b) => b.parentElement)); box.hidden = false;
    let layer = null, key = ''; const LO = Math.log10(190), HI = Math.log10(46000), order = [...Array(d.n).keys()].sort((a, b) => (cat[b] > 6) - (cat[a] > 6) || cat[b] - cat[a]), r = dice(4), shake = Float32Array.from({ length: d.n * 2 }, () => r() - .5);
    return (g, { w, h, A, age }) => {
      const base = A.h - 34, top = A.wide ? 96 : 14, x0 = A.x + (A.wide ? 40 : 42), x1 = A.wide ? w - 60 : w - 16, X = (km) => x0 + (Math.log10(km) - LO) / (HI - LO) * (x1 - x0), Y = (i) => base - 8 - i / 112 * (base - top - 8), id = [w, h, C.ink, C.bg, sel].join();
      if (!layer || id !== key) {
        key = id; const q = g.getTransform().a; layer = document.createElement('canvas'); layer.width = Math.round(w * q); layer.height = Math.round(h * q); const l = layer.getContext('2d'); l.scale(q, q); const s = A.wide ? 1.5 : 1.15;
        for (const i of order) { const c = cat[i], on = sel < 0 || c === sel; l.globalAlpha = on ? (sel >= 0 ? .95 : c === 0 ? 1 : c === 1 ? .5 : c > 6 ? .42 : .8) : .1; l.fillStyle = sel >= 0 && on ? (C.dark ? C.now : C.ink) : c === 1 ? C.blue : c === 0 ? C.now : c > 6 ? C.dim : C.ink; const z = c === 0 ? 4 : sel >= 0 && on ? s + .5 : s; l.fillRect(X(Math.max(191, alt[i])) + shake[i * 2] * 2.4 - z / 2, Y(d.f[i * 8 + 2] / R) + shake[i * 2 + 1] * 2.4 - z / 2, z, z); }
        l.globalAlpha = 1; l.strokeStyle = C.ink; l.lineWidth = 1; l.beginPath(); l.moveTo(x0, top); l.lineTo(x0, base); l.lineTo(x1, base); l.stroke();
        for (const m of A.wide ? [200, 500, 1000, 2000, 5000, 10000, 35786] : [200, 1000, 5000, 35786]) { const x = X(m); l.beginPath(); l.moveTo(x, base); l.lineTo(x, base + 7); l.stroke(); label(l, `${num(m)} km`, x, base + 18, { a: x > x1 - 40 ? 'right' : x < x0 + 10 ? 'left' : 'center', c: C.dim, s: 13 }); }
        for (const a of [0, 30, 60, 90]) { l.beginPath(); l.moveTo(x0 - 6, Y(a)); l.lineTo(x0, Y(a)); l.stroke(); label(l, `${a}°`, x0 - 10, Y(a), { a: 'right', c: C.dim, s: 13 }); }
        const M = t.orbit.marks; if (A.wide) { label(l, M[0], X(2300), Y(96), { s: 14 }); label(l, M[1], X(17500), Y(70), { s: 14, a: 'right' }); label(l, M[2], X(31000), Y(7), { s: 14, a: 'right' }); label(l, 'Starlink', X(640), Y(47.5), { s: 14, c: C.blue }); }
      }
      const p = ease(age / 1800); g.save(); g.beginPath(); g.rect(0, 0, x0 - 40 + (w - x0 + 40) * p, h); g.clip(); g.drawImage(layer, 0, 0, w, h); g.restore();
    };
  });

  /* ---------- the Moon as it is today ---------- */
  scene('moon', async (S) => {
    const img = await picture(W.f.moon), c = document.createElement('canvas'), n = 512; c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); const px = x.getImageData(0, 0, n, n).data; let layer = null, key = ''; S.still = true;
    { const m = moon(Date.now()), p = $('[data-v="moon"]'), up = m.phase < 180, a = nextPhase(180, Date.now()), b = nextPhase(0, Date.now()), l1 = document.createElement('b'), s = document.createElement('small'); l1.textContent = fill(t.moon.lit, { n: Math.round(m.lit * 100) }); s.textContent = (a < b ? [[t.moon.full, a], [t.moon.new, b]] : [[t.moon.new, b], [t.moon.full, a]]).map(([q, d]) => fill(q, { d: day(d) })).join('. '); p.replaceChildren(l1, `, ${up ? t.moon.up : t.moon.down}`, s); p.hidden = false; }
    return (g, { w, h, A, age, now }) => {
      const r = A.wide ? Math.min(A.w * .46, h * .46) : Math.min(w * .42, A.h * .47), cx = A.x + A.w * (A.wide ? .54 : .5), cy = A.wide ? h * .5 : A.h * .5, q = g.getTransform().a, D = Math.round(r * 2 * q), m = moon(now), id = [D, C.ink, C.bg, Math.round(m.phase * 4)].join();
      if (id !== key) { // hatching: each row of the engraving is as thick as the light needs
        key = id; layer = document.createElement('canvas'); layer.width = layer.height = D; const l = layer.getContext('2d'), o = l.createImageData(D, D), ink = X.rgb(C.ink).map((v) => v * 255), rows = Math.round(r * 2 / 3.1), a = m.phase * R, sx = Math.sin(a), sz = -Math.cos(a), cosT = Math.cos(-.35), sinT = Math.sin(-.35);
        for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) { const u = (i + .5) / D * 2 - 1, v = 1 - (j + .5) / D * 2, rr = u * u + v * v; if (rr > 1) continue; const z = Math.sqrt(1 - rr), s = u * sx + z * sz, k = (Math.floor((1 - v) / 2 * n) * n + Math.floor((u + 1) / 2 * n)) * 4, tex = px[k] / 255, lit = clamp(s * 2.6 + .02) ** .8; // lines follow slanted circles of the ball
          const y = v * cosT + z * sinT * .55, f = Math.abs(mod(y * rows / 2, 1) - .5) * 2, tone = C.dark ? lit * (.16 + .84 * tex ** 1.25) : 1 - lit * (.2 + .8 * tex ** .8), w1 = tone + (C.dark ? 0 : clamp(1 - lit * 9) * 1.2), e = Math.min(.5, rows / D * 1.3), cov = clamp((f - (1 - w1)) / e + .5) * clamp(w1 * 12) * clamp((1 - Math.sqrt(rr)) * r * q), K = (j * D + i) * 4; o.data[K] = ink[0]; o.data[K + 1] = ink[1]; o.data[K + 2] = ink[2]; o.data[K + 3] = 255 * cov; }
        l.putImageData(o, 0, 0);
      }
      const p = ease(age / 1400); g.globalAlpha = p; g.drawImage(layer, cx - r, cy - r, r * 2, r * 2); g.strokeStyle = C.dim; g.lineWidth = 1; g.globalAlpha = .7 * p; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); g.globalAlpha = 1;
    };
  });

  /* ---------- asteroids that pass by ---------- */
  const LD = 384400, passes = once(async () => { const d = await home(), now = Date.now(); return (d.near?.list ?? []).map(([name, at, km, v, H]) => ({ name, t: at, km, v, H })).filter((p) => p.t > now).sort((a, b) => a.t - b.t); });
  passes().then((l) => { const p = l[0]; if (!p) return; heights.small = p.km; put('small-km', dist(p.km)); put('small-stop', dist(p.km)); const what = $('#small .what'); $('span', what).textContent = p.name; what.hidden = false; const e = $('[data-v="pass"]'), b = document.createElement('b'); b.textContent = `${day(p.t)}, ${hour(p.t)}`; e.replaceChildren(b, `: ${p.km < LD ? t.small.near : fill(t.small.ld, { n: one(p.km / LD) })}, ${one(p.v)} km/s`); e.hidden = false; }).catch(() => {});
  scene('small', async () => {
    const list = (await passes()).filter((p) => p.t < Date.now() + 31 * DAY), r = dice(3), rows = list.map((p, i) => ({ ...p, a: (i * 137.5 + r() * 40) * R, s: i % 2 ? 1 : -1 })), t0 = Date.now(), SPAN = 30 * DAY, FILM = 30000;
    return (g, { w, h, A, age }) => {
      const cx = A.x + A.w * .5, cy = A.h * .5, far = Math.min(A.w, A.h) * (A.wide ? .485 : .49), k = far / 20, ph = calm() ? .12 : (age % FILM) / FILM, now = t0 + ph * SPAN; g.lineWidth = 1; // k: pixels in one distance of the Moon
      for (const d of [5, 10, 15, 20]) { g.strokeStyle = C.line; g.beginPath(); g.arc(cx, cy, d * k, 0, TAU); g.stroke(); } g.strokeStyle = C.ink; g.beginPath(); g.arc(cx, cy, k, 0, TAU); g.stroke(); g.fillStyle = C.ink; dot(g, cx, cy, 2.2); const m = moon(now).lon * R; dot(g, cx + Math.cos(m) * k, cy - Math.sin(m) * k, 2);
      label(g, t.small.moon, cx + k + 9, cy, { c: C.ink }); for (const d of [10, 20]) label(g, `${one(d * LD / 1e6)} ${t.units.mln}`, cx, cy + d * k - 12, { a: 'center', c: C.dim, s: 13 });
      let best = null; for (const p of rows) { const day_ = p.v * 86400 / LD * k, dd = (now - p.t) / DAY, q = dd * day_;  const nx = Math.cos(p.a), ny = Math.sin(p.a), dx = -ny * p.s, dy = nx * p.s, R0 = p.km / LD * k, at = (z) => [cx + nx * R0 + dx * z, cy + ny * R0 + dy * z], [x, y] = at(q), [a, b] = at(q - Math.max(40, day_ * 1.1)), gr = g.createLinearGradient(a, b, x, y), near = Math.abs(dd) < .9, col = near && C.dark ? C.now : C.ink; gr.addColorStop(0, `${col}00`); gr.addColorStop(1, col); const out = Math.hypot(x - cx, y - cy) / far; if (out > 1.02) continue; const fade = clamp((1.02 - out) * 12); g.globalAlpha = fade; g.strokeStyle = gr; g.lineWidth = near ? 2.2 : 1.3; g.beginPath(); g.moveTo(a, b); g.lineTo(x, y); g.stroke(); g.fillStyle = near ? C.now : C.ink; dot(g, x, y, near ? 4.5 : 2.4); if (near && !C.dark) { g.strokeStyle = C.ink; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, 4.5, 0, TAU); g.stroke(); } g.globalAlpha = 1; if (!best || Math.abs(dd) < best.d) best = { d: Math.abs(dd), x, y, p }; }
      if (best && best.d < 1) { g.globalAlpha = smooth(1, .7, best.d); const end = best.x > w - 150; label(g, best.p.name, best.x + (end ? -11 : 11), best.y - 8, { w: 600, a: end ? 'right' : 'left' }); label(g, dist(best.p.km), best.x + (end ? -11 : 11), best.y + 8, { c: C.dim, s: 13, a: end ? 'right' : 'left' }); g.globalAlpha = 1; }
      label(g, day(now), A.wide ? Math.max(cx - far, 72) : 18, A.wide ? cy - far + 10 : 16, { w: 600, s: 18 });
    };
  });

  /* ---------- planets today ---------- */
  const when = (p) => { const e = Math.abs(p.elong); return t.planets.when[e < 15 ? 3 : e > 150 ? 2 : p.elong > 0 ? 0 : 1]; };
  {
    const now = Date.now(), l = PLANETS.map((id, i) => ({ id, name: t.planets.names[i], ...fromEarth(id, now) })), near = l.reduce((a, b) => (a.au < b.au ? a : b)); heights.planets = near.au * AU; const s = dist(near.au * AU); put('planets-km', s); put('planets-stop', s); const what = $('#planets .what'); $('span', what).textContent = near.name; what.hidden = false;
    const tab = $('[data-v="planets"]'); tab.replaceChildren(...l.map((p) => { const tr = document.createElement('tr'), th = document.createElement('th'), a = document.createElement('td'), b = document.createElement('td'); th.scope = 'row'; th.textContent = p.name; a.textContent = dist(p.au * AU); b.textContent = when(p); tr.append(th, a, b); return tr; })); tab.hidden = false;
  }
  scene('planets', async () => {
    const ids = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'], names = [...t.planets.names]; names.splice(2, 0, t.planets.earth); const t0 = Date.now(), rings = ids.map((id) => orbit(id, t0, 160)), SZ = { mercury: 3, venus: 4.6, earth: 4.8, mars: 3.8, jupiter: 11, saturn: 9, uranus: 6.5, neptune: 6.5 };
    return (g, { w, h, A, age }) => {
      const tilt = A.wide ? .74 : .86, r0 = Math.min(A.w * (A.wide ? .47 : .46), A.h * .46 / tilt), cx = A.x + A.w * (A.wide ? .5 : .5), cy = A.h * .52, P = ([x, y]) => { const d = Math.hypot(x, y), k = r0 * (d / 30.4) ** .42 / d; return [cx + x * k, cy - y * k * tilt]; };
      // arrives from 60 days ago to today, then stands: these are today's places
      const back = (1 - ease(age / 2600)) * -200 * DAY, now = t0 + back; g.lineWidth = 1; rings.forEach((o, i) => { const q = o.map(P); path(g, q); g.closePath(); g.strokeStyle = ids[i] === 'earth' ? C.ink : C.line; g.stroke(); });
      for (let i = 0; i < 16; i++) { const a = i * TAU / 16 + (calm() ? 0 : age / 9000), l = i % 2 ? 15 : 19; g.strokeStyle = C.now; g.lineWidth = 1.8; g.beginPath(); g.moveTo(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11); g.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); g.stroke(); } g.fillStyle = C.now; dot(g, cx, cy, 8.5);
      ids.forEach((id, i) => { const p = planet(id, now), [x, y] = P(p), r = SZ[id] * (A.wide ? 1.15 : .9), T = 365.256 * rings[i].length; void T; g.strokeStyle = C.dark ? C.now : C.ink; g.lineWidth = 2; // the way of the last tenth of the orbit
        const per = [88, 225, 365, 687, 4333, 10759, 30687, 60190][i] * DAY, tr = []; for (let k = 0; k <= 14; k++) tr.push(P(planet(id, now - per * .1 * k / 14))); for (let k = 0; k < 14; k++) { g.globalAlpha = .75 * (1 - k / 14); g.beginPath(); g.moveTo(...tr[k]); g.lineTo(...tr[k + 1]); g.stroke(); } g.globalAlpha = 1;
        g.fillStyle = C.bg; dot(g, x, y, r + 2.5); g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.fillStyle = C.bg; g.fillRect(x - r, y - r, r * 2, r * 2); const a = Math.atan2(cy - y, cx - x); g.translate(x, y); g.rotate(a); g.fillStyle = C.ink; if (C.dark) g.fillRect(0, -r, r, r * 2); else g.fillRect(-r, -r, r, r * 2); if (r > 5) { g.strokeStyle = C.ink; g.lineWidth = .9; for (let q = -r; q < r; q += 2.4) { g.beginPath(); g.moveTo(C.dark ? -r : 0, q); g.lineTo(C.dark ? 0 : r, q); g.globalAlpha = .45; g.stroke(); } } g.restore(); g.globalAlpha = 1; g.strokeStyle = C.ink; g.lineWidth = 1.3; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); if (id === 'saturn') { g.beginPath(); g.ellipse(x, y, r * 1.95, r * .6, -.3, 0, TAU); g.stroke(); }
        const end = x > w - 78, small = i < 4, s = Math.sign(x - cx) || 1; if (A.wide || !small || id === 'earth') label(g, names[i], x + (end ? r + 4 : 0) + (end ? 0 : small ? s : 1) * (r + (id === 'saturn' ? 13 : 8)), y + (end ? r + 12 : 0), { a: end || (small && s < 0) ? 'right' : 'left', w: id === 'earth' ? 650 : 500, s: 14 }); });
    };
  });

  /* ---------- probes far behind Neptune ---------- */
  const NAMES = { 'voyager-1': 'Voyager 1', 'voyager-2': 'Voyager 2', 'pioneer-10': 'Pioneer 10', 'pioneer-11': 'Pioneer 11', 'new-horizons': 'New Horizons' };
  const probes = once(async () => (await json(W.f.probes)).map((o) => ({ ...o, name: NAMES[o.id], at(ms) { const d = ms / DAY, p = o.p; let i = 0; while (i + 7 < p.length && p[i + 4] <= d) i += 4; const k = clamp((d - p[i]) / (p[i + 4] - p[i]), 0, 1.5); return [1, 2, 3].map((q) => p[i + q] + (p[i + 4 + q] - p[i + q]) * k); } })));
  const voyager = (l, ms) => { const p = l.find((o) => o.id === 'voyager-1').at(ms), e = planet('earth', ms); return Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]) * AU; };
  probes().then((l) => {
    const km = voyager(l, Date.now()), s = dist(km); heights.probes = km; put('probes-km', s); put('probes-stop', s); const p = $('[data-v="light"]'), b = document.createElement('b'), sm = document.createElement('small'), min = Math.round(km / 299792.458 / 60); sm.textContent = fill(t.probes.light, { h: Math.floor(min / 60), m: min % 60 }); p.replaceChildren('Voyager 1: ', b, sm); p.hidden = false;
    // between two exact places the distance grows evenly; here the page counts kilometres
    const t0 = Date.now(), v = (voyager(l, t0 + 36e5) - km) / 36e5, tell = () => { if (!document.hidden) b.textContent = `${num(Math.round(km + v * (Date.now() - t0)))} km`; }; tell(); if (!calm()) setInterval(tell, 250);
  }).catch((e) => console.warn(e));
  scene('probes', async () => {
    const list = await probes(), now = Date.now(), ring = orbit('neptune', now, 90);
    return (g, { w, h, A, age }) => {
      // the five flights fill a box of about 250 x 190 au: turn it so that the longest way lies flat
      const pos = list.map((o) => o.at(now)), xs = pos.map((p) => p[0]).concat(0), ys = pos.map((p) => p[1]).concat(0), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = A.wide ? 110 : 62, k = Math.min((A.w - pad * 1.9) / (x1 - x0), (A.h - pad * 1.1) / (y1 - y0)), cx = A.x + A.w / 2 - (x0 + x1) / 2 * k, cy = A.h / 2 + (y0 + y1) / 2 * k + (A.wide ? 14 : 0), P = (p) => [cx + p[0] * k, cy - p[1] * k], grow = ease(age / 3000);
      g.lineWidth = 1; for (const d of [50, 100, 150, 200]) { g.strokeStyle = C.line; g.beginPath(); g.arc(cx, cy, d * k, 0, TAU); g.stroke(); }
      g.strokeStyle = C.blue; path(g, ring.map(P)); g.closePath(); g.stroke(); g.globalAlpha = .16; g.fillStyle = C.blue; g.fill(); g.globalAlpha = 1; g.fillStyle = C.now; dot(g, cx, cy, 2.6);
      list.forEach((o, i) => { const d0 = o.p[0] * DAY, t1 = d0 + (now - d0) * grow, main = o.id === 'voyager-1', pts = []; for (let q = 0; q < o.p.length && o.p[q] * DAY < t1; q += 4) pts.push(P([o.p[q + 1], o.p[q + 2]])); const tip = P(o.at(t1)); pts.push(tip); g.strokeStyle = main ? (C.dark ? C.now : C.ink) : C.ink; g.globalAlpha = main ? 1 : .7; g.lineWidth = main ? 2.4 : 1.3; path(g, pts); g.stroke(); g.globalAlpha = 1; g.fillStyle = main ? C.now : C.ink; dot(g, ...tip, main ? 6 : 3.6); if (main && !C.dark) { g.strokeStyle = C.ink; g.lineWidth = 1.5; g.beginPath(); g.arc(...tip, 6, 0, TAU); g.stroke(); }
        if (grow > .8) { g.globalAlpha = smooth(.8, 1, grow); const low = !A.wide && o.id === 'pioneer-11'; if (low) { label(g, o.name, tip[0], tip[1] + 16, { a: 'center', s: 14 }); g.globalAlpha = 1; return; } const end = tip[0] > w - 110 || o.id === 'pioneer-11' || (main && !A.wide), e = planet('earth', now), p = o.at(now), km = Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]) * AU; label(g, o.name, tip[0] + (end ? -12 : 12), tip[1] - 8, { w: main ? 650 : 500, s: main ? 16 : 14, a: end ? 'right' : 'left' }); label(g, dist(km), tip[0] + (end ? -12 : 12), tip[1] + 9, { c: C.dim, s: 13, a: end ? 'right' : 'left' }); g.globalAlpha = 1; } });
      label(g, t.planets.names[6], cx + 30 * k + 6, cy + 16, { c: C.blue, s: 13 });
    };
  });

  /* ---------- the whole sky now ---------- */
  scene('sky', async (S) => {
    const [st, mw, ln] = await Promise.all([stars(), milky(), lines()]), P0 = { lat: 52.1, lon: 19.4 }; let key = '', layer = null; S.still = true;
    return (g, { w, h, A, age, now }) => {
      const r = Math.min(A.w * (A.wide ? .46 : .5) - (A.wide ? 0 : 30), A.h * .46), cx = A.x + A.w * .5, cy = A.h * (A.wide ? .53 : .5), q = g.getTransform().a, id = [w, h, C.ink, C.bg, Math.floor(now / 6e4)].join(), at = (ra, de) => { const [alt, az] = horizontal(ra, de, P0.lat, P0.lon, now), d = Math.tan((90 - alt) / 2 * R) * r; return [cx - d * Math.sin(az * R), cy - d * Math.cos(az * R), alt]; };
      if (id !== key) {
        key = id; layer = document.createElement('canvas'); layer.width = Math.round(w * q); layer.height = Math.round(h * q); const l = layer.getContext('2d'); l.scale(q, q); l.save(); l.beginPath(); l.arc(cx, cy, r, 0, TAU); l.clip();
        l.strokeStyle = C.line; l.lineWidth = 1; for (let a = 0; a < 12; a++) { l.beginPath(); l.moveTo(cx + Math.cos(a * 30 * R) * r * .2, cy + Math.sin(a * 30 * R) * r * .2); l.lineTo(cx + Math.cos(a * 30 * R) * r, cy + Math.sin(a * 30 * R) * r); l.stroke(); } for (const a of [30, 60]) { l.beginPath(); l.arc(cx, cy, Math.tan((90 - a) / 2 * R) * r, 0, TAU); l.stroke(); }
        l.fillStyle = C.blue; l.globalAlpha = .85; for (let i = 0; i < mw.n; i++) { const p = at(mw.ra[i], mw.de[i]); if (p[2] > 0) dot(l, p[0], p[1], .95); } l.globalAlpha = 1;
        l.strokeStyle = C.blue; l.beginPath(); for (const a of ln) for (let i = 0; i < a.length; i += 2) { const p = at(a[i], a[i + 1]); if (p[2] < -25) continue; if (i && Math.hypot(p[0] - l.px, p[1] - l.py) < r) l.lineTo(p[0], p[1]); else l.moveTo(p[0], p[1]); l.px = p[0]; l.py = p[1]; } l.stroke();
        l.fillStyle = C.ink; for (let i = 0; i < st.n && st.m[i] < (A.wide ? 5.3 : 4.8); i++) { const p = at(st.ra[i], st.de[i]); if (p[2] < 0) continue; const s = size(st.m[i], A.wide ? 1.3 : 1); l.fillStyle = C.bg; if (s > 1.6) dot(l, p[0], p[1], s + 1.4); l.fillStyle = C.ink; dot(l, p[0], p[1], s); }
        l.restore(); const mo = moon(now), su = sun(now), things = [...PLANETS.slice(0, 5).map((id_, i) => { const p = fromEarth(id_, now); return [...equatorial(p.lon, p.lat, now), t.planets.names[i], 4.6]; }), [...equatorial(mo.lon, mo.lat, now), t.sky.moon, 8], [...equatorial(su.lon, 0, now), t.sky.sun, 10]];
        for (const [ra, de, name, s] of things) { const p = at(ra, de); if (p[2] < 0) continue; l.fillStyle = C.bg; dot(l, p[0], p[1], s + 2.5); l.fillStyle = C.now; dot(l, p[0], p[1], s); if (!C.dark) { l.strokeStyle = C.ink; l.lineWidth = 1.2; l.beginPath(); l.arc(p[0], p[1], s, 0, TAU); l.stroke(); } const e = p[0] > cx + r * .55 || things.some((u) => { const z = at(u[0], u[1]); return u[2] !== name && z[2] > 0 && Math.abs(z[1] - p[1]) < 18 && z[0] > p[0] && z[0] - p[0] < 80; }); label(l, name, p[0] + (e ? -s - 7 : s + 7), p[1], { w: 600, s: 14, a: e ? 'right' : 'left' }); }
        l.strokeStyle = C.ink; l.lineWidth = 1.6; l.beginPath(); l.arc(cx, cy, r, 0, TAU); l.stroke(); l.lineWidth = 1; for (let a = 0; a < 360; a += 5) { const n = a % 30 ? 4 : 9; l.beginPath(); l.moveTo(cx + Math.cos(a * R) * r, cy + Math.sin(a * R) * r); l.lineTo(cx + Math.cos(a * R) * (r + n), cy + Math.sin(a * R) * (r + n)); l.stroke(); } const side = t.sky.side, o = r + 18; [[0, -o], [-o, 0], [0, o], [o, 0]].forEach(([x, y], i) => label(l, side[i], cx + x, cy + y, { a: 'center', w: 650, s: 15 }));
      }
      const p = ease(age / 1500); g.save(); g.globalAlpha = p; g.translate(cx, cy); g.rotate((1 - p) * -.5); g.translate(-cx, -cy); g.drawImage(layer, 0, 0, w, h); g.restore();
    };
  });

  /* ---------- photo before and after ---------- */
  const ba = $('.ba'), slide = $('input', ba); slide.addEventListener('input', () => ba.style.setProperty('--x', `${slide.value}%`));
  X.ask();
}
