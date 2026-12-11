'use client';
import { useEffect, useRef } from 'react';

/** Twinkling star field on a canvas. Sharp on Retina, pauses off-screen, one still frame for reduced motion. */
export default function Starfield({ density = 0.00018, meteors: withMeteors = true }: { density?: number; meteors?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let stars: { x: number; y: number; r: number; a: number; s: number; hue: number }[] = [];
    let w = 0, h = 0, raf = 0, visible = true;
    // shooting stars: one every few seconds, a short bright streak with a fading tail
    let meteors: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
    let nextMeteor = performance.now() + 1500 + Math.random() * 3000;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = c.clientWidth; h = c.clientHeight;
      c.width = w * dpr; c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(w * h * density);
      stars = Array.from({ length: n }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        r: Math.random() < 0.06 ? 1.1 + Math.random() * 0.9 : 0.3 + Math.random() * 0.7,
        a: Math.random() * Math.PI * 2, s: 0.4 + Math.random() * 1.4,
        hue: [210, 220, 40, 0, 200][Math.floor(Math.random() * 5)],
      }));
    };
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      for (const st of stars) {
        const tw = still ? 0.8 : 0.55 + 0.45 * Math.sin(st.a + (t / 1000) * st.s);
        ctx.globalAlpha = tw;
        ctx.fillStyle = `hsl(${st.hue} 80% ${st.hue === 0 ? 85 : 92}%)`;
        ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (!still && withMeteors && t > nextMeteor) {
        const a = Math.PI * (0.18 + Math.random() * 0.12), v = 9 + Math.random() * 6;
        meteors.push({ x: Math.random() * w * 0.9 + w * 0.1, y: Math.random() * h * 0.4, vx: -Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 });
        nextMeteor = t + 2500 + Math.random() * 5000;
      }
      meteors = meteors.filter((m) => m.life > 0);
      for (const m of meteors) {
        const tail = 14;
        const g = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * tail, m.y - m.vy * tail);
        g.addColorStop(0, `rgba(255,255,255,${0.9 * m.life})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - m.vx * tail, m.y - m.vy * tail); ctx.stroke();
        m.x += m.vx; m.y += m.vy; m.life -= 0.018;
      }
      if (!still && visible) raf = requestAnimationFrame(draw);
    };
    const ro = new ResizeObserver(() => { resize(); draw(performance.now()); });
    ro.observe(c);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible && !still) raf = requestAnimationFrame(draw);
    });
    io.observe(c);
    return () => { ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); };
  }, [density, withMeteors]);
  return <canvas ref={ref} className="starfield" aria-hidden="true" />;
}
