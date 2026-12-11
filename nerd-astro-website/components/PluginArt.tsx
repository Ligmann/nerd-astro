import type { Plugin } from '@/lib/plugins';
import Planet from './Planet';

/** Small living preview of what a plugin does (CSS-only animation), used on the plugins list. */
export default function PluginArt({ p, before, after, chat }: {
  p: Plugin; before: string; after: string; chat: { you: string; tool: string; ai: string };
}) {
  return (
    <div className={`part part--${p.slug}`} aria-hidden="true">
      <div className="part__bar"><span className="code__dots"><i /><i /><i /></span><span>{p.file}</span></div>
      <div className="part__body">
        {p.slug === 'clodeai' && (
          <div className="part__chat">
            <p className="part__msg part__msg--you">{chat.you}</p>
            <p className="part__msg part__msg--tool">⚙ {chat.tool}</p>
            <p className="part__msg part__msg--ai">{chat.ai}</p>
          </div>
        )}
        {p.slug === 'cockpit' && (
          <div className="part__nav" style={{ backgroundImage: `url(${after})` }}>
            <span className="part__rect" />
            <span className="part__zoom">Fit · 25 · 50 · <b>100</b> · 200</span>
          </div>
        )}
        {p.slug === 'hotpixels' && (
          <div className="part__px">
            {Array.from({ length: 96 }, (_, i) => {
              const hot = [13, 30, 52, 67, 85].includes(i), star = [42, 43, 54, 55].includes(i);
              return <i key={i} className={hot ? 'is-hot' : star ? 'is-star' : undefined} style={{ ['--d' as string]: `${(i % 12) * 0.12}s` }} />;
            })}
          </div>
        )}
        {p.slug === 'planets' && (
          <div className="part__planet">
            <Planet className="part__pl part__pl--a" blur={3} />
            <Planet className="part__pl part__pl--b" blur={2} />
            <Planet className="part__pl part__pl--c" sharp blur={0.3} />
          </div>
        )}
        {p.slug === 'background' && (
          <div className="part__ba">
            <img src={after} alt="" />
            <div className="part__before"><img src={before} alt="" /></div>
            <span className="part__line" />
          </div>
        )}
      </div>
    </div>
  );
}
