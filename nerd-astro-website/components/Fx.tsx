'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Page effects, re-armed on every client navigation (the layout itself does not re-render):
 * - .reveal elements fade/rise in when they enter the viewport
 * - [data-tilt] cards follow the cursor with a light spotlight and a small 3D tilt
 * - scroll progress bar (.progress)
 */
export default function Fx() {
  const pathname = usePathname();

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cleanups: (() => void)[] = [];

    // reveal
    const els = Array.from(document.querySelectorAll<HTMLElement>('.reveal:not(.in)'));
    if (still || !('IntersectionObserver' in window)) els.forEach((e) => e.classList.add('in'));
    else {
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
      const vh = window.innerHeight;
      for (const e of els) {
        const r = e.getBoundingClientRect();
        if (r.top < vh && r.bottom > 0) requestAnimationFrame(() => e.classList.add('in'));
        else io.observe(e);
      }
      cleanups.push(() => io.disconnect());
    }

    // tilt + spotlight (fine pointers only)
    if (!still && window.matchMedia('(pointer: fine)').matches) {
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-tilt]'))) {
        const move = (e: PointerEvent) => {
          const r = el.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
          el.style.setProperty('--mx', `${x * 100}%`);
          el.style.setProperty('--my', `${y * 100}%`);
          el.style.transform = `perspective(900px) rotateX(${(0.5 - y) * 5}deg) rotateY(${(x - 0.5) * 6}deg) translateY(-4px)`;
        };
        const leave = () => { el.style.transform = ''; };
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerleave', leave);
        cleanups.push(() => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); });
      }
    }

    // scroll progress + hero parallax
    const bar = document.querySelector<HTMLElement>('.progress');
    const par = Array.from(document.querySelectorAll<HTMLElement>('[data-parallax]'));
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        if (bar) bar.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
        if (!still) for (const p of par) p.style.translate = `0 ${window.scrollY * Number(p.dataset.parallax)}px`;
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    cleanups.push(() => window.removeEventListener('scroll', onScroll));

    return () => cleanups.forEach((f) => f());
  }, [pathname]);

  return <div className="progress" aria-hidden="true" />;
}
