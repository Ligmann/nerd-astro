/**
 * Address search and reverse geocoding with Photon (komoot), built on OpenStreetMap data.
 * Made for search-as-you-type, CORS enabled, no key. Only the typed text or the clicked point is sent.
 */
const BASE = 'https://photon.komoot.io';
const BBOX = '13.8,48.9,24.3,55.0'; // Poland with a margin

export type Place = { lat: number; lng: number; main: string; sub: string; short: string; extent?: [number, number, number, number] };

type Props = {
  osm_key?: string; osm_value?: string; type?: string;
  name?: string; street?: string; housenumber?: string; city?: string; town?: string; village?: string; locality?: string; district?: string;
  county?: string; state?: string; country?: string; countrycode?: string; postcode?: string; extent?: [number, number, number, number];
};
type Feature = { geometry: { coordinates: [number, number] }; properties: Props };

const plang = (lang: string) => (lang === 'en' || lang === 'de' ? lang : 'default'); // Photon has no Polish; default = local names

function toPlace(f: Feature): Place {
  const p = f.properties;
  const [lng, lat] = f.geometry.coordinates;
  const street = p.street ? `${p.street}${p.housenumber ? ` ${p.housenumber}` : ''}` : '';
  const town = p.city || p.town || p.village || p.locality || p.district || '';
  const main = p.name || street || town || p.county || p.state || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  const parts = [p.name && street ? street : '', town, p.county, p.state].filter((x): x is string => !!x && x !== main);
  const sub = [...new Set(parts)].join(', ');
  // "short" fills the public place name: never with a house number
  const area = p.name || p.street || main;
  const short = (town && town !== area ? `${area}, ${town}` : area).slice(0, 60);
  return { lat, lng, main, sub, short, extent: p.extent };
}

export async function searchPlaces(q: string, lang: string, near: { lat: number; lng: number } | null, signal: AbortSignal): Promise<Place[]> {
  const u = new URL(`${BASE}/api/`);
  u.searchParams.set('q', q);
  u.searchParams.set('limit', '7');
  u.searchParams.set('lang', plang(lang));
  u.searchParams.set('bbox', BBOX);
  if (near) { u.searchParams.set('lat', near.lat.toFixed(3)); u.searchParams.set('lon', near.lng.toFixed(3)); }
  const r = await fetch(u.toString(), { signal });
  if (!r.ok) throw new Error(`photon ${r.status}`);
  const j = (await r.json()) as { features?: Feature[] };
  // rank: towns and villages first, then addresses and named spots; rivers and roads (long lines, odd centre points) last
  const rank = (p: Props) => (p.osm_key === 'place' ? 0 : p.osm_key === 'waterway' || p.osm_key === 'highway' || p.osm_key === 'railway' ? 3 : p.osm_key === 'boundary' ? 2 : 1);
  const out = (j.features ?? [])
    .filter((f) => !f.properties.countrycode || f.properties.countrycode === 'PL')
    .map((f, i) => ({ f, i, r: rank(f.properties) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => toPlace(x.f));
  // the same place often comes back twice (e.g. a village and its boundary)
  const seen = new Set<string>();
  return out.filter((p) => { const k = `${p.main}|${p.sub}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

export async function reversePlace(lat: number, lng: number, lang: string): Promise<Place | null> {
  const u = new URL(`${BASE}/reverse`);
  u.searchParams.set('lat', String(lat));
  u.searchParams.set('lon', String(lng));
  u.searchParams.set('lang', plang(lang));
  try {
    const r = await fetch(u.toString());
    if (!r.ok) return null;
    const j = (await r.json()) as { features?: Feature[] };
    const f = j.features?.[0];
    if (!f) return null;
    const p = toPlace(f);
    return { ...p, lat, lng }; // keep the exact clicked point
  } catch { return null; }
}
