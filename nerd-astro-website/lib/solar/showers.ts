// Meteor showers: the working list of visual showers of the International Meteor Organization (IMO Meteor Shower Calendar 2027, table 5), and when they peak in any year.
import { Body, Illumination, MoonPhase, SunPosition } from 'astronomy-engine';
import type { Lang } from '../site';
import { tdb } from '../trajectory/sky';
import { astro } from './sky';

/** from, to: month and day; sun: longitude of the Sun at the peak (J2000); ra, de: radiant at the peak; v: km/s; zhr: null = changes from year to year; parent: id on the page of small bodies */
export interface Shower { id: string; iau: number; from: [number, number]; to: [number, number]; sun: number; ra: number; de: number; v: number; zhr: number | null; plus?: boolean; parent?: string; /** the link to the parent is discussed */ maybe?: boolean; day?: boolean; names: [string, string, string] }
type Raw = [string, number, string, number, number, number, number, number | null, string, string];
const LIST: Raw[] = [
  // code, IAU number, activity, sun, RA, Dec, km/s, ZHR, parent, names
  ['qua', 10, '12-28 01-12', 283.15, 230, 49, 41, 80, '196256?', 'Quadrantids|Kwadrantydy|Quadrantiden'], ['gum', 404, '01-10 01-22', 298, 228, 67, 31, 3, '', 'γ-Ursae Minorids|γ Ursae Minorydy|γ-Ursae-Minoriden'], ['ace', 102, '01-31 02-20', 319.4, 211, -58, 58, 6, '', 'α-Centaurids|α Centaurydy|α-Centauriden'],
  ['lyr', 6, '04-14 04-30', 32.32, 271, 34, 49, 18, '1861-g1', 'Lyrids|Lirydy|Lyriden'], ['ppu', 137, '04-15 04-28', 33.5, 110, -45, 18, null, '26p', 'π-Puppids|π Puppidy|π-Puppiden'], ['eta', 31, '04-19 05-28', 45.5, 338, -1, 66, 50, '1p', 'η-Aquariids|η Akwarydy|η-Aquariiden'], ['ely', 145, '05-05 05-14', 50, 291, 43, 43, 3, '1983-h1', 'η-Lyrids|η Lirydy|η-Lyriden'],
  ['ari', 171, '05-14 06-24', 76.7, 43, 24, 38, 30, '96p?', 'Daytime Arietids|Arietydy dzienne|Tages-Arietiden'], ['jbo', 170, '06-22 07-02', 90.3, 221, 48, 18, null, '7p', 'June Bootids|Bootydy czerwcowe|Juni-Bootiden'], ['jpe', 175, '07-01 07-20', 108, 347, 11, 63, 3, '', 'July Pegasids|Pegazydy lipcowe|Juli-Pegasiden'], ['gdr', 184, '07-25 07-31', 125.13, 280, 51, 27, 5, '', 'July γ-Draconids|γ Drakonidy lipcowe|Juli-γ-Draconiden'],
  ['cap', 1, '07-03 08-15', 128, 307, -10, 23, 5, '169p', 'α-Capricornids|α Kaprikornidy|α-Capricorniden'], ['sda', 5, '07-12 08-23', 128, 340, -16, 41, 25, '96p?', 'Southern δ-Aquariids|Południowe δ Akwarydy|Südliche δ-Aquariiden'], ['eri', 191, '07-31 08-19', 135, 41, -11, 64, 3, '', 'η-Eridanids|η Erydanidy|η-Eridaniden'], ['per', 7, '07-17 08-24', 140, 48, 58, 59, 110, '109p', 'Perseids|Perseidy|Perseiden'],
  ['kcg', 12, '08-03 08-28', 144, 286, 59, 23, 3, '', 'κ-Cygnids|κ Cygnidy|κ-Cygniden'], ['aur', 206, '08-28 09-05', 158.6, 91, 39, 66, 6, '1911-n1', 'Aurigids|Aurygidy|Aurigiden'], ['spe', 208, '09-05 09-21', 166.7, 48, 40, 64, 8, '', 'September ε-Perseids|ε Perseidy wrześniowe|September-ε-Perseiden'], ['sly', 81, '09-10 10-08', 170, 113, 56, 60, 3, '', 'September Lyncids|Lyncydy wrześniowe|September-Lynciden'],
  ['dsx', 221, '09-20 10-06', 188, 156, -2, 32, 5, '155140?', 'Daytime Sextantids|Sekstantydy dzienne|Tages-Sextantiden'], ['oct', 281, '10-05 10-06', 192.58, 164, 79, 47, 5, '', 'October Camelopardalids|Kamelopardalidy październikowe|Oktober-Camelopardaliden'], ['dra', 9, '10-06 10-10', 195.4, 263, 56, 20, 5, '21p', 'Draconids|Drakonidy|Draconiden'], ['ege', 23, '10-14 10-27', 205, 102, 27, 70, 3, '', 'ε-Geminids|ε Geminidy|ε-Geminiden'],
  ['ori', 8, '10-02 11-07', 208, 95, 16, 66, 20, '1p', 'Orionids|Orionidy|Orioniden'], ['lmi', 22, '10-19 10-27', 211, 162, 37, 62, 2, '', 'Leonis Minorids|Leo Minorydy|Leo-Minoriden'], ['sta', 2, '09-20 11-20', 223, 52, 15, 27, 7, '2p', 'Southern Taurids|Taurydy południowe|Südliche Tauriden'], ['nta', 17, '10-20 12-10', 230, 58, 22, 29, 5, '2p', 'Northern Taurids|Taurydy północne|Nördliche Tauriden'],
  ['leo', 13, '11-06 11-30', 235.27, 152, 22, 71, 15, '55p', 'Leonids|Leonidy|Leoniden'], ['amo', 246, '11-15 11-25', 239.32, 117, 1, 65, null, '', 'α-Monocerotids|α Monocerotydy|α-Monocerotiden'], ['noo', 250, '11-14 12-06', 246, 91, 16, 43, 3, '', 'November Orionids|Orionidy listopadowe|November-Orioniden'], ['pho', 254, '11-20 12-05', 249.5, 8, -27, 15, null, '289p', 'Phoenicids|Fenicydy|Phoeniciden'],
  ['and', 18, '11-12 12-10', 254, 25, 51, 18, 5, '3d', 'Andromedids|Andromedydy|Andromediden'], ['pup', 301, '12-01 12-15', 255, 123, -45, 44, 10, '', 'Puppid-Velids|Puppidy-Welidy|Puppid-Veliden'], ['mon', 19, '12-01 12-19', 257, 100, 8, 41, 3, '1917-f1', 'Monocerotids|Monocerotydy|Monocerotiden'], ['hyd', 16, '12-03 12-20', 257, 125, 2, 58, 7, '', 'σ-Hydrids|σ Hydrydy|σ-Hydriden'],
  ['gem', 4, '12-04 12-20', 262.2, 112, 33, 35, 150, '3200', 'Geminids|Geminidy|Geminiden'], ['urs', 15, '12-17 12-26', 270.7, 217, 76, 33, 10, '8p', 'Ursids|Ursydy|Ursiden'], ['com', 20, '12-04 01-30', 271, 164, 29, 65, 3, '', 'Comae Berenicids|Comae Berenicydy|Coma-Bereniciden'],
];
const PLUS = new Set(['qua', 'per', 'leo']), md = (s: string): [number, number] => [Number(s.slice(0, 2)), Number(s.slice(3))];
export const SHOWERS: Shower[] = LIST.map(([id, iau, act, sun, ra, de, v, zhr, p, n]) => ({ id, iau, from: md(act.slice(0, 5)), to: md(act.slice(6)), sun, ra, de, v, zhr, plus: PLUS.has(id), parent: p.replace('?', '') || undefined, maybe: p.endsWith('?'), day: id === 'ari' || id === 'dsx', names: n.split('|') as [string, string, string] }));
export const showerName = (lang: Lang, s: Shower) => s.names[lang === 'en' ? 0 : lang === 'pl' ? 1 : 2];

const DAY = 864e5, wrap = (x: number) => ((x + 180) % 360 + 360) % 360 - 180;
/** Longitude of the Sun against the stars of J2000. */
const sunAt = (ms: number) => SunPosition(astro(tdb(ms))).elon - (ms - Date.UTC(2000, 0, 1, 12)) / (365.25 * DAY) * 0.0139697;
/** The peak nearest to a moment: when the Earth reaches the same place of its orbit again. */
export function peakNear(s: Shower, ms: number): number { let t = ms; for (let k = 0; k < 6; k++) { const d = wrap(s.sun - sunAt(t)); t += d * 365.2564 / 360 * DAY; if (Math.abs(d) < 1e-4) break; } return t; }
/** The running or next peak. */
export function nextPeak(s: Shower, ms: number): number { const t = peakNear(s, ms); return t < ms - DAY ? peakNear(s, t + 365.2564 * DAY) : t; }
/** The Moon at a moment: share of the disc that is lit, growing or not. */
export function moonAt(ms: number): { lit: number; up: boolean } { const t = astro(tdb(ms)); return { lit: Illumination(Body.Moon, t).phase_fraction, up: MoonPhase(t) < 180 }; }
/** Dates of activity around a peak. */
export function activity(s: Shower, peak: number): [number, number] { const y = new Date(peak).getUTCFullYear(), a = Date.UTC(y, s.from[0] - 1, s.from[1]), b = Date.UTC(y, s.to[0] - 1, s.to[1]); if (s.from[0] > s.to[0]) return new Date(peak).getUTCMonth() > 5 ? [a, Date.UTC(y + 1, s.to[0] - 1, s.to[1])] : [Date.UTC(y - 1, s.from[0] - 1, s.from[1]), b]; return [a, b]; }
/** Highest the radiant rises at a latitude, degrees. */
export const height = (de: number, lat: number) => 90 - Math.abs(lat - de);
