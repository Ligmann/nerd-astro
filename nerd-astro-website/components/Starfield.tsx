'use client';
import { useEffect, useRef } from 'react';

/** Twinkling star field on a canvas. Sharp on Retina, pauses off-screen, one still frame for reduced motion. */
export default function Starfield({ density = 0.00018 }: { density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let stars: { x: number; y: number; r: number; a: number; s: number; hue: number }[] = [];
    let w = 0, h = 0, raf = 0, visible = true;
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
  }, [density]);
  return <canvas ref={ref} className="starfield" aria-hidden="true" />;
}
