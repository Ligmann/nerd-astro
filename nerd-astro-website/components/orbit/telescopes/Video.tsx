'use client';
import { useState } from 'react';
import type { Lang } from '@/lib/site';
import type { TelescopesText } from '@/lib/orbit/telescopes-text';

/**
 * NASA's permanent streams from the station (checked on 2026-12-14: live, embedding allowed). NASA starts them anew from time to time
 * and then the number changes: take the new one from https://www.youtube.com/@NASA/streams. The link below the player always works.
 */
const STREAMS = { hd: '1NnJYU17ulc', inside: 'zY-ep8L9KGQ' } as const;

export default function Video({ t, lang }: { t: TelescopesText; lang: Lang }) {
  const [on, setOn] = useState<keyof typeof STREAMS | ''>('');
  const v = t.video;
  return (
    <div className="tel-video">
      <h3>{v.title}</h3>
      <div className="tel-video__pick" role="group" aria-label={v.title}>
        {(['hd', 'inside'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={on === k} onClick={() => setOn(on === k ? '' : k)}>
            <svg viewBox="0 0 16 16" aria-hidden="true">{on === k ? <path d="M3 3h10v10H3z" /> : <path d="M4.5 2.6v10.8a.6.6 0 0 0 .9.5l8.6-5.4a.6.6 0 0 0 0-1L5.4 2.1a.6.6 0 0 0-.9.5z" />}</svg>{v[k]}
          </button>
        ))}
      </div>
      {on && <iframe key={on} title={`${v.title}: ${v[on]}`} src={`https://www.youtube-nocookie.com/embed/${STREAMS[on]}?autoplay=1&mute=1&rel=0&hl=${lang}`}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />}
      <p className="tel-note">{on ? v.dark : v.note} <a href="https://www.youtube.com/@NASA/streams" target="_blank" rel="noopener">{v.more}</a></p>
    </div>
  );
}
