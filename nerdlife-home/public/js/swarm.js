// Worker: reads the orbits of all tracked objects. First dots.bin (server/make-home-data.mjs), else the full catalogue of Nerd Astro.
// Answer: { n, at, f: Float32Array of 8 numbers for each object } = height axis (Earth radii), eccentricity, inclination, group | node, argument, mean anomaly (radians at the time t0), mean motion (radians a second)
const R = Math.PI / 180, J2 = 1.08262668e-3, MU = 398600.8, RS = 6378.135, RE = 6378.137;
const ORDER = ['station', 'starlink', 'constellation', 'nav', 'earth', 'science', 'active', 'inactive', 'rocket', 'debris'];
async function get(url, expect) {
  const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const total = Number(r.headers.get('content-length')) || expect, parts = []; let got = 0;
  for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; postMessage({ part: Math.min(1, got / total) }); }
  const b = new Uint8Array(got); let i = 0; for (const p of parts) { b.set(p, i); i += p.length; } return b;
}
function set(f, i, t0, t, mm, e, inc, N, w, M, cat) { // degrees and turns a day at t -> row at t0
  const n = mm * 2 * Math.PI / 86400, a = Math.cbrt(MU / (n * n)), k = 1.5 * J2 * (RS / (a * (1 - e * e))) ** 2 * n, c = Math.cos(inc * R), dt = (t0 - t) / 1000, two = 2 * Math.PI;
  f.set([a / RE, e, inc * R, cat, (N * R - k * c * dt) % two, (w * R + k * (2 - 2.5 * (1 - c * c)) * dt) % two, (M * R + n * dt) % two, n], i * 8);
}
onmessage = async ({ data: { live, t0 } }) => {
  try {
    let n, at, f;
    try {
      const b = await get(`${live}dots.bin`, 434000), v = new DataView(b.buffer); if (String.fromCharCode(...b.subarray(0, 4)) !== 'NLD1') throw new Error('format');
      n = v.getUint32(4, true); at = v.getFloat64(8, true); if (b.length !== 16 + 14 * n || t0 - at > 10 * 864e5) throw new Error('old or broken'); f = new Float32Array(n * 8);
      const u = (col, i) => v.getUint16(16 + col * n + i * 2, true), q = 360 / 65536;
      for (let i = 0; i < n; i++) set(f, i, t0, at, (u(10, i) + b[16 + 12 * n + i] * 65536) / 1e6, u(8, i) / 65535, u(0, i) / 65535 * 180, u(2, i) * q, u(4, i) * q, u(6, i) * q, b[16 + 13 * n + i]);
    } catch {
      let b = await get(`${live}catalog.json.gz`, 1150000);
      if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
      const c = JSON.parse(new TextDecoder().decode(b)), y = Date.UTC(2000, 0, 1); let ep = 0; n = c.id.length; at = Date.parse(c.generated); f = new Float32Array(n * 8);
      for (let i = 0; i < n; i++) { ep += c.epoch[i]; set(f, i, t0, y + ep / 1000, c.mm[i] / 1e8, c.ecc[i] / 1e8, c.inc[i] / 1e4, c.raan[i] / 1e4, c.argp[i] / 1e4, c.ma[i] / 1e4, Math.max(0, ORDER.indexOf(c.cats[c.cat[i]]))); }
    }
    postMessage({ n, at, f }, [f.buffer]);
  } catch (e) { postMessage({ error: String(e) }); }
};
