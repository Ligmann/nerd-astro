import Link from 'next/link';
import type { Lang } from '@/lib/site';
import { Icon } from './ui';
/** Opens the map at an object and a moment. The part after # never leaves the browser. */
export const Link2 = ({ lang, o, t, f, label, text }: { lang: Lang; o: string; t: number; f?: number; label: string; text?: string }) => <Link href={`/${lang}/sky/#o=${encodeURIComponent(o)}&t=${Math.round(t)}${f ? `&f=${f}` : ''}`} prefetch={false} className={text ? 'sk-link' : 'sk-btn'} title={text ? undefined : label} aria-label={text ? undefined : label}>{text ?? <Icon n="target" />}</Link>;
