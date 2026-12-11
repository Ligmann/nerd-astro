'use client';
import { useEffect, useState } from 'react';
import { reducedMotion, useInView } from './useInView';

type Msg = { who: 'you' | 'ai' | 'tool'; text: string };

/** Looping example conversation with clodeAI: messages appear one by one, "typing" dots in between. */
export default function ChatDemo({ msgs, title, you }: { msgs: Msg[]; title: string; you: string }) {
  const [ref, seen] = useInView<HTMLDivElement>(0.4);
  const [k, setK] = useState(0);          // messages shown
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!seen) return;
    if (reducedMotion()) { setK(msgs.length); return; }
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const run = (i: number) => {
      if (!alive) return;
      if (i > msgs.length) { timers.push(setTimeout(() => { setK(0); run(0); }, 4200)); return; }
      const next = msgs[i];
      const wait = !next ? 0 : next.who === 'ai' ? 1500 : next.who === 'tool' ? 900 : 600;
      setTyping(!!next && next.who !== 'you');
      timers.push(setTimeout(() => { setTyping(false); setK(i + 1); run(i + 1); }, wait + (i === 0 ? 400 : 500)));
    };
    run(0);
    return () => { alive = false; timers.forEach(clearTimeout); };
  }, [seen, msgs]);
  return (
    <div className="chat" ref={ref} aria-label={title}>
      <div className="chat__bar"><span className="code__dots"><i /><i /><i /></span><span>claude · Siril</span><em>{title}</em></div>
      <div className="chat__body">
        {msgs.slice(0, k).map((m, i) => (
          <div key={i} className={`msg msg--${m.who}`}>
            {m.who === 'you' && <b>{you}</b>}
            {m.who === 'tool' ? <span>⚙ {m.text}</span> : <p>{m.text}</p>}
          </div>
        ))}
        {typing && <div className="msg msg--ai msg--typing" aria-hidden="true"><i /><i /><i /></div>}
      </div>
    </div>
  );
}
