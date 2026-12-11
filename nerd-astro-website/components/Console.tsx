'use client';
import { useEffect, useState } from 'react';
import CopyButton from './CopyButton';
import { reducedMotion, useInView } from './useInView';

/** Terminal-like box that types its commands line by line when it scrolls into view. */
export default function Console({ title, lines, copy, copied }: { title: string; lines: string[]; copy: string; copied: string }) {
  const [ref, seen] = useInView<HTMLDivElement>(0.4);
  const total = lines.reduce((a, l) => a + l.length, 0);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!seen) return;
    if (reducedMotion()) { setN(total); return; }
    const id = setInterval(() => setN((x) => (x >= total ? (clearInterval(id), x) : x + 1)), 22);
    return () => clearInterval(id);
  }, [seen, total]);
  let left = n;
  return (
    <div className="code" ref={ref}>
      <div className="code__bar"><span className="code__dots"><i /><i /><i /></span><span>{title}</span><CopyButton text={lines.join('\n')} label={copy} done={copied} /></div>
      <pre>
        {lines.map((l, i) => {
          const shown = Math.max(0, Math.min(l.length, left));
          left -= l.length;
          const typing = shown > 0 && shown < l.length || (shown === l.length && left <= 0 && n < total) || (n >= total && i === lines.length - 1);
          return (
            <code key={l} className={shown === 0 ? 'pending' : ''}>
              {l.slice(0, shown)}<span className="ghost">{l.slice(shown)}</span>{typing && <span className="caret" aria-hidden="true" />}
            </code>
          );
        })}
      </pre>
    </div>
  );
}
