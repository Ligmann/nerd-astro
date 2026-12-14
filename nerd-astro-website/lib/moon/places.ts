// Stops of the guided walks: where, how wide the view is, what is told there and where it comes from.
// Sizes and names come from the IAU/USGS gazetteer, depths are measured by us (scripts/moon); the texts keep to the sources given with every stop.
import type { Lang } from '../site';

export type Stop = { id: string; name: string; /** official name, when it is in the gazetteer */ iau?: string; lat: number; lon: number; km: number; /** piece of terrain for the walk */ patch?: string; /** from which side the walk starts, degrees from north */ from?: number; src: string[]; t: Record<Lang, string> };
const L = 'https://lroc.im-ldi.com/images/', N = 'https://science.nasa.gov/', A = (n: number) => `https://www.nasa.gov/mission/apollo-${n}/`, FACT = 'https://nssdc.gsfc.nasa.gov/planetary/lunar/lunar_artifact_impacts.html', MAPS = 'https://pgda.gsfc.nasa.gov/products/54';

const list: Stop[] = [
  /* ---------- Apollo ---------- */
  { id: 'apollo-11', name: 'Apollo 11', lat: 0.674, lon: 23.473, km: 12, patch: 'apollo-11', from: 200, src: [A(11), FACT], t: {
    en: 'On 20 July 1969 Neil Armstrong and Buzz Aldrin became the first people on the Moon. The plain of the Sea of Tranquility was picked because it is so level: across this whole piece of ground the heights differ by only about 500 metres.',
    pl: '20 lipca 1969 roku Neil Armstrong i Buzz Aldrin jako pierwsi ludzie stanęli na Księżycu. Równinę na Morzu Spokoju wybrano dlatego, że jest tak płaska: na całym tym wycinku terenu wysokości różnią się tylko o około 500 metrów.',
    de: 'Am 20. Juli 1969 betraten Neil Armstrong und Buzz Aldrin als erste Menschen den Mond. Die Ebene im Meer der Ruhe wurde gewählt, weil sie so flach ist: Im ganzen hier gezeigten Gelände betragen die Höhenunterschiede nur etwa 500 Meter.' } },
  { id: 'apollo-12', name: 'Apollo 12', lat: -3.013, lon: -23.422, km: 12, patch: 'apollo-12', from: 120, src: [A(12), FACT], t: {
    en: 'In November 1969 Pete Conrad and Alan Bean set down within walking distance of Surveyor 3, a probe that had been waiting here for two and a half years. They brought some of its parts, including the camera, back to Earth.',
    pl: 'W listopadzie 1969 roku Pete Conrad i Alan Bean wylądowali o krótki spacer od sondy Surveyor 3, która czekała tu od dwóch i pół roku. Jej części, w tym kamerę, zabrali na Ziemię.',
    de: 'Im November 1969 landeten Pete Conrad und Alan Bean in Gehweite der Sonde Surveyor 3, die hier seit zweieinhalb Jahren stand. Einige ihrer Teile, darunter die Kamera, brachten sie zur Erde zurück.' } },
  { id: 'apollo-14', name: 'Apollo 14', lat: -3.646, lon: -17.472, km: 12, patch: 'apollo-14', from: 260, src: [A(14), FACT], t: {
    en: 'Alan Shepard and Edgar Mitchell reached the hills of Fra Mauro in February 1971, the place Apollo 13 had been meant to visit. They climbed towards the rim of Cone crater, hauling their tools on a hand cart.',
    pl: 'Alan Shepard i Edgar Mitchell dotarli na wzgórza Fra Mauro w lutym 1971 roku. Tam miał lądować Apollo 13. Wspinali się w stronę krawędzi krateru Cone, ciągnąc narzędzia na ręcznym wózku.',
    de: 'Alan Shepard und Edgar Mitchell erreichten im Februar 1971 die Hügel von Fra Mauro, das eigentliche Ziel von Apollo 13. Sie stiegen in Richtung des Kraters Cone auf und zogen ihr Werkzeug auf einem Handkarren.' } },
  { id: 'apollo-15', name: 'Apollo 15', lat: 26.132, lon: 3.633, km: 22, patch: 'apollo-15', from: 300, src: [A(15), FACT], t: {
    en: 'In July 1971 David Scott and James Irwin drove the first car on the Moon, between the winding Hadley Rille and mountains rising more than 4 kilometres. One of their finds is the Genesis Rock, a piece of the ancient lunar crust.',
    pl: 'W lipcu 1971 roku David Scott i James Irwin jeździli tu pierwszym samochodem na Księżycu, między krętą bruzdą Hadleya a górami, które wznoszą się na ponad 4 kilometry. Znaleźli między innymi „Skałę Genesis”, kawałek pradawnej skorupy Księżyca.',
    de: 'Im Juli 1971 fuhren David Scott und James Irwin hier mit dem ersten Mondauto, zwischen der gewundenen Hadley-Rille und Bergen, die mehr als 4 Kilometer aufragen. Zu ihren Funden gehört der „Genesis-Stein“, ein Stück der uralten Mondkruste.' } },
  { id: 'apollo-16', name: 'Apollo 16', lat: -8.973, lon: 15.501, km: 22, patch: 'apollo-16', from: 30, src: [A(16), FACT], t: {
    en: 'John Young and Charles Duke explored the bright highlands near the crater Descartes in April 1972. Scientists expected volcanic rock here. The samples turned out to be mostly breccias, rock smashed and welded together by impacts.',
    pl: 'John Young i Charles Duke badali w kwietniu 1972 roku jasne wyżyny koło krateru Descartes. Naukowcy spodziewali się tu skał wulkanicznych. Próbki okazały się głównie brekcjami, czyli skałami pokruszonymi i zespojonymi przez uderzenia.',
    de: 'John Young und Charles Duke erkundeten im April 1972 das helle Hochland beim Krater Descartes. Erwartet wurde hier vulkanisches Gestein. Die Proben waren aber meist Brekzien, also durch Einschläge zertrümmertes und wieder verbackenes Gestein.' } },
  { id: 'apollo-17', name: 'Apollo 17', lat: 20.191, lon: 30.772, km: 22, patch: 'apollo-17', from: 110, src: [A(17), FACT], t: {
    en: 'Eugene Cernan and the geologist Harrison Schmitt worked in this deep valley in December 1972, the last people on the Moon so far. At the small crater Shorty they noticed orange soil: tiny beads of volcanic glass.',
    pl: 'Eugene Cernan i geolog Harrison Schmitt pracowali w tej głębokiej dolinie w grudniu 1972 roku jako ostatni jak dotąd ludzie na Księżycu. Przy małym kraterze Shorty zauważyli pomarańczowy grunt: drobne kulki wulkanicznego szkła.',
    de: 'Eugene Cernan und der Geologe Harrison Schmitt arbeiteten im Dezember 1972 in diesem tiefen Tal, bis heute als letzte Menschen auf dem Mond. Am kleinen Krater Shorty fiel ihnen orangefarbener Boden auf: winzige Kügelchen aus vulkanischem Glas.' } },

  /* ---------- seas ---------- */
  { id: 'crisium', name: 'Mare Crisium', iau: 'Mare Crisium', lat: 16.2, lon: 59.1, km: 556, src: [L + '461', L + '1407', FACT], t: {
    en: 'An oval of dark lava near the edge of the disc, easy to see with the naked eye. Foreshortening fools us: it is really wider from east to west. Luna 24 brought soil from here in 1976, and Blue Ghost landed here in March 2025.',
    pl: 'Owal ciemnej lawy blisko brzegu tarczy, łatwy do zobaczenia gołym okiem. Skrót perspektywiczny myli: w rzeczywistości morze jest dłuższe ze wschodu na zachód. Łuna 24 przywiozła stąd grunt w 1976 roku, a w marcu 2025 roku wylądował tu Blue Ghost.',
    de: 'Ein Oval aus dunkler Lava nahe am Mondrand, leicht mit bloßem Auge zu sehen. Die Perspektive täuscht: In Wirklichkeit ist es von Ost nach West länger. Luna 24 holte 1976 Boden von hier, und im März 2025 landete hier Blue Ghost.' } },
  { id: 'fecunditatis', name: 'Mare Fecunditatis', iau: 'Mare Fecunditatis', lat: -7.8, lon: 53.7, km: 840, src: [L + '10', L + '479', FACT], t: {
    en: 'Luna 16 drilled into this sea in September 1970 and sent the sample home, the first time a robot had brought soil from another world. Look for the two small craters Messier, with a double bright tail like a comet.',
    pl: 'Łuna 16 wwierciła się w to morze we wrześniu 1970 roku i odesłała próbkę na Ziemię. Był to pierwszy grunt z innego świata przywieziony przez automat. Poszukaj tu dwóch małych kraterów Messier z podwójnym jasnym warkoczem, jak u komety.',
    de: 'Luna 16 bohrte im September 1970 in dieses Meer und schickte die Probe nach Hause: der erste Boden einer anderen Welt, den ein Roboter zurückbrachte. Halte Ausschau nach den zwei kleinen Messier-Kratern mit dem hellen Doppelschweif, der an einen Kometen erinnert.' } },
  { id: 'tranquillitatis', name: 'Mare Tranquillitatis', iau: 'Mare Tranquillitatis', lat: 8.4, lon: 30.8, km: 876, src: [A(11), L + '163'], t: {
    en: 'The sea where people first walked. Its lava holds more titanium than that of its neighbours, so in pictures with strengthened colours it looks bluish. Compare it with the Sea of Serenity next door.',
    pl: 'Morze, po którym ludzie przeszli się po raz pierwszy. Jego lawa ma więcej tytanu niż u sąsiadów, dlatego na zdjęciach ze wzmocnionym kolorem jest niebieskawa. Porównaj ją z sąsiednim Morzem Jasności.',
    de: 'Das Meer, in dem zum ersten Mal Menschen spazieren gingen. Seine Lava enthält mehr Titan als die der Nachbarn und wirkt deshalb auf farbverstärkten Aufnahmen bläulich. Vergleiche sie mit dem Meer der Heiterkeit nebenan.' } },
  { id: 'serenitatis', name: 'Mare Serenitatis', iau: 'Mare Serenitatis', lat: 27.3, lon: 18.4, km: 674, src: [A(17), L + '699', FACT], t: {
    en: 'A round basin filled with lava. Low wrinkle ridges run along its eastern side and show up only when the Sun is low. Apollo 17 landed at its south-eastern edge, and Lunokhod 2 drove just east of it in 1973.',
    pl: 'Okrągła niecka wypełniona lawą. Wzdłuż jej wschodniej strony ciągną się niskie grzbiety, widoczne tylko przy niskim Słońcu. Na południowo-wschodnim skraju wylądował Apollo 17, a tuż na wschód od morza jeździł w 1973 roku Łunochod 2.',
    de: 'Ein rundes, mit Lava gefülltes Becken. An seiner Ostseite ziehen sich niedrige Meeresrücken entlang, die nur bei tief stehender Sonne auffallen. Am Südostrand landete Apollo 17, und gleich östlich davon fuhr 1973 Lunochod 2.' } },
  { id: 'nectaris', name: 'Mare Nectaris', iau: 'Mare Nectaris', lat: -15.2, lon: 34.6, km: 339, src: ['https://pubs.usgs.gov/publication/pp1348', L + '31'], t: {
    en: 'A small sea inside a much larger impact basin. The long cliff to the south-west, Rupes Altai, is part of its outer rim. Geologists use this impact as a milestone: the Nectarian period is named after it.',
    pl: 'Małe morze we wnętrzu o wiele większego basenu uderzeniowego. Długa skarpa na południowym zachodzie, Rupes Altai, to część jego zewnętrznego wału. Geolodzy traktują to uderzenie jak słup milowy: od niego pochodzi nazwa okresu nektaryjskiego.',
    de: 'Ein kleines Meer in einem viel größeren Einschlagbecken. Der lange Steilhang im Südwesten, Rupes Altai, gehört zu seinem äußeren Wall. Für die Geologie ist dieser Einschlag ein Meilenstein: Nach ihm heißt das nektarische Zeitalter.' } },
  { id: 'imbrium', name: 'Mare Imbrium', iau: 'Mare Imbrium', lat: 34.7, lon: -14.9, km: 1146, src: ['https://pubs.usgs.gov/publication/pp1348', L + '1077', L + '724', FACT], t: {
    en: 'One of the greatest impacts on the near side left this basin more than 1,100 kilometres wide, and lava later filled it. The Apennines, the Caucasus and the Alps are its raised rim. China’s Yutu rover drove in its northern part from December 2013.',
    pl: 'Jedno z największych uderzeń po widocznej stronie zostawiło tę nieckę o szerokości ponad 1100 kilometrów, którą później zalała lawa. Apeniny, Kaukaz i Alpy to jej wypiętrzony brzeg. W północnej części od grudnia 2013 roku jeździł chiński łazik Yutu.',
    de: 'Einer der größten Einschläge der Vorderseite hinterließ dieses mehr als 1100 Kilometer weite Becken, das später Lava füllte. Apenninen, Kaukasus und Alpen sind sein aufgeworfener Rand. Im Norden fuhr ab Dezember 2013 der chinesische Rover Yutu.' } },
  { id: 'frigoris', name: 'Mare Frigoris', iau: 'Mare Frigoris', lat: 57.6, lon: 0, km: 1446, src: [L + '730', MAPS], t: {
    en: 'Most seas are roundish, this one is a long, narrow band along the north of the disc. It is easiest to find above the dark oval of Plato. The official name means the Sea of Cold.',
    pl: 'Większość mórz jest mniej więcej okrągła, a to jest długim, wąskim pasem na północy tarczy. Najłatwiej je znaleźć nad ciemnym owalem krateru Plato. Łacińska nazwa znaczy Morze Zimna.',
    de: 'Die meisten Meere sind rundlich, dieses ist ein langes, schmales Band im Norden der Scheibe. Am leichtesten findest du es oberhalb des dunklen Ovals von Plato. Der lateinische Name bedeutet Meer der Kälte.' } },
  { id: 'procellarum', name: 'Oceanus Procellarum', iau: 'Oceanus Procellarum', lat: 20.7, lon: -56.7, km: 2592, src: [FACT, L + '1172', 'https://doi.org/10.1126/science.abl7957'], t: {
    en: 'The only “ocean” on the Moon, about 2,600 kilometres across. Luna 9 made the first soft landing here in February 1966. The samples Chang’e 5 took in 2020 contain lava about 2 billion years old, younger than anything Apollo brought back.',
    pl: 'Jedyny „ocean” na Księżycu, o rozpiętości około 2600 kilometrów. W lutym 1966 roku Łuna 9 wykonała tu pierwsze miękkie lądowanie. W próbkach, które Chang’e 5 pobrała w 2020 roku, jest lawa sprzed około 2 miliardów lat, młodsza niż wszystko, co przywiozły misje Apollo.',
    de: 'Der einzige „Ozean“ des Mondes, rund 2600 Kilometer weit. Hier gelang Luna 9 im Februar 1966 die erste weiche Landung. Die Proben von Chang’e 5 aus dem Jahr 2020 enthalten rund 2 Milliarden Jahre alte Lava, jünger als alles, was Apollo mitbrachte.' } },
  { id: 'humorum', name: 'Mare Humorum', iau: 'Mare Humorum', lat: -24.5, lon: -38.6, km: 420, src: [L + '163', L + '142', MAPS], t: {
    en: 'A neat round sea in the south-west of the disc, with the crater Gassendi sitting on its northern shore. Along its edges the ground cracked as the heavy lava sank, leaving long curved rilles.',
    pl: 'Zgrabne, okrągłe morze na południowym zachodzie tarczy, z kraterem Gassendi na północnym brzegu. Gdy ciężka lawa osiadała, grunt na obrzeżach pękał i zostały długie, wygięte bruzdy.',
    de: 'Ein hübsches rundes Meer im Südwesten der Scheibe, an dessen Nordufer der Krater Gassendi liegt. Als die schwere Lava absank, riss der Boden an den Rändern auf und hinterließ lange, gebogene Rillen.' } },

  /* ---------- great craters ---------- */
  { id: 'langrenus', name: 'Langrenus', iau: 'Langrenus', lat: -8.86, lon: 61.04, km: 132, src: [L + '453', MAPS], t: {
    en: 'A great walled crater with stepped terraces and a pair of central peaks, close to the eastern edge. It is at its best two or three days after the new Moon, and again just after the full Moon.',
    pl: 'Wielki krater o tarasowych ścianach i z dwoma szczytami w środku, blisko wschodniego brzegu tarczy. Najładniejszy jest dwa, trzy dni po nowiu i znowu tuż po pełni.',
    de: 'Ein großer Krater mit gestuften Terrassen und zwei Zentralbergen nahe dem Ostrand. Am schönsten ist er zwei bis drei Tage nach Neumond und noch einmal kurz nach Vollmond.' } },
  { id: 'petavius', name: 'Petavius', iau: 'Petavius', lat: -25.39, lon: 60.84, km: 184, src: [L + '662', MAPS], t: {
    en: 'A straight cleft runs from the central mountains to the wall like the hand of a clock. With a small telescope you can follow it across the floor on a young Moon, three days after the new Moon.',
    pl: 'Od gór w środku do ściany biegnie prosta szczelina, jak wskazówka zegara. Małym teleskopem prześledzisz ją na dnie krateru, gdy Księżyc jest młody, trzy dni po nowiu.',
    de: 'Von den Zentralbergen zum Wall zieht sich eine gerade Spalte wie ein Uhrzeiger. Mit einem kleinen Teleskop lässt sie sich am jungen Mond, drei Tage nach Neumond, quer über den Boden verfolgen.' } },
  { id: 'endymion', name: 'Endymion', iau: 'Endymion', lat: 53.61, lon: 56.48, km: 122, src: [MAPS], t: {
    en: 'A dark, smooth oval in the north-east: lava flooded the floor and buried whatever was there. Because it lies near the edge, librations carry it visibly closer to the limb and back again.',
    pl: 'Ciemny, gładki owal na północnym wschodzie: lawa zalała dno i przykryła wszystko, co tam było. Leży blisko brzegu, więc libracja wyraźnie przesuwa go to bliżej krawędzi tarczy, to dalej.',
    de: 'Ein dunkles, glattes Oval im Nordosten: Lava überflutete den Boden und begrub alles darunter. Weil er nahe am Rand liegt, rückt ihn die Libration sichtbar näher an die Kante und wieder zurück.' } },
  { id: 'posidonius', name: 'Posidonius', iau: 'Posidonius', lat: 31.88, lon: 29.99, km: 95, src: [L + '462', L + '269', MAPS], t: {
    en: 'A crater on the shore of the Sea of Serenity whose floor was lifted and broken. Cracks and a thin winding channel cross it. Its present depth is only about 1.3 kilometres, little for a crater 95 kilometres wide.',
    pl: 'Krater na brzegu Morza Jasności, którego dno zostało podniesione i popękane. Przecinają je szczeliny i cienki, kręty kanał. Ma dziś tylko około 1,3 kilometra głębokości, mało jak na 95 kilometrów szerokości.',
    de: 'Ein Krater am Ufer des Meeres der Heiterkeit, dessen Boden angehoben und zerbrochen wurde. Spalten und ein dünner, gewundener Kanal durchziehen ihn. Heute ist er nur noch etwa 1,3 Kilometer tief, wenig für 95 Kilometer Breite.' } },
  { id: 'theophilus', name: 'Theophilus', iau: 'Theophilus', lat: -11.45, lon: 26.28, km: 99, patch: 'theophilus', from: 60, src: [L + '428', MAPS], t: {
    en: 'Theophilus clearly cuts into its neighbour Cyrillus, so it must be the younger of the two. That is how you can read the order of events on the Moon through any telescope. Its wall rises about 4 kilometres above the floor.',
    pl: 'Theophilus wyraźnie wcina się w sąsiedni Cyrillus, więc musi być od niego młodszy. Tak przez każdy teleskop można odczytać kolejność zdarzeń na Księżycu. Wał wznosi się około 4 kilometrów nad dnem.',
    de: 'Theophilus schneidet deutlich in den Nachbarn Cyrillus ein, muss also jünger sein. So lässt sich auf dem Mond mit jedem Teleskop die Reihenfolge der Ereignisse ablesen. Der Wall ragt rund 4 Kilometer über den Boden.' } },
  { id: 'maurolycus', name: 'Maurolycus', iau: 'Maurolycus', lat: -41.77, lon: 13.92, km: 115, src: [MAPS], t: {
    en: 'Deep in the crowded southern highlands craters sit on top of craters. Near the first quarter the low Sun fills Maurolycus with black shadow and lights the peaks in the middle first.',
    pl: 'W gęsto pokrytych kraterami południowych wyżynach krater leży na kraterze. Koło pierwszej kwadry niskie Słońce wypełnia Maurolycusa czarnym cieniem, a najpierw rozświetla szczyty w środku.',
    de: 'Im dicht besetzten südlichen Hochland liegt Krater auf Krater. Um das erste Viertel füllt die tiefe Sonne Maurolycus mit schwarzem Schatten und beleuchtet zuerst die Gipfel in der Mitte.' } },
  { id: 'aristoteles', name: 'Aristoteles', iau: 'Aristoteles', lat: 50.24, lon: 17.32, km: 87, src: [MAPS], t: {
    en: 'With Eudoxus to the south it makes a fine pair in the north of the young Moon. Rows of hills radiate from it: debris thrown out when the crater was blasted open.',
    pl: 'Z leżącym na południe Eudoxusem tworzy ładną parę na północy młodego Księżyca. Wokół promieniście rozchodzą się rzędy pagórków, czyli materiał wyrzucony podczas wybuchu, który otworzył krater.',
    de: 'Mit Eudoxus im Süden bildet er ein schönes Paar im Norden des jungen Mondes. Strahlenförmig laufen Hügelreihen von ihm weg: Auswurf der Explosion, die den Krater aufriss.' } },
  { id: 'ptolemaeus', name: 'Ptolemaeus', iau: 'Ptolemaeus', lat: -9.16, lon: -1.84, km: 154, patch: 'alphonsus', from: 20, src: [MAPS], t: {
    en: 'A huge old plain with a worn wall, almost in the centre of the disc. Under a high Sun it nearly disappears. Come at first quarter, when long shadows of the rim slide over the floor, and you can watch them shrink within an hour.',
    pl: 'Ogromna stara równina o zniszczonym wale, prawie w środku tarczy. Przy wysokim Słońcu prawie znika. Zajrzyj w pierwszej kwadrze, gdy po dnie suną długie cienie krawędzi. W ciągu godziny widać, jak się skracają.',
    de: 'Eine riesige alte Ebene mit verwittertem Wall, fast in der Mitte der Scheibe. Bei hoher Sonne verschwindet sie beinahe. Schau zum ersten Viertel hin, wenn lange Schatten des Randes über den Boden gleiten: Innerhalb einer Stunde siehst du sie kürzer werden.' } },
  { id: 'alphonsus', name: 'Alphonsus', iau: 'Alphonsus', lat: -13.39, lon: -2.85, km: 111, patch: 'alphonsus', from: 110, src: [L + '1', N + 'mission/ranger-9/'], t: {
    en: 'Ranger 9 was steered into this crater in March 1965, sending live television pictures until the last moment. The dark spots on the floor are ash from small volcanic vents along the cracks.',
    pl: 'W marcu 1965 roku w ten krater celowo skierowano sondę Ranger 9, która do ostatniej chwili nadawała obraz na żywo. Ciemne plamy na dnie to popiół z małych otworów wulkanicznych wzdłuż pęknięć.',
    de: 'Im März 1965 wurde Ranger 9 gezielt in diesen Krater gesteuert und sendete bis zum letzten Augenblick Livebilder. Die dunklen Flecken am Boden sind Asche aus kleinen Vulkanschloten entlang der Risse.' } },
  { id: 'archimedes', name: 'Archimedes', iau: 'Archimedes', lat: 29.72, lon: -4.0, km: 81, src: [L + '300', MAPS], t: {
    en: 'A smooth lava floor without a central peak: the lava rose inside the crater and drowned it. With Autolycus and Aristillus it forms a striking trio at the first quarter.',
    pl: 'Gładkie, zalane lawą dno bez górki w środku: lawa podniosła się w kraterze i ją zatopiła. Z Autolycusem i Aristillusem tworzy w pierwszej kwadrze efektowne trio.',
    de: 'Ein glatter Lavaboden ohne Zentralberg: Die Lava stieg im Krater auf und ertränkte ihn. Mit Autolycus und Aristillus bildet er zum ersten Viertel ein auffälliges Trio.' } },
  { id: 'plato', name: 'Plato', iau: 'Plato', lat: 51.62, lon: -9.38, km: 101, patch: 'plato', from: 150, src: [L + '1077', L + '446', MAPS], t: {
    en: 'One of the darkest smooth floors on the Moon, about 100 kilometres across. Near sunrise the peaks of the rim throw pointed shadows over it. Finding the tiny craters on the floor is a classic test for a telescope and for calm air.',
    pl: 'Jedno z najciemniejszych gładkich den na Księżycu, o szerokości około 100 kilometrów. O wschodzie Słońca szczyty wału rzucają na nie ostre cienie. Wypatrzenie maleńkich kraterów na dnie to klasyczny sprawdzian teleskopu i spokoju powietrza.',
    de: 'Einer der dunkelsten glatten Böden des Mondes, etwa 100 Kilometer weit. Bei Sonnenaufgang werfen die Gipfel des Walls spitze Schatten darüber. Die winzigen Krater auf dem Boden zu finden, ist ein klassischer Test für Teleskop und Luftruhe.' } },
  { id: 'eratosthenes', name: 'Eratosthenes', iau: 'Eratosthenes', lat: 14.47, lon: -11.32, km: 59, src: [L + '248', MAPS], t: {
    en: 'A sharp crater at the end of the Apennine mountains. When the Sun is high it fades away under the bright rays of Copernicus. Craters that look fresh but have lost their rays belong to the period named after it, the Eratosthenian.',
    pl: 'Wyrazisty krater na końcu łańcucha Apeninów. Przy wysokim Słońcu ginie pod jasnymi promieniami Kopernika. Od jego nazwy pochodzi okres eratosteński: należą do niego kratery o świeżym wyglądzie, które straciły już promienie.',
    de: 'Ein scharf geschnittener Krater am Ende der Apenninen. Bei hoher Sonne verschwindet er unter den hellen Strahlen von Kopernikus. Nach ihm heißt das Eratosthenische Zeitalter: Krater, die frisch wirken, ihre Strahlen aber schon verloren haben.' } },
  { id: 'copernicus', name: 'Copernicus', iau: 'Copernicus', lat: 9.62, lon: -20.08, km: 96, patch: 'copernicus', from: 170, src: [L + '675'], t: {
    en: 'Terraced walls nearly 4 kilometres high, peaks in the middle and bright rays splashed over the lava plains. Rocks from Apollo 12 that probably come from this impact are about 800 million years old.',
    pl: 'Tarasowe ściany wysokie na prawie 4 kilometry, szczyty w środku i jasne promienie rozbryzgane po równinach lawy. Skały z misji Apollo 12, które prawdopodobnie pochodzą z tego uderzenia, mają około 800 milionów lat.',
    de: 'Terrassierte Wände von fast 4 Kilometern Höhe, Berge in der Mitte und helle Strahlen quer über die Lavaebenen. Gestein von Apollo 12, das wahrscheinlich von diesem Einschlag stammt, ist rund 800 Millionen Jahre alt.' } },
  { id: 'tycho', name: 'Tycho', iau: 'Tycho', lat: -43.3, lon: -11.22, km: 85, patch: 'tycho', from: 160, src: [L + '675'], t: {
    en: 'The hub of the brightest ray system, at its best around full Moon. One ray reaches right across the near side. The crater is only about 110 million years old, and its peak stands some 2 kilometres above the floor.',
    pl: 'Środek najjaśniejszego układu promieni, najlepiej widocznego koło pełni. Jeden z nich biegnie przez całą widoczną stronę. Krater ma tylko około 110 milionów lat, a górka w środku wznosi się mniej więcej 2 kilometry nad dno.',
    de: 'Der Mittelpunkt des hellsten Strahlensystems, am besten um Vollmond zu sehen. Ein Strahl zieht sich über die ganze Vorderseite. Der Krater ist nur etwa 110 Millionen Jahre alt, sein Zentralberg überragt den Boden um rund 2 Kilometer.' } },
  { id: 'clavius', name: 'Clavius', iau: 'Clavius', lat: -58.62, lon: -14.73, km: 231, patch: 'clavius', from: 10, src: [MAPS], t: {
    en: 'One of the largest craters of the near side. A neat arc of smaller and smaller craters crosses its floor, handy for testing how fine your telescope can see.',
    pl: 'Jeden z największych kraterów widocznej strony. Przez jego dno biegnie zgrabny łuk coraz mniejszych kraterów, idealny do sprawdzenia, jak drobne szczegóły pokazuje Twój teleskop.',
    de: 'Einer der größten Krater der Vorderseite. Über seinen Boden zieht sich ein hübscher Bogen immer kleinerer Krater, ideal, um die Auflösung des eigenen Teleskops zu prüfen.' } },
  { id: 'bullialdus', name: 'Bullialdus', iau: 'Bullialdus', lat: -20.75, lon: -22.26, km: 61, src: [L + '175', MAPS], t: {
    en: 'A textbook crater standing alone in the Sea of Clouds: terraces, central peaks and an apron of ridges around it. Nothing nearby distracts the eye.',
    pl: 'Podręcznikowy krater, samotny na Morzu Chmur: tarasy, szczyty w środku i otoczka z grzbietów dookoła. Nic w pobliżu nie odwraca uwagi.',
    de: 'Ein Bilderbuchkrater, allein im Wolkenmeer: Terrassen, Zentralberge und ringsum ein Kranz aus Rücken. Nichts in der Nähe lenkt den Blick ab.' } },
  { id: 'gassendi', name: 'Gassendi', iau: 'Gassendi', lat: -17.5, lon: -40.0, km: 111, patch: 'gassendi', from: 190, src: [L + '259', MAPS], t: {
    en: 'A net of cracks covers the floor around the central mountains, and the rim dips towards the Sea of Moisture as if about to sink. Best seen about three days before the full Moon.',
    pl: 'Dno wokół gór w środku pokrywa siatka pęknięć, a wał opada ku Morzu Wilgoci, jakby miał zatonąć. Najlepiej widać go około trzech dni przed pełnią.',
    de: 'Ein Netz aus Rissen überzieht den Boden um die Zentralberge, und der Wall neigt sich zum Meer der Feuchtigkeit, als wollte er versinken. Am besten zu sehen etwa drei Tage vor Vollmond.' } },
  { id: 'aristarchus', name: 'Aristarchus', iau: 'Aristarchus', lat: 23.73, lon: -47.49, km: 40, patch: 'aristarchus', from: 130, src: [L + '34', L + '1022'], t: {
    en: 'One of the brightest places on the Moon. It can even be made out on the night side by earthlight. Beside it lies a plateau covered with volcanic ash and cut by a valley that lava carved.',
    pl: 'Jedno z najjaśniejszych miejsc na Księżycu. Da się je dostrzec nawet po nocnej stronie, w świetle popielatym. Obok leży płaskowyż przykryty popiołem wulkanicznym i przecięty doliną, którą wyrzeźbiła lawa.',
    de: 'Einer der hellsten Orte des Mondes, sogar auf der Nachtseite im Erdschein zu erkennen. Daneben liegt ein Plateau, das mit Vulkanasche bedeckt und von einem Tal durchschnitten ist, das Lava geschaffen hat.' } },
  { id: 'schickard', name: 'Schickard', iau: 'Schickard', lat: -44.54, lon: -55.11, km: 212, src: [MAPS], t: {
    en: 'A walled plain more than 200 kilometres wide near the south-western edge, with a floor in two shades: dark patches of lava and a lighter band between them.',
    pl: 'Równina otoczona wałem, szeroka na ponad 200 kilometrów, blisko południowo-zachodniego brzegu. Jej dno ma dwa odcienie: ciemne plamy lawy, a między nimi jaśniejszy pas.',
    de: 'Eine mehr als 200 Kilometer weite Wallebene nahe dem Südwestrand. Ihr Boden zeigt zwei Töne: dunkle Lavaflecken und dazwischen ein helleres Band.' } },
  { id: 'grimaldi', name: 'Grimaldi', iau: 'Grimaldi', lat: -5.38, lon: -68.36, km: 173, src: [MAPS], t: {
    en: 'A very dark patch near the western edge, one of the darkest on the near side. You can find it with binoculars at any time from just before the full Moon to the last crescent.',
    pl: 'Bardzo ciemna plama blisko zachodniego brzegu, jedna z najciemniejszych po widocznej stronie. Znajdziesz ją przez lornetkę od dni tuż przed pełnią aż do ostatniego sierpa.',
    de: 'Ein sehr dunkler Fleck nahe dem Westrand, einer der dunkelsten der Vorderseite. Mit dem Fernglas findest du ihn von kurz vor Vollmond bis zur letzten Sichel.' } },

  /* ---------- mountains, valleys, odd places ---------- */
  { id: 'vallis-alpes', name: 'Vallis Alpes', iau: 'Vallis Alpes', lat: 49.21, lon: 3.63, km: 155, patch: 'vallis-alpes', from: 230, src: [L + '55', L + '714', MAPS], t: {
    en: 'A straight, flat-floored valley about 155 kilometres long that cuts through the lunar Alps. A thin rille runs down its middle. It is a prize for larger telescopes, yet here you can simply fly along it.',
    pl: 'Prosta dolina o płaskim dnie, długa na około 155 kilometrów, przecina księżycowe Alpy. Jej środkiem biegnie cienka bruzda, łakomy kąsek dla większych teleskopów. Tutaj możesz po prostu nad nią przelecieć.',
    de: 'Ein gerades Tal mit flachem Boden, etwa 155 Kilometer lang, durchschneidet die Mondalpen. In seiner Mitte verläuft eine feine Rille, eine Trophäe für größere Teleskope. Hier fliegst du einfach an ihr entlang.' } },
  { id: 'apenninus', name: 'Montes Apenninus', iau: 'Montes Apenninus', lat: 19.87, lon: 0.03, km: 600, patch: 'apollo-15', from: 290, src: [A(15), L + '782', 'https://pubs.usgs.gov/publication/pp1348'], t: {
    en: 'The grandest mountain chain of the near side, an arc of 600 kilometres. It was not folded up like the Alps on Earth: the impact that made the Imbrium basin pushed it up.',
    pl: 'Najwspanialszy łańcuch górski widocznej strony, łuk o długości 600 kilometrów. Nie wyfałdował się jak ziemskie Alpy: wypchnęło go uderzenie, które stworzyło basen Imbrium.',
    de: 'Die großartigste Bergkette der Vorderseite, ein Bogen von 600 Kilometern. Sie wurde nicht aufgefaltet wie die Alpen der Erde: Der Einschlag, der das Imbrium-Becken schuf, schob sie empor.' } },
  { id: 'rupes-recta', name: 'Rupes Recta', iau: 'Rupes Recta', lat: -21.67, lon: -7.7, km: 116, patch: 'rupes-recta', from: 270, src: [L + '287'], t: {
    en: 'The “Straight Wall” looks like a sheer cliff, but it is a slope: a fault more than 100 kilometres long made of several pieces. The day after first quarter it is a black line, before last quarter a bright one.',
    pl: '„Prosta Ściana” wygląda jak urwisko, ale to stok: uskok długości ponad 100 kilometrów, złożony z kilku odcinków. Dzień po pierwszej kwadrze jest czarną kreską, a przed ostatnią kwadrą jasną.',
    de: 'Die „Lange Wand“ sieht aus wie eine senkrechte Klippe, ist aber ein Hang: eine mehr als 100 Kilometer lange Verwerfung aus mehreren Stücken. Am Tag nach dem ersten Viertel ist sie ein schwarzer Strich, vor dem letzten Viertel ein heller.' } },
  { id: 'schroteri', name: 'Vallis Schröteri', iau: 'Vallis Schröteri', lat: 26.16, lon: -51.58, km: 185, patch: 'aristarchus', from: 110, src: [L + '34', L + '108'], t: {
    en: 'The largest winding valley on the Moon, carved by flowing lava. It starts at a deep pit called the Cobra’s Head, and a second, narrower channel winds along its floor.',
    pl: 'Największa kręta dolina na Księżycu, wyrzeźbiona przez płynącą lawę. Zaczyna się głęboką jamą zwaną Głową Kobry, a po jej dnie wije się drugi, węższy kanał.',
    de: 'Das größte gewundene Tal des Mondes, von fließender Lava geschaffen. Es beginnt an einer tiefen Grube, dem Kobrakopf, und auf seinem Boden schlängelt sich ein zweiter, schmalerer Kanal.' } },
  { id: 'iridum', name: 'Sinus Iridum', iau: 'Sinus Iridum', lat: 45.01, lon: -31.67, km: 249, patch: 'sinus-iridum', from: 140, src: [L + '294', MAPS], t: {
    en: 'Half of a giant crater, opened to the Sea of Showers by lava. About ten days after the new Moon the Sun lights the curved Jura mountains while the plain is still dark: the “golden handle”.',
    pl: 'Połowa olbrzymiego krateru, którą lawa otworzyła na Morze Deszczów. Około dziesięciu dni po nowiu Słońce oświetla już wygięte góry Jura, a równina jest jeszcze ciemna. To „złoty uchwyt”.',
    de: 'Die Hälfte eines Riesenkraters, von Lava zum Regenmeer hin geöffnet. Rund zehn Tage nach Neumond beleuchtet die Sonne schon den Bogen des Juragebirges, während die Ebene noch dunkel ist: der „Goldene Henkel“.' } },
  { id: 'hortensius', name: 'Hortensius', iau: 'Hortensius', lat: 7.2, lon: -28.0, km: 40, patch: 'hortensius', from: 170, src: ['https://lroc.im-ldi.com/images/3'], t: {
    en: 'North of this small crater stand six low domes, shield volcanoes with a pit on top. They are so flat that they show only when the Sun is very low. Change the time and watch them appear and vanish.',
    pl: 'Na północ od tego małego krateru stoi sześć niskich kopuł, czyli wulkanów tarczowych z otworem na szczycie. Są tak płaskie, że widać je tylko przy bardzo niskim Słońcu. Zmień czas i zobacz, jak się pojawiają i znikają.',
    de: 'Nördlich dieses kleinen Kraters stehen sechs niedrige Dome, Schildvulkane mit einer Grube auf dem Gipfel. Sie sind so flach, dass sie nur bei sehr tiefer Sonne auffallen. Ändere die Zeit und sieh zu, wie sie auftauchen und verschwinden.' } },
  { id: 'reiner-gamma', name: 'Reiner Gamma', iau: 'Reiner Gamma', lat: 7.4, lon: -59.0, km: 73, patch: 'reiner-gamma', from: 120, src: ['https://www.lroc.asu.edu/posts/1195', N + 'moon/reiner-gamma/'], t: {
    en: 'A bright swirl that is neither hill nor hollow: the ground is flat. A patch of magnetism in the crust lies beneath it and may shield the soil from the darkening effect of space. Nobody knows for certain how it formed.',
    pl: 'Jasny zawijas, który nie jest ani wzgórzem, ani zagłębieniem: grunt jest tu płaski. Pod nim skorupa jest namagnesowana i być może chroni grunt przed ciemnieniem w kosmosie. Nikt nie wie na pewno, jak powstał.',
    de: 'Ein heller Wirbel, der weder Hügel noch Senke ist: Der Boden ist flach. Darunter ist die Kruste magnetisch und schützt den Boden vielleicht vor dem Nachdunkeln im All. Wie er entstand, weiß niemand sicher.' } },
  { id: 'messier', name: 'Messier', iau: 'Messier', lat: -1.9, lon: 47.6, km: 30, patch: 'messier', from: 80, src: [L + '1136', L + '479'], t: {
    en: 'This crater is oval, and its rays fly off in only two directions. Both are signs of a grazing hit, at less than 15 degrees to the ground.',
    pl: 'Ten krater jest owalny, a jego promienie rozchodzą się tylko w dwie strony. Jedno i drugie wskazuje na bardzo płaskie uderzenie, pod kątem mniejszym niż 15 stopni do gruntu.',
    de: 'Dieser Krater ist oval, und seine Strahlen laufen nur in zwei Richtungen. Beides spricht für einen streifenden Einschlag, flacher als 15 Grad zum Boden.' } },

  /* ---------- far side ---------- */
  { id: 'moscoviense', name: 'Mare Moscoviense', iau: 'Mare Moscoviense', lat: 27.28, lon: 148.12, km: 276, patch: 'moscoviense', from: 160, src: [N + 'resource/first-photo-of-the-lunar-far-side/'], t: {
    en: 'In October 1959 Luna 3 photographed the far side for the first time, and this dark patch stood out at once. Seas are rare here: the far side is almost all bright highland.',
    pl: 'W październiku 1959 roku Łuna 3 po raz pierwszy sfotografowała niewidoczną stronę i ta ciemna plama od razu rzuciła się w oczy. Morza są tu rzadkością: prawie cała odwrotna strona to jasne wyżyny.',
    de: 'Im Oktober 1959 fotografierte Luna 3 zum ersten Mal die Rückseite, und dieser dunkle Fleck fiel sofort auf. Meere sind hier selten: Die Rückseite ist fast nur helles Hochland.' } },
  { id: 'tsiolkovskiy', name: 'Tsiolkovskiy', iau: 'Tsiolkovskiy', lat: -20.2, lon: 129.1, km: 184, patch: 'tsiolkovskiy', from: 140, src: [L + '447', L + '557'], t: {
    en: 'A dark lake of lava with a bright mountain island in the middle, more than 3 kilometres high. It is one of the few places on the far side where lava reached the surface.',
    pl: 'Ciemne jezioro lawy z jasną górską wyspą w środku, wysoką na ponad 3 kilometry. To jedno z niewielu miejsc po niewidocznej stronie, gdzie lawa dotarła na powierzchnię.',
    de: 'Ein dunkler Lavasee mit einer hellen Berginsel in der Mitte, mehr als 3 Kilometer hoch. Dies ist einer der wenigen Orte der Rückseite, an denen Lava die Oberfläche erreichte.' } },
  { id: 'von-karman', name: "Von Kármán, Chang'e 4", lat: -45.456, lon: 177.589, km: 186, patch: 'change-4', from: 200, src: [L + '1087', FACT], t: {
    en: 'On 3 January 2019 Chang’e 4 made the first landing ever on the far side. The Earth never rises here, so every signal travels through a relay satellite.',
    pl: '3 stycznia 2019 roku Chang’e 4 jako pierwsza w historii wylądowała po niewidocznej stronie. Ziemia nigdy tu nie wschodzi, więc każdy sygnał idzie przez satelitę pośredniczącego.',
    de: 'Am 3. Januar 2019 landete Chang’e 4 als erste Sonde überhaupt auf der Rückseite. Die Erde geht hier nie auf, deshalb läuft jedes Signal über einen Relaissatelliten.' } },
  { id: 'apollo-basin', name: "Apollo, Chang'e 6", iau: 'Apollo', lat: -35.69, lon: -151.48, km: 524, src: [L + '1374', FACT], t: {
    en: 'A crater over 500 kilometres wide, with an inner ring of mountains. In June 2024 Chang’e 6 scooped up soil in its southern part and sent home the first samples from the far side.',
    pl: 'Krater o szerokości ponad 500 kilometrów z wewnętrznym pierścieniem gór. W czerwcu 2024 roku w jego południowej części Chang’e 6 pobrała grunt i wysłała na Ziemię pierwsze próbki z niewidocznej strony.',
    de: 'Ein mehr als 500 Kilometer weiter Krater mit einem inneren Bergring. Im Juni 2024 nahm Chang’e 6 in seinem Süden Boden auf und schickte die ersten Proben der Rückseite nach Hause.' } },
  { id: 'korolev', name: 'Korolev', iau: 'Korolev', lat: -4.19, lon: -157.46, km: 417, patch: 'korolev', from: 170, src: [L + '249', MAPS], t: {
    en: 'A vast old crater on the highest part of the Moon. About 290 kilometres to the north lies the highest point of all, more than 10 kilometres above the average level.',
    pl: 'Rozległy, stary krater w najwyżej położonej części Księżyca. Około 290 kilometrów na północ stąd leży najwyższy punkt całego globu, ponad 10 kilometrów nad średnim poziomem.',
    de: 'Ein weiter, alter Krater im höchsten Teil des Mondes. Rund 290 Kilometer nördlich liegt der höchste Punkt des ganzen Mondes, mehr als 10 Kilometer über dem mittleren Niveau.' } },
  { id: 'orientale', name: 'Mare Orientale', iau: 'Mare Orientale', lat: -19.87, lon: -94.67, km: 930, patch: 'orientale', from: 130, src: [N + 'moon/lunar-craters/the-explosive-history-of-orientale-basin', 'https://www.jpl.nasa.gov/news/nasa-moon-mission-shares-insights-into-giant-impacts/'], t: {
    en: 'A giant target of three mountain rings, about 930 kilometres wide and 3.8 billion years old. From the Earth only its edge peeks round the limb, and only when libration is kind.',
    pl: 'Olbrzymia tarcza strzelnicza z trzech górskich pierścieni, szeroka na około 930 kilometrów i stara na 3,8 miliarda lat. Z Ziemi widać tylko jej skraj na brzegu tarczy i tylko przy sprzyjającej libracji.',
    de: 'Eine riesige Zielscheibe aus drei Bergringen, rund 930 Kilometer weit und 3,8 Milliarden Jahre alt. Von der Erde aus lugt nur ihr Rand um die Kante, und auch das nur bei günstiger Libration.' } },
  { id: 'schrodinger', name: 'Schrödinger', iau: 'Schrödinger', lat: -74.73, lon: 132.93, km: 316, patch: 'schrodinger', from: 350, src: [L + '1207', L + '381'], t: {
    en: 'An impact basin so well preserved that a second ring of mountains, some 2 kilometres high, still stands inside the first. On the floor a cone surrounds a vent several kilometres long that once threw out ash.',
    pl: 'Basen uderzeniowy zachowany tak dobrze, że wewnątrz zewnętrznego wału wciąż stoi drugi pierścień gór, wysoki na około 2 kilometry. Na dnie jest stożek z otworem długości kilku kilometrów, który kiedyś wyrzucał popiół.',
    de: 'Ein Einschlagbecken, so gut erhalten, dass im äußeren Wall noch ein zweiter, rund 2 Kilometer hoher Bergring steht. Auf dem Boden umgibt ein Kegel einen mehrere Kilometer langen Schlot, der einst Asche ausstieß.' } },

  /* ---------- south pole ---------- */
  { id: 'shiv-shakti', name: 'Chandrayaan-3', iau: 'Statio Shiv Shakti', lat: -69.374, lon: 32.32, km: 60, src: [N + 'mission/chandrayaan-3/', L + '1314', FACT], t: {
    en: 'On 23 August 2023 the Indian lander Vikram touched down here, farther south than any soft landing before it. Its small rover Pragyan worked for about one lunar day, which lasts two weeks on Earth.',
    pl: '23 sierpnia 2023 roku wylądował tu indyjski lądownik Vikram, dalej na południe niż jakakolwiek wcześniejsza sonda po miękkim lądowaniu. Mały łazik Pragyan pracował przez jeden księżycowy dzień, czyli dwa ziemskie tygodnie.',
    de: 'Am 23. August 2023 setzte hier der indische Lander Vikram auf, weiter südlich als jede weiche Landung zuvor. Der kleine Rover Pragyan arbeitete einen Mondtag lang, das sind zwei Wochen auf der Erde.' } },
  { id: 'malapert-a', name: 'Malapert A, IM-1', lat: -80.13, lon: 1.44, km: 70, src: [L + '1360', FACT], t: {
    en: 'Odysseus, built by the company Intuitive Machines, landed near the crater Malapert A in February 2024. It was the first American landing since Apollo 17. The lander tipped over but still sent back data.',
    pl: 'Odysseus, zbudowany przez firmę Intuitive Machines, wylądował koło krateru Malapert A w lutym 2024 roku. Było to pierwsze amerykańskie lądowanie od czasu Apollo 17. Lądownik przewrócił się, ale i tak przesłał dane.',
    de: 'Odysseus, gebaut von der Firma Intuitive Machines, landete im Februar 2024 nahe dem Krater Malapert A. Es war die erste amerikanische Landung seit Apollo 17. Der Lander kippte um, sendete aber trotzdem Daten.' } },
  { id: 'cabeus', name: 'Cabeus, LCROSS', iau: 'Cabeus', lat: -84.68, lon: -48.71, km: 100, src: [N + 'mission/lcross/', FACT], t: {
    en: 'On 9 October 2009 NASA dropped a spent rocket stage into the permanent darkness of this crater and flew a probe through the cloud it raised. The instruments found water ice and vapour in the debris.',
    pl: '9 października 2009 roku NASA zrzuciła w wieczną ciemność tego krateru zużyty stopień rakiety i przeleciała sondą przez wzbitą chmurę. Przyrządy wykryły w niej lód i parę wodną.',
    de: 'Am 9. Oktober 2009 ließ die NASA eine ausgebrannte Raketenstufe in die ewige Dunkelheit dieses Kraters stürzen und flog mit einer Sonde durch die Wolke. Die Instrumente fanden darin Wassereis und Wasserdampf.' } },
  { id: 'mons-mouton', name: 'Mons Mouton, IM-2', iau: 'Mons Mouton', lat: -84.79, lon: 29.2, km: 100, patch: 'mons-mouton', from: 330, src: [L + '1408', FACT, 'https://planetarynames.wr.usgs.gov/Feature/16070'], t: {
    en: 'A broad, flat-topped mountain that rises kilometres above its surroundings, named after the NASA mathematician Melba Mouton. The lander Athena came down here in March 2025 and ended up on its side.',
    pl: 'Rozległa góra o płaskim szczycie, o kilka kilometrów wyższa od okolicy, nazwana na cześć Melby Mouton, matematyczki z NASA. W marcu 2025 roku dotarł tu lądownik Athena i skończył przewrócony na bok.',
    de: 'Ein breiter Berg mit flachem Gipfel, der seine Umgebung um Kilometer überragt, benannt nach der NASA-Mathematikerin Melba Mouton. Im März 2025 kam hier der Lander Athena herunter und blieb auf der Seite liegen.' } },
  { id: 'shackleton', name: 'Shackleton', iau: 'Shackleton', lat: -89.67, lon: 129.78, km: 21, patch: 'south-pole', from: 300, src: [L + '993', L + '1105'], t: {
    en: 'The south pole lies on the rim of this crater. Some spots on the rim see the Sun most of the year, while the floor, about 4 kilometres down, never does. That is why crews may one day look for ice here.',
    pl: 'Biegun południowy leży na krawędzi tego krateru. Niektóre miejsca na wale są oświetlone przez większą część roku, a na dno, około 4 kilometry niżej, Słońce nie zagląda nigdy. Dlatego kiedyś załogi mogą szukać tu lodu.',
    de: 'Der Südpol liegt auf dem Rand dieses Kraters. Manche Stellen des Randes sehen die Sonne den größten Teil des Jahres, der Boden rund 4 Kilometer tiefer dagegen nie. Deshalb könnten Menschen hier eines Tages nach Eis suchen.' } },
];
export const STOPS = new Map(list.map((s) => [s.id, s]));

export type RouteId = 'tonight' | 'apollo' | 'seas' | 'sights' | 'far' | 'south';
const GREAT = ['langrenus', 'petavius', 'endymion', 'posidonius', 'theophilus', 'maurolycus', 'aristoteles', 'ptolemaeus', 'alphonsus', 'archimedes', 'plato', 'eratosthenes', 'tycho', 'copernicus', 'clavius', 'bullialdus', 'iridum', 'gassendi', 'aristarchus', 'schickard', 'grimaldi'];
export const ROUTES: Record<Exclude<RouteId, 'tonight'>, string[]> = {
  apollo: ['apollo-11', 'apollo-12', 'apollo-14', 'apollo-15', 'apollo-16', 'apollo-17'],
  seas: ['crisium', 'fecunditatis', 'tranquillitatis', 'nectaris', 'serenitatis', 'frigoris', 'imbrium', 'procellarum', 'humorum'],
  sights: ['messier', 'vallis-alpes', 'apenninus', 'rupes-recta', 'copernicus', 'hortensius', 'iridum', 'schroteri', 'reiner-gamma'],
  far: ['moscoviense', 'tsiolkovskiy', 'von-karman', 'schrodinger', 'apollo-basin', 'korolev', 'orientale'],
  south: ['shiv-shakti', 'malapert-a', 'mons-mouton', 'shackleton', 'cabeus'],
};
export const GREAT_STOPS = GREAT;
