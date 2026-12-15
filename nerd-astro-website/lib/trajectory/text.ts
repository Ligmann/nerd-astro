// Texts of the solar system page in English, Polish and German. Descriptions of single missions: data/trajectory/about.ts.
import type { Dest, Entry, Result } from '@/data/trajectory/catalog.mjs';
import type { Lang } from '../site';
import type { Moment } from './data';

/** Names of bodies. Polish: name | at (przy) | around (wokół); German: name | with article after "am/bei". */
const BODY: Record<string, [string, string, string]> = {
  sun: ['the Sun', 'Słońce|Słońcu|Słońca', 'Sonne|an der Sonne|die Sonne'], mercury: ['Mercury', 'Merkury|Merkurym|Merkurego', 'Merkur|am Merkur|den Merkur'], venus: ['Venus', 'Wenus|Wenus|Wenus', 'Venus|an der Venus|die Venus'],
  earth: ['Earth', 'Ziemia|Ziemi|Ziemi', 'Erde|an der Erde|die Erde'], moon: ['the Moon', 'Księżyc|Księżycu|Księżyca', 'Mond|am Mond|den Mond'], mars: ['Mars', 'Mars|Marsie|Marsa', 'Mars|am Mars|den Mars'],
  jupiter: ['Jupiter', 'Jowisz|Jowiszu|Jowisza', 'Jupiter|am Jupiter|den Jupiter'], saturn: ['Saturn', 'Saturn|Saturnie|Saturna', 'Saturn|am Saturn|den Saturn'], uranus: ['Uranus', 'Uran|Uranie|Urana', 'Uranus|am Uranus|den Uranus'],
  neptune: ['Neptune', 'Neptun|Neptunie|Neptuna', 'Neptun|am Neptun|den Neptun'], pluto: ['Pluto', 'Pluton|Plutonie|Plutona', 'Pluto|am Pluto|den Pluto'], titan: ['Titan', 'Tytan|Tytanie|Tytana', 'Titan|auf Titan|den Titan'],
  belt: ['Asteroid belt', 'Pas planetoid|pasie planetoid|pasa planetoid', 'Asteroidengürtel|im Asteroidengürtel|den Asteroidengürtel'], kuiper: ['Kuiper belt', 'Pas Kuipera|pasie Kuipera|pasa Kuipera', 'Kuipergürtel|im Kuipergürtel|den Kuipergürtel'],
  l1: ['the point L1', 'punkt L1|punkcie L1|punktu L1', 'Punkt L1|am Punkt L1|den Punkt L1'], l2: ['the point L2', 'punkt L2|punkcie L2|punktu L2', 'Punkt L2|am Punkt L2|den Punkt L2'], eml2: ['the point L2 behind the Moon', 'punkt L2 za Księżycem|punkcie L2 za Księżycem|punktu L2 za Księżycem', 'Punkt L2 hinter dem Mond|am Punkt L2 hinter dem Mond|den Punkt L2 hinter dem Mond'],
};
const SMALL: Record<string, string> = { mathilde: 'Mathilde', eros: 'Eros', braille: 'Braille', borrelly: '19P/Borrelly', annefrank: 'Annefrank', wild2: '81P/Wild 2', tempel1: '9P/Tempel 1', gaspra: 'Gaspra', ida: 'Ida', itokawa: 'Itokawa', steins: 'Šteins', lutetia: 'Lutetia', cg: '67P/Churyumov–Gerasimenko', hartley2: '103P/Hartley 2', arrokoth: 'Arrokoth', vesta: 'Vesta', ceres: 'Ceres', ryugu: 'Ryugu', torifune: 'Torifune', bennu: 'Bennu', apophis: 'Apophis', dinkinesh: 'Dinkinesh', donaldjohanson: 'Donaldjohanson', eurybates: 'Eurybates', polymele: 'Polymele', leucus: 'Leucus', orus: 'Orus', patroclus: 'Patroclus', didymos: 'Didymos', psyche: 'Psyche', halley: '1P/Halley', gz: '21P/Giacobini–Zinner', gs: '26P/Grigg–Skjellerup', toutatis: 'Toutatis', kamooalewa: 'Kamoʻoalewa' };
const COMET = ['borrelly', 'wild2', 'tempel1', 'cg', 'hartley2', 'halley', 'gz', 'gs'];
/** form 0 = name, 1 = "at" (przy Marsie, am Mars), 2 = "past, around" (obok Marsa, den Mars) */
export function body(lang: Lang, k: string, form: 0 | 1 | 2 = 0): string {
  const b = BODY[k];
  if (b) { if (lang === 'en') return form ? b[0] : b[0].replace(/^the /, ''); return b[lang === 'pl' ? 1 : 2].split('|')[form]; }
  const n = SMALL[k] ?? k, comet = COMET.includes(k);
  if (!form) return n;
  if (lang === 'en') return `${comet ? 'the comet' : 'the asteroid'} ${n}`;
  if (lang === 'pl') return `${comet ? (form === 1 ? 'komecie' : 'komety') : form === 1 ? 'planetoidzie' : 'planetoidy'} ${n}`;
  return `${form === 1 ? (comet ? 'am Kometen' : 'am Asteroiden') : comet ? 'den Kometen' : 'den Asteroiden'} ${n}`;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** One event in a few words. */
export function moment(lang: Lang, m: Moment, e: Entry): string {
  const k = m.kind.replace('plan-', ''), b = m.body ?? '', B = (f: 0 | 1 | 2) => body(lang, b, f), ground = b === 'moon' || b === 'mars' || b === 'venus';
  if (lang === 'en') switch (k) {
    case 'launch': return e.result === 'fail' ? 'Launch, the rocket failed' : 'Launch';
    case 'flyby': return `${m.plan ? 'Flyby of' : 'Flew past'} ${B(1)}`;
    case 'orbit': return m.plan ? `Arrival at ${B(1)}` : BODY[b] || ['eros', 'bennu', 'vesta', 'ceres', 'cg', 'ryugu'].includes(b) ? (b === 'ryugu' ? `Arrived at ${B(1)}` : `Entered orbit around ${B(1)}`) : `Arrived at ${B(1)}`;
    case 'land': return `Landed on ${B(1)}`; case 'crash': return e.events.some((x) => x.kind === 'orbit') && b === 'mars' ? 'The lander crashed on Mars' : `Crashed on ${B(1)}`;
    case 'impact': return `Hit ${B(1)} as planned`; case 'entry': return `Entered the atmosphere of ${B(1)}`;
    case 'lost': return 'Contact lost'; case 'end': return 'End of the mission'; case 'return': return 'Back on Earth'; case 'sample': return `Collected samples on ${B(1)}`;
    case 'depart': return `Left ${B(1)}`; case 'reentry': return 'Burned up in the atmosphere of Earth'; case 'point': return `Reached ${B(1)}`; case 'near': return 'Closest approach to the Sun'; case 'shock': return 'Crossed the termination shock, where the solar wind slows down'; default: return 'Entered interstellar space';
  }
  if (lang === 'pl') switch (k) {
    case 'launch': return e.result === 'fail' ? 'Start, rakieta zawiodła' : 'Start';
    case 'flyby': return `Przelot obok ${B(2)}`;
    case 'orbit': return m.plan ? `Dotarcie do ${B(2)}` : BODY[b] || ['eros', 'bennu', 'vesta', 'ceres', 'cg'].includes(b) ? `Wejście na orbitę ${B(2)}` : `Dotarcie do ${B(2)}`;
    case 'land': return ground || b === 'titan' ? `Lądowanie na ${B(1)}` : `Lądowanie na ${B(1)}`; case 'crash': return e.events.some((x) => x.kind === 'orbit') && b === 'mars' ? 'Lądownik rozbił się na Marsie' : `Rozbicie się na ${B(1)}`;
    case 'impact': return `Planowe uderzenie w ${b === 'moon' ? 'Księżyc' : b === 'mercury' ? 'Merkurego' : COMET.includes(b) ? `kometę ${B(0)}` : `planetoidę ${B(0)}`}`; case 'entry': return `Wejście w atmosferę ${B(2)}`;
    case 'lost': return 'Utrata łączności'; case 'end': return 'Koniec misji'; case 'return': return 'Powrót na Ziemię'; case 'sample': return `Pobranie próbek z ${B(2)}`;
    case 'depart': return `Odlot od ${B(2)}`; case 'reentry': return 'Spłonięcie w atmosferze Ziemi'; case 'point': return `Dotarcie do ${B(2)}`; case 'near': return 'Najbliżej Słońca'; case 'shock': return 'Przejście przez szok końcowy, gdzie wiatr słoneczny zwalnia'; default: return 'Wejście w przestrzeń międzygwiazdową';
  }
  const on = b === 'moon' ? 'auf dem Mond' : b === 'mars' ? 'auf dem Mars' : b === 'venus' ? 'auf der Venus' : b === 'titan' ? 'auf Titan' : `auf ${COMET.includes(b) ? 'dem Kometen' : 'dem Asteroiden'} ${B(0)}`;
  const of = b === 'jupiter' || b === 'saturn' || b === 'mars' ? `des ${B(0)}` : `der ${B(0)}`;
  switch (k) {
    case 'launch': return e.result === 'fail' ? 'Start, die Rakete versagte' : 'Start';
    case 'flyby': return `Vorbeiflug ${B(1)}`;
    case 'orbit': return m.plan ? `Ankunft ${B(1)}` : BODY[b] || ['eros', 'bennu', 'vesta', 'ceres', 'cg'].includes(b) ? `Eintritt in die Umlaufbahn um ${B(2)}` : `Ankunft ${B(1)}`;
    case 'land': return `Landung ${on}`; case 'crash': return e.events.some((x) => x.kind === 'orbit') && b === 'mars' ? 'Der Lander zerschellte auf dem Mars' : `Aufschlag ${on}`;
    case 'impact': return `Geplanter Einschlag ${b === 'mercury' ? 'auf dem Merkur' : on}`; case 'entry': return `Eintritt in die Atmosphäre ${of}`;
    case 'lost': return 'Kontakt verloren'; case 'end': return 'Ende der Mission'; case 'return': return 'Zurück auf der Erde'; case 'sample': return `Probennahme ${on}`;
    case 'depart': return `Abflug ${b === 'moon' ? 'vom Mond' : `vom ${COMET.includes(b) ? 'Kometen' : 'Asteroiden'} ${B(0)}`}`; case 'reentry': return 'In der Erdatmosphäre verglüht'; case 'point': return `Ankunft ${B(1)}`; case 'near': return 'Größte Annäherung an die Sonne'; case 'shock': return 'Durchquerung des Terminationsschocks, wo der Sonnenwind langsamer wird'; default: return 'Eintritt in den interstellaren Raum';
  }
}

const en = {
  meta: { title: 'Solar system: where are the space probes now', description: 'A live map of the solar system with real flight paths of space probes from NASA/JPL Horizons: Voyager, Parker, Webb, the Mars orbiters and every mission to the Moon and planets since 1958.' },
  tab: 'Trajectories', h1: 'Where the probes are', lead: 'Real flight paths of missions to the Moon, the planets and beyond. See where every probe is now, or play the whole history since 1958.',
  loading: 'Loading flight paths…', failed: 'The flight paths could not be loaded.', retry: 'Try again', noPath: 'The path of this mission could not be loaded. The simplified one is shown.',
  views: { label: 'View', sun: 'Solar System', earth: 'Earth and Moon', back: 'Back to the map' },
  scale: { label: 'Distances', squeezed: 'Readable scale', real: 'True scale', squeezedNote: 'Outer distances are squeezed. Planets are drawn larger than they are.', realNote: 'Distances are true. Planets are drawn larger than they are.' },
  edges: { shock: 'Termination shock 84–94 au', pause: 'Heliopause 119–122 au', note: 'The edges of the bubble of the solar wind are drawn where Voyager 1 and 2 crossed them.' },
  frame: { label: 'Fixed', stars: 'Stars', sun: 'Direction of the Sun', moon: 'Direction of the Moon' },
  tools: { in: 'Zoom in', out: 'Zoom out', fit: 'Show everything', tilt: 'Look from the side or from above', full: 'Full screen', exit: 'Leave full screen' },
  map: 'Map of the solar system. W, A, S and D move it, plus and minus zoom, 0 shows everything, the space bar plays and pauses.',
  find: { title: 'Missions', label: 'Find a mission', ph: 'Voyager, Mars, 1969…', clear: 'Clear', none: 'No mission matches. Remove a filter or try another word.', dest: 'Destination', all: 'All', state: 'Status', count: (n: string) => `${n} missions`, one: '1 mission', add: 'Compare', drop: 'Remove from the map', full: 'Up to 6 missions can be shown together.' },
  states: { active: 'Active', ended: 'Finished', any: 'All', unknown: 'Status not confirmed' },
  dest: { moon: 'Moon', mercury: 'Mercury', venus: 'Venus', mars: 'Mars', outer: 'Outer planets', small: 'Asteroids and comets', sun: 'Sun', space: 'Telescopes' } as Record<Dest, string>,
  result: { fail: 'Rocket failed', stuck: 'Stuck in Earth orbit', lost: 'Lost', miss: 'Missed its goal', part: 'Partly successful', ok: 'Successful', way: 'On the way' } as Record<Result, string>,
  auto: { fail: 'The rocket failed and the probe never left for space.', stuck: 'The probe reached Earth orbit, but the stage that should have sent it on its way did not work.', lost: 'Contact was lost before the goal was reached.', miss: 'The probe missed its goal.', part: 'The mission reached only some of its goals.', ok: 'The mission reached its goal.', way: 'The probe is still on the way.' } as Record<Result, string>,
  panel: { close: 'Close', share: 'Copy link', copied: 'Link copied', follow: 'Follow', goal: 'Goal', by: 'By', rocket: 'Rocket', launch: 'Launch', inArchive: 'This launch in the archive', events: 'Events', jump: 'Go to this moment', planned: 'planned', above: 'above the surface', distance: 'distance', sources: 'Sources', orbitAt: (b: string) => `See its orbit around ${b}`, compared: 'On the map' },
  num: { earth: 'From Earth', sun: 'From the Sun', speed: 'Speed', speedSun: 'around the Sun', speedEarth: 'seen from Earth', light: 'Radio signal to Earth', none: 'unknown' },
  where: { before: 'Not launched yet at this time', over: 'The mission is over at this time', orbit: (b: string) => `In orbit around ${b}`, ground: (b: string) => `On the surface of ${b}`, at: (b: string) => `At ${b}`, unknown: 'On its way, position not published', near: 'Near Earth' },
  data: {
    path: 'Path: NASA/JPL Horizons', spice: 'Path: SPICE kernels of NASA’s NAIF archive', until: (d: string) => `The known path ends on ${d}.`, plan: (d: string) => `Dashed: predicted by the mission, up to ${d}.`,
    part: 'Only a part of the flight is known.', stage: 'This is the path of the last rocket stage, which flew close to the crew. The path of the capsule itself is not published.',
    calc: 'Approximate path, calculated by us', calcNote: 'No measured path was published. The dashed curve is calculated from the day of launch and the day of arrival and can be off by millions of kilometres.', none: 'No trajectory data', noneNote: 'Neither Horizons nor the NASA archive has a path for this flight, so none is drawn.',
    orbits: 'Orbit data available', dead: 'No signal is expected; the path is computed ahead.',
  },
  time: { label: 'Time', now: 'Now', live: 'Live', play: 'Play', pause: 'Pause', back: 'Play backwards', start: 'Go to the start', end: 'Go to the end', prev: 'Previous event', next: 'Next event', stepBack: 'One step back', stepOn: 'One step forward', speed: 'Speed', per: (x: string) => `${x} per second`, scrub: 'Point in time', history: 'History since 1958', stop: 'Leave the film', film: 'History of exploration', inFlight: (n: string) => `${n} missions under way`, inFlight1: '1 mission under way' },
  unit: { h: 'hour', hs: 'hours', d: 'day', ds: 'days', mo: 'month', mos: 'months', y: 'year', ys: 'years', au: 'au', mkm: 'million km', km: 'km', kms: 'km/s', min: 'min', s: 's', hh: 'h', under: 'under 1 s' },
  side: { sources: 'Sources', next: 'Coming up', last: 'Latest', hint: 'Choose a mission on the map or in the list.', wheel: 'Zoom: pinch, double click, or Ctrl and the wheel. Turn: drag with Shift.', toSun: 'to the Sun' },
  close: { orbits: 'In orbit', ground: 'On the surface', blind: 'In orbit, its path is not published', note: 'The shape and tilt of each orbit are real. Where the craft is on it changes every few hours and is not shown.', none: 'No craft here at this time.', day: (d: string) => `orbit of ${d}` },
  help: { title: 'Keyboard', rows: [['Space', 'Play or pause'], ['← →', 'One step back or forward'], ['Shift + ← →', 'Previous or next event'], ['Home, End', 'Start or end'], ['J', 'Play backwards'], ['+ −', 'Zoom'], ['W A S D', 'Move the map'], ['T', 'From the side or from above'], ['0', 'Show everything']] as [string, string][] },
  about: {
    title: 'Where the data comes from',
    items: [
      ['Measured paths', 'Positions of the planets and the probes come from Horizons, the ephemeris system of NASA’s Jet Propulsion Laboratory. A few older flights come from the SPICE archive of NASA’s NAIF group. Paths are simplified so that the error stays invisible: a few millionths of the distance.'],
      ['Calculated paths', 'For early flights to Venus, Mars and Mercury nobody published positions. There we draw a dashed curve between Earth on the launch day and the planet on the day of arrival. It shows the way roughly and is never mixed with measured data.'],
      ['Missions without a path', 'Many flights, such as Luna, Ranger, Surveyor and most Chinese Moon probes, have no public trajectory. They are listed with their dates and results, but no path is made up.'],
      ['Dates and events', 'Up to 2016 from Beyond Earth by Asif Siddiqi (NASA SP-2018-4041), landings and launches from the catalogue of Jonathan McDowell (GCAT), later ones from NASA, ESA, JAXA, ISRO and the other agencies. Flybys are measured in the Horizons data itself.'],
    ] as [string, string][],
    fresh: (d: string, e: string) => `Path data of ${d}. Status of the missions checked on ${e}.`, links: 'Sources',
  },
};
export type Text = typeof en;

const pl: Text = {
  meta: { title: 'Układ Słoneczny: gdzie są teraz sondy kosmiczne', description: 'Mapa Układu Słonecznego na żywo z prawdziwymi torami lotu sond z systemu NASA/JPL Horizons: Voyager, Parker, Webb, orbitery Marsa i wszystkie misje do Księżyca i planet od 1958 roku.' },
  tab: 'Trajektorie', h1: 'Gdzie są sondy', lead: 'Prawdziwe tory lotu misji do Księżyca, planet i dalej. Zobacz, gdzie teraz jest każda sonda, albo odtwórz całą historię od 1958 roku.',
  loading: 'Wczytywanie torów lotu…', failed: 'Nie udało się wczytać torów lotu.', retry: 'Spróbuj ponownie', noPath: 'Nie udało się wczytać toru tej misji. Widać wersję uproszczoną.',
  views: { label: 'Widok', sun: 'Układ Słoneczny', earth: 'Ziemia i Księżyc', back: 'Wróć do mapy' },
  scale: { label: 'Odległości', squeezed: 'Czytelna skala', real: 'Prawdziwa skala', squeezedNote: 'Dalsze odległości są ściśnięte. Planety są narysowane większe, niż są.', realNote: 'Odległości są prawdziwe. Planety są narysowane większe, niż są.' },
  edges: { shock: 'Szok końcowy 84–94 au', pause: 'Heliopauza 119–122 au', note: 'Granice bańki wiatru słonecznego narysowano tam, gdzie przekroczyły je Voyager 1 i 2.' },
  frame: { label: 'Nieruchome', stars: 'Gwiazdy', sun: 'Kierunek Słońca', moon: 'Kierunek Księżyca' },
  tools: { in: 'Przybliż', out: 'Oddal', fit: 'Pokaż całość', tilt: 'Patrz z boku lub z góry', full: 'Pełny ekran', exit: 'Zamknij pełny ekran' },
  map: 'Mapa Układu Słonecznego. Klawisze W, A, S i D ją przesuwają, plus i minus zmieniają powiększenie, 0 pokazuje całość, spacja odtwarza i zatrzymuje.',
  find: { title: 'Misje', label: 'Znajdź misję', ph: 'Voyager, Mars, 1969…', clear: 'Wyczyść', none: 'Żadna misja nie pasuje. Usuń filtr albo wpisz inne słowo.', dest: 'Cel', all: 'Wszystkie', state: 'Stan', count: (n) => `Misje: ${n}`, one: 'Misje: 1', add: 'Porównaj', drop: 'Usuń z mapy', full: 'Naraz można pokazać do 6 misji.' },
  states: { active: 'Czynne', ended: 'Zakończone', any: 'Wszystkie', unknown: 'Stan niepotwierdzony' },
  dest: { moon: 'Księżyc', mercury: 'Merkury', venus: 'Wenus', mars: 'Mars', outer: 'Planety zewnętrzne', small: 'Planetoidy i komety', sun: 'Słońce', space: 'Teleskopy' },
  result: { fail: 'Awaria rakiety', stuck: 'Utknęła na orbicie Ziemi', lost: 'Utracona', miss: 'Minęła cel', part: 'Częściowy sukces', ok: 'Udana', way: 'W drodze' },
  auto: { fail: 'Rakieta zawiodła i sonda nie poleciała w kosmos.', stuck: 'Sonda dotarła na orbitę Ziemi, ale stopień, który miał ją wysłać dalej, nie zadziałał.', lost: 'Łączność zerwała się, zanim sonda dotarła do celu.', miss: 'Sonda minęła cel.', part: 'Misja osiągnęła tylko część celów.', ok: 'Misja osiągnęła cel.', way: 'Sonda jest jeszcze w drodze.' },
  panel: { close: 'Zamknij', share: 'Kopiuj link', copied: 'Skopiowano link', follow: 'Śledź', goal: 'Cel', by: 'Kto', rocket: 'Rakieta', launch: 'Start', inArchive: 'Ten start w archiwum', events: 'Wydarzenia', jump: 'Przejdź do tej chwili', planned: 'plan', above: 'nad powierzchnią', distance: 'odległość', sources: 'Źródła', orbitAt: (b) => `Zobacz orbitę wokół ${b}`, compared: 'Na mapie' },
  num: { earth: 'Od Ziemi', sun: 'Od Słońca', speed: 'Prędkość', speedSun: 'względem Słońca', speedEarth: 'względem Ziemi', light: 'Sygnał radiowy do Ziemi', none: 'nieznana' },
  where: { before: 'W tej chwili jeszcze przed startem', over: 'W tej chwili już po misji', orbit: (b) => `Na orbicie ${b}`, ground: (b) => `Na powierzchni ${b}`, at: (b) => `Przy ${b}`, unknown: 'W drodze, położenia nie opublikowano', near: 'W pobliżu Ziemi' },
  data: {
    path: 'Tor lotu: NASA/JPL Horizons', spice: 'Tor lotu: pliki SPICE z archiwum NASA NAIF', until: (d) => `Znany tor kończy się ${d}.`, plan: (d) => `Linia przerywana: prognoza zespołu misji do ${d}.`,
    part: 'Znany jest tylko fragment lotu.', stage: 'To tor ostatniego stopnia rakiety, który leciał blisko załogi. Toru samej kapsuły nie opublikowano.',
    calc: 'Tor przybliżony, obliczony przez nas', calcNote: 'Zmierzonego toru nie opublikowano. Przerywana krzywa jest obliczona na podstawie dnia startu i dnia dotarcia do celu i może się różnić od prawdziwej o miliony kilometrów.', none: 'Brak danych o torze lotu', noneNote: 'Ani Horizons, ani archiwum NASA nie mają toru tego lotu, więc żaden nie jest narysowany.',
    orbits: 'Znana orbita', dead: 'Sonda już nie nadaje, tor jest wyliczony naprzód.',
  },
  time: { label: 'Czas', now: 'Teraz', live: 'Na żywo', play: 'Odtwórz', pause: 'Zatrzymaj', back: 'Odtwórz wstecz', start: 'Na początek', end: 'Na koniec', prev: 'Poprzednie wydarzenie', next: 'Następne wydarzenie', stepBack: 'Krok wstecz', stepOn: 'Krok naprzód', speed: 'Tempo', per: (x) => `${x} na sekundę`, scrub: 'Chwila', history: 'Historia od 1958 roku', stop: 'Zakończ film', film: 'Historia podboju kosmosu', inFlight: (n) => `Trwające misje: ${n}`, inFlight1: 'Trwające misje: 1' },
  unit: { h: 'godzina', hs: 'godz.', d: 'dzień', ds: 'dni', mo: 'miesiąc', mos: 'mies.', y: 'rok', ys: 'lata', au: 'au', mkm: 'mln km', km: 'km', kms: 'km/s', min: 'min', s: 's', hh: 'godz.', under: 'poniżej 1 s' },
  side: { sources: 'Źródła', next: 'Wkrótce', last: 'Ostatnio', hint: 'Wybierz misję na mapie albo na liście.', wheel: 'Powiększanie: dwa palce, podwójne kliknięcie albo Ctrl i kółko myszy. Obracanie: przeciągnij z Shiftem.', toSun: 'do Słońca' },
  close: { orbits: 'Na orbicie', ground: 'Na powierzchni', blind: 'Na orbicie, której nie opublikowano', note: 'Kształt i nachylenie każdej orbity są prawdziwe. Miejsce sondy na orbicie zmienia się co kilka godzin i nie jest pokazane.', none: 'W tej chwili nie ma tu żadnej sondy.', day: (d) => `orbita z ${d}` },
  help: { title: 'Klawiatura', rows: [['Spacja', 'Odtwórz lub zatrzymaj'], ['← →', 'Krok wstecz lub naprzód'], ['Shift + ← →', 'Poprzednie lub następne wydarzenie'], ['Home, End', 'Początek lub koniec'], ['J', 'Odtwórz wstecz'], ['+ −', 'Powiększenie'], ['W A S D', 'Przesuń mapę'], ['T', 'Z boku lub z góry'], ['0', 'Pokaż całość']] },
  about: {
    title: 'Skąd są dane',
    items: [
      ['Zmierzone tory', 'Położenia planet i sond pochodzą z Horizons, systemu efemeryd laboratorium NASA JPL. Kilka starszych lotów pochodzi z archiwum SPICE grupy NASA NAIF. Tory są uproszczone tak, by błąd był niewidoczny: to kilka milionowych części odległości.'],
      ['Obliczone tory', 'Dla wczesnych lotów do Wenus, Marsa i Merkurego nikt nie opublikował położeń. Rysujemy tam przerywaną krzywą między Ziemią w dniu startu a planetą w dniu dotarcia. Pokazuje ona drogę w przybliżeniu i nigdy nie miesza się z danymi zmierzonymi.'],
      ['Misje bez toru', 'Wiele lotów, na przykład Luna, Ranger, Surveyor i większość chińskich sond księżycowych, nie ma publicznie dostępnego toru. Są na liście z datami i wynikiem, ale żaden tor nie jest zmyślony.'],
      ['Daty i wydarzenia', 'Do 2016 roku z książki Beyond Earth Asifa Siddiqiego (NASA SP-2018-4041), lądowania i starty z katalogu Jonathana McDowella (GCAT), późniejsze z NASA, ESA, JAXA, ISRO i innych agencji. Przeloty obok planet są zmierzone w samych danych Horizons.'],
    ],
    fresh: (d, e) => `Dane o torach z ${d}. Stan misji sprawdzony ${e}.`, links: 'Źródła',
  },
};

const de: Text = {
  meta: { title: 'Sonnensystem: Wo sind die Raumsonden jetzt', description: 'Live-Karte des Sonnensystems mit echten Flugbahnen von Raumsonden aus NASA/JPL Horizons: Voyager, Parker, Webb, die Mars-Orbiter und alle Missionen zu Mond und Planeten seit 1958.' },
  tab: 'Flugbahnen', h1: 'Wo die Sonden sind', lead: 'Echte Flugbahnen der Missionen zum Mond, zu den Planeten und darüber hinaus. Sieh, wo jede Sonde gerade ist, oder spiele die ganze Geschichte seit 1958 ab.',
  loading: 'Flugbahnen werden geladen…', failed: 'Die Flugbahnen konnten nicht geladen werden.', retry: 'Erneut versuchen', noPath: 'Die Bahn dieser Mission konnte nicht geladen werden. Zu sehen ist die vereinfachte.',
  views: { label: 'Ansicht', sun: 'Sonnensystem', earth: 'Erde und Mond', back: 'Zurück zur Karte' },
  scale: { label: 'Abstände', squeezed: 'Übersichtlich', real: 'Maßstabsgetreu', squeezedNote: 'Große Abstände sind gestaucht. Die Planeten sind größer gezeichnet, als sie sind.', realNote: 'Die Abstände sind echt. Die Planeten sind größer gezeichnet, als sie sind.' },
  edges: { shock: 'Terminationsschock 84–94 AE', pause: 'Heliopause 119–122 AE', note: 'Die Grenzen der Sonnenwindblase sind dort gezeichnet, wo Voyager 1 und 2 sie durchquert haben.' },
  frame: { label: 'Fixiert', stars: 'Sterne', sun: 'Richtung zur Sonne', moon: 'Richtung zum Mond' },
  tools: { in: 'Vergrößern', out: 'Verkleinern', fit: 'Alles zeigen', tilt: 'Von der Seite oder von oben', full: 'Vollbild', exit: 'Vollbild beenden' },
  map: 'Karte des Sonnensystems. W, A, S und D verschieben sie, Plus und Minus zoomen, 0 zeigt alles, die Leertaste startet und pausiert.',
  find: { title: 'Missionen', label: 'Mission suchen', ph: 'Voyager, Mars, 1969…', clear: 'Löschen', none: 'Keine Mission passt. Entferne einen Filter oder versuche ein anderes Wort.', dest: 'Ziel', all: 'Alle', state: 'Status', count: (n) => `${n} Missionen`, one: '1 Mission', add: 'Vergleichen', drop: 'Von der Karte nehmen', full: 'Höchstens 6 Missionen gleichzeitig.' },
  states: { active: 'Aktiv', ended: 'Beendet', any: 'Alle', unknown: 'Status nicht bestätigt' },
  dest: { moon: 'Mond', mercury: 'Merkur', venus: 'Venus', mars: 'Mars', outer: 'Äußere Planeten', small: 'Asteroiden und Kometen', sun: 'Sonne', space: 'Teleskope' },
  result: { fail: 'Rakete versagte', stuck: 'In der Erdbahn geblieben', lost: 'Verloren', miss: 'Ziel verfehlt', part: 'Teilerfolg', ok: 'Erfolgreich', way: 'Unterwegs' },
  auto: { fail: 'Die Rakete versagte, die Sonde kam nie ins All.', stuck: 'Die Sonde erreichte die Erdumlaufbahn, doch die Stufe für den Weiterflug versagte.', lost: 'Der Kontakt brach vor dem Ziel ab.', miss: 'Die Sonde verfehlte ihr Ziel.', part: 'Die Mission erreichte nur einen Teil ihrer Ziele.', ok: 'Die Mission erreichte ihr Ziel.', way: 'Die Sonde ist noch unterwegs.' },
  panel: { close: 'Schließen', share: 'Link kopieren', copied: 'Link kopiert', follow: 'Folgen', goal: 'Ziel', by: 'Von', rocket: 'Rakete', launch: 'Start', inArchive: 'Dieser Start im Archiv', events: 'Ereignisse', jump: 'Zu diesem Moment', planned: 'geplant', above: 'über der Oberfläche', distance: 'Abstand', sources: 'Quellen', orbitAt: (b) => `Umlaufbahn um ${b} ansehen`, compared: 'Auf der Karte' },
  num: { earth: 'Von der Erde', sun: 'Von der Sonne', speed: 'Tempo', speedSun: 'um die Sonne', speedEarth: 'von der Erde aus', light: 'Funksignal zur Erde', none: 'unbekannt' },
  where: { before: 'Zu dieser Zeit noch nicht gestartet', over: 'Zu dieser Zeit schon beendet', orbit: (b) => `In der Umlaufbahn um ${b}`, ground: (b) => `Auf der Oberfläche: ${b}`, at: (b) => `${b}`, unknown: 'Unterwegs, Position nicht veröffentlicht', near: 'In Erdnähe' },
  data: {
    path: 'Flugbahn: NASA/JPL Horizons', spice: 'Flugbahn: SPICE-Dateien aus dem NAIF-Archiv der NASA', until: (d) => `Die bekannte Bahn endet am ${d}.`, plan: (d) => `Gestrichelt: Vorhersage des Missionsteams bis ${d}.`,
    part: 'Nur ein Teil des Flugs ist bekannt.', stage: 'Das ist die Bahn der letzten Raketenstufe, die nahe bei der Crew flog. Die Bahn der Kapsel selbst ist nicht veröffentlicht.',
    calc: 'Ungefähre Bahn, von uns berechnet', calcNote: 'Eine gemessene Bahn wurde nicht veröffentlicht. Die gestrichelte Kurve ist aus Starttag und Ankunftstag berechnet und kann um Millionen Kilometer abweichen.', none: 'Keine Bahndaten', noneNote: 'Weder Horizons noch das NASA-Archiv kennen die Bahn dieses Flugs, deshalb ist keine gezeichnet.',
    orbits: 'Umlaufbahn bekannt', dead: 'Es kommt kein Signal mehr, die Bahn ist vorausberechnet.',
  },
  time: { label: 'Zeit', now: 'Jetzt', live: 'Live', play: 'Abspielen', pause: 'Pause', back: 'Rückwärts abspielen', start: 'Zum Anfang', end: 'Zum Ende', prev: 'Voriges Ereignis', next: 'Nächstes Ereignis', stepBack: 'Ein Schritt zurück', stepOn: 'Ein Schritt vor', speed: 'Tempo', per: (x) => `${x} pro Sekunde`, scrub: 'Zeitpunkt', history: 'Geschichte seit 1958', stop: 'Film beenden', film: 'Geschichte der Erkundung', inFlight: (n) => `${n} laufende Missionen`, inFlight1: '1 laufende Mission' },
  unit: { h: 'Stunde', hs: 'Stunden', d: 'Tag', ds: 'Tage', mo: 'Monat', mos: 'Monate', y: 'Jahr', ys: 'Jahre', au: 'AE', mkm: 'Mio. km', km: 'km', kms: 'km/s', min: 'min', s: 's', hh: 'h', under: 'unter 1 s' },
  side: { sources: 'Quellen', next: 'Demnächst', last: 'Zuletzt', hint: 'Wähle eine Mission auf der Karte oder in der Liste.', wheel: 'Zoomen: zwei Finger, Doppelklick oder Strg und Mausrad. Drehen: mit Umschalt ziehen.', toSun: 'zur Sonne' },
  close: { orbits: 'In der Umlaufbahn', ground: 'Auf der Oberfläche', blind: 'In einer nicht veröffentlichten Umlaufbahn', note: 'Form und Neigung jeder Umlaufbahn sind echt. Wo die Sonde darauf gerade ist, ändert sich alle paar Stunden und wird nicht gezeigt.', none: 'Zu dieser Zeit ist hier keine Sonde.', day: (d) => `Bahn vom ${d}` },
  help: { title: 'Tastatur', rows: [['Leertaste', 'Abspielen oder Pause'], ['← →', 'Ein Schritt zurück oder vor'], ['Umschalt + ← →', 'Voriges oder nächstes Ereignis'], ['Pos1, Ende', 'Anfang oder Ende'], ['J', 'Rückwärts abspielen'], ['+ −', 'Zoom'], ['W A S D', 'Karte verschieben'], ['T', 'Von der Seite oder von oben'], ['0', 'Alles zeigen']] },
  about: {
    title: 'Woher die Daten kommen',
    items: [
      ['Gemessene Bahnen', 'Die Positionen der Planeten und Sonden stammen aus Horizons, dem Ephemeridensystem des Jet Propulsion Laboratory der NASA. Einige ältere Flüge kommen aus dem SPICE-Archiv der NASA-Gruppe NAIF. Die Bahnen sind so vereinfacht, dass der Fehler unsichtbar bleibt: wenige Millionstel des Abstands.'],
      ['Berechnete Bahnen', 'Für frühe Flüge zu Venus, Mars und Merkur hat niemand Positionen veröffentlicht. Dort zeichnen wir eine gestrichelte Kurve zwischen der Erde am Starttag und dem Planeten am Ankunftstag. Sie zeigt den Weg nur ungefähr und wird nie mit gemessenen Daten vermischt.'],
      ['Missionen ohne Bahn', 'Viele Flüge, etwa Luna, Ranger, Surveyor und die meisten chinesischen Mondsonden, haben keine öffentliche Flugbahn. Sie stehen mit Daten und Ergebnis in der Liste, erfunden wird nichts.'],
      ['Daten und Ereignisse', 'Bis 2016 aus Beyond Earth von Asif Siddiqi (NASA SP-2018-4041), Landungen und Starts aus dem Katalog von Jonathan McDowell (GCAT), spätere von NASA, ESA, JAXA, ISRO und den anderen Agenturen. Vorbeiflüge sind in den Horizons-Daten selbst gemessen.'],
    ],
    fresh: (d, e) => `Bahndaten vom ${d}. Status der Missionen geprüft am ${e}.`, links: 'Quellen',
  },
};
export const text = (lang: Lang): Text => ({ en, pl, de })[lang];
/** Day on which the status of every mission was checked with official sources. */
export const CHECKED = '2026-12-14';
export const cap1 = cap;
