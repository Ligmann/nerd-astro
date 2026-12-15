// Writes public/index.html (Polish), public/en/ and public/de/ from one template and src/text.mjs:
//   node src/build.mjs
// The result is committed: the server only copies public/.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import TEXT from './text.mjs';

/** Parts of Nerd Astro that are not published yet: change to true when the page is live and run the build. */
const READY = { moon: false, sky: false, archive1957: false };

const SITE = 'https://nerdlife.pl', APP = '/sirilapp/nerd-astro', out = new URL('../public/', import.meta.url);
const LANGS = { pl: ['/', 'Polski', 'pl_PL'], en: ['/en/', 'English', 'en_GB'], de: ['/de/', 'Deutsch', 'de_DE'] };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
/** File address with a mark of its contents, so browsers can keep it for a year. */
const file = (f) => `/${f}?v=${createHash('sha256').update(readFileSync(new URL(f, out))).digest('hex').slice(0, 8)}`;

const ORDER = [
  // id, path in Nerd Astro, side of the words, height in km for the scale in the top bar
  ['map', '/map/', 'l', 0], ['meteors', '/solar-system/meteors/', 'r', 90], ['launches', '/launches/', 'l', 100], ['station', '/orbit/telescopes/', 'r', 410], ['orbit', '/orbit/', 'l', 35786],
  ['moon', '/moon/', 'r', 384400], ['small', '/solar-system/small-bodies/', 'l', 2e6], ['planets', '/solar-system/', 'r', 1e8], ['probes', '/launches/trajectories/', 'l', 2.58e10], ['sky', '/sky/', 'r', 8.14e13], ['plugins', '/plugins/', 'l', 1.23e16],
];

function page(lang) {
  const pick = (o) => (o && typeof o === 'object' && 'pl' in o && 'en' in o ? o[lang] : Array.isArray(o) ? o.map(pick) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, pick(v)])) : o);
  const t = pick(TEXT), app = (p) => `${APP}/${lang}${p}`, url = SITE + LANGS[lang][0], ready = (id) => READY[id] ?? true;
  const arrow = '<svg class="arr" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10h13M11 5l5 5-5 5"/></svg>';
  const go = (id, p) => ready(id) ? `<a class="go" href="${app(p)}">${t[id].go}${arrow}</a>` : `<p class="soon">${t.soon}</p>`;
  const extra = {
    map: `<div class="dial" hidden><label for="bortle">${t.map.slider}</label><input id="bortle" type="range" min="0" max="6" step="1" value="5"><p class="dial__now"><b data-v="bortle"></b> <span data-v="stars"></span></p></div>`,
    launches: `<div class="count" data-v="count" hidden></div>`,
    meteors: `<dl class="facts" data-v="showers" hidden></dl>`,
    station: `<p class="say" data-v="over" hidden></p>`,
    orbit: `<ul class="cats" data-v="cats" hidden></ul>`,
    moon: `<p class="say" data-v="moon" hidden></p>`,
    small: `<p class="say" data-v="pass" hidden></p>`,
    planets: `<table class="plan" data-v="planets" hidden></table>`,
    probes: `<p class="say" data-v="light" hidden></p>`,
    sky: '',
    plugins: `<ul class="plugs">${t.plugins.list.map(([slug, name, d]) => `<li><a href="${app(`/plugins/${slug}/`)}"><b>${name}</b><span>${d}</span>${arrow}</a></li>`).join('')}</ul>`,
  };
  const also = { launches: `<p class="also"><a href="${app('/launches/archive/')}">${t.launches.archive}</a><a href="${app('/launches/agencies/')}">${t.launches.agencies}</a></p>${READY.archive1957 ? '' : `<p class="later">${t.launches.more}</p>`}` };
  const pic = (n, alt) => `<img src="${file(`img/m42-${n}-720-v1.webp`)}" srcset="${file(`img/m42-${n}-720-v1.webp`)} 720w, ${file(`img/m42-${n}-1280-v1.webp`)} 1280w" sizes="(min-width: 900px) 64vw, 100vw" width="1280" height="896" loading="lazy" decoding="async" alt="${alt}">`;
  const figure = (id) => id === 'plugins'
    ? `<figure class="fig fig--photo"><div class="ba">${pic('after', esc(`M42, ${t.plugins.after}`))}<div class="ba__top">${pic('before', '')}</div><span class="ba__l" aria-hidden="true">${t.plugins.before}</span><span class="ba__r" aria-hidden="true">${t.plugins.after}</span><i class="ba__bar" aria-hidden="true"></i><input type="range" min="0" max="100" value="50" aria-label="${esc(t.plugins.slider)}"></div><figcaption>${t.plugins.note}</figcaption></figure>`
    : `<figure class="fig"><canvas data-scene="${id}" role="img" aria-label="${esc(t[id].alt)}"></canvas>${id === 'launches' ? '<ol class="pads" data-v="pads"></ol>' : ''}<figcaption>${t[id].note ?? ''}<span data-v="${id}-date"></span></figcaption></figure>`;
  const legs = ORDER.map(([id, p, side, km]) => {
    const x = t[id], what = (x.what ?? '').replace('{n}', '<span data-v="near-name">…</span>');
    return `<section class="leg leg--${id} leg--${side}" id="${id}" data-km="${km}" aria-labelledby="${id}-h">
<div class="words"><p class="km" data-v="${id}-km">${x.km}</p>${what ? `<p class="what"${what.includes('data-v') ? ' hidden' : ''}>${what}</p>` : ''}
<h2 id="${id}-h">${ready(id) ? `<a href="${app(p)}">${x.name}</a>` : x.name}</h2><p class="text">${x.text}</p>
${extra[id]}<div class="acts">${go(id, p)}${also[id] ?? ''}</div></div>
${figure(id)}</section>`;
  }).join('\n');
  const stops = ORDER.map(([id]) => `<li><a href="#${id}"><span class="stop__km" data-v="${id}-stop">${t[id].km}</span><span class="stop__name">${t[id].name}${ready(id) ? '' : `<small>${t.soon}</small>`}</span></a></li>`).join('');
  const words = { lang, app: `${APP}/${lang}`, files: APP, live: '/sirilapp/nerd-astro-orbit/', t: { ...t, title: undefined, description: undefined, plugins: undefined }, f: Object.fromEntries([['earth', 'img/earth-v1.webp'], ['moon', 'img/moon-v1.webp'], ['stars', 'data/stars.bin'], ['milky', 'data/milky.bin'], ['sky', 'data/sky.json'], ['probes', 'data/probes.json'], ['home', 'data/home.json'], ['scenes', 'js/scenes.js'], ['swarm', 'js/swarm.js']].map(([k, f]) => [k, file(f)])) };
  const ld = { '@context': 'https://schema.org', '@type': 'WebSite', name: 'nerdlife', url: `${SITE}/`, inLanguage: ['pl', 'en', 'de'], description: t.description, author: { '@type': 'Person', name: 'Damian Ligmann', url: 'https://github.com/Ligmann' }, hasPart: { '@type': 'WebSite', name: 'Nerd Astro', url: `${SITE}${APP}/${lang}/` } };
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t.title}</title>
<meta name="description" content="${esc(t.description)}">
<link rel="canonical" href="${url}">
${Object.entries(LANGS).map(([l, [p]]) => `<link rel="alternate" hreflang="${l}" href="${SITE}${p}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${SITE}/">
<meta name="color-scheme" content="dark light">
<meta name="theme-color" content="#0a0c0f">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta property="og:type" content="website">
<meta property="og:site_name" content="nerdlife">
<meta property="og:title" content="${esc(t.h1)}">
<meta property="og:description" content="${esc(t.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/img/share-${lang}-v1.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(t.heroAlt)}">
<meta property="og:locale" content="${LANGS[lang][2]}">
<meta name="twitter:card" content="summary_large_image">
<script src="${file('js/boot.js')}"></script>
<link rel="preload" href="${file('fonts/nerdlife-sans-v1.woff2').split('?')[0]}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${file('style.css')}">
<link rel="modulepreload" href="/js/astro.js"><link rel="modulepreload" href="/js/globe.js">
<script type="module" src="${file('js/app.js')}"></script>
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
<a class="skip" href="#main">${t.skip}</a>
<header class="top"><a class="mark" href="${LANGS[lang][0]}" aria-label="nerdlife"><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="7"/><ellipse cx="16" cy="16" rx="14" ry="5" transform="rotate(-24 16 16)"/><circle class="dot" cx="27.4" cy="8.2" r="3"/></svg>nerdlife</a>
<p class="meter" aria-hidden="true" hidden><b></b> ${t.above}</p>
<div class="tools"><button type="button" class="tool tool--theme" aria-label="${esc(t.theme)}" title="${esc(t.theme)}" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z"/></svg></button><button type="button" class="tool tool--night" aria-pressed="false" aria-label="${esc(t.night)}" title="${esc(t.night)}" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6"/></svg></button>
<nav class="langs" aria-label="${t.lang}">${Object.entries(LANGS).map(([l, [p, name]]) => `<a href="${p}" hreflang="${l}" lang="${l}" title="${name}"${l === lang ? ' aria-current="page"' : ''}>${l.toUpperCase()}</a>`).join('')}</nav></div></header>
<main id="main">
<section class="hero" aria-labelledby="h1">
<div class="globe"><canvas id="globe" role="img" aria-label="${esc(t.heroAlt)}"></canvas><p class="tag tag--ring" aria-hidden="true" hidden>${t.ring}<b>35&nbsp;786&nbsp;km</b></p></div>
<noscript><img class="poster" src="/img/share-${lang}-v1.jpg" width="1200" height="630" alt="${esc(t.heroAlt)}"></noscript>
<div class="hero__words"><h1 id="h1">${t.h1}</h1><p class="lead">${t.lead}</p>
<p class="acts"><a class="go" href="${app('/orbit/')}">${t.enter}${arrow}</a><a class="plain" href="${app('/')}">${t.app}</a></p></div>
<div class="deck" hidden><p class="deck__now"><span data-v="now" role="status"></span><time data-v="clock"></time></p>
<div class="deck__keys"><div class="seg" role="group" aria-label="${t.sats}"><button type="button" aria-pressed="true" data-show="0">${t.all}</button><button type="button" aria-pressed="false" data-show="1">${t.working}</button><button type="button" aria-pressed="false" data-show="2">${t.junk}</button></div><button type="button" class="tool tool--fast" aria-pressed="false" aria-label="${esc(t.fast)}" title="${esc(t.fast)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6l8 6-8 6zM12 6l8 6-8 6z"/></svg><span>×300</span></button></div></div>
</section>
<nav class="stops" aria-labelledby="stops-h"><h2 id="stops-h">${t.stops}</h2><ol>${stops}</ol></nav>
${legs}
</main>
<footer class="foot"><div class="foot__in"><p class="foot__home"><a href="#main">${t.foot.home}</a></p>
<div><h2>${t.foot.data}</h2><dl>${t.foot.src.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><p>${t.foot.calc}</p><p><a class="more" href="/licenses.txt" hreflang="en">${t.foot.lic}</a></p></div>
<div class="foot__me"><p><a href="${app('/')}">Nerd Astro</a><a href="https://github.com/Ligmann" rel="author noopener">${t.foot.by}</a><a href="https://github.com/Ligmann/nerd-astro" rel="noopener">${t.foot.code}</a></p><p>${t.foot.cookies}</p><p>${t.foot.free}</p></div></div></footer>
<script type="application/json" id="words">${JSON.stringify(words).replace(/</g, '\\u003c')}</script>
</body>
</html>
`;
}
for (const l of Object.keys(LANGS)) { const d = new URL(l === 'pl' ? '' : `${l}/`, out); mkdirSync(d, { recursive: true }); const h = page(l); writeFileSync(new URL('index.html', d), h); console.log(l, h.length); }
writeFileSync(new URL('sitemap.xml', out), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${Object.values(LANGS).map(([p]) => `<url><loc>${SITE}${p}</loc>${Object.entries(LANGS).map(([l, [q]]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${q}"/>`).join('')}</url>`).join('\n')}\n</urlset>\n`);
