import { LANGS, LANG_NAMES, u } from '@/lib/site';
import { DICTS } from '@/lib/i18n';

// "/" picks the visitor's language (pl / de / en) and goes there; links work without JavaScript.
const script = `(function(){var l=(navigator.languages||[navigator.language||'en']).map(function(x){return (x||'').slice(0,2).toLowerCase()});
var c=['pl','de','en'];var p=l.find(function(x){return c.indexOf(x)>=0})||'en';
location.replace('${u('/')}'+p+'/'+location.hash);})();`;

export default function RootPage() {
  return (
    <main className="redirect">
      <script dangerouslySetInnerHTML={{ __html: script }} />
      <p className="logo">nerd·astro</p>
      <nav aria-label="Language">
        {LANGS.map((l) => (
          <a key={l} href={u(`/${l}/`)} hrefLang={l} lang={l}>{LANG_NAMES[l]}<small>{DICTS[l].redirect.choose}</small></a>
        ))}
      </nav>
    </main>
  );
}
