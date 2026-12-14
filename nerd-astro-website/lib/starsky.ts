/**
 * A drawn night sky for spots without a photo, as the address of an SVG image.
 * The stars depend on the spot id, so each spot keeps its own sky. Nothing is stored.
 */
export function starSky(id: string): string {
  let seed = 2166136261;
  for (const c of id) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  const rnd = (max: number) => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return Math.floor(((seed >>> 0) / 2 ** 32) * max); };
  let s = '';
  for (let i = 0; i < 46; i++) s += `<circle cx='${rnd(320)}' cy='${rnd(150)}' r='${(5 + rnd(9)) / 10}'/>`;
  for (let i = 0; i < 4; i++) { const x = 20 + rnd(280), y = 15 + rnd(100); s += `<path d='M${x} ${y - 7}l1.5 5.5 5.5 1.5-5.5 1.5-1.5 5.5-1.5-5.5-5.5-1.5 5.5-1.5z'/>`; }
  const a = 130 + rnd(25), b = 135 + rnd(25);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 180'><rect width='320' height='180' fill='#16203f'/><g fill='#e9edff'>${s}</g>`
    + `<path d='M0 ${a}Q80 ${a - 28} 160 ${b}T320 ${a}V180H0z' fill='#0a0f22'/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
