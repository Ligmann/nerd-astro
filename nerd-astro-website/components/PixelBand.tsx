/**
 * A band of square "pixels", like a sky survey mosaic: coloured tiles on the left fading into grey ones.
 * Deterministic (no Math.random), so server and client render the same markup.
 */
const COLS = ['#3b82f6', '#16a34a', '#a78bfa', '#f472b6', '#ef5a3c', '#22c3b5', '#60a5fa', '#4ade80'];

export default function PixelBand({ cols = 26, rows = 4, seed = 7, className = '' }: { cols?: number; rows?: number; seed?: number; className?: string }) {
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const cells: { x: number; y: number; c: string; d: number }[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const f = x / cols;
    const r = rnd();
    if (r > 0.62 + f * 0.1) continue;
    const coloured = rnd() > f * 1.15;
    cells.push({ x, y, c: coloured ? COLS[Math.floor(rnd() * COLS.length)] : 'var(--px-grey)', d: Math.round(rnd() * 4000) });
  }
  return (
    <div className={`pxband ${className}`} aria-hidden="true" style={{ ['--cols' as string]: cols, ['--rows' as string]: rows }}>
      {cells.map((p) => (
        <i key={`${p.x}-${p.y}`} style={{ gridColumn: p.x + 1, gridRow: p.y + 1, background: p.c, animationDelay: `${p.d}ms` }} />
      ))}
    </div>
  );
}
