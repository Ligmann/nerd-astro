// Checks public/data/launches/films.json, the hand-made list of archive films:
//   npm run films            launch ids, allowed values, duplicates
//   npm run films -- --web   also asks YouTube and the Internet Archive whether every film still opens and can be embedded
import { readFileSync } from 'node:fs';
import { expand } from '../lib/launches/data.mjs';

const read = (f) => JSON.parse(readFileSync(new URL(`../public/data/launches/${f}`, import.meta.url), 'utf8'));
const { films } = read('films.json');
const launches = new Map(expand(read('list.json')).map((l) => [l.id, l]));
const KINDS = ['launch', 'mission', 'newsreel', 'documentary', 'press', 'memorial'];
const bad = [], seen = new Set();
for (const f of films) {
  const say = (why) => bad.push(`${f.flight}: ${why} (${f.url})`), l = launches.get(f.launch);
  if (!l) say(`launch ${f.launch} is not in the archive`);
  else if (!f.flight.startsWith(new Date(l.net * 1000).toISOString().slice(0, 10))) say(`the archive has another date for ${f.launch}`);
  if (!KINDS.includes(f.kind)) say(`unknown kind ${f.kind}`);
  if (!f.title || !f.source || !f.licence) say('title, source and licence are required');
  if (!/^https:\/\//.test(f.url)) say('the address must start with https://');
  if (seen.has(f.launch + f.url)) say('listed twice');
  seen.add(f.launch + f.url);
}
if (process.argv.includes('--web')) {
  for (const url of new Set(films.map((f) => f.url))) {
    const yt = /watch\?v=([\w-]{11})$/.exec(url)?.[1], ia = /archive\.org\/details\/(.+)$/.exec(url)?.[1];
    try {
      const r = await fetch(yt ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}` : ia ? `https://archive.org/metadata/${ia}` : url, { signal: AbortSignal.timeout(60_000) });
      if (!r.ok) bad.push(`${url}: HTTP ${r.status}`);
      else if (ia) { const d = await r.json(); if (d.is_dark || !d.files?.some((x) => /\.(mp4|ogv)$/i.test(x.name))) bad.push(`${url}: no film there`); }
    } catch (e) { bad.push(`${url}: ${e.message}`); }
    await new Promise((ok) => setTimeout(ok, 250));
  }
}
console.log(`${films.length} films about ${new Set(films.map((f) => f.launch)).size} launches, ${bad.length} problems`);
if (bad.length) { console.error(bad.join('\n')); process.exitCode = 1; }
