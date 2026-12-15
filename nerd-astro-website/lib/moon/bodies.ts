// Other moons: maps (USGS Astrogeology WMS, NASA missions), names (IAU/USGS Gazetteer), key numbers (JPL Solar System Dynamics).
// Made by scripts/moon/make_bodies.py. Numbers: JPL "Planetary Satellite Physical Parameters" and "Mean Orbital Parameters" (checked 2026-12-15),
// discovery: JPL "Planetary Satellite Discovery Circumstances", shapes of Phobos and Deimos: IAU WGCCRE 2015 (Archinal et al. 2018).
import { asset } from './asset';
import type { Lang } from '../site';

export type BodyId = 'moon' | 'phobos' | 'deimos' | 'io' | 'europa' | 'ganymede' | 'callisto' | 'mimas' | 'enceladus' | 'tethys' | 'dione' | 'rhea' | 'titan' | 'iapetus' | 'triton' | 'charon';
export type Planet = 'mars' | 'jupiter' | 'saturn' | 'neptune' | 'pluto';
export type Body = {
  id: Exclude<BodyId, 'moon'>; name: Record<Lang, string>; planet: Planet; /** mean radius, km */ r: number; /** triaxial radii a (to the planet), b, c (polar), km */ abc?: [number, number, number];
  gm: string; density: string; /** semi-major axis, km */ a: number; /** orbital period, days */ p: number; e: number; /** inclination to the local Laplace plane or equator, degrees */ i: number; found: [number, string];
  /** map: what it shows, by whom */ map: string; mapNote?: Record<Lang, string>;
};
const N = (en: string, pl = en, de = en) => ({ en, pl, de });
export const BODIES: Body[] = [
  { id: 'phobos', name: N('Phobos', 'Fobos'), planet: 'mars', r: 11.08, abc: [13.0, 11.4, 9.1], gm: '0.0007087', density: '1.872', a: 9375, p: 0.3187, e: 0.015, i: 1.1, found: [1877, 'A. Hall'], map: 'Viking shaded relief, USGS' },
  { id: 'deimos', name: N('Deimos'), planet: 'mars', r: 6.2, abc: [7.8, 6.0, 5.1], gm: '0.0000962', density: '1.471', a: 23457, p: 1.2625, e: 0, i: 1.8, found: [1877, 'A. Hall'], map: 'Viking mosaic, P. Stooke with C. Jongkind and M. Arntz (2001), shape by P. Thomas, Cornell' },
  { id: 'io', name: N('Io'), planet: 'jupiter', r: 1821.49, gm: '5959.91547', density: '3.5276', a: 421800, p: 1.762732, e: 0.004, i: 0.0, found: [1610, 'Galileo'], map: 'Galileo SSI and Voyager colour mosaic, USGS' },
  { id: 'europa', name: N('Europa'), planet: 'jupiter', r: 1560.8, gm: '3202.71210', density: '3.0130', a: 671100, p: 3.525463, e: 0.009, i: 0.5, found: [1610, 'Galileo'], map: 'Galileo SSI and Voyager mosaic, USGS' },
  { id: 'ganymede', name: N('Ganymede', 'Ganimedes', 'Ganymed'), planet: 'jupiter', r: 2631.2, gm: '9887.83275', density: '1.9416', a: 1070400, p: 7.155588, e: 0.001, i: 0.2, found: [1610, 'Galileo'], map: 'Galileo SSI and Voyager mosaic, USGS' },
  { id: 'callisto', name: N('Callisto', 'Kallisto', 'Kallisto'), planet: 'jupiter', r: 2410.3, gm: '7179.28340', density: '1.8340', a: 1882700, p: 16.69044, e: 0.007, i: 0.3, found: [1610, 'Galileo'], map: 'Galileo SSI and Voyager mosaic, USGS' },
  { id: 'mimas', name: N('Mimas'), planet: 'saturn', r: 198.2, gm: '2.50349', density: '1.1501', a: 186000, p: 0.942422, e: 0.02, i: 1.6, found: [1789, 'W. Herschel'], map: 'Cassini mosaic, T. Roatsch, DLR (2017); DLR/NASA/JPL/SSI' },
  { id: 'enceladus', name: N('Enceladus'), planet: 'saturn', r: 252.1, gm: '7.21037', density: '1.6097', a: 238400, p: 1.370218, e: 0.005, i: 0.0, found: [1789, 'W. Herschel'], map: 'Cassini mosaic, NASA/JPL/SSI' },
  { id: 'tethys', name: N('Tethys', 'Tetyda'), planet: 'saturn', r: 531.1, gm: '41.21353', density: '0.9840', a: 295000, p: 1.887802, e: 0.001, i: 1.1, found: [1684, 'G. D. Cassini'], map: 'Cassini mosaic PIA14931, NASA/JPL/SSI' },
  { id: 'dione', name: N('Dione'), planet: 'saturn', r: 561.4, gm: '73.11607', density: '1.4781', a: 377700, p: 2.736916, e: 0.002, i: 0.0, found: [1684, 'G. D. Cassini'], map: 'Cassini and Voyager mosaic, NASA/JPL/SSI' },
  { id: 'rhea', name: N('Rhea', 'Rea'), planet: 'saturn', r: 763.5, gm: '153.94175', density: '1.2372', a: 527200, p: 4.517503, e: 0.001, i: 0.3, found: [1672, 'G. D. Cassini'], map: 'Cassini and Voyager mosaic PIA12803, NASA/JPL/SSI' },
  { id: 'titan', name: N('Titan', 'Tytan'), planet: 'saturn', r: 2574.76, gm: '8978.13710', density: '1.8814', a: 1221900, p: 15.945448, e: 0.029, i: 0.3, found: [1655, 'C. Huygens'], map: 'Cassini ISS at 938 nm, PIA19658, NASA/JPL/SSI',
    mapNote: { en: 'Seen in near infrared through the haze: bright and dark ground, no shading of the relief.', pl: 'Obraz w bliskiej podczerwieni przez mgłę: jasny i ciemny grunt, bez cieni rzeźby terenu.', de: 'Aufnahme im nahen Infrarot durch den Dunst: heller und dunkler Boden, ohne Schattierung des Reliefs.' } },
  { id: 'iapetus', name: N('Iapetus', 'Japet', 'Iapetus'), planet: 'saturn', r: 734.3, gm: '120.51511', density: '1.0887', a: 3561700, p: 79.331002, e: 0.028, i: 7.6, found: [1671, 'G. D. Cassini'], map: 'Cassini and Voyager mosaic, NASA/JPL/SSI' },
  { id: 'triton', name: N('Triton', 'Tryton'), planet: 'neptune', r: 1352.6, gm: '1428.49546', density: '2.0649', a: 354800, p: 5.8792, e: 0, i: 157.3, found: [1846, 'W. Lassell'], map: 'Voyager 2 colour mosaic, P. Schenk, LPI',
    mapNote: { en: 'Voyager 2 saw only part of Triton in 1989; grey means no pictures.', pl: 'Voyager 2 zobaczył w 1989 roku tylko część Trytona; szare pola to brak zdjęć.', de: 'Voyager 2 sah 1989 nur einen Teil von Triton; grau heißt: keine Bilder.' } },
  { id: 'charon', name: N('Charon'), planet: 'pluto', r: 606, gm: '106.1', density: '1.853', a: 19600, p: 6.387222, e: 0, i: 0, found: [1978, 'J. W. Christy'], map: 'New Horizons mosaic, NASA/JHUAPL/SwRI/LPI (2017)',
    mapNote: { en: 'New Horizons saw one hemisphere well in 2015; grey means no pictures.', pl: 'New Horizons dobrze zobaczył w 2015 roku jedną półkulę; szare pola to brak zdjęć.', de: 'New Horizons sah 2015 eine Halbkugel gut; grau heißt: keine Bilder.' } },
];
export const PLANET: Record<Planet, Record<Lang, string>> = { mars: N('Mars'), jupiter: N('Jupiter', 'Jowisz'), saturn: N('Saturn', 'Saturn'), neptune: N('Neptune', 'Neptun', 'Neptun'), pluto: N('Pluto', 'Pluton') };

export type BodyFeature = { i: number; name: string; lat: number; lon: number; km: number; code: string; origin: string; year: number; id: number };
export type BodyNames = { updated: string; types: Record<string, string>; list: BodyFeature[] };
const got = new Map<string, Promise<BodyNames>>();
export const loadBodyNames = (id: string) => {
  let p = got.get(id);
  if (!p) {
    p = fetch(asset(`bodies/${id}-names-v1.json`)).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((d: { updated: string; types: Record<string, string>; rows: [string, number, number, number, string, string, number, number][] }) => ({ updated: d.updated, types: d.types, list: d.rows.map((r, i) => ({ i, name: r[0], lat: r[1], lon: r[2], km: r[3], code: r[4], origin: r[5], year: r[6], id: r[7] })) }));
    p.catch(() => got.delete(id)); got.set(id, p);
  }
  return p;
};
export const mapOf = (id: string) => asset(`bodies/${id}-v1.webp`);

/** Feature types of the Gazetteer in Polish and German (English comes with the data). */
export const TYPE: Record<'pl' | 'de', Record<string, string>> = {
  pl: { AA: 'Krater', PE: 'Patera (krater wulkaniczny)', LC: 'Jezioro (lacus)', SU: 'Bruzdy (sulcus)', MO: 'Góra (mons)', LI: 'Linia (linea)', RE: 'Region (regio)', FO: 'Rów (fossa)', FA: 'Jasna plama (facula)', SI: 'Zatoka (sinus)', CM: 'Kanion (chasma)', FL: 'Potok lawy (fluctus)', LB: 'Labirynt (labyrinthus)', CA: 'Łańcuch kraterów (catena)', MA: 'Ciemna plama (macula)', PL: 'Nizina (planitia)', ER: 'Centrum erupcji', AL: 'Obszar o innej jasności', IN: 'Wyspa (insula)', LU: 'Wyschnięte jezioro (lacuna)', MN: 'Płaskowzgórze (mensa)', CB: 'Zagłębienie (cavus)', PM: 'Płaskowyż (planum)', FM: 'Kanał (flumen)', LG: 'Wielka struktura pierścieniowa', CH: 'Teren chaotyczny (chaos)', VI: 'Smuga (virga)', TA: 'Kraina (terra)', DO: 'Grzbiet (dorsum)', CO: 'Wzgórza (collis)', UN: 'Wydmy (unda)', FE: 'Łuk (flexus)', FT: 'Cieśnina (fretum)', TH: 'Wzgórze (tholus)', ME: 'Morze (mare)', PU: 'Pióropusz', RU: 'Skarpa (rupes)', VA: 'Dolina (vallis)', AR: 'Łuk (arcus)' },
  de: { AA: 'Krater', PE: 'Patera (Vulkankrater)', LC: 'See (Lacus)', SU: 'Furchen (Sulcus)', MO: 'Berg (Mons)', LI: 'Linie (Linea)', RE: 'Region (Regio)', FO: 'Graben (Fossa)', FA: 'Heller Fleck (Facula)', SI: 'Bucht (Sinus)', CM: 'Schlucht (Chasma)', FL: 'Lavastrom (Fluctus)', LB: 'Labyrinth', CA: 'Kraterkette (Catena)', MA: 'Dunkler Fleck (Macula)', PL: 'Ebene (Planitia)', ER: 'Ausbruchszentrum', AL: 'Albedo-Merkmal', IN: 'Insel (Insula)', LU: 'Ausgetrockneter See (Lacuna)', MN: 'Tafelberg (Mensa)', CB: 'Senke (Cavus)', PM: 'Hochebene (Planum)', FM: 'Kanal (Flumen)', LG: 'Große Ringstruktur', CH: 'Chaotisches Gelände (Chaos)', VI: 'Streifen (Virga)', TA: 'Land (Terra)', DO: 'Rücken (Dorsum)', CO: 'Hügel (Collis)', UN: 'Dünen (Unda)', FE: 'Bogen (Flexus)', FT: 'Meerenge (Fretum)', TH: 'Kuppe (Tholus)', ME: 'Meer (Mare)', PU: 'Fontäne', RU: 'Steilhang (Rupes)', VA: 'Tal (Vallis)', AR: 'Bogen (Arcus)' },
};
