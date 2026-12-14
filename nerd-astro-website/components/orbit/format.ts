import type { OrbitText } from '@/lib/orbit/text';

export function ago(ms: number, t: OrbitText['ago'], nf: Intl.NumberFormat): string {
  if (ms < -60e3) return t.ahead;
  const m = Math.max(0, Math.round(ms / 60e3));
  if (m < 60) return t.min(nf.format(m));
  if (m < 48 * 60) return t.h(nf.format(Math.round(m / 60)));
  return t.d(nf.format(Math.round(m / 1440)));
}
