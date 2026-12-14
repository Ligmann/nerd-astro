import type { Lang } from '@/lib/site';
/** List of sources with their use and licence. */
export default function Sources({ lang, title, list }: { lang: Lang; title: string; list: { name: string; url: string; use: Record<Lang, string>; licence?: string }[] }) {
  return <div className="mn-sources"><h3>{title}</h3><ul>{list.map((s) => <li key={s.url}><a href={s.url} rel="noopener">{s.name}</a><span>{s.use[lang]}{s.licence && s.licence !== 'cited' ? ` (${s.licence})` : ''}</span></li>)}</ul></div>;
}
