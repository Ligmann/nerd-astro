'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Launch } from '@/lib/launches/data.mjs';
import { useFeed, useNow } from '@/lib/launches/feed';
import { orbitName, tx, typeName } from '@/lib/launches/i18n';
import { FINAL, clockText, dateText, hasClock, mainVideo, shownStatus, zoneText } from '@/lib/launches/format';
import { excerpt } from '@/lib/launches/search';
import type { Lang } from '@/lib/site';
import LaunchDialog from './LaunchDialog';
import RocketFigure from './RocketFigure';
import { LaunchRow, PlayIcon, SourceLine, StatusBadge, num, useOpenLaunch } from './ui';

const STEP = 8;

/** Next launch with the countdown, the schedule and the latest launches. `children`: static parts of the page. */
export default function Board({ lang, snapshot, synced, covered, children }: { lang: Lang; snapshot: Launch[]; synced: number; covered: number; children?: ReactNode }) {
  const t = tx(lang);
  const tick = useNow();
  const now = tick || Math.floor(synced / 1000); // the first render shows the state of the saved data
  const { list, source } = useFeed(snapshot, synced, covered);
  const { id, open, close } = useOpenLaunch();
  const [shown, setShown] = useState(STEP);

  const minute = Math.floor(now / 60) * 60;
  const { next, soon, done } = useMemo(() => {
    const ended = (l: Launch) => FINAL.includes(l.status);
    const waiting = list.filter((l) => !ended(l) && (l.net > minute || (hasClock(l) && l.net > minute - 3 * 3600)));
    // a launch under way stays on top for a while; then the next one takes over
    const first = waiting.find((l) => l.live || l.status === 'flight' || l.net > minute - 1800) ?? waiting[0];
    return { next: first, soon: waiting.filter((l) => l !== first), done: list.filter((l) => l.net <= minute && l !== first && !waiting.includes(l)).reverse().slice(0, 6) };
  }, [list, minute]);
  const opened = id ? list.find((l) => l.id === id) ?? null : null;
  // a launch that is not on this page any more lives in the archive
  const away = !!id && !opened && tick > 0 && source.state !== 'loading';
  useEffect(() => { if (away) location.replace(`${location.pathname}archive/?launch=${id}`); }, [away, id]);

  return (
    <>
      <section className="lx-hero">
        <div className="hero2__glow" aria-hidden="true" />
        <div className="wrap">
          <div className="lx-hero__head">
            <h1 className="rise" style={{ ['--i' as string]: 0 }}>{t.head.next.title}</h1>
            <p className="rise" style={{ ['--i' as string]: 1 }}>{t.head.next.lead}</p>
          </div>
          <div className="rise" style={{ ['--i' as string]: 2 }}>
            {next ? <Next l={next} lang={lang} now={now} local={tick > 0} open={open} /> : <p className="lx-novid">{t.hero.none}</p>}
          </div>
          <SourceLine source={source} lang={lang} now={tick} />
        </div>
      </section>

      {soon.length > 0 && <section className="hsec lx-sec" id="upcoming">
        <div className="wrap">
          <header className="hh"><p className="hh__eye hh__eye--orange">{t.upcoming.eye}</p><h2 className="hh__title">{t.upcoming.title}</h2><p className="hh__text">{t.upcoming.text}</p></header>
          <ol className="lx-list">{soon.slice(0, shown).map((l) => <LaunchRow key={l.id} l={l} lang={lang} now={tick ? minute : 0} open={open} />)}</ol>
          {shown < soon.length && <button type="button" className="btn btn--soft lx-more" onClick={() => setShown((n) => n + STEP * 2)}>{t.upcoming.more}</button>}
        </div>
      </section>}

      <section className="hsec hsec--alt lx-sec" id="recent">
        <div className="wrap">
          <div className="hsec__top">
            <header className="hh"><p className="hh__eye hh__eye--green">{t.recent.eye}</p><h2 className="hh__title">{t.recent.title}</h2></header>
            <Link className="tlink" href={`/${lang}/launches/archive/`}>{t.recent.all} <span aria-hidden="true">→</span></Link>
          </div>
          <ol className="lx-list">{done.map((l) => <LaunchRow key={l.id} l={l} lang={lang} now={tick ? minute : 0} open={open} />)}</ol>
        </div>
      </section>
      {children}
      <LaunchDialog l={opened} lang={lang} now={now} close={close} />
    </>
  );
}

function Next({ l, lang, now, local, open }: { l: Launch; lang: Lang; now: number; local: boolean; open: (id: string) => void }) {
  const t = tx(lang), v = mainVideo(l, now);
  const live = !!v?.live || l.live;
  const left = l.net - now, abs = Math.max(0, left);
  const parts: [number, string][] = [[Math.floor(abs / 86400), t.hero.d], [Math.floor(abs / 3600) % 24, t.hero.h], [Math.floor(abs / 60) % 60, t.hero.m], [abs % 60, t.hero.s]];
  const flying = l.status === 'flight';
  return (
    <article className={`lx-next${live ? ' is-live' : ''}${l.rocket.length > 0 ? '' : ' lx-next--plain'}`}>
      <div className="lx-next__txt">
        <p className="lx-next__eye"><b>{live || flying ? t.hero.now : t.hero.next}</b><StatusBadge status={shownStatus(l, now)} lang={lang} live={live} /></p>
        <h2>{l.mission || l.name}</h2>
        <p className="lx-next__sub"><b>{l.rocket.name}</b> · {l.agency.name}</p>

        {hasClock(l) && left > 0
          ? <div className="lx-count" role="timer" aria-label={`${dateText(l, lang, local)} ${clockText(l, lang, local)}`}>{parts.map(([n, u], i) => <div key={u}><b>{local ? String(n).padStart(i ? 2 : 1, '0') : '–'}</b><span>{u}</span></div>)}</div>
          : !live && !flying && <p className="lx-next__note">{hasClock(l) ? t.hero.passed : t.hero.noClock}</p>}

        <dl className="lx-next__facts">
          <div><dt>{t.f.time}</dt><dd>{dateText(l, lang, local)}{hasClock(l) && <>, {clockText(l, lang, local)} <small>{zoneText(lang, local, l.net)}</small></>}</dd></div>
          <div><dt>{t.f.pad}</dt><dd>{l.pad.place}</dd></div>
          <div><dt>{t.f.type}</dt><dd>{typeName(lang, l.type)}</dd></div>
          {l.orbit && <div><dt>{t.f.orbit}</dt><dd>{orbitName(lang, l.orbit)}</dd></div>}
        </dl>
        <div className="lx-next__desc">
          {l.desc ? <p lang="en">{excerpt(l.desc, new Set(), 300)}</p> : <p>{t.noDesc}</p>}
          {t.original && l.desc && <small>{t.original}</small>}
        </div>
        <div className="lx-next__act">
          {v && <button type="button" className={`btn ${live ? 'lx-live' : 'btn--primary'}`} onClick={() => open(l.id)}><PlayIcon />{t.watch[v.label]}</button>}
          <button type="button" className="btn btn--soft" onClick={() => open(l.id)}>{t.hero.details}</button>
          {!v && <span className="lx-next__nov">{t.watch.noneYet}</span>}
        </div>
      </div>
      {l.rocket.length > 0 && <figure className="lx-next__fig">
        <RocketFigure rocket={l.rocket} flying={flying} />
        <figcaption><b>{l.rocket.name}<span>{num(lang, l.rocket.length)} m</span></b><small>{t.hero.scale}</small></figcaption>
      </figure>}
    </article>
  );
}
