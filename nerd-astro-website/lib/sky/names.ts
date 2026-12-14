// Names in English, Polish and German. Official star names (IAU) and Latin constellation names come first; the translations are the ones in common use.
import type { Lang } from '../site';

const CON_SRC = `And|Andromeda|Andromedae|Andromeda|Andromeda
Ant|Antlia|Antliae|Pompa|Luftpumpe
Aps|Apus|Apodis|Ptak Rajski|Paradiesvogel
Aqr|Aquarius|Aquarii|Wodnik|Wassermann
Aql|Aquila|Aquilae|Orzeł|Adler
Ara|Ara|Arae|Ołtarz|Altar
Ari|Aries|Arietis|Baran|Widder
Aur|Auriga|Aurigae|Woźnica|Fuhrmann
Boo|Boötes|Boötis|Wolarz|Bärenhüter
Cae|Caelum|Caeli|Rylec|Grabstichel
Cam|Camelopardalis|Camelopardalis|Żyrafa|Giraffe
Cnc|Cancer|Cancri|Rak|Krebs
CVn|Canes Venatici|Canum Venaticorum|Psy Gończe|Jagdhunde
CMa|Canis Major|Canis Majoris|Wielki Pies|Großer Hund
CMi|Canis Minor|Canis Minoris|Mały Pies|Kleiner Hund
Cap|Capricornus|Capricorni|Koziorożec|Steinbock
Car|Carina|Carinae|Kil|Kiel des Schiffs
Cas|Cassiopeia|Cassiopeiae|Kasjopeja|Kassiopeia
Cen|Centaurus|Centauri|Centaur|Zentaur
Cep|Cepheus|Cephei|Cefeusz|Kepheus
Cet|Cetus|Ceti|Wieloryb|Walfisch
Cha|Chamaeleon|Chamaeleontis|Kameleon|Chamäleon
Cir|Circinus|Circini|Cyrkiel|Zirkel
Col|Columba|Columbae|Gołąb|Taube
Com|Coma Berenices|Comae Berenices|Warkocz Bereniki|Haar der Berenike
CrA|Corona Australis|Coronae Australis|Korona Południowa|Südliche Krone
CrB|Corona Borealis|Coronae Borealis|Korona Północna|Nördliche Krone
Crv|Corvus|Corvi|Kruk|Rabe
Crt|Crater|Crateris|Puchar|Becher
Cru|Crux|Crucis|Krzyż Południa|Kreuz des Südens
Cyg|Cygnus|Cygni|Łabędź|Schwan
Del|Delphinus|Delphini|Delfin|Delfin
Dor|Dorado|Doradus|Złota Ryba|Schwertfisch
Dra|Draco|Draconis|Smok|Drache
Equ|Equuleus|Equulei|Źrebię|Füllen
Eri|Eridanus|Eridani|Erydan|Eridanus
For|Fornax|Fornacis|Piec|Chemischer Ofen
Gem|Gemini|Geminorum|Bliźnięta|Zwillinge
Gru|Grus|Gruis|Żuraw|Kranich
Her|Hercules|Herculis|Herkules|Herkules
Hor|Horologium|Horologii|Zegar|Pendeluhr
Hya|Hydra|Hydrae|Hydra|Wasserschlange
Hyi|Hydrus|Hydri|Wąż Wodny|Kleine Wasserschlange
Ind|Indus|Indi|Indianin|Indianer
Lac|Lacerta|Lacertae|Jaszczurka|Eidechse
Leo|Leo|Leonis|Lew|Löwe
LMi|Leo Minor|Leonis Minoris|Mały Lew|Kleiner Löwe
Lep|Lepus|Leporis|Zając|Hase
Lib|Libra|Librae|Waga|Waage
Lup|Lupus|Lupi|Wilk|Wolf
Lyn|Lynx|Lyncis|Ryś|Luchs
Lyr|Lyra|Lyrae|Lutnia|Leier
Men|Mensa|Mensae|Góra Stołowa|Tafelberg
Mic|Microscopium|Microscopii|Mikroskop|Mikroskop
Mon|Monoceros|Monocerotis|Jednorożec|Einhorn
Mus|Musca|Muscae|Mucha|Fliege
Nor|Norma|Normae|Węgielnica|Winkelmaß
Oct|Octans|Octantis|Oktant|Oktant
Oph|Ophiuchus|Ophiuchi|Wężownik|Schlangenträger
Ori|Orion|Orionis|Orion|Orion
Pav|Pavo|Pavonis|Paw|Pfau
Peg|Pegasus|Pegasi|Pegaz|Pegasus
Per|Perseus|Persei|Perseusz|Perseus
Phe|Phoenix|Phoenicis|Feniks|Phönix
Pic|Pictor|Pictoris|Malarz|Maler
Psc|Pisces|Piscium|Ryby|Fische
PsA|Piscis Austrinus|Piscis Austrini|Ryba Południowa|Südlicher Fisch
Pup|Puppis|Puppis|Rufa|Achterdeck des Schiffs
Pyx|Pyxis|Pyxidis|Kompas|Schiffskompass
Ret|Reticulum|Reticuli|Sieć|Netz
Sge|Sagitta|Sagittae|Strzała|Pfeil
Sgr|Sagittarius|Sagittarii|Strzelec|Schütze
Sco|Scorpius|Scorpii|Skorpion|Skorpion
Scl|Sculptor|Sculptoris|Rzeźbiarz|Bildhauer
Sct|Scutum|Scuti|Tarcza|Schild
Ser|Serpens|Serpentis|Wąż|Schlange
Sex|Sextans|Sextantis|Sekstant|Sextant
Tau|Taurus|Tauri|Byk|Stier
Tel|Telescopium|Telescopii|Luneta|Teleskop
Tri|Triangulum|Trianguli|Trójkąt|Dreieck
TrA|Triangulum Australe|Trianguli Australis|Trójkąt Południowy|Südliches Dreieck
Tuc|Tucana|Tucanae|Tukan|Tukan
UMa|Ursa Major|Ursae Majoris|Wielka Niedźwiedzica|Großer Bär
UMi|Ursa Minor|Ursae Minoris|Mała Niedźwiedzica|Kleiner Bär
Vel|Vela|Velorum|Żagiel|Segel des Schiffs
Vir|Virgo|Virginis|Panna|Jungfrau
Vol|Volans|Volantis|Ryba Latająca|Fliegender Fisch
Vul|Vulpecula|Vulpeculae|Lisek|Fuchs`;
export type Con = { id: string; la: string; gen: string; pl: string; de: string };
export const CONS: Con[] = CON_SRC.split('\n').map((l) => { const [id, la, gen, pl, de] = l.split('|'); return { id, la, gen, pl, de }; });
export const CON = new Map(CONS.map((c) => [c.id, c]));
export const conName = (id: string, lang: Lang) => { const c = CON.get(id); return !c ? id : lang === 'en' ? c.la : c[lang]; };

/** Sun, Moon, planets and moons: [English, Polish, German]. */
const BODY: Record<string, [string, string, string]> = {
  Sun: ['Sun', 'Słońce', 'Sonne'], Moon: ['Moon', 'Księżyc', 'Mond'], Mercury: ['Mercury', 'Merkury', 'Merkur'], Venus: ['Venus', 'Wenus', 'Venus'], Mars: ['Mars', 'Mars', 'Mars'], Jupiter: ['Jupiter', 'Jowisz', 'Jupiter'],
  Saturn: ['Saturn', 'Saturn', 'Saturn'], Uranus: ['Uranus', 'Uran', 'Uranus'], Neptune: ['Neptune', 'Neptun', 'Neptun'], Pluto: ['Pluto', 'Pluton', 'Pluto'],
  Io: ['Io', 'Io', 'Io'], Europa: ['Europa', 'Europa', 'Europa'], Ganymede: ['Ganymede', 'Ganimedes', 'Ganymed'], Callisto: ['Callisto', 'Kallisto', 'Kallisto'], Phobos: ['Phobos', 'Fobos', 'Phobos'], Deimos: ['Deimos', 'Dejmos', 'Deimos'],
  Mimas: ['Mimas', 'Mimas', 'Mimas'], Enceladus: ['Enceladus', 'Enceladus', 'Enceladus'], Tethys: ['Tethys', 'Tetyda', 'Tethys'], Dione: ['Dione', 'Dione', 'Dione'], Rhea: ['Rhea', 'Rea', 'Rhea'], Titan: ['Titan', 'Tytan', 'Titan'], Iapetus: ['Iapetus', 'Japet', 'Iapetus'],
  Ariel: ['Ariel', 'Ariel', 'Ariel'], Umbriel: ['Umbriel', 'Umbriel', 'Umbriel'], Titania: ['Titania', 'Tytania', 'Titania'], Oberon: ['Oberon', 'Oberon', 'Oberon'], Triton: ['Triton', 'Tryton', 'Triton'],
};
const IX = { en: 0, pl: 1, de: 2 } as const;
export const bodyName = (n: string, lang: Lang) => BODY[n]?.[IX[lang]] ?? n;
export const bodyNames = (n: string) => BODY[n] ?? [n];

/** Star names that differ from the IAU form: [Polish, German]. */
const STAR: Record<string, [string, string]> = {
  Polaris: ['Gwiazda Polarna', 'Polarstern'], Sirius: ['Syriusz', 'Sirius'], Vega: ['Wega', 'Wega'], Capella: ['Kapella', 'Capella'], Arcturus: ['Arktur', 'Arktur'], Procyon: ['Procjon', 'Prokyon'], Betelgeuse: ['Betelgeza', 'Beteigeuze'],
  Spica: ['Spika', 'Spica'], Pollux: ['Polluks', 'Pollux'], Castor: ['Kastor', 'Kastor'], Altair: ['Altair', 'Atair'], Canopus: ['Kanopus', 'Canopus'], Alcyone: ['Alkione', 'Alkione'], Pleione: ['Plejone', 'Plejone'], Electra: ['Elektra', 'Elektra'], Maia: ['Maja', 'Maia'], Celaeno: ['Celeno', 'Celaeno'],
  Mira: ['Mira', 'Mira'], Albireo: ['Albireo', 'Albireo'], "Barnard's Star": ['Gwiazda Barnarda', 'Barnards Pfeilstern'], 'Garnet Star': ['Gwiazda Granat', 'Granatstern'], Antares: ['Antares', 'Antares'], 'Proxima Centauri': ['Proxima Centauri', 'Proxima Centauri'],
};
export const starName = (n: string, lang: Lang) => (lang === 'en' ? n : STAR[n]?.[lang === 'pl' ? 0 : 1] ?? n);
export const starNames = (n: string) => [n, ...(STAR[n] ?? [])];

const GREEK: Record<string, [string, string]> = { Alp: ['α', 'alpha'], Bet: ['β', 'beta'], Gam: ['γ', 'gamma'], Del: ['δ', 'delta'], Eps: ['ε', 'epsilon'], Zet: ['ζ', 'zeta'], Eta: ['η', 'eta'], The: ['θ', 'theta'], Iot: ['ι', 'iota'], Kap: ['κ', 'kappa'], Lam: ['λ', 'lambda'], Mu: ['μ', 'mu'], Nu: ['ν', 'nu'],
  Xi: ['ξ', 'xi'], Omi: ['ο', 'omicron'], Pi: ['π', 'pi'], Rho: ['ρ', 'rho'], Sig: ['σ', 'sigma'], Tau: ['τ', 'tau'], Ups: ['υ', 'upsilon'], Phi: ['φ', 'phi'], Chi: ['χ', 'chi'], Psi: ['ψ', 'psi'], Ome: ['ω', 'omega'] };
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** "Alp-1,5,Cap" -> { short: "α¹", long: "α¹ Capricorni", find: "alpha 1 cap ..." } */
export function designation(bf: string): { short: string; long: string; find: string; con: string } {
  const [b = '', f = '', c = ''] = bf.includes(',') ? bf.split(',') : ['', '', bf], con = CON.get(c), [g, no] = b.split('-'), gr = GREEK[g];
  const letter = gr ? gr[0] + (no ? [...no].map((d) => SUP[+d] ?? d).join('') : '') : b, short = letter || f, gen = con?.gen ?? c;
  return { short, con: c, long: short ? `${short} ${gen}` : '', find: [gr && `${gr[1]}${no ? ` ${no}` : ''} ${c} ${gr[1]} ${gen}`, f && `${f} ${c} ${f} ${gen}`].filter(Boolean).join('|') };
}

/** Deep-sky names: catalogue number|English (several with /)|Polish|German */
const DSO_SRC = `M 1|Crab Nebula|Mgławica Krab|Krebsnebel
M 6|Butterfly Cluster|Gromada Motyl|Schmetterlingshaufen
M 7|Ptolemy Cluster|Gromada Ptolemeusza|Ptolemäus-Haufen
M 8|Lagoon Nebula|Mgławica Laguna|Lagunennebel
M 11|Wild Duck Cluster|Gromada Dzika Kaczka|Wildentenhaufen
M 13|Hercules Cluster/Great Globular Cluster in Hercules|Gromada Herkulesa|Herkuleshaufen
M 16|Eagle Nebula/Pillars of Creation|Mgławica Orzeł/Filary Stworzenia|Adlernebel/Säulen der Schöpfung
M 17|Omega Nebula/Swan Nebula|Mgławica Omega/Mgławica Łabędź|Omeganebel/Schwanennebel
M 20|Trifid Nebula|Mgławica Trójlistna Koniczyna/Trójdzielna|Trifidnebel
M 22|Sagittarius Cluster|Gromada Strzelca|Sagittariushaufen
M 24|Sagittarius Star Cloud|Obłok Strzelca|Sagittariuswolke
M 27|Dumbbell Nebula|Mgławica Hantle|Hantelnebel
M 31|Andromeda Galaxy|Galaktyka Andromedy|Andromedagalaxie
M 33|Triangulum Galaxy|Galaktyka Trójkąta|Dreiecksnebel
M 35|Shoe-Buckle Cluster|Gromada M35|Offener Haufen M35
M 42|Orion Nebula/Great Orion Nebula|Wielka Mgławica w Orionie/Mgławica Oriona|Orionnebel
M 43|De Mairan's Nebula|Mgławica de Mairana|De-Mairans-Nebel
M 44|Beehive Cluster/Praesepe|Żłóbek/Praesepe/Ul|Krippe/Praesepe/Bienenkorb
M 45|Pleiades/Seven Sisters|Plejady|Plejaden/Siebengestirn
M 51|Whirlpool Galaxy|Galaktyka Wir|Strudelgalaxie/Whirlpool-Galaxie
M 57|Ring Nebula|Mgławica Pierścień|Ringnebel
M 63|Sunflower Galaxy|Galaktyka Słonecznik|Sonnenblumengalaxie
M 64|Black Eye Galaxy|Galaktyka Czarne Oko|Blackeye-Galaxie
M 65|Leo Triplet (M65)|Triplet Lwa (M65)|Leo-Triplett (M65)
M 66|Leo Triplet (M66)|Triplet Lwa (M66)|Leo-Triplett (M66)
M 74|Phantom Galaxy|Galaktyka Widmo|Phantom-Galaxie
M 76|Little Dumbbell Nebula|Mgławica Małe Hantle|Kleiner Hantelnebel
M 77|Squid Galaxy/Cetus A|Galaktyka Kałamarnica|Cetus A
M 81|Bode's Galaxy|Galaktyka Bodego|Bodes Galaxie
M 82|Cigar Galaxy|Galaktyka Cygaro|Zigarrengalaxie
M 83|Southern Pinwheel Galaxy|Południowa Galaktyka Wiatraczek|Südliche Feuerradgalaxie
M 87|Virgo A|Panna A|Virgo A
M 97|Owl Nebula|Mgławica Sowa|Eulennebel
M 101|Pinwheel Galaxy|Galaktyka Wiatraczek|Feuerradgalaxie
M 104|Sombrero Galaxy|Galaktyka Sombrero|Sombrerogalaxie
M 110|Andromeda companion M110|Satelita Galaktyki Andromedy M110|Andromeda-Begleiter M110
NGC 40|Bow-Tie Nebula|Mgławica Muszka|Bow-Tie-Nebel
NGC 104|47 Tucanae|47 Tucanae|47 Tucanae
NGC 253|Sculptor Galaxy/Silver Coin Galaxy|Galaktyka Rzeźbiarza|Sculptor-Galaxie/Silberdollar-Galaxie
NGC 281|Pacman Nebula|Mgławica Pacman|Pacman-Nebel
NGC 292|Small Magellanic Cloud|Mały Obłok Magellana|Kleine Magellansche Wolke
NGC 457|Owl Cluster/ET Cluster|Gromada Sowa/Gromada ET|Eulenhaufen
NGC 869|h Persei/Double Cluster|Gromada Podwójna (h Persei)/Chichoty|Doppelsternhaufen (h Persei)
NGC 884|χ Persei/Double Cluster|Gromada Podwójna (χ Persei)/Chichoty|Doppelsternhaufen (χ Persei)
NGC 891|Silver Sliver Galaxy|Galaktyka NGC 891|Galaxie NGC 891
NGC 1275|Perseus A|Perseusz A|Perseus A
NGC 1333|Embryo Nebula|Mgławica Embrion|Embryonebel
NGC 1365|Great Barred Spiral Galaxy|Wielka Galaktyka Spiralna z Poprzeczką|Große Balkenspirale
NGC 1499|California Nebula|Mgławica Kalifornia|Kaliforniennebel
NGC 1893|Tadpoles Cluster|Gromada w Mgławicy Kijanki|Haufen im Kaulquappennebel
NGC 1977|Running Man Nebula|Mgławica Biegnący Człowiek|Running-Man-Nebel
NGC 2024|Flame Nebula|Mgławica Płomień|Flammennebel
NGC 2070|Tarantula Nebula|Mgławica Tarantula|Tarantelnebel
NGC 2174|Monkey Head Nebula|Mgławica Głowa Małpy|Affenkopfnebel
NGC 2237|Rosette Nebula|Mgławica Rozeta|Rosettennebel
NGC 2239|Rosette Cluster|Gromada w Rozecie|Rosettenhaufen
NGC 2261|Hubble's Variable Nebula|Zmienna Mgławica Hubble'a|Hubbles Veränderlicher Nebel
NGC 2264|Cone Nebula/Christmas Tree Cluster|Mgławica Stożek/Gromada Choinka|Konusnebel/Weihnachtsbaum-Sternhaufen
NGC 2359|Thor's Helmet|Hełm Thora|Thors Helm
NGC 2392|Eskimo Nebula/Lion Nebula|Mgławica Eskimos/Mgławica Lew|Eskimonebel
NGC 2736|Pencil Nebula|Mgławica Ołówek|Bleistiftnebel
NGC 3115|Spindle Galaxy|Galaktyka Wrzeciono|Spindelgalaxie
NGC 3132|Southern Ring Nebula/Eight-Burst Nebula|Południowa Mgławica Pierścień|Südlicher Ringnebel
NGC 3242|Ghost of Jupiter|Duch Jowisza|Jupiters Geist
NGC 3372|Carina Nebula/Eta Carinae Nebula|Mgławica Carina/Mgławica Kila|Carinanebel
NGC 3532|Wishing Well Cluster|Gromada Studnia Życzeń|Wunschbrunnen-Haufen
NGC 3628|Hamburger Galaxy|Galaktyka Hamburger|Hamburger-Galaxie
NGC 4038|Antennae Galaxies|Galaktyki Czułki|Antennen-Galaxien
NGC 4565|Needle Galaxy|Galaktyka Igła|Nadelgalaxie
NGC 4631|Whale Galaxy|Galaktyka Wieloryb|Walgalaxie
NGC 4656|Hockey Stick Galaxy|Galaktyka Kij Hokejowy|Hockeyschläger-Galaxie
NGC 4676|Mice Galaxies|Galaktyki Myszy|Mäuse-Galaxien
NGC 4755|Jewel Box|Szkatułka Klejnotów|Schmuckkästchen
NGC 5128|Centaurus A|Centaurus A|Centaurus A
NGC 5139|Omega Centauri|Omega Centauri|Omega Centauri
NGC 5907|Splinter Galaxy|Galaktyka Drzazga|Splitter-Galaxie
NGC 6302|Bug Nebula/Butterfly Nebula|Mgławica Motyl|Schmetterlingsnebel
NGC 6334|Cat's Paw Nebula|Mgławica Kocia Łapa|Katzenpfotennebel
NGC 6357|War and Peace Nebula/Lobster Nebula|Mgławica Homar|Hummernebel
NGC 6543|Cat's Eye Nebula|Mgławica Kocie Oko|Katzenaugennebel
NGC 6822|Barnard's Galaxy|Galaktyka Barnarda|Barnards Galaxie
NGC 6826|Blinking Planetary|Mgławica Mrugająca|Blinkender Planetarischer Nebel
NGC 6888|Crescent Nebula|Mgławica Półksiężyc|Crescentnebel/Sichelnebel
NGC 6946|Fireworks Galaxy|Galaktyka Fajerwerki|Feuerwerksgalaxie
NGC 6960|Western Veil Nebula/Witch's Broom|Mgławica Welon Zachodni/Miotła Wiedźmy|Cirrusnebel (West)/Sturmvogel
NGC 6992|Eastern Veil Nebula|Mgławica Welon Wschodni|Cirrusnebel (Ost)/Schleiernebel
NGC 7000|North America Nebula|Mgławica Ameryka Północna|Nordamerikanebel
NGC 7009|Saturn Nebula|Mgławica Saturn|Saturnnebel
NGC 7023|Iris Nebula|Mgławica Irys|Irisnebel
NGC 7293|Helix Nebula|Mgławica Ślimak/Helix|Helixnebel
NGC 7380|Wizard Nebula (cluster)|Mgławica Czarodziej (gromada)|Zauberernebel (Haufen)
NGC 7635|Bubble Nebula|Mgławica Bąbel|Blasennebel
NGC 7662|Blue Snowball|Niebieska Śnieżka|Blauer Schneeball
NGC 7822|Question Mark Nebula|Mgławica Znak Zapytania|Fragezeichennebel
IC 405|Flaming Star Nebula|Mgławica Płonąca Gwiazda|Flammensternnebel
IC 410|Tadpoles Nebula|Mgławica Kijanki|Kaulquappennebel
IC 434|Horsehead background nebula|Mgławica za Końskim Łbem|Nebel hinter dem Pferdekopf
IC 443|Jellyfish Nebula|Mgławica Meduza|Quallennebel
IC 1318|Sadr Region/Butterfly Nebula in Cygnus|Okolice Sadra|Sadr-Region
IC 1396|Elephant's Trunk Nebula|Mgławica Trąba Słonia|Elefantenrüsselnebel
IC 1805|Heart Nebula|Mgławica Serce|Herznebel
IC 1848|Soul Nebula|Mgławica Dusza|Seelennebel
NGC 1909|Witch Head Nebula|Mgławica Głowa Wiedźmy|Hexenkopfnebel
IC 2177|Seagull Nebula|Mgławica Mewa|Möwennebel
IC 2602|Southern Pleiades|Południowe Plejady|Südliche Plejaden
IC 2944|Running Chicken Nebula/Lambda Centauri Nebula|Mgławica Lambda Centauri|Lambda-Centauri-Nebel
IC 4592|Blue Horsehead Nebula|Mgławica Niebieski Koński Łeb|Blauer Pferdekopfnebel
IC 4604|Rho Ophiuchi Nebula|Mgławica Rho Ophiuchi|Rho-Ophiuchi-Nebel
IC 5070|Pelican Nebula|Mgławica Pelikan|Pelikannebel
IC 5146|Cocoon Nebula|Mgławica Kokon|Kokonnebel
B 33|Horsehead Nebula|Mgławica Koński Łeb|Pferdekopfnebel
C 9|Cave Nebula|Mgławica Jaskinia|Höhlennebel
C 14|Double Cluster|Gromada Podwójna/Chichoty|Doppelsternhaufen
C 41|Hyades|Hiady|Hyaden
C 99|Coalsack Nebula|Worek Węgla|Kohlensack
Cr 399|Coathanger/Brocchi's Cluster|Wieszak|Kleiderbügelhaufen
ESO 56-115|Large Magellanic Cloud|Wielki Obłok Magellana|Große Magellansche Wolke
Mel 111|Coma Star Cluster|Gromada Warkocza Bereniki|Coma-Berenices-Haufen
HCG 92|Stephan's Quintet|Kwintet Stephana|Stephans Quintett`;
export const DSO_NAMES = new Map(DSO_SRC.split('\n').map((l) => { const [k, en, pl, de] = l.split('|'); return [k, { en: en.split('/'), pl: pl.split('/'), de: de.split('/') }]; }));
