// Where the dates and events of a mission come from. Every address was opened on 2026-12-14.
export type Source = [name: string, url: string];
const nasa = (p: string): Source => ['NASA', `https://science.nasa.gov/mission/${p}/`], MOON: Source = ['NASA NSSDCA', 'https://nssdc.gsfc.nasa.gov/planetary/lunar/lunartimeline.html'], MARS: Source = ['NASA NSSDCA', 'https://nssdc.gsfc.nasa.gov/planetary/chronology_mars.html'];
export const BOOK: Source = ['A. Siddiqi, Beyond Earth (NASA SP-2018-4041)', 'https://www.nasa.gov/wp-content/uploads/2018/09/beyond-earth-tagged.pdf'];
const GCAT: Source = ['J. McDowell, GCAT', 'https://planet4589.org/space/gcat/'];
const OWN: Record<string, Source> = {
  parker: nasa('parker-solar-probe'), insight: nasa('insight'), 'marco-a': nasa('marco'), 'marco-b': nasa('marco'), perseverance: nasa('mars-2020-perseverance'), lucy: nasa('lucy'), dart: nasa('dart'), webb: nasa('webb'), psyche: nasa('psyche'),
  'europa-clipper': nasa('europa-clipper'), 'lunar-trailblazer': nasa('lunar-trailblazer'), imap: nasa('imap'), carruthers: nasa('carruthers-geocorona-observatory'), 'escapade-blue': nasa('escapade'), 'escapade-gold': nasa('escapade'), roman: nasa('roman-space-telescope'),
  capstone: ['NASA', 'https://www.nasa.gov/smallspacecraft/capstone/'], 'artemis-1': ['NASA', 'https://www.nasa.gov/mission/artemis-i/'], 'artemis-2': ['NASA', 'https://www.nasa.gov/mission/artemis-ii/'],
  biosentinel: ['NASA', 'https://www.nasa.gov/centers-and-facilities/ames/what-is-biosentinel/'], 'lunar-flashlight': ['NASA', 'https://www.nasa.gov/mission/lunar-flashlight/'],
  tess: ['NASA, MIT', 'https://tess.mit.edu/observations/'],
  bepicolombo: ['ESA', 'https://www.cosmos.esa.int/web/bepicolombo'], 'solar-orbiter': ['ESA', 'https://www.cosmos.esa.int/web/solar-orbiter'], juice: ['ESA', 'https://www.cosmos.esa.int/web/juice'], euclid: ['ESA', 'https://www.cosmos.esa.int/web/euclid'], hera: ['ESA', 'https://www.heramission.space/'],
  mmx: ['JAXA', 'https://www.mmx.jaxa.jp/en/'], hayabusa2: ['JAXA', 'https://www.hayabusa2.jaxa.jp/en/'], slim: ['JAXA', 'https://www.isas.jaxa.jp/en/missions/spacecraft/past/slim.html'], akatsuki: ['JAXA', 'https://www.isas.jaxa.jp/en/missions/spacecraft/past/akatsuki.html'],
  'aditya-l1': ['ISRO', 'https://www.isro.gov.in/Aditya_L1.html'], 'chandrayaan-3': ['ISRO', 'https://www.isro.gov.in/Chandrayaan3_Details.html'], 'tianwen-1': MARS, hope: MARS, 'tianwen-2': ['CNSA', 'https://www.cnsa.gov.cn/english/'],
};
/** Sources of one mission: its own page, or the book that covers every flight until 2016. */
export function sourcesOf(m: { id: string; launch: number; dest: string }): Source[] {
  const own = OWN[m.id], old = m.launch < Date.UTC(2016, 8, 10);
  return own ? (old ? [BOOK, own] : [own, GCAT]) : old ? [BOOK, GCAT] : m.dest === 'moon' ? [MOON, GCAT] : [GCAT];
}
