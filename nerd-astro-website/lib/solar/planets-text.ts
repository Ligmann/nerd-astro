// Texts of the page /solar-system/ (planets and their events) in English, Polish and German.
import type { Lang } from '../site';
import { LOCALE } from '../trajectory/format';
import type { Category, PlanetEvent } from './events';
import { name, row } from './names';

const nf = (lang: Lang, x: number, d: number) => x.toLocaleString(LOCALE[lang], { minimumFractionDigits: d, maximumFractionDigits: d });
/** 0.0988° -> 5.9′, 1.52° -> 1.5° */
/** Whole minutes of arc: the library is exact to about a third of one. */
export const angle = (lang: Lang, deg: number) => (deg < 0.015 ? `< 1′` : deg < 1 ? `${nf(lang, deg * 60, 0)}′` : `${nf(lang, deg, deg < 10 ? 1 : 0)}°`);
/** Size of a planet in the sky. */
export const tiny = (lang: Lang, deg: number) => `${nf(lang, deg * 3600, deg * 3600 < 10 ? 1 : 0)}″`;
export const mkm = (lang: Lang, au: number) => `${nf(lang, au * 149.5978707, au * 149.6 < 100 ? 1 : 0)} ${{ en: 'million km', pl: 'mln km', de: 'Mio. km' }[lang]}`;
export const auText = (lang: Lang, au: number) => `${nf(lang, au, au < 10 ? 3 : 2)} ${lang === 'de' ? 'AE' : 'au'}`;
const span = (lang: Lang, min: number) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return lang === 'de' ? `${h} Std. ${m} Min.` : lang === 'pl' ? `${h} godz. ${m} min` : `${h} h ${m} min`; };

export function title(lang: Lang, e: PlanetEvent): string {
  const p = e.b[0], N = (f: 0 | 1 | 2 | 3) => name(lang, p, f), two = e.b;
  const great = e.kind === 'meeting' && two[0] === 'jupiter' && two[1] === 'saturn';
  if (lang === 'en') switch (e.kind) {
    case 'opposition': return `${N(0)} at opposition`; case 'conjunction': return two[0] === 'mercury' || two[0] === 'venus' ? `${N(0)} behind the Sun` : `${N(0)} in conjunction with the Sun`; case 'inferior': return `${N(0)} between Earth and the Sun`;
    case 'east': return `${N(0)} at greatest elongation east of the Sun, evening`; case 'west': return `${N(0)} at greatest elongation west of the Sun, morning`; case 'transit': return `Transit of ${N(0)} across the Sun`;
    case 'meeting': return great ? 'Great conjunction: Jupiter and Saturn' : `${name(lang, two[0])} close to ${name(lang, two[1])}`; case 'group': return two.length === 5 ? 'Five planets together in the sky' : `Four planets together: ${row(lang, two)}`;
    case 'perihelion': return `${N(0)} closest to the Sun`; case 'aphelion': return `${N(0)} farthest from the Sun`; case 'rings': return 'Saturn’s rings edge-on to Earth'; case 'ringsun': return 'Saturn’s rings edge-on to the Sun'; default: return `${N(0)} closest to Earth`;
  }
  if (lang === 'pl') switch (e.kind) {
    case 'opposition': return `Opozycja ${N(1)}`; case 'conjunction': return two[0] === 'mercury' || two[0] === 'venus' ? `${N(0)} za Słońcem` : `Koniunkcja ${N(1)} ze Słońcem`; case 'inferior': return `${N(0)} między Ziemią a Słońcem`;
    case 'east': return `${N(0)} w największej elongacji wschodniej, wieczorem`; case 'west': return `${N(0)} w największej elongacji zachodniej, rano`; case 'transit': return `Przejście ${N(1)} przed tarczą Słońca`;
    case 'meeting': return great ? 'Wielka koniunkcja Jowisza i Saturna' : `${name(lang, two[0])} blisko ${name(lang, two[1], 1)}`; case 'group': return two.length === 5 ? 'Pięć planet obok siebie na niebie' : `Cztery planety obok siebie: ${row(lang, two)}`;
    case 'perihelion': return `${N(0)} najbliżej Słońca`; case 'aphelion': return `${N(0)} najdalej od Słońca`; case 'rings': return 'Pierścienie Saturna ustawione bokiem do Ziemi'; case 'ringsun': return 'Pierścienie Saturna ustawione bokiem do Słońca'; default: return `${N(0)} najbliżej Ziemi`;
  }
  switch (e.kind) {
    case 'opposition': return `${N(0)} in Opposition`; case 'conjunction': return two[0] === 'mercury' || two[0] === 'venus' ? `${N(0)} hinter der Sonne` : `${N(0)} in Konjunktion mit der Sonne`; case 'inferior': return `${N(0)} zwischen Erde und Sonne`;
    case 'east': return `${N(0)} in größter östlicher Elongation, abends`; case 'west': return `${N(0)} in größter westlicher Elongation, morgens`; case 'transit': return `${N(0)} zieht vor der Sonne vorbei`;
    case 'meeting': return great ? 'Große Konjunktion: Jupiter und Saturn' : `${name(lang, two[0])} nahe bei ${name(lang, two[1])}`; case 'group': return two.length === 5 ? 'Fünf Planeten beieinander am Himmel' : `Vier Planeten beieinander: ${row(lang, two)}`;
    case 'perihelion': return `${N(0)} der Sonne am nächsten`; case 'aphelion': return `${N(0)} am weitesten von der Sonne`; case 'rings': return 'Saturnringe von der Erde aus genau von der Seite'; case 'ringsun': return 'Saturnringe von der Sonne aus genau von der Seite'; default: return `${N(0)} der Erde am nächsten`;
  }
}

/** What happens and what can be seen. */
export function explain(lang: Lang, e: PlanetEvent): string {
  const p = e.b[0], N = (f: 0 | 1 | 2 | 3 = 0) => name(lang, p, f), d = mkm(lang, e.v), a = angle(lang, e.v), far = p === 'uranus' || p === 'neptune', near = (e.sun ?? 99) < 15, dim = e.b.some((x) => x === 'uranus' || x === 'neptune'), sun = e.sun !== undefined ? nf(lang, e.sun, 0) : '';
  const t = e.first !== undefined ? span(lang, e.first + e.last!) : '';
  if (lang === 'en') switch (e.kind) {
    case 'opposition': return `Earth passes between the Sun and ${N()}. The planet rises at sunset, stays up all night and is near its closest and brightest for the year. Distance: ${d}. ${far ? 'A small telescope is needed to see its disc.' : 'This is the best time to observe it.'}`;
    case 'conjunction': return `${N()} stands on the far side of the Sun, ${d} from Earth. It is hidden in daylight and cannot be observed for some weeks.`;
    case 'inferior': return `${N()} passes between Earth and the Sun, ${d} away. It turns its night side to us and moves from the evening sky to the morning sky. Usually it misses the disc of the Sun; when it does not, we see a transit.`;
    case 'east': return `${N()} stands ${a} east of the Sun, the farthest of this lap. Look for it low in the west after sunset. A telescope shows a half-lit disc.`;
    case 'west': return `${N()} stands ${a} west of the Sun, the farthest of this lap. Look for it low in the east before sunrise. A telescope shows a half-lit disc.`;
    case 'transit': return `${N()} crosses the disc of the Sun as a small black dot. Seen from the centre of Earth it takes ${t}; at the middle the planet is ${a} from the centre of the disc. Never look at the Sun without a proper solar filter.`;
    case 'meeting': return `Seen from Earth the two planets are only ${a} apart.${e.v < 0.2 ? ' Both fit into one view of a telescope.' : e.v < 1 ? ' That is less than two widths of the full Moon.' : ''} In space they remain far from each other: they just lie in almost the same direction. ${near ? `They are only ${sun}° from the Sun, so the meeting is lost in twilight.` : dim ? 'Binoculars or a telescope are needed for the fainter one.' : `They stand ${sun}° from the Sun, so the pair can be seen with the naked eye.`}`;
    case 'group': return `${row(lang, e.b)} gather within ${a} of the sky along the ecliptic. ${near ? `The nearest of them is ${sun}° from the Sun, so not all can be seen.` : 'All can be seen with the naked eye.'} The planets do not stand in a line in space, as the map shows.`;
    case 'perihelion': return `${N()} reaches the point of its orbit nearest to the Sun: ${d}.${p === 'earth' ? ' The seasons do not depend on this: they come from the tilt of Earth’s axis.' : p === 'mars' ? ' Oppositions near this date bring Mars especially close to Earth.' : ''}`;
    case 'aphelion': return `${N()} reaches the point of its orbit farthest from the Sun: ${d}. The difference from January is only about 3 percent.`;
    case 'rings': return `Earth crosses the plane of Saturn’s rings. They are only tens of metres thick, so seen edge-on they vanish for a while even in large telescopes.${near ? ` Saturn is ${sun}° from the Sun, so this crossing is hard to see.` : ''}`;
    case 'ringsun': return `Sunlight falls exactly on the edge of Saturn’s rings. It is equinox on Saturn: the Sun begins to light the other face of the rings, and their shadow on the planet is a thin line.`;
    default: return `${N()} is ${d} from Earth, the closest of this approach. ${p === 'mars' ? 'It comes a few days away from opposition, because the orbits are not circles.' : 'No planet comes closer to us than Venus, but then its night side faces Earth.'}`;
  }
  if (lang === 'pl') switch (e.kind) {
    case 'opposition': return `Ziemia przechodzi między Słońcem a ${N(2)}. Planeta wschodzi o zachodzie Słońca, świeci całą noc i jest w tym roku mniej więcej najbliżej i najjaśniejsza. Odległość: ${d}. ${far ? 'Jej tarczę pokaże dopiero teleskop.' : 'To najlepszy czas na obserwacje.'}`;
    case 'conjunction': return `${N()} znajduje się po drugiej stronie Słońca, ${d} od Ziemi. Ginie w jego blasku i przez kilka tygodni nie da się jej obserwować.`.replace('nie da się jej', p === 'venus' ? 'nie da się jej' : 'nie da się go');
    case 'inferior': return `${N()} przechodzi między Ziemią a Słońcem w odległości ${d}. Zwraca ku nam nocną stronę i przenosi się z wieczornego nieba na poranne. Zwykle mija tarczę Słońca. Gdy trafi dokładnie na nią, widzimy tranzyt.`;
    case 'east': return `${N()} oddala się na ${a} na wschód od Słońca, najdalej w tym obiegu. Szukaj nisko na zachodzie po zachodzie Słońca. Teleskop pokaże tarczę oświetloną w połowie.`;
    case 'west': return `${N()} oddala się na ${a} na zachód od Słońca, najdalej w tym obiegu. Szukaj nisko na wschodzie przed wschodem Słońca. Teleskop pokaże tarczę oświetloną w połowie.`;
    case 'transit': return `${N()} przesuwa się przed tarczą Słońca jako mała czarna kropka. Dla środka Ziemi trwa to ${t}, a w połowie planeta jest ${a} od środka tarczy. Nigdy nie patrz na Słońce bez odpowiedniego filtra.`;
    case 'meeting': return `Na niebie dzieli je tylko ${a}.${e.v < 0.2 ? ' Obie planety mieszczą się w jednym polu widzenia teleskopu.' : e.v < 1 ? ' To mniej niż dwie szerokości Księżyca w pełni.' : ''} W przestrzeni są od siebie daleko, tylko leżą w prawie tym samym kierunku. ${near ? `Są zaledwie ${sun}° od Słońca, więc spotkanie ginie w blasku zmierzchu.` : dim ? 'Do słabszej z nich potrzebna jest lornetka lub teleskop.' : `Są ${sun}° od Słońca, więc parę widać gołym okiem.`}`;
    case 'group': return `${row(lang, e.b)} zbierają się na odcinku ${a} nieba wzdłuż ekliptyki. ${near ? `Najbliższa Słońca jest ${sun}° od niego, więc nie wszystkie da się zobaczyć.` : 'Wszystkie widać gołym okiem.'} W przestrzeni planety nie stoją w jednej linii, co pokazuje mapa.`;
    case 'perihelion': return `${N()} jest w punkcie swojej orbity najbliższym Słońca: ${d}.${p === 'earth' ? ' Pory roku od tego nie zależą, wynikają z nachylenia osi Ziemi.' : p === 'mars' ? ' Opozycje w pobliżu tej daty przybliżają Marsa do Ziemi najbardziej.' : ''}`;
    case 'aphelion': return `${N()} jest w punkcie swojej orbity najdalszym od Słońca: ${d}. Różnica w porównaniu ze styczniem to tylko około 3 procent.`;
    case 'rings': return `Ziemia przechodzi przez płaszczyznę pierścieni Saturna. Mają tylko dziesiątki metrów grubości, więc oglądane z boku znikają na pewien czas nawet w dużych teleskopach.${near ? ` Saturn jest ${sun}° od Słońca, więc to przejście trudno zobaczyć.` : ''}`;
    case 'ringsun': return `Słońce świeci dokładnie w krawędź pierścieni Saturna. Na planecie panuje równonoc: światło zaczyna padać na drugą stronę pierścieni, a ich cień na planecie jest cienką kreską.`;
    default: return `${N()} jest ${d} od Ziemi, najbliżej podczas tego zbliżenia. ${p === 'mars' ? 'Wypada to kilka dni od opozycji, bo orbity nie są okręgami.' : 'Żadna planeta nie zbliża się do nas bardziej niż Wenus, ale zwraca wtedy ku Ziemi nocną stronę.'}`;
  }
  switch (e.kind) {
    case 'opposition': return `Die Erde zieht zwischen der Sonne und ${N(2)} hindurch. Der Planet geht bei Sonnenuntergang auf, steht die ganze Nacht am Himmel und ist in diesem Jahr etwa am nächsten und hellsten. Entfernung: ${d}. ${far ? 'Sein Scheibchen zeigt erst ein Teleskop.' : 'Das ist die beste Zeit zum Beobachten.'}`;
    case 'conjunction': return `${N()} steht jenseits der Sonne, ${d} von der Erde entfernt, und ist in ihrem Licht einige Wochen lang nicht zu beobachten.`;
    case 'inferior': return `${N()} zieht in ${d} Entfernung zwischen Erde und Sonne hindurch, wendet uns die Nachtseite zu und wechselt vom Abend- an den Morgenhimmel. Meist geht der Planet an der Sonnenscheibe vorbei. Trifft er sie, sehen wir einen Transit.`;
    case 'east': return `${N()} steht ${a} östlich der Sonne, so weit wie sonst nie in diesem Umlauf. Nach Sonnenuntergang tief im Westen suchen. Im Teleskop ist der Planet halb beleuchtet.`;
    case 'west': return `${N()} steht ${a} westlich der Sonne, so weit wie sonst nie in diesem Umlauf. Vor Sonnenaufgang tief im Osten suchen. Im Teleskop ist der Planet halb beleuchtet.`;
    case 'transit': return `${N()} zieht als kleiner schwarzer Punkt über die Sonnenscheibe. Vom Erdmittelpunkt aus dauert das ${t}, zur Mitte steht der Planet ${a} vom Zentrum der Scheibe entfernt. Nie ohne geeigneten Sonnenfilter in die Sonne schauen.`;
    case 'meeting': return `Am Himmel trennen die beiden Planeten nur ${a}.${e.v < 0.2 ? ' Beide passen in ein Blickfeld des Teleskops.' : e.v < 1 ? ' Das ist weniger als zwei Vollmondbreiten.' : ''} Im Raum sind sie weit voneinander entfernt, sie liegen nur fast in derselben Richtung. ${near ? `Sie stehen nur ${sun}° von der Sonne, das Treffen geht in der Dämmerung unter.` : dim ? 'Für den schwächeren braucht man ein Fernglas oder Teleskop.' : `Sie stehen ${sun}° von der Sonne, das Paar ist mit bloßem Auge zu sehen.`}`;
    case 'group': return `${row(lang, e.b)} versammeln sich auf ${a} des Himmels entlang der Ekliptik. ${near ? `Der sonnennächste steht ${sun}° von der Sonne, deshalb sind nicht alle zu sehen.` : 'Alle sind mit bloßem Auge zu sehen.'} Im Raum stehen die Planeten nicht in einer Linie, das zeigt die Karte.`;
    case 'perihelion': return `${N()} erreicht den sonnennächsten Punkt der Umlaufbahn: ${d}.${p === 'earth' ? ' Die Jahreszeiten hängen davon nicht ab, sie entstehen durch die Neigung der Erdachse.' : p === 'mars' ? ' Oppositionen um dieses Datum bringen den Mars der Erde besonders nah.' : ''}`;
    case 'aphelion': return `${N()} erreicht den sonnenfernsten Punkt der Umlaufbahn: ${d}. Der Unterschied zum Januar beträgt nur etwa 3 Prozent.`;
    case 'rings': return `Die Erde durchquert die Ebene der Saturnringe. Sie sind nur einige Dutzend Meter dick und verschwinden von der Seite gesehen für eine Weile selbst in großen Teleskopen.${near ? ` Saturn steht ${sun}° von der Sonne, dieser Durchgang ist kaum zu beobachten.` : ''}`;
    case 'ringsun': return `Das Sonnenlicht fällt genau auf die Kante der Saturnringe. Auf dem Saturn ist Tagundnachtgleiche: Die Sonne beginnt, die andere Seite der Ringe zu beleuchten, ihr Schatten auf dem Planeten ist nur ein dünner Strich.`;
    default: return `${N()} ist ${d} von der Erde entfernt, so nah wie sonst nicht bei dieser Annäherung. ${p === 'mars' ? 'Das ist einige Tage vor oder nach der Opposition, weil die Bahnen keine Kreise sind.' : 'Kein Planet kommt uns näher als die Venus, doch dann zeigt sie der Erde die Nachtseite.'}`;
  }
}

/** Events with a story: kind-bodies-year -> en | pl | de */
export const STORY: Record<string, [string, string, string]> = {
  'transit-venus-1761': ['Expeditions sailed to many countries to time this transit and measure the distance to the Sun. Mikhail Lomonosov took a glow around the planet as a sign of its atmosphere.', 'Wyprawy popłynęły do wielu krajów, by zmierzyć czas przejścia i z niego wyliczyć odległość do Słońca. Michaił Łomonosow uznał poświatę wokół planety za znak jej atmosfery.', 'Expeditionen reisten in viele Länder, um den Durchgang zu messen und daraus die Entfernung der Sonne zu berechnen. Michail Lomonossow deutete einen Lichtsaum um den Planeten als Zeichen einer Atmosphäre.'],
  'transit-venus-1769': ['James Cook sailed to Tahiti to observe it. Together with the measurements of 1761 it gave the first good distance between Earth and the Sun.', 'James Cook popłynął na Tahiti, by go obserwować. Razem z pomiarami z 1761 roku dał pierwszą dobrą odległość Ziemi od Słońca.', 'James Cook segelte nach Tahiti, um ihn zu beobachten. Zusammen mit den Messungen von 1761 ergab er die erste gute Entfernung zwischen Erde und Sonne.'],
  'transit-venus-1874': ['The first transit of Venus that could be photographed.', 'Pierwsze przejście Wenus, które można było sfotografować.', 'Der erste Venustransit, der fotografiert werden konnte.'],
  'transit-venus-1882': ['The last transit of Venus for more than 121 years.', 'Ostatnie przejście Wenus na ponad 121 lat.', 'Der letzte Venustransit für mehr als 121 Jahre.'],
  'transit-venus-2004': ['The first one seen by anyone alive. All of it was visible from Europe.', 'Pierwsze, które widział ktokolwiek z żyjących. W Europie było widoczne w całości.', 'Der erste, den heute lebende Menschen sahen. In Europa war er ganz zu sehen.'],
  'transit-venus-2012': ['The last transit of Venus of this century. The next one comes in December 2117.', 'Ostatnie przejście Wenus w tym stuleciu. Następne będzie w grudniu 2117 roku.', 'Der letzte Venustransit dieses Jahrhunderts. Der nächste folgt im Dezember 2117.'],
  'transit-mercury-2019': ['The latest transit of Mercury. The next one is on 13 November 2032.', 'Ostatnie jak dotąd przejście Merkurego. Następne będzie 13 listopada 2032 roku.', 'Der bisher letzte Merkurtransit. Der nächste folgt am 13. November 2032.'],
  'transit-mercury-2032': ['The next transit of Mercury, visible from most of Europe.', 'Najbliższe przejście Merkurego, widoczne z większości Europy.', 'Der nächste Merkurtransit, in den meisten Teilen Europas zu sehen.'],
  'transit-venus-2117': ['The next transit of Venus after those of 2004 and 2012.', 'Następne przejście Wenus po tych z 2004 i 2012 roku.', 'Der nächste Venustransit nach denen von 2004 und 2012.'],
  'meeting-jupiter-saturn-2020': ['The closest great conjunction since 1623, and the first easy to see since 1226. Both planets and their moons fitted into one view of a telescope.', 'Najciaśniejsza wielka koniunkcja od 1623 roku, a pierwsza łatwa do zobaczenia od 1226. Obie planety z księżycami mieściły się w jednym polu widzenia teleskopu.', 'Die engste große Konjunktion seit 1623 und die erste gut sichtbare seit 1226. Beide Planeten passten mit ihren Monden in ein Blickfeld des Teleskops.'],
  'meeting-jupiter-saturn-2040': ['The next great conjunction. Jupiter catches up with Saturn about every 20 years.', 'Następna wielka koniunkcja. Jowisz dogania Saturna mniej więcej co 20 lat.', 'Die nächste große Konjunktion. Jupiter holt Saturn etwa alle 20 Jahre ein.'],
  'meeting-jupiter-saturn-2080': ['Almost as close as the one of 2020.', 'Prawie tak ciasna jak ta z 2020 roku.', 'Fast so eng wie die von 2020.'],
  'closest-mars-2003': ['Mars had not been this close for almost 60,000 years. It will be a little closer again in 2287.', 'Mars nie był tak blisko od prawie 60 tysięcy lat. Nieco bliżej znajdzie się dopiero w 2287 roku.', 'So nah war der Mars fast 60 000 Jahre lang nicht. Etwas näher kommt er erst wieder im Jahr 2287.'],
  'closest-mars-2018': ['The closest Mars between 2003 and 2035. A dust storm covered the whole planet at that time.', 'Mars najbliżej między 2003 a 2035 rokiem. Całą planetę okrywała wtedy burza pyłowa.', 'Der nächste Mars zwischen 2003 und 2035. Ein Staubsturm hüllte damals den ganzen Planeten ein.'],
  'closest-mars-2035': ['The best approach of Mars since 2018.', 'Najlepsze zbliżenie Marsa od 2018 roku.', 'Die beste Annäherung des Mars seit 2018.'],
  'group-mercury-venus-mars-jupiter-saturn-2000': ['Newspapers announced disasters. Nothing happened: the pull of the planets on Earth is tiny compared with that of the Moon.', 'Gazety zapowiadały katastrofy. Nic się nie stało: przyciąganie planet jest znikome w porównaniu z Księżycem.', 'Zeitungen kündigten Katastrophen an. Nichts geschah: Die Anziehung der Planeten ist winzig im Vergleich zu der des Mondes.'],
  'group-mercury-venus-mars-jupiter-saturn-1962': ['A total solar eclipse took place at the same time, so the planets could be seen together around the dark Sun.', 'W tym samym czasie było całkowite zaćmienie Słońca, więc planety dało się zobaczyć razem obok ciemnej tarczy.', 'Zur selben Zeit gab es eine totale Sonnenfinsternis, sodass die Planeten neben der dunklen Sonne zusammen zu sehen waren.'],
  'group-mercury-venus-mars-jupiter-saturn-2040': ['The tightest gathering of the five bright planets in this century, in the evening sky.', 'Najciaśniejsze w tym stuleciu zgrupowanie pięciu jasnych planet, na wieczornym niebie.', 'Das engste Treffen der fünf hellen Planeten in diesem Jahrhundert, am Abendhimmel.'],
  'rings-saturn-2025': ['The latest time the rings disappeared. Saturn stood too close to the Sun to watch it well.', 'Ostatni raz, kiedy pierścienie zniknęły. Saturn był zbyt blisko Słońca, by wygodnie to obserwować.', 'Das bisher letzte Verschwinden der Ringe. Saturn stand zu nah an der Sonne, um es gut zu beobachten.'],
  'rings-saturn-1980': ['Astronomers used the missing glare of the rings to search for small moons of Saturn.', 'Astronomowie wykorzystali brak blasku pierścieni do szukania małych księżyców Saturna.', 'Astronomen nutzten die fehlende Helligkeit der Ringe, um kleine Saturnmonde zu suchen.'],
  'rings-saturn-2038': ['The first of three crossings within nine months, so the rings can be seen fading several times.', 'Pierwsze z trzech przejść w ciągu dziewięciu miesięcy, więc pierścienie kilka razy zbledną i wrócą.', 'Der erste von drei Durchgängen in neun Monaten: Die Ringe verblassen mehrmals und kehren zurück.'],
};
export const storyOf = (lang: Lang, e: PlanetEvent) => STORY[`${e.kind}-${e.b.join('-')}-${new Date(e.t).getUTCFullYear()}`]?.[lang === 'en' ? 0 : lang === 'pl' ? 1 : 2];

const en = {
  meta: ['Map of the planets and their events', 'Where the planets are on any day from 1700 to 2200, with oppositions, conjunctions, transits and planet groupings, seen from above and from Earth.'],
  h1: 'Planets and their events', lead: 'Where the planets are on any day from 1700 to 2200, and what that looks like from Earth.',
  loading: 'Calculating the planets…', failed: 'The list of events could not be loaded. Check the connection and try again.', outside: (y: number) => `Events are calculated for the years 1700 to 2199, but the clock of this device shows the year ${y}. Check the date in the settings of the device.`, retry: 'Try again',
  view: { label: 'View', both: 'Both', map: 'From above', sky: 'From Earth', moons: (p: string) => `Moons of ${p}` }, back: 'Back to the planets',
  mapLabel: 'Map of the planets seen from above. W, A, S and D move it, plus and minus zoom, 0 shows everything, the space bar plays and pauses.', skyLabel: 'The sky along the ecliptic as seen from Earth. East is on the left.',
  skyNote: 'Sky seen from Earth, east on the left', date: 'Date', go: 'Go to a date',
  list: { title: 'Events', when: 'Time', next: 'Coming', past: 'Past', best: 'Highlights', kind: 'Kind', planet: 'Planet', all: 'All planets', none: 'No event matches. Remove a filter.', more: 'Show more', count: (n: string) => `${n} events`, save: 'Calendar file', saveNote: 'The events listed here, for your calendar' },
  cat: { meeting: 'Meetings', opposition: 'Oppositions', elongation: 'Best evenings and mornings', sun: 'With the Sun', transit: 'Transits', group: 'Groups', rings: 'Saturn’s rings', orbit: 'Closest to the Sun' } as Record<Category, string>,
  event: { close: 'Close', cal: 'Add to calendar', link: 'Copy link', copied: 'Link copied', go: 'Show this moment', naked: 'Visible to the naked eye', time: 'Time', begin: 'Begins', mid: 'Middle', end: 'Ends', sep: 'Apart', dist: 'Distance', from: 'From the Sun', width: 'Within', loc: 'your time' },
  planet: { title: 'Planets on this day', earth: 'From Earth', sun: 'From the Sun', light: 'Light time', mag: 'Brightness', size: 'Size in the sky', in: 'In', lit: 'Lit', moons: 'Show the moons', hint: 'Choose an event in the list, or a planet on the map.', next: 'Coming up', moonNote: 'Moons are valid from 1950 to 2050. Sizes of the dots are not to scale, distances are.', moonOut: 'The moons are known here only from 1950 to 2050.' },
  range: { label: 'Time line', year: '1 year', ten: '10 years', all: '500 years' },
  time: { history: 'Play this year' },
  about: { title: 'How this is calculated', items: [
    ['Planets', 'Positions come from astronomy-engine, an open library with the VSOP87 theory of the planets, calculated in your browser. Compared with NASA/JPL Horizons the planets differ by less than one arcminute between 1700 and 2200; that is the range this page accepts.'],
    ['Events', 'Times are for the centre of Earth, in UTC. Conjunctions with the Sun and oppositions are the moment of equal or opposite ecliptic longitude. Meetings of planets are the moment when they are closest in the sky.'],
    ['Sizes', 'Planets are drawn larger than they are. In the readable scale outer distances are squeezed, so straight lines of sight look bent.'],
    ['Moons', 'Galilean moons are calculated with the same library. Orbits of the other moons are fitted to NASA/JPL Horizons.'],
  ] as [string, string][], sources: 'Sources' },
};
export type PlanetsText = typeof en;
const pl: PlanetsText = {
  meta: ['Mapa planet i ich wydarzeń', 'Gdzie są planety w dowolnym dniu od 1700 do 2200 roku: opozycje, koniunkcje, tranzyty i zgrupowania planet, widziane z góry i z Ziemi.'],
  h1: 'Planety i ich wydarzenia', lead: 'Gdzie są planety w dowolnym dniu od 1700 do 2200 roku i jak to wygląda z Ziemi.',
  loading: 'Obliczanie położeń planet…', failed: 'Nie udało się wczytać listy wydarzeń. Sprawdź połączenie i spróbuj ponownie.', outside: (y) => `Wydarzenia są obliczone dla lat 1700–2199, a zegar tego urządzenia pokazuje rok ${y}. Sprawdź datę w ustawieniach urządzenia.`, retry: 'Spróbuj ponownie',
  view: { label: 'Widok', both: 'Oba', map: 'Z góry', sky: 'Z Ziemi', moons: (p) => `Księżyce ${p}` }, back: 'Wróć do planet',
  mapLabel: 'Mapa planet widzianych z góry. Klawisze W, A, S i D ją przesuwają, plus i minus zmieniają powiększenie, 0 pokazuje całość, spacja odtwarza i zatrzymuje.', skyLabel: 'Niebo wzdłuż ekliptyki widziane z Ziemi. Wschód jest po lewej.',
  skyNote: 'Niebo widziane z Ziemi, wschód po lewej', date: 'Data', go: 'Przejdź do daty',
  list: { title: 'Wydarzenia', when: 'Czas', next: 'Nadchodzące', past: 'Minione', best: 'Wyjątkowe', kind: 'Rodzaj', planet: 'Planeta', all: 'Wszystkie planety', none: 'Nic nie pasuje. Usuń któryś filtr.', more: 'Pokaż więcej', count: (n) => `Wydarzenia: ${n}`, save: 'Plik kalendarza', saveNote: 'Wydarzenia z tej listy do twojego kalendarza' },
  cat: { meeting: 'Spotkania', opposition: 'Opozycje', elongation: 'Najlepsze wieczory i poranki', sun: 'Ze Słońcem', transit: 'Tranzyty', group: 'Zgrupowania', rings: 'Pierścienie Saturna', orbit: 'Najbliżej Słońca' },
  event: { close: 'Zamknij', cal: 'Dodaj do kalendarza', link: 'Kopiuj link', copied: 'Skopiowano link', go: 'Pokaż ten moment', naked: 'Widoczne gołym okiem', time: 'Czas', begin: 'Początek', mid: 'Środek', end: 'Koniec', sep: 'Odstęp', dist: 'Odległość', from: 'Od Słońca', width: 'Na odcinku', loc: 'twój czas' },
  planet: { title: 'Planety tego dnia', earth: 'Od Ziemi', sun: 'Od Słońca', light: 'Światło leci', mag: 'Jasność', size: 'Rozmiar na niebie', in: 'Gwiazdozbiór', lit: 'Oświetlona część', moons: 'Pokaż księżyce', hint: 'Wybierz wydarzenie z listy albo planetę na mapie.', next: 'Najbliższe', moonNote: 'Położenia księżyców są ważne od 1950 do 2050 roku. Kropki nie zachowują skali, odległości tak.', moonOut: 'Księżyce znamy tu tylko od 1950 do 2050 roku.' },
  range: { label: 'Oś czasu', year: '1 rok', ten: '10 lat', all: '500 lat' },
  time: { history: 'Odtwórz ten rok' },
  about: { title: 'Jak to jest liczone', items: [
    ['Planety', 'Położenia liczy w twojej przeglądarce otwarta biblioteka astronomy-engine z teorią planet VSOP87. W porównaniu z NASA/JPL Horizons planety różnią się o mniej niż jedną minutę kątową od 1700 do 2200 roku i taki zakres przyjmuje ta strona.'],
    ['Wydarzenia', 'Czasy podano dla środka Ziemi, w UTC. Koniunkcje ze Słońcem i opozycje to chwile równej albo przeciwnej długości ekliptycznej. Spotkania planet to chwile, gdy na niebie są najbliżej siebie.'],
    ['Rozmiary', 'Planety są narysowane większe, niż są. W czytelnej skali dalsze odległości są ściśnięte, dlatego proste linie patrzenia wyglądają na wygięte.'],
    ['Księżyce', 'Księżyce galileuszowe liczy ta sama biblioteka. Orbity pozostałych dopasowano do danych NASA/JPL Horizons.'],
  ], sources: 'Źródła' },
};
const de: PlanetsText = {
  meta: ['Karte der Planeten und ihrer Ereignisse', 'Wo die Planeten an jedem Tag von 1700 bis 2200 stehen: Oppositionen, Konjunktionen, Transite und Planetentreffen, von oben und von der Erde aus gesehen.'],
  h1: 'Planeten und ihre Ereignisse', lead: 'Wo die Planeten an jedem Tag von 1700 bis 2200 stehen und wie das von der Erde aus aussieht.',
  loading: 'Planeten werden berechnet…', failed: 'Die Liste der Ereignisse konnte nicht geladen werden. Prüfe die Verbindung und versuche es erneut.', outside: (y) => `Die Ereignisse sind für die Jahre 1700 bis 2199 berechnet, die Uhr dieses Geräts zeigt aber das Jahr ${y}. Prüfe das Datum in den Einstellungen des Geräts.`, retry: 'Erneut versuchen',
  view: { label: 'Ansicht', both: 'Beide', map: 'Von oben', sky: 'Von der Erde', moons: (p) => `Monde ${p}` }, back: 'Zurück zu den Planeten',
  mapLabel: 'Karte der Planeten von oben. W, A, S und D verschieben sie, Plus und Minus zoomen, 0 zeigt alles, die Leertaste startet und pausiert.', skyLabel: 'Der Himmel entlang der Ekliptik von der Erde aus. Osten ist links.',
  skyNote: 'Himmel von der Erde aus, Osten links', date: 'Datum', go: 'Zu einem Datum springen',
  list: { title: 'Ereignisse', when: 'Zeit', next: 'Kommende', past: 'Vergangene', best: 'Besondere', kind: 'Art', planet: 'Planet', all: 'Alle Planeten', none: 'Nichts passt. Entferne einen Filter.', more: 'Mehr zeigen', count: (n) => `${n} Ereignisse`, save: 'Kalenderdatei', saveNote: 'Die Ereignisse dieser Liste für deinen Kalender' },
  cat: { meeting: 'Treffen', opposition: 'Oppositionen', elongation: 'Beste Abende und Morgen', sun: 'Mit der Sonne', transit: 'Transite', group: 'Gruppen', rings: 'Saturnringe', orbit: 'Der Sonne am nächsten' },
  event: { close: 'Schließen', cal: 'In den Kalender', link: 'Link kopieren', copied: 'Link kopiert', go: 'Diesen Moment zeigen', naked: 'Mit bloßem Auge sichtbar', time: 'Zeit', begin: 'Beginn', mid: 'Mitte', end: 'Ende', sep: 'Abstand', dist: 'Entfernung', from: 'Von der Sonne', width: 'Innerhalb von', loc: 'deine Zeit' },
  planet: { title: 'Planeten an diesem Tag', earth: 'Von der Erde', sun: 'Von der Sonne', light: 'Lichtlaufzeit', mag: 'Helligkeit', size: 'Größe am Himmel', in: 'Sternbild', lit: 'Beleuchtet', moons: 'Monde zeigen', hint: 'Wähle ein Ereignis in der Liste oder einen Planeten auf der Karte.', next: 'Demnächst', moonNote: 'Die Monde gelten von 1950 bis 2050. Die Punkte sind nicht maßstabsgetreu, die Abstände schon.', moonOut: 'Die Monde sind hier nur von 1950 bis 2050 bekannt.' },
  range: { label: 'Zeitleiste', year: '1 Jahr', ten: '10 Jahre', all: '500 Jahre' },
  time: { history: 'Dieses Jahr abspielen' },
  about: { title: 'So wird gerechnet', items: [
    ['Planeten', 'Die Positionen berechnet dein Browser mit astronomy-engine, einer offenen Bibliothek mit der Planetentheorie VSOP87. Im Vergleich mit NASA/JPL Horizons weichen die Planeten zwischen 1700 und 2200 um weniger als eine Bogenminute ab; diesen Zeitraum nimmt die Seite an.'],
    ['Ereignisse', 'Die Zeiten gelten für den Erdmittelpunkt, in UTC. Konjunktionen mit der Sonne und Oppositionen sind die Momente gleicher oder entgegengesetzter ekliptikaler Länge. Treffen von Planeten sind die Momente, in denen sie sich am Himmel am nächsten sind.'],
    ['Größen', 'Die Planeten sind größer gezeichnet, als sie sind. In der übersichtlichen Skala sind große Abstände gestaucht, deshalb wirken gerade Sichtlinien gebogen.'],
    ['Monde', 'Die galileischen Monde berechnet dieselbe Bibliothek. Die Bahnen der übrigen sind an NASA/JPL Horizons angepasst.'],
  ], sources: 'Quellen' },
};
export const planetsText = (lang: Lang) => ({ en, pl, de })[lang];
