// Copies the plugins from the repository into public/downloads/ and packs them into
// public/downloads/nerd-astro.zip, so the site serves its own downloads (no GitHub needed).
// Runs before `next dev` / `next build`. Uses only Node built-ins.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(site, '..');
const out = join(site, 'public', 'downloads');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// ---- files to ship ------------------------------------------------------- //
const entries = []; // { path in zip, data }
const add = (zipPath, abs) => entries.push({ name: `nerd-astro/${zipPath}`, data: readFileSync(abs), mtime: statSync(abs).mtime });

for (const f of ['install.sh', 'install.ps1', 'install.bat', 'LICENSE', 'README.md', 'README.pl.md', 'README.de.md']) {
  if (existsSync(join(repo, f))) add(f, join(repo, f));
}
const plugins = readdirSync(repo).filter((d) => d.startsWith('nerd-astro-') && d !== 'nerd-astro-website' && statSync(join(repo, d)).isDirectory()).sort();
const manifest = {};
for (const dir of plugins) {
  for (const f of readdirSync(join(repo, dir)).sort()) {
    const abs = join(repo, dir, f);
    if (!statSync(abs).isFile()) continue;
    add(`${dir}/${f}`, abs);
    if (f.endsWith('.py')) {
      writeFileSync(join(out, f), readFileSync(abs));          // single-file download
      manifest[dir] = { file: f, bytes: statSync(abs).size };
    }
  }
}

// ---- minimal ZIP writer (deflate) ----------------------------------------- //
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const dosTime = (d) => ({
  time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
  date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
});

const locals = [];
const centrals = [];
let offset = 0;
for (const e of entries) {
  const name = Buffer.from(e.name, 'utf8');
  const comp = deflateRawSync(e.data, { level: 9 });
  const crc = crc32(e.data);
  const { time, date } = dosTime(e.mtime);
  const exec = e.name.endsWith('.sh');
  const lh = Buffer.alloc(30);
  lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8);
  lh.writeUInt16LE(time, 10); lh.writeUInt16LE(date, 12); lh.writeUInt32LE(crc, 14);
  lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(e.data.length, 22); lh.writeUInt16LE(name.length, 26);
  locals.push(lh, name, comp);
  const ch = Buffer.alloc(46);
  ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(0x0314, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8);
  ch.writeUInt16LE(8, 10); ch.writeUInt16LE(time, 12); ch.writeUInt16LE(date, 14); ch.writeUInt32LE(crc, 16);
  ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(e.data.length, 24); ch.writeUInt16LE(name.length, 28);
  ch.writeUInt32LE(((exec ? 0o100755 : 0o100644) << 16) >>> 0, 38); ch.writeUInt32LE(offset, 42);
  centrals.push(ch, name);
  offset += lh.length + name.length + comp.length;
}
const cd = Buffer.concat(centrals);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
const zip = Buffer.concat([...locals, cd, end]);
writeFileSync(join(out, 'nerd-astro.zip'), zip);
writeFileSync(join(site, 'lib', 'downloads.json'), JSON.stringify({ zipBytes: zip.length, plugins: manifest }, null, 1) + '\n');
console.log(`downloads: ${entries.length} files, nerd-astro.zip ${(zip.length / 1024).toFixed(0)} KB`);
