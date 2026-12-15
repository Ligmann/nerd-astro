'use client';
import { useState } from 'react';
import type { Launch } from '@/lib/launches/data.mjs';
import { embedUrl, useFilms } from '@/lib/launches/films';
import { tx } from '@/lib/launches/i18n';
import { mainVideo } from '@/lib/launches/format';
import type { Lang } from '@/lib/site';
import { PlayIcon } from './ui';

type Item = { url: string; embed: string; site: string; kind: string; by: string; label: string; title?: string; lang: string; licence?: string };

/** Broadcasts of one launch and archive films about it. Nothing is loaded from other sites before the visitor presses play. */
export default function Player({ l, lang, now }: { l: Launch; lang: Lang; now: number }) {
  const t = tx(lang).watch;
  const main = mainVideo(l, now);
  const films = useFilms(l, now);
  const [at, setAt] = useState(0);
  const [on, setOn] = useState(false);
  const archive = Array.isArray(films) ? films : [];
  const quiet = archive.some((f) => f.quiet); // flights with deaths: official recordings only, nothing starts by itself
  const casts: Item[] = (main ? [main.v, ...l.videos.filter((x) => x !== main.v)] : []).filter((v) => !quiet || v.kind === 'official').map((v) => ({
    url: v.url, embed: v.yt && `https://www.youtube-nocookie.com/embed/${v.yt}?autoplay=${quiet ? 0 : 1}&rel=0&hl=${lang}`, site: v.yt ? 'YouTube' : new URL(v.url).hostname.replace('www.', ''),
    kind: t[v.kind], by: v.by, lang: v.lang, label: v === main!.v ? t[main!.label] : v.kind === 'recap' ? t.summary : l.net > now ? t.stream : t.replay,
  }));
  const shown: Item[] = archive.map((f) => {
    const host = new URL(f.url).hostname.replace('www.', '');
    return { url: f.url, embed: embedUrl(f, lang), site: host === 'youtube.com' ? 'YouTube' : host === 'archive.org' ? 'Internet Archive' : host, kind: `${t.film} · ${t.films[f.kind]}`, by: f.source, lang: f.lang ?? '', label: t.filmPlay, title: f.title, licence: f.licence };
  });
  // launch footage from the archives comes before recordings by unknown people
  const first = main && !main.live && main.v.kind !== 'official' && archive.some((f) => f.kind === 'launch');
  const list = first ? [...shown, ...casts] : [...casts, ...shown];
  if (films === null && l.film) return <p className="lx-novid">{tx(lang).loading}</p>;
  if (!list.length) return <p className="lx-novid">{films === null ? tx(lang).loading : films === 'failed' ? t.filmFail : l.net > now ? t.noneYet : t.none}</p>;
  const v = list[Math.min(at, list.length - 1)];
  return (
    <div className="lx-player">
      <div className="lx-player__box">
        {on && v.embed
          ? <iframe key={v.embed} title={`${l.mission}: ${v.title || v.by || v.kind}`} src={v.embed}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          : v.embed
            ? <button type="button" className="lx-player__play" onClick={() => setOn(true)}>
                <span className={main?.live && at === 0 ? 'is-live' : ''}><PlayIcon /></span><b>{v.label}</b><small>{t.privacy(v.site)}</small>
              </button>
            : <a className="lx-player__play" href={v.url} target="_blank" rel="noopener"><span><PlayIcon /></span><b>{v.label}</b><small>{v.site}</small></a>}
      </div>
      <div className="lx-player__bar">
        <span>{v.title && <b lang={v.lang || 'en'}>{v.title}</b>}{v.kind}{v.by ? `: ${v.by}` : ''}{v.licence && <small>{t.licence}: {v.licence}</small>}</span>
        <a href={v.url} target="_blank" rel="noopener">{v.site === 'YouTube' ? t.yt : v.site === 'Internet Archive' ? t.ia : t.ext} ↗</a>
      </div>
      {list.length > 1 && (
        <div className="lx-player__alt" role="group" aria-label={t.other_videos}>
          {list.map((x, i) => (
            <button key={x.url} type="button" aria-pressed={i === at} onClick={() => { setAt(i); if (x.licence) setOn(false); }}>
              {x.by || x.kind}<small>{x.kind}{x.lang && x.lang !== 'en' ? ` · ${x.lang.toUpperCase()}` : ''}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
