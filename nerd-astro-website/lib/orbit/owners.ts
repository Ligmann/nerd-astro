// CelesTrak owner codes (https://celestrak.org/satcat/sources.php). Countries are named by the browser in the page language.
import type { Lang } from '../site';

const ISO: Record<string, string> = {
  ALG: 'DZ', ANG: 'AO', ARGN: 'AR', ARM: 'AM', ASRA: 'AT', AUS: 'AU', AZER: 'AZ', BEL: 'BE', BELA: 'BY', BERM: 'BM', BGD: 'BD', BHR: 'BH', BHUT: 'BT', BOL: 'BO', BRAZ: 'BR', BUL: 'BG',
  BWA: 'BW', CA: 'CA', CHBZ: 'CN+BR', CHTU: 'CN+TR', CHLE: 'CL', COL: 'CO', CRI: 'CR', CZCH: 'CZ', DEN: 'DK', DJI: 'DJ', ECU: 'EC', EGYP: 'EG', EST: 'EE', ETH: 'ET', FGER: 'FR+DE', FIN: 'FI', FR: 'FR',
  FRIT: 'FR+IT', GER: 'DE', GHA: 'GH', GREC: 'GR', GRSA: 'GR+SA', GUAT: 'GT', HRV: 'HR', HUN: 'HU', IND: 'IN', INDO: 'ID', IRAN: 'IR', IRAQ: 'IQ', IRL: 'IE', ISRA: 'IL', IT: 'IT', JPN: 'JP', KAZ: 'KZ',
  KEN: 'KE', LAOS: 'LA', LKA: 'LK', LTU: 'LT', LUXE: 'LU', MA: 'MA', MALA: 'MY', MCO: 'MC', MDA: 'MD', MEX: 'MX', MMR: 'MM', MNE: 'ME', MNG: 'MN', MUS: 'MU', NETH: 'NL', NIG: 'NG', NKOR: 'KP', NOR: 'NO',
  NPL: 'NP', NZ: 'NZ', PAKI: 'PK', PERU: 'PE', POL: 'PL', POR: 'PT', PRC: 'CN', PRY: 'PY', QAT: 'QA', ROC: 'TW', ROM: 'RO', RP: 'PH', RWA: 'RW', SAFR: 'ZA', SAUD: 'SA', SDN: 'SD', SEN: 'SN', SGJP: 'SG+JP',
  SING: 'SG', SKOR: 'KR', SLB: 'SB', SPN: 'ES', STCT: 'SG+TW', SVN: 'SI', SWED: 'SE', SWTZ: 'CH', THAI: 'TH', TMMC: 'TM+MC', TUN: 'TN', TURK: 'TR', UAE: 'AE', UK: 'GB', UKR: 'UA', URY: 'UY', US: 'US',
  USBZ: 'US+BR', VAT: 'VA', VENZ: 'VE', VTNM: 'VN', ZWE: 'ZW',
};
const ORG: Record<string, string> = {
  AB: 'Arabsat', ABS: 'ABS', AC: 'AsiaSat', ESA: 'ESA', ESRO: 'ESRO', EUME: 'EUMETSAT', EUTE: 'Eutelsat', GLOB: 'Globalstar', IM: 'Inmarsat', IRID: 'Iridium', ISRO: 'ISRO', ITSO: 'Intelsat', NATO: 'NATO',
  NICO: 'New ICO', O3B: 'O3b Networks', ORB: 'ORBCOMM', PRES: 'CN / ESA', RASC: 'RascomStar-QAF', SEAL: 'Sea Launch', SES: 'SES',
};
const CIS: Record<Lang, string> = { en: 'Russia / former USSR', pl: 'Rosja / dawny ZSRR', de: 'Russland / frühere UdSSR' };
const ISS: Record<Lang, string> = { en: 'ISS partners', pl: 'Partnerzy ISS', de: 'ISS-Partner' };

export function ownerName(code: string | undefined, lang: Lang): string {
  if (!code || code === 'UNK' || code === 'TBD') return '';
  if (code === 'CIS') return CIS[lang];
  if (code === 'ISS') return ISS[lang];
  if (ORG[code]) return ORG[code];
  if (!ISO[code]) return code;
  try { const d = new Intl.DisplayNames([lang], { type: 'region' }); return ISO[code].split('+').map((c) => d.of(c) ?? c).join(' / '); } catch { return ISO[code]; }
}
