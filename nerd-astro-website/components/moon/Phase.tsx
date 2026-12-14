/** A small drawn Moon with the lit part. phase: 0 new, 180 full; south: seen from the southern hemisphere. */
export default function Phase({ phase, size = 28, south = false, red = false }: { phase: number; size?: number; south?: boolean; red?: boolean }) {
  const r = 14, k = Math.cos(phase * Math.PI / 180), wax = phase < 180;
  // the lit limb is a half circle, the terminator a half ellipse of half-width r*|cos|
  const d = `M16 2A${r} ${r} 0 0 ${wax ? 1 : 0} 16 30A${(r * Math.abs(k)).toFixed(2)} ${r} 0 0 ${(k > 0) === wax ? 0 : 1} 16 2Z`;
  return <svg className="mn-phase" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" style={south ? { transform: 'rotate(180deg)' } : undefined}><circle cx="16" cy="16" r={r} className="mn-phase__dark" /><path d={d} className={red ? 'mn-phase__red' : 'mn-phase__lit'} /></svg>;
}
