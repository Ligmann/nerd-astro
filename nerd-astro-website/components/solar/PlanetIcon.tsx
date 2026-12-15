// A small picture of a planet, made from its real map (scripts/make-planet-icons.mjs; licences in lib/solar/globe-text.ts).
import { u } from '@/lib/site';

export const ICONS = ['mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const;
export const hasIcon = (k: string) => (ICONS as readonly string[]).includes(k);
export default function PlanetIcon({ k, size = 28, className = '' }: { k: string; size?: number; className?: string }) {
  // Saturn's picture is wider because of the rings: the ball itself stays as large as the others
  const s = k === 'saturn' ? Math.round(size * 2.05) : size;
  return hasIcon(k) ? <img className={`pl-icon pl-icon--${k} ${className}`} src={u(`/planets/icon/${k}-v1.webp`)} width={s} height={s} alt="" loading="lazy" decoding="async" style={k === 'saturn' ? { marginBlock: `${(size - s) / 2}px` } : undefined} /> : null;
}
