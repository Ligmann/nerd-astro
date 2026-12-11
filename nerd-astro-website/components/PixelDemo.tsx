'use client';
import { useEffect, useMemo, useState } from 'react';
import { reducedMotion, useInView } from './useInView';

const W = 18, H = 11;
const HOT = [[3, 2], [14, 1], [6, 8], [12, 6], [16, 9], [2, 6]];
const STAR = [11, 4];   // centre of a 3x3 star

/** Sensor crop: a scan line passes, single hot pixels get flagged and repaired, the star stays as it is. Loops. */
export default function PixelDemo({ labels }: { labels: { scan: string; hot: string; star: string; fixed: string } }) {
  const [ref, seen] = useInView<HTMLDivElement>(0.4);
  const [phase, setPhase] = useState(0);   // 0 idle, 1 scanning, 2 flagged, 3 fixed
  useEffect(() => {
    if (!seen) return;
    if (reducedMotion()) { setPhase(3); return; }
    const seq = [[1, 600], [2, 2600], [3, 4200], [0, 7200]] as const;
    let timers: ReturnType<typeof setTimeout>[] = [];
    const loop = () => {
      timers = seq.map(([p, t]) => setTimeout(() => setPhase(p), t));
      timers.push(setTimeout(loop, 8200));
    };
    loop();
    return () => timers.forEach(clearTimeout);
  }, [seen]);

  const cells = useMemo(() => {
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    return Array.from({ length: W * H }, (_, i) => {
      const x = i % W, y = Math.floor(i / W);
      const d = Math.hypot(x - STAR[0], y - STAR[1]);
      const star = d < 1.6 ? Math.round(255 * Math.exp(-d * d / 1.3)) : 0;
      const hot = HOT.some(([hx, hy]) => hx === x && hy === y);
      return { x, y, base: 28 + Math.round(rnd() * 18), star, hot };
    });
  }, []);

  const status = phase === 1 ? labels.scan : phase === 2 ? `${HOT.length} × ${labels.hot}` : phase === 3 ? labels.fixed : '';
  return (
    <div className="pixdemo" ref={ref}>
      <div className={`pixgrid pix--p${phase}`} style={{ gridTemplateColumns: `repeat(${W}, 1fr)` }}>
        {cells.map((c, i) => {
          const v = c.hot && phase < 3 ? 255 : Math.max(c.base, c.star);
          return <span key={i} className={c.hot ? 'px px--hot' : c.star > 60 ? 'px px--star' : 'px'}
                       style={{ background: `rgb(${v},${v},${Math.min(255, v + 10)})`, ['--d' as string]: `${(c.x * 40)}ms` }} />;
        })}
        <i className="pixscan" />
        <span className="pixtag pixtag--star" style={{ left: `${((STAR[0] + 2) / W) * 100}%`, top: `${((STAR[1] - 1) / H) * 100}%` }}>✓ {labels.star}</span>
      </div>
      <p className="pixstatus" aria-live="polite">{status}&nbsp;</p>
    </div>
  );
}
