/**
 * Light pollution lookup from David Lorenz's World Atlas of Artificial Night Sky Brightness (2025, VIIRS data).
 * Tiles: 1024 px, XYZ, native zoom 0-6, served by GitHub Pages with CORS, so a pixel can be read in a canvas.
 * The atlas colours are a fixed palette: each one is a light pollution zone with a zenith brightness range.
 * The Bortle class is only an estimate (Lorenz himself warns that zone and Bortle are not the same thing).
 */
export const LP_TILES = 'https://djlorenz.github.io/astronomy/image_tiles/tiles2025/tile_{z}_{x}_{y}.png';
export const LP_ATTRIB = 'Light pollution: <a href="https://djlorenz.github.io/astronomy/lp/" target="_blank" rel="noopener">D. Lorenz, World Atlas 2025</a> (VIIRS, EOG)';
const LP_Z = 6;

export type Zone = { id: string; rgb: [number, number, number]; sqm: number; bortle: number };

// colour (exact palette of the tiles), typical zenith brightness in mag/arcsec², rough Bortle class
export const ZONES: Zone[] = [
  { id: '0', rgb: [0, 0, 0], sqm: 21.99, bortle: 1 },
  { id: '1a', rgb: [34, 34, 34], sqm: 21.96, bortle: 1 },
  { id: '1b', rgb: [66, 66, 66], sqm: 21.91, bortle: 2 },
  { id: '2a', rgb: [20, 47, 114], sqm: 21.85, bortle: 2 },
  { id: '2b', rgb: [33, 84, 216], sqm: 21.75, bortle: 3 },
  { id: '3a', rgb: [15, 87, 20], sqm: 21.6, bortle: 4 },
  { id: '3b', rgb: [31, 161, 42], sqm: 21.38, bortle: 4 },
  { id: '4a', rgb: [110, 100, 30], sqm: 21.08, bortle: 5 },
  { id: '4b', rgb: [184, 166, 37], sqm: 20.7, bortle: 5 },
  { id: '5a', rgb: [191, 100, 30], sqm: 20.25, bortle: 6 },
  { id: '5b', rgb: [253, 150, 80], sqm: 19.76, bortle: 6 },
  { id: '6a', rgb: [251, 90, 73], sqm: 19.22, bortle: 7 },
  { id: '6b', rgb: [251, 153, 138], sqm: 18.66, bortle: 8 },
  { id: '7a', rgb: [160, 160, 160], sqm: 18.09, bortle: 8 },
  { id: '7b', rgb: [242, 242, 242], sqm: 17.6, bortle: 9 },
];

/** Marker colour for a Bortle class: the colour of the first zone with that class (dark zones lifted to stay visible). */
export function bortleColor(b: number | null | undefined): string {
  if (!b) return '#8fb0ff';
  const z = ZONES.find((x) => x.bortle >= b) ?? ZONES[ZONES.length - 1];
  const [r, g, bl] = z.rgb.map((c) => Math.max(c, 70));
  return `rgb(${r}, ${g}, ${bl})`;
}

const cache = new Map<string, Promise<ImageData | null>>();

function tile(z: number, x: number, y: number): Promise<ImageData | null> {
  const key = `${z}/${x}/${y}`;
  let p = cache.get(key);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth; c.height = img.naturalHeight;
          const g = c.getContext('2d', { willReadFrequently: true });
          if (!g) return resolve(null);
          g.drawImage(img, 0, 0);
          resolve(g.getImageData(0, 0, c.width, c.height));
        } catch { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = LP_TILES.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
    });
    cache.set(key, p);
  }
  return p;
}

/** Zone at a point, or null if the atlas could not be read. Looks at a 3x3 pixel block and takes the most common zone. */
export async function zoneAt(lat: number, lng: number): Promise<Zone | null> {
  const n = 2 ** LP_Z;
  const size = 1024;
  const s = Math.sin((lat * Math.PI) / 180);
  const gx = ((lng + 180) / 360) * n * size;
  const gy = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n * size;
  const tx = Math.floor(gx / size), ty = Math.floor(gy / size);
  const data = await tile(LP_Z, tx, ty);
  if (!data) return null;
  const px = Math.floor(gx - tx * size), py = Math.floor(gy - ty * size);
  const votes = new Map<Zone, number>();
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = Math.min(data.width - 1, Math.max(0, px + dx)), y = Math.min(data.height - 1, Math.max(0, py + dy));
    const i = (y * data.width + x) * 4;
    const z = nearest(data.data[i], data.data[i + 1], data.data[i + 2]);
    votes.set(z, (votes.get(z) ?? 0) + (dx === 0 && dy === 0 ? 1.5 : 1));
  }
  return [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

function nearest(r: number, g: number, b: number): Zone {
  let best = ZONES[0], d = Infinity;
  for (const z of ZONES) {
    const e = (z.rgb[0] - r) ** 2 + (z.rgb[1] - g) ** 2 + (z.rgb[2] - b) ** 2;
    if (e < d) { d = e; best = z; }
  }
  return best;
}
