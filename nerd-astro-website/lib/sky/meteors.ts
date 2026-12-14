// Meteor showers: working list of visual showers of the International Meteor Organization (Meteor Shower Calendar 2027, table 5).
// code, solar longitude of the maximum (J2000), radiant RA and Dec, speed km/s, population index, ZHR (0 = variable), first and last day, names
import type { Lang } from '../site';
const SRC: [string, number, number, number, number, number, number, string, string, string, string, string][] = [
  ['QUA', 283.15, 230, 49, 41, 2.1, 80, '12-28', '01-12', 'Quadrantids', 'Kwadrantydy', 'Quadrantiden'],
  ['GUM', 298, 228, 67, 31, 3.0, 3, '01-10', '01-22', 'γ-Ursae Minorids', 'γ-Ursae Minorydy', 'γ-Ursae-Minoriden'],
  ['ACE', 319.4, 211, -58, 58, 2.0, 6, '01-31', '02-20', 'α-Centaurids', 'α-Centaurydy', 'α-Centauriden'],
  ['LYR', 32.32, 271, 34, 49, 2.1, 18, '04-14', '04-30', 'April Lyrids', 'Lirydy kwietniowe', 'Lyriden (April)'],
  ['PPU', 33.5, 110, -45, 18, 2.0, 0, '04-15', '04-28', 'π-Puppids', 'π-Puppidy', 'π-Puppiden'],
  ['ETA', 45.5, 338, -1, 66, 2.4, 50, '04-19', '05-28', 'η-Aquariids', 'η-Akwarydy', 'Eta-Aquariiden'],
  ['ELY', 50, 291, 43, 43, 3.0, 3, '05-05', '05-14', 'η-Lyrids', 'η-Lirydy', 'Eta-Lyriden'],
  ['ARI', 76.7, 43, 24, 38, 2.8, 30, '05-14', '06-24', 'Daytime Arietids', 'Arietydy dzienne', 'Tages-Arietiden'],
  ['JBO', 90.3, 221, 48, 18, 2.2, 0, '06-22', '07-02', 'June Bootids', 'Bootydy czerwcowe', 'Juni-Bootiden'],
  ['JPE', 108, 347, 11, 63, 3.0, 3, '07-01', '07-20', 'July Pegasids', 'Pegazydy lipcowe', 'Juli-Pegasiden'],
  ['GDR', 125.13, 280, 51, 27, 3.0, 5, '07-25', '07-31', 'July γ-Draconids', 'γ-Drakonidy lipcowe', 'Juli-Gamma-Draconiden'],
  ['CAP', 128, 307, -10, 23, 2.5, 5, '07-03', '08-15', 'α-Capricornids', 'α-Kaprikornidy', 'Alpha-Capricorniden'],
  ['SDA', 128, 340, -16, 41, 2.5, 25, '07-12', '08-23', 'Southern δ-Aquariids', 'δ-Akwarydy południowe', 'Südliche Delta-Aquariiden'],
  ['ERI', 135, 41, -11, 64, 3.0, 3, '07-31', '08-19', 'η-Eridanids', 'η-Erydanidy', 'Eta-Eridaniden'],
  ['PER', 140, 48, 58, 59, 2.2, 110, '07-17', '08-24', 'Perseids', 'Perseidy', 'Perseiden'],
  ['KCG', 144, 286, 59, 23, 3.0, 3, '08-03', '08-28', 'κ-Cygnids', 'κ-Cygnidy', 'Kappa-Cygniden'],
  ['AUR', 158.6, 91, 39, 66, 2.5, 6, '08-28', '09-05', 'Aurigids', 'Aurygidy', 'Aurigiden'],
  ['SPE', 166.7, 48, 40, 64, 2.5, 8, '09-05', '09-21', 'September ε-Perseids', 'ε-Perseidy wrześniowe', 'September-Epsilon-Perseiden'],
  ['SLY', 170, 113, 56, 60, 3.0, 3, '09-10', '10-08', 'September Lyncids', 'Lincydy wrześniowe', 'September-Lynciden'],
  ['DSX', 188, 156, -2, 32, 2.5, 5, '09-20', '10-06', 'Daytime Sextantids', 'Sekstantydy dzienne', 'Tages-Sextantiden'],
  ['OCT', 192.58, 164, 79, 47, 2.5, 5, '10-05', '10-06', 'October Camelopardalids', 'Kamelopardalidy październikowe', 'Oktober-Camelopardaliden'],
  ['DRA', 195.4, 263, 56, 20, 2.6, 5, '10-06', '10-10', 'Draconids', 'Drakonidy', 'Draconiden'],
  ['EGE', 205, 102, 27, 70, 3.0, 3, '10-14', '10-27', 'ε-Geminids', 'ε-Geminidy', 'Epsilon-Geminiden'],
  ['ORI', 208, 95, 16, 66, 2.5, 20, '10-02', '11-07', 'Orionids', 'Orionidy', 'Orioniden'],
  ['LMI', 211, 162, 37, 62, 3.0, 2, '10-19', '10-27', 'Leonis Minorids', 'Leonis Minorydy', 'Leo-Minoriden'],
  ['STA', 223, 52, 15, 27, 2.3, 7, '09-20', '11-20', 'Southern Taurids', 'Taurydy południowe', 'Südliche Tauriden'],
  ['NTA', 230, 58, 22, 29, 2.3, 5, '10-20', '12-10', 'Northern Taurids', 'Taurydy północne', 'Nördliche Tauriden'],
  ['LEO', 235.27, 152, 22, 71, 2.5, 15, '11-06', '11-30', 'Leonids', 'Leonidy', 'Leoniden'],
  ['AMO', 239.32, 117, 1, 65, 2.4, 0, '11-15', '11-25', 'α-Monocerotids', 'α-Monocerotydy', 'Alpha-Monocerotiden'],
  ['NOO', 246, 91, 16, 43, 3.0, 3, '11-14', '12-06', 'November Orionids', 'Orionidy listopadowe', 'November-Orioniden'],
  ['PHO', 249.5, 8, -27, 15, 2.8, 0, '11-20', '12-05', 'Phoenicids', 'Fenicydy', 'Phoeniciden'],
  ['AND', 254, 25, 51, 18, 3.0, 5, '11-12', '12-10', 'Andromedids', 'Andromedydy', 'Andromediden'],
  ['PUP', 255, 123, -45, 44, 2.9, 10, '12-01', '12-15', 'Puppid-Velids', 'Puppidy-Welidy', 'Puppid-Veliden'],
  ['MON', 257, 100, 8, 41, 3.0, 3, '12-01', '12-19', 'Monocerotids', 'Monocerotydy', 'Monocerotiden'],
  ['HYD', 257, 125, 2, 58, 3.0, 7, '12-03', '12-20', 'σ-Hydrids', 'σ-Hydrydy', 'Sigma-Hydriden'],
  ['GEM', 262.2, 112, 33, 35, 2.6, 150, '12-04', '12-20', 'Geminids', 'Geminidy', 'Geminiden'],
  ['COM', 271, 164, 29, 65, 3.0, 3, '12-04', '01-30', 'Comae Berenicids', 'Comae Berenicydy', 'Coma-Bereniciden'],
  ['URS', 270.7, 217, 76, 33, 2.8, 10, '12-17', '12-26', 'Ursids', 'Ursydy', 'Ursiden'],
];
export type Shower = { code: string; lon: number; ra: number; de: number; v: number; r: number; zhr: number; from: string; to: string };
export const SHOWERS: Shower[] = SRC.map(([code, lon, ra, de, v, r, zhr, from, to]) => ({ code, lon, ra, de, v, r, zhr, from, to }));
const NAMES = new Map(SRC.map((s) => [s[0], { en: s[9], pl: s[10], de: s[11] }]));
export const showerName = (code: string, l: Lang) => NAMES.get(code)?.[l] ?? code;
/** Is the shower active on a date (month and day in UTC)? */
export const isActive = (s: Shower, ms: number) => { const d = new Date(ms).toISOString().slice(5, 10); return s.from <= s.to ? d >= s.from && d <= s.to : d >= s.from || d <= s.to; };
