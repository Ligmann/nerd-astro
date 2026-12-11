'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Starfield from './Starfield';
import { fmtClock, fmtDec, fmtRA, lst, moon } from '@/lib/sky';
import type { Lang } from '@/lib/site';

// Plate solution of hero.jpg (1800 x 1202), from two objects in the frame:
// M42 at px (870, 590) and the Horsehead at px (120, 990).
const IMG_W = 1800, IMG_H = 1202;
const A = { px: [870, 590], ra: 5.588, dec: -5.39 };
const B = { px: [120, 990], ra: 5.682, dec: -2.46 };
// pixel offset -> (east, north) in degrees, as a complex multiplication (rotation + scale)
const cosd = Math.cos((A.dec * Math.PI) / 180);
const sv = [(B.ra - A.ra) * 15 * cosd, B.dec - A.dec];
const pv = [B.px[0] - A.px[0], B.px[1] - A.px[1]];
const den = pv[0] ** 2 + pv[1] ** 2;
const K = [(sv[0] * pv[0] + sv[1] * pv[1]) / den, (sv[1] * pv[0] - sv[0] * pv[1]) / den];
function skyAt(px: number, py: number) {
  const dx = px - A.px[0], dy = py - A.px[1];
  const e = K[0] * dx - K[1] * dy, n = K[1] * dx + K[0] * dy;
  return { ra: A.ra + e / 15 / cosd, dec: A.dec + n };
}

const T = {
  en: { lst: 'Sidereal time', moon: 'Moon', target: 'Target', site: 'Site', hint: 'Move the eyepiece', fov: 'FOV' },
  pl: { lst: 'Czas gwiazdowy', moon: 'Księżyc', target: 'Cel', site: 'Miejsce', hint: 'Przesuń okular', fov: 'Pole' },
  de: { lst: 'Sternzeit', moon: 'Mond', target: 'Ziel', site: 'Ort', hint: 'Okular bewegen', fov: 'Feld' },
};

/**
 * Hero: a dark sky with an eyepiece that follows the pointer and shows the real photo through it.
 * Without a pointer (touch, idle) the eyepiece drifts on its own; scrolling opens it to the full frame.
 * The HUD shows live numbers: local sidereal time for Warsaw, the Moon phase, and the RA/Dec under the reticle.
 */
export default function Eyepiece({ img, lang, children }: { img: string; lang: Lang; children: ReactNode }) {
  const t = T[lang];
  const box = useRef<HTMLElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const radec = useRef<HTMLSpanElement>(null);
  const [clock, setClock] = useState('--:--:--');
  const [mn, setMn] = useState<{ lit: number; age: number } | null>(null);

  useEffect(() => {
    const tick = () => { const d = new Date(); setClock(fmtClock(lst(d, 21.01))); setMn(moon(d)); };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const el = box.current, l = lens.current, r = ring.current;
    if (!el || !l || !r) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fine = window.matchMedia('(pointer: fine)').matches;
    let w = el.clientWidth, h = el.clientHeight;
    // Photo layout, shared by both photo layers and the RA/Dec readout: cover the box, zoomed in a bit,
    // and shifted so that M42 sits right of the title on wide screens.
    const naked = el.querySelector<HTMLElement>('.eye__naked');
    let s = 1, ox = 0, oy = 0;
    const layout = () => {
      s = Math.max(w / IMG_W, h / IMG_H) * (w > 1000 ? 1.45 : 1.25);
      const iw = IMG_W * s, ih = IMG_H * s;
      const want = w > 1000 ? w * 0.72 : w <= 700 ? w * 0.5 : w * 0.6, wantY = w <= 700 ? 210 : h * (w > 1000 ? 0.48 : 0.34);
      ox = Math.min(0, Math.max(w - iw, want - A.px[0] * s));
      oy = Math.min(0, Math.max(h - ih, wantY - A.px[1] * s));
      for (const n of [l, naked]) if (n) { n.style.backgroundSize = `${iw}px ${ih}px`; n.style.backgroundPosition = `${ox}px ${oy}px`; }
    };
    // where the eyepiece rests: on M42, or on phones in the empty sky above the title
    const home = () => (w <= 700 ? [w * 0.55, 190] : [ox + A.px[0] * s, oy + A.px[1] * s]);
    layout();
    let [tx, ty] = home();
    let x = tx, y = ty, rad = 0, open = 0;
    let last = 0, raf = 0, visible = true;
    const t0 = performance.now();

    const place = () => {
      const base = w <= 700 ? Math.min(w * 0.27, 112) : Math.min(Math.max(w * 0.15, 110), 230, h * 0.25);
      const full = Math.hypot(w, h);
      const R = base + (full - base) * open;
      rad += (R - rad) * 0.18;
      l.style.setProperty('--ex', `${x}px`); l.style.setProperty('--ey', `${y}px`); l.style.setProperty('--er', `${rad}px`);
      r.style.transform = `translate(${x}px, ${y}px)`;
      r.style.setProperty('--er', `${rad}px`);
      r.style.opacity = String(Math.max(0, 1 - open * 2.2));
      // which sky position is under the reticle
      const sky = skyAt((x - ox) / s, (y - oy) / s);
      if (radec.current) radec.current.textContent = `RA ${fmtRA(sky.ra)}   Dec ${fmtDec(sky.dec)}`;
    };
    const frame = (now: number) => {
      if (!still && now - last > 2600) { // drift when nobody is steering
        const k = (now - t0) / 1000;
        const [hx, hy] = home();
        const ax = w <= 700 ? w * 0.18 : Math.min(w * 0.1, 160), ay = w <= 700 ? 30 : Math.min(h * 0.1, 110);
        tx = hx + ax * Math.sin(k * 0.23); ty = hy + ay * Math.sin(k * 0.37 + 1);
      }
      x += (tx - x) * (still ? 1 : 0.085); y += (ty - y) * (still ? 1 : 0.085);
      place();
      if (visible && !still) raf = requestAnimationFrame(frame);
    };
    const move = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      tx = e.clientX - b.left; ty = e.clientY - b.top; last = performance.now();
      if (still) { x = tx; y = ty; place(); }
    };
    const scroll = () => {
      open = Math.min(1, Math.max(0, window.scrollY / (h * 0.75)));
      if (still) { rad = 0; place(); }
    };
    const resize = () => { w = el.clientWidth; h = el.clientHeight; layout(); };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting; cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(frame);
    });
    io.observe(el);
    if (fine) el.addEventListener('pointermove', move);
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('resize', resize);
    scroll(); raf = requestAnimationFrame(frame);
    return () => {
      io.disconnect(); cancelAnimationFrame(raf);
      el.removeEventListener('pointermove', move);
      window.removeEventListener('scroll', scroll); window.removeEventListener('resize', resize);
    };
  }, []);

  const phase = mn ? (mn.age < 14.77 ? '↑' : '↓') : '';

  return (
    <section className="eye" ref={box}>
      <div className="eye__naked" style={{ backgroundImage: `url(${img})` }} aria-hidden="true" />
      <Starfield density={0.00014} />
      <div className="eye__lens" ref={lens} style={{ backgroundImage: `url(${img})` }} aria-hidden="true" />
      <div className="eye__ring" ref={ring} aria-hidden="true">
        <svg viewBox="-100 -100 200 200">
          <circle r="99" className="eye__c1" />
          <circle r="93" className="eye__c2" />
          {Array.from({ length: 72 }, (_, i) => {
            const a = (i * 5 * Math.PI) / 180, L = i % 6 === 0 ? 8 : 4;
            return <line key={i} x1={Math.cos(a) * 99} y1={Math.sin(a) * 99} x2={Math.cos(a) * (99 - L)} y2={Math.sin(a) * (99 - L)} />;
          })}
          <line x1="-70" y1="0" x2="-14" y2="0" /><line x1="14" y1="0" x2="70" y2="0" />
          <line x1="0" y1="-70" x2="0" y2="-14" /><line x1="0" y1="14" x2="0" y2="70" />
          <circle r="3" className="eye__dot" />
        </svg>
        <span className="eye__radec" ref={radec} />
      </div>

      <div className="eye__hud" aria-hidden="true">
        <dl>
          <div><dt>{t.lst}</dt><dd>{clock}</dd></div>
          <div><dt>{t.moon}</dt><dd>{mn ? `${Math.round(mn.lit * 100)}% ${phase}` : '--'}</dd></div>
          <div><dt>{t.target}</dt><dd>M42 · Orion</dd></div>
          <div><dt>{t.site}</dt><dd>52°14′N 21°01′E</dd></div>
        </dl>
        <span className="eye__hint">◎ {t.hint}</span>
      </div>

      {children}
    </section>
  );
}
