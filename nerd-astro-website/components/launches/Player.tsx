'use client';
import { useState } from 'react';
import type { Launch } from '@/lib/launches/data.mjs';
import { tx } from '@/lib/launches/i18n';
import { mainVideo } from '@/lib/launches/format';
import type { Lang } from '@/lib/site';
import { PlayIcon } from './ui';

/** Broadcasts of one launch. Nothing is loaded from YouTube before the visitor presses play. */
export default function Player({ l, lang, now }: { l: Launch; lang: Lang; now: number }) {
  const t = tx(lang).watch;
  const main = mainVideo(l, now);
  const [at, setAt] = useState(0);
  const [on, setOn] = useState(false);
  if (!main) return <p className="lx-novid">{l.net > now ? t.noneYet : t.none}</p>;
  const list = [main.v, ...l.videos.filter((x) => x !== main.v)];
  const v = list[Math.min(at, list.length - 1)];
  const label = v === main.v ? t[main.label] : v.kind === 'recap' ? t.summary : l.net > now ? t.stream : t.replay;
  return (
    <div className="lx-player">
      <div className="lx-player__box">
        {on && v.yt
          ? <iframe key={v.yt} title={`${l.mission}: ${v.by || t[v.kind]}`} src={`https://www.youtube-nocookie.com/embed/${v.yt}?autoplay=1&rel=0&hl=${lang}`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          : v.yt
            ? <button type="button" className="lx-player__play" onClick={() => setOn(true)}>
                <span className={main.live ? 'is-live' : ''}><PlayIcon /></span><b>{label}</b><small>{t.privacy}</small>
              </button>
            : <a className="lx-player__play" href={v.url} target="_blank" rel="noopener"><span><PlayIcon /></span><b>{label}</b><small>{new URL(v.url).hostname.replace('www.', '')}</small></a>}
      </div>
      <div className="lx-player__bar">
        <span>{t[v.kind]}{v.by ? `: ${v.by}` : ''}</span>
        <a href={v.url} target="_blank" rel="noopener">{v.yt ? t.yt : t.ext} ↗</a>
      </div>
      {list.length > 1 && (
        <div className="lx-player__alt" role="group" aria-label={t.other_videos}>
          {list.map((x, i) => (
            <button key={x.url} type="button" aria-pressed={i === at} onClick={() => { setAt(i); }}>
              {x.by || t[x.kind]}<small>{t[x.kind]}{x.lang && x.lang !== 'en' ? ` · ${x.lang.toUpperCase()}` : ''}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
