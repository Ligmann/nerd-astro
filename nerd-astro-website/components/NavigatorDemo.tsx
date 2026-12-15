'use client';
import { useEffect, useRef, useState } from 'react';
import { reducedMotion, useInView } from './useInView';

/** Interactive demo of the Cockpit navigator: drag the rectangle on the thumbnail, wheel/buttons to zoom. */
export default function NavigatorDemo({ src, label }: { src: string; label: string }) {
  const [c, setC] = useState({ x: 0.5, y: 0.47 });   // view centre, 0..1
  const [zoom, setZoom] = useState(4);
  const thumb = useRef<HTMLDivElement>(null);
  const [box, seen] = useInView<HTMLDivElement>(0.4);
  const touched = useRef(false);
  // guided tour until the visitor takes over: slow loop around the nebula
  useEffect(() => {
    if (!seen || reducedMotion()) return;
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      if (touched.current) return;
      const a = ((t - t0) / 9000) * Math.PI * 2;
      setC({ x: 0.5 + Math.cos(a) * 0.16, y: 0.47 + Math.sin(a) * 0.12 });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [seen]);
  const vw = 1 / zoom, vh = 1 / zoom;
  const clamp = (v: number, half: number) => Math.max(half, Math.min(1 - half, v));
  const at = (clientX: number, clientY: number) => {
    const r = thumb.current?.getBoundingClientRect();
    if (!r) return;
    setC({ x: clamp((clientX - r.left) / r.width, vw / 2), y: clamp((clientY - r.top) / r.height, vh / 2) });
  };
  const setZ = (z: number) => {
    const nz = Math.max(1, Math.min(8, z));
    setZoom(nz);
    setC((p) => ({ x: clamp(p.x, 0.5 / nz), y: clamp(p.y, 0.5 / nz) }));
  };
  return (
    <div className="navdemo" ref={box} onPointerDown={() => { touched.current = true; }} onWheel={() => { touched.current = true; }}>
      <div className="navdemo__view" role="img" aria-label={label}
           style={{ backgroundImage: `url(${src})`, backgroundSize: `${zoom * 100}% ${zoom * 100}%`,
                    backgroundPosition: `${zoom === 1 ? 50 : ((c.x - vw / 2) / (1 - vw)) * 100}% ${zoom === 1 ? 50 : ((c.y - vh / 2) / (1 - vh)) * 100}%` }} />
      <div className="navdemo__panel">
        <div className="navdemo__thumb" ref={thumb} style={{ backgroundImage: `url(${src})` }}
             onPointerDown={(e) => { try { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* Safari can refuse */ } at(e.clientX, e.clientY); }}
             onPointerMove={(e) => { if (e.buttons) at(e.clientX, e.clientY); }}
             onWheel={(e) => setZ(zoom * (e.deltaY < 0 ? 1.25 : 0.8))}>
          <div className="navdemo__rect" style={{ left: `${(c.x - vw / 2) * 100}%`, top: `${(c.y - vh / 2) * 100}%`,
                                                   width: `${vw * 100}%`, height: `${vh * 100}%` }} />
        </div>
        <div className="navdemo__zoom">
          {[1, 2, 4, 8].map((z) => (
            <button key={z} type="button" aria-pressed={Math.abs(zoom - z) < 0.01} onClick={() => setZ(z)}>
              {z === 1 ? 'Fit' : `${z * 100}%`}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
