'use client';
import { useState } from 'react';
import type { Dict } from '@/lib/i18n';
import { PLUGINS } from '@/lib/plugins';
import { REPO } from '@/lib/site';

type Kind = 'idea' | 'improve' | 'bug';
const TEMPLATE: Record<Kind, string> = { idea: 'plugin-idea.yml', improve: 'improvement.yml', bug: 'bug.yml' };
const PREFIX: Record<Kind, string> = { idea: '[Idea] ', improve: '[Improvement] ', bug: '[Bug] ' };

/**
 * Idea / improvement / bug form. No backend: it builds a pre-filled GitHub issue
 * (issue forms accept their field ids as query parameters) and opens it in a new tab.
 */
export default function IdeaForm({ t }: { t: Dict['form'] }) {
  const [kind, setKind] = useState<Kind>('idea');
  const [plugin, setPlugin] = useState(PLUGINS[0].dir);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [gear, setGear] = useState('');
  const [err, setErr] = useState(false);
  const [copied, setCopied] = useState(false);

  const url = () => {
    const q = new URLSearchParams({ template: TEMPLATE[kind], title: PREFIX[kind] + title.trim() });
    if (kind === 'idea') { q.set('problem', desc.trim()); q.set('idea', ''); if (gear.trim()) q.set('equipment', gear.trim()); }
    if (kind === 'improve') { q.set('plugin', plugin); q.set('what', desc.trim()); }
    if (kind === 'bug') { q.set('plugin', plugin); q.set('what', desc.trim()); if (gear.trim()) q.set('env', gear.trim()); }
    return `${REPO}/issues/new?${q.toString()}`;
  };
  const text = () => `${PREFIX[kind]}${title.trim()}\n\n${desc.trim()}${gear.trim() ? `\n\n${gear.trim()}` : ''}`;

  return (
    <form className="idea" onSubmit={(e) => {
      e.preventDefault();
      if (!title.trim() || !desc.trim()) { setErr(true); return; }
      setErr(false);
      window.open(url(), '_blank', 'noopener');
    }}>
      <fieldset className="idea__kinds">
        <legend>{t.type}</legend>
        {(Object.keys(TEMPLATE) as Kind[]).map((k) => (
          <label key={k} className={`chip${kind === k ? ' chip--on' : ''}`}>
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
            {t.types[k]}
          </label>
        ))}
      </fieldset>
      {kind !== 'idea' && (
        <label className="field">
          <span>{t.plugin}</span>
          <select value={plugin} onChange={(e) => setPlugin(e.target.value)}>
            {PLUGINS.map((p) => <option key={p.dir} value={p.dir}>{p.dir}</option>)}
            <option value="website">website</option>
          </select>
        </label>
      )}
      <label className="field">
        <span>{t.title}</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t.titlePh[kind]} maxLength={120} required />
      </label>
      <label className="field">
        <span>{t.desc}</span>
        <textarea value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t.descPh[kind]} rows={5} required />
      </label>
      {kind !== 'improve' && (
        <label className="field">
          <span>{kind === 'bug' ? 'Siril / OS' : t.gear}</span>
          <input value={gear} onChange={(e) => setGear(e.target.value)} placeholder={kind === 'bug' ? 'Siril 1.4.5, Windows 11' : t.gearPh} />
        </label>
      )}
      {err && <p className="idea__err" role="alert">{t.required}</p>}
      <div className="idea__actions">
        <button type="submit" className="btn btn--primary"><span>{t.submit} ↗</span></button>
        <button type="button" className="btn btn--line" onClick={async () => {
          try { await navigator.clipboard.writeText(text()); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* blocked */ }
        }}>{copied ? `✓ ${t.copied}` : t.copy}</button>
      </div>
      <p className="muted idea__note">{t.note}</p>
    </form>
  );
}
