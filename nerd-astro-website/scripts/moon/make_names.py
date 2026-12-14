#!/usr/bin/env python3
"""Nerd Astro, Moon section: named features of the Moon.

    pip install numpy tifffile imagecodecs pyshp xlrd
    python scripts/moon/make_names.py <cache folder> public/moon

The cache folder holds:
  gaz/MOON_nomenclature_center_pts.shp   IAU/USGS Gazetteer, https://planetarynames.wr.usgs.gov/GIS_Downloads
  losiak.xls                             Lunar Impact Crater Database (LPI, 2015), ages after Wilhelms (1987, 2008, 2009)
  ldem_64_uint.tif                       elevation, see make_globe.py
Writes names-v1.json (all but lettered craters), small-v1.json (lettered craters) and origin-<lang>-v1.json.
The depth is measured here: the median height of the rim minus the floor (10th percentile of the inner half), for craters from 10 km up.
Origins are the IAU texts; a fixed dictionary turns the regular ones into Polish and German, the others stay in English (marked with "~").
"""
import json, re, sys
from collections import Counter
from pathlib import Path
import numpy as np
import shapefile, tifffile, xlrd

R = 1737.4
TYPES = ['AA', 'SF', 'ME', 'OC', 'SI', 'LC', 'PA', 'MO', 'VA', 'RI', 'RU', 'DO', 'CA', 'PR', 'PL', 'ST', 'LF', 'AL']
AGES = ['Copernican', 'Eratosthenian', 'Imbrian', 'Nectarian', 'pre-Nectarian']

# nationality: Polish masculine, Polish feminine, German stem (+er / +e), Polish prefix for joined words, German prefix
NAT = {k: v.split('|') for k, v in {
    'American': 'amerykański|amerykańska|amerikanisch', 'German': 'niemiecki|niemiecka|deutsch', 'French': 'francuski|francuska|französisch', 'British': 'brytyjski|brytyjska|britisch',
    'English': 'angielski|angielska|englisch', 'Soviet': 'radziecki|radziecka|sowjetisch', 'Italian': 'włoski|włoska|italienisch', 'Greek': 'grecki|grecka|griechisch', 'Russian': 'rosyjski|rosyjska|russisch',
    'Dutch': 'holenderski|holenderska|niederländisch', 'Austrian': 'austriacki|austriacka|österreichisch', 'Scottish': 'szkocki|szkocka|schottisch', 'Swedish': 'szwedzki|szwedzka|schwedisch',
    'Danish': 'duński|duńska|dänisch', 'Swiss': 'szwajcarski|szwajcarska|schweizerisch', 'Belgian': 'belgijski|belgijska|belgisch', 'Polish': 'polski|polska|polnisch', 'Roman': 'rzymski|rzymska|römisch',
    'Czechoslovakian': 'czechosłowacki|czechosłowacka|tschechoslowakisch', 'Irish': 'irlandzki|irlandzka|irisch', 'Norwegian': 'norweski|norweska|norwegisch', 'Spanish': 'hiszpański|hiszpańska|spanisch',
    'Japanese': 'japoński|japońska|japanisch', 'Persian': 'perski|perska|persisch', 'Hungarian': 'węgierski|węgierska|ungarisch', 'Egyptian': 'egipski|egipska|ägyptisch', 'Chinese': 'chiński|chińska|chinesisch',
    'Indian': 'indyjski|indyjska|indisch', 'Canadian': 'kanadyjski|kanadyjska|kanadisch', 'Arab': 'arabski|arabska|arabisch', 'Arabic': 'arabski|arabska|arabisch', 'Portuguese': 'portugalski|portugalska|portugiesisch',
    'Australian': 'australijski|australijska|australisch', 'Iraqi': 'iracki|iracka|irakisch', 'Babylonian': 'babiloński|babilońska|babylonisch', 'Argentinean': 'argentyński|argentyńska|argentinisch',
    'Argentine': 'argentyński|argentyńska|argentinisch', 'Finnish': 'fiński|fińska|finnisch', 'Moroccan': 'marokański|marokańska|marokkanisch', 'Mexican': 'meksykański|meksykańska|mexikanisch',
    'Brazilian': 'brazylijski|brazylijska|brasilianisch', 'South African': 'południowoafrykański|południowoafrykańska|südafrikanisch', 'Syrian': 'syryjski|syryjska|syrisch', 'Colombian': 'kolumbijski|kolumbijska|kolumbianisch',
    'Rumanian': 'rumuński|rumuńska|rumänisch', 'New Zealander': 'nowozelandzki|nowozelandzka|neuseeländisch', 'Taiwanese': 'tajwański|tajwańska|taiwanisch', 'Israeli': 'izraelski|izraelska|israelisch',
    'Bohemian': 'czeski|czeska|böhmisch', 'Croatian': 'chorwacki|chorwacka|kroatisch', 'Yugoslavian': 'jugosłowiański|jugosłowiańska|jugoslawisch', 'Armenian': 'ormiański|ormiańska|armenisch',
    'Mongolian': 'mongolski|mongolska|mongolisch', 'Ukranian': 'ukraiński|ukraińska|ukrainisch', 'Ukrainian': 'ukraiński|ukraińska|ukrainisch', 'Serbian': 'serbski|serbska|serbisch', 'Iranian': 'irański|irańska|iranisch',
    'Scandinavian': 'skandynawski|skandynawska|skandinavisch', 'African': 'afrykański|afrykańska|afrikanisch', 'Latin': 'łaciński|łacińska|lateinisch', 'Hebrew': 'hebrajski|hebrajska|hebräisch',
    'Gaelic': 'gaelicki|gaelicka|gälisch', 'Slavic': 'słowiański|słowiańska|slawisch', 'Turkish': 'turecki|turecka|türkisch', 'Hawaiian': 'hawajski|hawajska|hawaiisch', 'Tibetan': 'tybetański|tybetańska|tibetisch',
    'Czech': 'czeski|czeska|tschechisch', 'Bulgarian': 'bułgarski|bułgarska|bulgarisch', 'Slovenian': 'słoweński|słoweńska|slowenisch', 'Jewish': 'żydowski|żydowska|jüdisch', 'New Zealand': 'nowozelandzki|nowozelandzka|neuseeländisch',
    'Samoan': 'samoański|samoańska|samoanisch',
}.items()}
PLPRE = {'American': 'amerykańsko', 'German': 'niemiecko', 'French': 'francusko', 'British': 'brytyjsko', 'Italian': 'włosko', 'Greek': 'grecko', 'Russian': 'rosyjsko', 'Dutch': 'holendersko', 'Austrian': 'austriacko',
         'Scottish': 'szkocko', 'Swedish': 'szwedzko', 'Danish': 'duńsko', 'Swiss': 'szwajcarsko', 'Belgian': 'belgijsko', 'Polish': 'polsko', 'Czechoslovakian': 'czechosłowacko', 'Irish': 'irlandzko', 'Spanish': 'hiszpańsko',
         'Hungarian': 'węgiersko', 'Chinese': 'chińsko', 'Canadian': 'kanadyjsko'}
# profession: Polish masculine | Polish feminine | German masculine | German feminine
PRO = {k: v.split('|') for k, v in {
    'astronomer': 'astronom|astronomka|Astronom|Astronomin', 'physicist': 'fizyk|fizyczka|Physiker|Physikerin', 'mathematician': 'matematyk|matematyczka|Mathematiker|Mathematikerin', 'geologist': 'geolog|geolożka|Geologe|Geologin',
    'explorer': 'odkrywca|odkrywczyni|Entdecker|Entdeckerin', 'chemist': 'chemik|chemiczka|Chemiker|Chemikerin', 'rocketry scientist': 'badacz techniki rakietowej|badaczka techniki rakietowej|Raketenforscher|Raketenforscherin',
    'rocket scientist': 'badacz techniki rakietowej|badaczka techniki rakietowej|Raketenforscher|Raketenforscherin', 'geographer': 'geograf|geografka|Geograph|Geographin', 'inventor': 'wynalazca|wynalazczyni|Erfinder|Erfinderin',
    'scientist': 'uczony|uczona|Wissenschaftler|Wissenschaftlerin', 'astrophysicist': 'astrofizyk|astrofizyczka|Astrophysiker|Astrophysikerin', 'philosopher': 'filozof|filozofka|Philosoph|Philosophin',
    'doctor': 'lekarz|lekarka|Arzt|Ärztin', 'physician': 'lekarz|lekarka|Arzt|Ärztin', 'cosmonaut': 'kosmonauta|kosmonautka|Kosmonaut|Kosmonautin', 'selenographer': 'selenograf|selenografka|Selenograph|Selenographin',
    'optician': 'optyk|optyczka|Optiker|Optikerin', 'geophysicist': 'geofizyk|geofizyczka|Geophysiker|Geophysikerin', 'astronaut': 'astronauta|astronautka|Astronaut|Astronautin', 'benefactor': 'mecenas|mecenaska|Mäzen|Mäzenin',
    'botanist': 'botanik|botaniczka|Botaniker|Botanikerin', 'rocketry engineer': 'inżynier techniki rakietowej|inżynierka techniki rakietowej|Raketeningenieur|Raketeningenieurin',
    'rocket engineer': 'inżynier techniki rakietowej|inżynierka techniki rakietowej|Raketeningenieur|Raketeningenieurin', 'writer': 'pisarz|pisarka|Schriftsteller|Schriftstellerin', 'natural historian': 'przyrodnik|przyrodniczka|Naturforscher|Naturforscherin',
    'natural scientist': 'przyrodnik|przyrodniczka|Naturforscher|Naturforscherin', 'natural philosopher': 'filozof przyrody|filozofka przyrody|Naturphilosoph|Naturphilosophin', 'space scientist': 'badacz kosmosu|badaczka kosmosu|Weltraumforscher|Weltraumforscherin',
    'meteorologist': 'meteorolog|meteorolożka|Meteorologe|Meteorologin', 'engineer': 'inżynier|inżynierka|Ingenieur|Ingenieurin', 'aeronautical engineer': 'inżynier lotnictwa|inżynierka lotnictwa|Luftfahrtingenieur|Luftfahrtingenieurin',
    'archaeologist': 'archeolog|archeolożka|Archäologe|Archäologin', 'radio engineer': 'inżynier radiotechnik|inżynierka radiotechniczka|Funkingenieur|Funkingenieurin', 'planetary scientist': 'planetolog|planetolożka|Planetenforscher|Planetenforscherin',
    'mineralogist': 'mineralog|mineralożka|Mineraloge|Mineralogin', 'cartographer': 'kartograf|kartografka|Kartograph|Kartographin', 'historian': 'historyk|historyczka|Historiker|Historikerin', 'paleontologist': 'paleontolog|paleontolożka|Paläontologe|Paläontologin',
    'polar explorer': 'badacz polarny|badaczka polarna|Polarforscher|Polarforscherin', 'planetary geologist': 'geolog planetarny|geolożka planetarna|Planetengeologe|Planetengeologin', 'geochemist': 'geochemik|geochemiczka|Geochemiker|Geochemikerin',
    'mathematical physicist': 'fizyk matematyczny|fizyczka matematyczna|mathematischer Physiker|mathematische Physikerin', 'geodesist': 'geodeta|geodetka|Geodät|Geodätin', 'biologist': 'biolog|biolożka|Biologe|Biologin',
    'chronologist': 'chronolog|chronolożka|Chronologe|Chronologin', 'physiologist': 'fizjolog|fizjolożka|Physiologe|Physiologin', 'radio astronomer': 'radioastronom|radioastronomka|Radioastronom|Radioastronomin', 'geometrician': 'geometra|geometra|Geometer|Geometerin',
    'geometer': 'geometra|geometra|Geometer|Geometerin', 'petrologist': 'petrolog|petrolożka|Petrologe|Petrologin', 'zoologist': 'zoolog|zoolożka|Zoologe|Zoologin', 'chemical engineer': 'inżynier chemik|inżynierka chemiczka|Chemieingenieur|Chemieingenieurin',
    'cosmochemist': 'kosmochemik|kosmochemiczka|Kosmochemiker|Kosmochemikerin', 'crystallographer': 'krystalograf|krystalografka|Kristallograph|Kristallographin', 'anthropologist': 'antropolog|antropolożka|Anthropologe|Anthropologin',
    'hydrographer': 'hydrograf|hydrografka|Hydrograph|Hydrographin', 'theologian': 'teolog|teolożka|Theologe|Theologin', 'navigator': 'żeglarz|żeglarka|Seefahrer|Seefahrerin', 'scholar': 'uczony|uczona|Gelehrter|Gelehrte',
    'poet': 'poeta|poetka|Dichter|Dichterin', 'photographer': 'fotograf|fotografka|Fotograf|Fotografin', 'psychologist': 'psycholog|psycholożka|Psychologe|Psychologin', 'neurologist': 'neurolog|neurolożka|Neurologe|Neurologin',
    'theoretical physicist': 'fizyk teoretyk|fizyczka teoretyczka|theoretischer Physiker|theoretische Physikerin', 'nuclear physicist': 'fizyk jądrowy|fizyczka jądrowa|Kernphysiker|Kernphysikerin', 'oceanographer': 'oceanograf|oceanografka|Ozeanograph|Ozeanographin',
    'aviator': 'lotnik|lotniczka|Flieger|Fliegerin', 'seismologist': 'sejsmolog|sejsmolożka|Seismologe|Seismologin', 'volcanologist': 'wulkanolog|wulkanolożka|Vulkanologe|Vulkanologin', 'pathologist': 'patolog|patolożka|Pathologe|Pathologin',
    'statistician': 'statystyk|statystyczka|Statistiker|Statistikerin', 'test pilot': 'pilot doświadczalny|pilotka doświadczalna|Testpilot|Testpilotin', 'electrical engineer': 'inżynier elektryk|inżynierka elektryczka|Elektroingenieur|Elektroingenieurin',
    'lunar scientist': 'badacz Księżyca|badaczka Księżyca|Mondforscher|Mondforscherin', 'biochemist': 'biochemik|biochemiczka|Biochemiker|Biochemikerin', 'microbiologist': 'mikrobiolog|mikrobiolożka|Mikrobiologe|Mikrobiologin', 'artist': 'artysta|artystka|Künstler|Künstlerin',
    'instrument maker': 'budowniczy instrumentów|budowniczka instrumentów|Instrumentenbauer|Instrumentenbauerin', 'historian of science': 'historyk nauki|historyczka nauki|Wissenschaftshistoriker|Wissenschaftshistorikerin', 'geoscientist': 'badacz Ziemi|badaczka Ziemi|Geowissenschaftler|Geowissenschaftlerin',
    'cosmologist': 'kosmolog|kosmolożka|Kosmologe|Kosmologin', 'architect': 'architekt|architektka|Architekt|Architektin', 'surgeon': 'chirurg|chirurżka|Chirurg|Chirurgin', 'pharmacologist': 'farmakolog|farmakolożka|Pharmakologe|Pharmakologin',
    'humanitarian': 'filantrop|filantropka|Philanthrop|Philanthropin', 'civil engineer': 'inżynier budownictwa|inżynierka budownictwa|Bauingenieur|Bauingenieurin', 'rocket designer': 'konstruktor rakiet|konstruktorka rakiet|Raketenkonstrukteur|Raketenkonstrukteurin',
    'rocket builder': 'konstruktor rakiet|konstruktorka rakiet|Raketenbauer|Raketenbauerin', 'computer scientist': 'informatyk|informatyczka|Informatiker|Informatikerin', 'entomologist': 'entomolog|entomolożka|Entomologe|Entomologin',
    'quantum physicist': 'fizyk kwantowy|fizyczka kwantowa|Quantenphysiker|Quantenphysikerin', 'microscopist': 'mikroskopista|mikroskopistka|Mikroskopiker|Mikroskopikerin', 'physical chemist': 'fizykochemik|fizykochemiczka|Physikochemiker|Physikochemikerin',
    'organic chemist': 'chemik organik|chemiczka organiczka|organischer Chemiker|organische Chemikerin', 'philologist': 'filolog|filolożka|Philologe|Philologin', 'aeronautical scientist': 'badacz lotnictwa|badaczka lotnictwa|Luftfahrtforscher|Luftfahrtforscherin',
    'bacteriologist': 'bakteriolog|bakteriolożka|Bakteriologe|Bakteriologin', 'biographer': 'biograf|biografka|Biograph|Biographin', 'solar physicist': 'badacz Słońca|badaczka Słońca|Sonnenphysiker|Sonnenphysikerin', 'neurophysiologist': 'neurofizjolog|neurofizjolożka|Neurophysiologe|Neurophysiologin',
    'aeronaut': 'aeronauta|aeronautka|Ballonfahrer|Ballonfahrerin', 'naturalist': 'przyrodnik|przyrodniczka|Naturforscher|Naturforscherin', 'astrologer': 'astrolog|astrolożka|Astrologe|Astrologin', 'metallurgist': 'metalurg|metalurżka|Metallurge|Metallurgin', 'biochemist': 'biochemik|biochemiczka|Biochemiker|Biochemikerin',
    'agricultural biochemist': 'biochemik rolny|biochemiczka rolna|Agrarbiochemiker|Agrarbiochemikerin', 'jurist': 'prawnik|prawniczka|Jurist|Juristin', 'astrogeologist': 'astrogeolog|astrogeolożka|Astrogeologe|Astrogeologin', 'mechanical engineer': 'inżynier mechanik|inżynierka mechaniczka|Maschinenbauingenieur|Maschinenbauingenieurin',
    'ophthalmologist': 'okulista|okulistka|Augenarzt|Augenärztin', 'Antarctic explorer': 'badacz Antarktyki|badaczka Antarktyki|Antarktisforscher|Antarktisforscherin', 'Earth scientist': 'badacz Ziemi|badaczka Ziemi|Geowissenschaftler|Geowissenschaftlerin', 'Egyptologist': 'egiptolog|egiptolożka|Ägyptologe|Ägyptologin',
    'spectroscopist': 'spektroskopista|spektroskopistka|Spektroskopiker|Spektroskopikerin', 'psychoanalyst': 'psychoanalityk|psychoanalityczka|Psychoanalytiker|Psychoanalytikerin', 'student-cosmonaut': 'kandydat na kosmonautę|kandydatka na kosmonautkę|Kosmonautenanwärter|Kosmonautenanwärterin', 'polar geographer': 'geograf polarny|geografka polarna|Polargeograph|Polargeographin',
    'space flight engineer': 'inżynier lotów kosmicznych|inżynierka lotów kosmicznych|Raumfahrtingenieur|Raumfahrtingenieurin', 'encyclopaedist': 'encyklopedysta|encyklopedystka|Enzyklopädist|Enzyklopädistin', 'grammarian': 'gramatyk|gramatyczka|Grammatiker|Grammatikerin', 'chronologer': 'chronolog|chronolożka|Chronologe|Chronologin',
    'rocket pioneer': 'pionier techniki rakietowej|pionierka techniki rakietowej|Raketenpionier|Raketenpionierin', 'phototherapist': 'twórca światłolecznictwa|twórczyni światłolecznictwa|Lichttherapeut|Lichttherapeutin', 'telescope manufacturer': 'producent teleskopów|producentka teleskopów|Teleskophersteller|Teleskopherstellerin',
    'telescope designer': 'konstruktor teleskopów|konstruktorka teleskopów|Teleskopkonstrukteur|Teleskopkonstrukteurin', 'otological physicist': 'fizyk badający słuch|fizyczka badająca słuch|Physiker und Hörforscher|Physikerin und Hörforscherin', 'philanthropist': 'filantrop|filantropka|Philanthrop|Philanthropin', 'astronomy patron': 'mecenas astronomii|mecenaska astronomii|Förderer der Astronomie|Förderin der Astronomie',
    'observational astronomer': 'astronom obserwator|astronomka obserwatorka|beobachtender Astronom|beobachtende Astronomin', 'horologist': 'zegarmistrz|zegarmistrzyni|Uhrmacher|Uhrmacherin', 'heat engineer': 'inżynier cieplnik|inżynierka cieplniczka|Wärmetechniker|Wärmetechnikerin', 'scientific writer': 'pisarz naukowy|pisarka naukowa|Wissenschaftsautor|Wissenschaftsautorin',
    'geological engineer': 'inżynier geolog|inżynierka geolożka|Geoingenieur|Geoingenieurin', 'micropaleontologist': 'mikropaleontolog|mikropaleontolożka|Mikropaläontologe|Mikropaläontologin', 'soil engineer': 'inżynier gruntoznawca|inżynierka gruntoznawczyni|Bodenmechaniker|Bodenmechanikerin', 'ruler': 'władca|władczyni|Herrscher|Herrscherin',
    'Nobel laureate': 'laureat Nagrody Nobla|laureatka Nagrody Nobla|Nobelpreisträger|Nobelpreisträgerin',
}.items()}
WOMEN = set('''Antonia Williamina Gerty Maryam Margaret Nicole-Reine Agnes Anna Anne Annie Caroline Catherine Christine Dorothy Elisabetta Emmy Euphemia Henrietta Hypatia Jemma Lise Louise Marguerite Maria Marie Mary Melba Priscilla
    Rita Sofya Ursula Valentina Vera Yvonne Judith Kalpana Laurel'''.split())
QUOTED = {  # Latin names: the meaning given by the IAU, in Polish and German
    'Lake of Hope': ('Jezioro Nadziei', 'See der Hoffnung'), 'Lake of Goodness': ('Jezioro Dobroci', 'See der Güte'), 'Lake of Joy': ('Jezioro Radości', 'See der Freude'), 'Wintry Lake': ('Jezioro Zimowe', 'Wintersee'),
    'Lake of Softness': ('Jezioro Łagodności', 'See der Milde'), 'Lake of Luxury': ('Jezioro Zbytku', 'See des Überflusses'), 'Southern Sea': ('Morze Południowe', 'Südliches Meer'), 'Foaming Sea': ('Morze Pieniące się', 'Schäumendes Meer'),
    'Marsh of Sleep': ('Bagno Snu', 'Sumpf des Schlafes'), 'Seething Bay': ('Zatoka Wrzenia', 'Bucht der Fluten'), 'Bay of Dew': ('Zatoka Rosy', 'Bucht des Taus'), 'Bay of Success': ('Zatoka Sukcesu', 'Bucht des Erfolgs'),
    'Lake of Spring': ('Jezioro Wiosny', 'See des Frühlings'), 'Lake of Dreams': ('Jezioro Marzeń Sennych', 'See der Träume'), 'Lake of Fear': ('Jezioro Strachu', 'See der Furcht'), 'Lake of Perseverance': ('Jezioro Wytrwałości', 'See der Beharrlichkeit'),
    'Lake of Solitude': ('Jezioro Samotności', 'See der Einsamkeit'), 'Lake of Summer': ('Jezioro Lata', 'See des Sommers'), 'Lake of Autumn': ('Jezioro Jesieni', 'See des Herbstes'), 'Lake of Sorrow': ('Jezioro Smutku', 'See des Leidens'),
    'Lake of Excellence': ('Jezioro Doskonałości', 'See der Vortrefflichkeit'), 'Lake of Happiness': ('Jezioro Szczęścia', 'See des Glücks'), 'Lake of Death': ('Jezioro Śmierci', 'See des Todes'), 'Lake of Forgetfulness': ('Jezioro Zapomnienia', 'See des Vergessens'),
    'Lake of Hatred': ('Jezioro Nienawiści', 'See des Hasses'), 'Lake of Time': ('Jezioro Czasu', 'See der Zeit'), 'Lake of Darkness': ('Jezioro Ciemności', 'See der Finsternis'), 'Marsh of Decay': ('Bagno Zgnilizny', 'Sumpf der Fäulnis'), 'Serpent Sea': ('Morze Węża', 'Schlangenmeer'),
    'Sea of Cleverness': ('Morze Pomysłowości', 'Meer der Klugheit'), 'Sea of Islands': ('Morze Wysp', 'Meer der Inseln'), 'Sea of Crises': ('Morze Przesileń', 'Meer der Gefahren'), 'Sea of Tranquility': ('Morze Spokoju', 'Meer der Ruhe'),
    'Sea of Waves': ('Morze Fal', 'Wellenmeer'), 'Sea of Clouds': ('Morze Chmur', 'Wolkenmeer'), 'Eastern sea': ('Morze Wschodnie', 'Östliches Meer'), 'Sea of the Edge': ('Morze Krańcowe', 'Randmeer'), 'Marsh of Epidemics': ('Bagno Epidemii', 'Sumpf der Epidemien'),
    'Sea of Fecundity': ('Morze Żyzności', 'Meer der Fruchtbarkeit'), 'Sea of Moisture': ('Morze Wilgoci', 'Meer der Feuchtigkeit'), 'Sea of Muscovy': ('Morze Moskwy', 'Moskauer Meer'), 'Sea of Nectar': ('Morze Nektaru', 'Nektarmeer'),
    'Sea of Serenity': ('Morze Jasności', 'Meer der Heiterkeit'), 'Sea of Vapors': ('Morze Oparów', 'Meer der Dämpfe'), 'Ocean of Storms': ('Ocean Burz', 'Ozean der Stürme'), 'Bay of the center': ('Zatoka Środkowa', 'Bucht der Mitte'),
    'Bay of Love': ('Zatoka Miłości', 'Bucht der Liebe'), 'Bay of Roughness': ('Zatoka Szorstkości', 'Bucht der Rauheit'), 'Bay of Harmony': ('Zatoka Zgody', 'Bucht der Eintracht'), 'Bay of Trust': ('Zatoka Ufności', 'Bucht des Vertrauens'),
    'Bay of Honor': ('Zatoka Honoru', 'Bucht der Ehre'), 'Bay of Rainbows': ('Zatoka Tęcz', 'Regenbogenbucht'), 'Sea of Cold': ('Morze Zimna', 'Meer der Kälte'), 'Sea of Showers': ('Morze Deszczów', 'Regenmeer'), 'Alpine Valley': ('Dolina Alpejska', 'Alpental'),
    'Bay of Stickiness': ('Zatoka Lepkości', 'Bucht der Klebrigkeit'),
}
# second names shown and searched in Polish and German; everything else is known everywhere under the IAU name
ALSO = {
    'Mare Cognitum': ('Morze Poznane', 'Bekanntes Meer'), 'Mare Humboldtianum': ('Morze Humboldta', 'Humboldt-Meer'), 'Mare Smythii': ('Morze Smytha', 'Smyth-Meer'), 'Montes Apenninus': ('Apeniny', 'Apenninen'), 'Montes Alpes': ('Alpy', 'Alpen'),
    'Montes Caucasus': ('Kaukaz', 'Kaukasus'), 'Montes Carpatus': ('Karpaty', 'Karpaten'), 'Montes Jura': ('Jura', 'Juragebirge'), 'Montes Pyrenaeus': ('Pireneje', 'Pyrenäen'), 'Montes Cordillera': ('Kordyliery', 'Kordilleren'),
    'Rupes Recta': ('Prosta Ściana', 'Lange Wand'), 'Rupes Altai': ('Ałtaj', 'Altai-Gebirge'), 'Vallis Schröteri': ('Dolina Schrötera', 'Schrötertal'), 'Montes Taurus': ('Taurus', 'Taurusgebirge'), 'Montes Riphaeus': ('Góry Ryfejskie', 'Riphäisches Gebirge'),
    'Montes Haemus': ('Góry Hemus', 'Hämusgebirge'), 'Copernicus': ('Kopernik', 'Kopernikus'), 'Ptolemaeus': ('Ptolemeusz', 'Ptolemäus'), 'Aristarchus': ('Arystarch', 'Aristarch'), 'Aristoteles': ('Arystoteles', ''), 'Plato': ('Platon', 'Platon'),
    'Eratosthenes': ('Eratostenes', ''), 'Theophilus': ('Teofil', ''), 'Cyrillus': ('Cyryl', 'Kyrill'), 'Catharina': ('Katarzyna', 'Katharina'), 'Alphonsus': ('Alfons', 'Alfons'), 'Hipparchus': ('Hipparch', 'Hipparch'), 'Eudoxus': ('Eudoksos', 'Eudoxos'),
    'Hercules': ('Herkules', 'Herkules'), 'Herodotus': ('Herodot', 'Herodot'), 'Pythagoras': ('Pitagoras', ''), 'Posidonius': ('Posejdonios', 'Poseidonios'), 'Langrenus': ('Langren', ''), 'Grimaldi': ('', ''), 'Hevelius': ('Heweliusz', 'Hevel'),
    'Sklodowska': ('Skłodowska', ''), 'Tsiolkovskiy': ('Ciołkowski', 'Ziolkowski'), 'Korolev': ('Korolow', 'Koroljow'), 'Gagarin': ('', ''), 'Mendeleev': ('Mendelejew', 'Mendelejew'), 'Vallis Alpes': ('Dolina Alpejska', 'Alpental'), 'Euclides': ('Euklides', 'Euklid'),
    'Archimedes': ('', ''), 'Plinius': ('Pliniusz', ''), 'Vitruvius': ('Witruwiusz', 'Vitruv'), 'Julius Caesar': ('Juliusz Cezar', 'Julius Cäsar'), 'Autolycus': ('Autolikos', 'Autolykos'), 'Thales': ('Tales', ''), 'Democritus': ('Demokryt', 'Demokrit'),
    'Lomonosov': ('Łomonosow', 'Lomonossow'), 'Lobachevskiy': ('Łobaczewski', 'Lobatschewski'), 'Chebyshev': ('Czebyszow', 'Tschebyschow'), 'Vavilov': ('Wawiłow', 'Wawilow'), 'Tereshkova': ('Tierieszkowa', 'Tereschkowa'), 'Leonov': ('Leonow', 'Leonow'),
    'Komarov': ('Komarow', 'Komarow'), 'Van de Graaff': ('', ''), 'Witelo': ('', ''), 'Regiomontanus': ('', ''), 'Purbach': ('', 'Peuerbach'), 'Kies': ('', ''),
}


def date(s, lang):
    c = {'pl': ('ok. ', 'p.n.e.', 'n.e.', 'żył ok. ', 'nieznany'), 'de': ('um ', 'v. Chr.', 'n. Chr.', 'lebte um ', 'unbekannt')}[lang]
    s = s.replace('A. D.', 'A.D.').replace('B. C.', 'B.C.').replace('BC', 'B.C.').replace('AD ', 'A.D. ')
    s = re.sub(r'\bA\.D\.\s*', '', s) if 'B.C.' not in s else s.replace('A.D.', c[2])
    s = re.sub(r'\bB\.C\.', c[1], s)
    s = re.sub(r'\b(c|ca)\.\s*', c[0], s)
    s = re.sub(r'\b(fl|flourished)\.?\s*', c[3].replace('ok. ', '').replace('um ', ''), s)
    return re.sub(r'\bunkn(own)?\b\.?', c[4], s)


def nationality(n, f, lang):
    if n in NAT: return NAT[n][f] if lang == 'pl' else NAT[n][2] + ('e' if f else 'er')
    p = n.split('-')
    if len(p) == 2 and p[0] in PLPRE and p[1] in NAT:
        return f'{PLPRE[p[0]]}-{NAT[p[1]][f]}' if lang == 'pl' else f'{NAT[p[0]][2]}-{NAT[p[1]][2]}' + ('e' if f else 'er')


BORN = {  # country of birth: Polish after "urodzony w", German after "geboren in"
    'Irish': ('Irlandii', 'Irland'), 'German': ('Niemczech', 'Deutschland'), 'Scottish': ('Szkocji', 'Schottland'), 'Turkish': ('Turcji', 'der Türkei'), 'Canadian': ('Kanadzie', 'Kanada'), 'Swiss': ('Szwajcarii', 'der Schweiz'),
    'Italian': ('Włoszech', 'Italien'), 'British': ('Wielkiej Brytanii', 'Großbritannien'), 'Slovenian': ('Słowenii', 'Slowenien'), 'Australian': ('Australii', 'Australien'),
}
PLACE = {
    'Named from terrestrial Pyrenees': ('Nazwa od ziemskich Pirenejów', 'Nach den irdischen Pyrenäen benannt'), 'Named from terrestrial Jura Mountains': ('Nazwa od ziemskich gór Jura', 'Nach dem irdischen Jura benannt'),
    'Named from terrestrial Altai Mountains': ('Nazwa od ziemskiego Ałtaju', 'Nach dem irdischen Altai benannt'), 'Named from terrestrial Carpathians': ('Nazwa od ziemskich Karpat', 'Nach den irdischen Karpaten benannt'),
    'Named from terrestrial Caucasus Mountains': ('Nazwa od ziemskiego Kaukazu', 'Nach dem irdischen Kaukasus benannt'), 'Named from terrestrial Apennines': ('Nazwa od ziemskich Apeninów', 'Nach dem irdischen Apennin benannt'),
    'Named from terrestrial Alps': ('Nazwa od ziemskich Alp', 'Nach den irdischen Alpen benannt'), 'Named from terrestrial Taurus Mts': ('Nazwa od ziemskich gór Taurus', 'Nach dem irdischen Taurusgebirge benannt'),
    'Named for terrestrial mountain in Alps': ('Nazwa od góry w ziemskich Alpach', 'Nach dem Berg in den irdischen Alpen benannt'), 'Named for range in the Balkans': ('Nazwa od pasma górskiego na Bałkanach', 'Nach einem Gebirge auf dem Balkan benannt'),
    'Harbingers of dawn on crater Aristarchus': ('Zwiastuny świtu nad kraterem Aristarchus', 'Vorboten des Sonnenaufgangs über dem Krater Aristarchus'), 'Latin for "straight range."': ('Po łacinie „proste pasmo”', 'Lateinisch für „gerades Gebirge“'),
    'Latin for "straight cliff" (the straight wall)': ('Po łacinie „prosta skarpa” (Prosta Ściana)', 'Lateinisch für „gerade Klippe“ (Lange Wand)'), 'Spanish for "peak."': ('Po hiszpańsku „szczyt”', 'Spanisch für „Spitze“'),
    'Greek mythological character': ('Postać z mitologii greckiej', 'Gestalt der griechischen Mythologie'), 'Mythological Greek Titan': ('Tytan z mitologii greckiej', 'Titan der griechischen Mythologie'), "Schröter's Valley": ('Dolina Schrötera', 'Schrötertal'),
    'Named to honor Apollo missions': ('Nazwa na cześć misji Apollo', 'Zu Ehren der Apollo-Missionen benannt'), 'Greek mythical flyer': ('Lotnik z mitologii greckiej', 'Flieger der griechischen Mythologie'), 'Named from terrestrial island': ('Nazwa od ziemskiej wyspy', 'Nach einer irdischen Insel benannt'),
    'Named from Mt. Piton on Tenerife Islands': ('Nazwa od góry Piton na Teneryfie', 'Nach dem Berg Piton auf Teneriffa benannt'), 'Named from range in Asia (now Ural Mountains)': ('Nazwa od pasma górskiego w Azji (dziś Ural)', 'Nach einem Gebirge in Asien benannt (heute Ural)'),
    '"Sea that has become known." Ranger VII impact site': ('„Morze, które stało się znane”. Miejsce uderzenia sondy Ranger 7', '„Meer, das bekannt geworden ist“. Einschlagsort von Ranger 7'),
    'Greek philosopher c.428-c.347 B.C': ('grecki filozof (ok. 428-ok. 347 p.n.e.)', 'griechischer Philosoph (um 428-um 347 v. Chr.)'), '"Tranquility Base," Apollo 11 landing site': ('„Baza Spokoju”, miejsce lądowania Apollo 11', '„Tranquility Base“, Landestelle von Apollo 11'),
    '"Lunik Bay"-landing area of Luna (Lunik) 2': ('„Zatoka Łunnika”, rejon upadku sondy Łuna 2', '„Lunik-Bucht“, Einschlagsgebiet von Luna 2'), 'Roman emperor, introduced the Julian calendar (c. 102-44 B.C.)': ('rzymski władca, wprowadził kalendarz juliański (ok. 102-44 p.n.e.)', 'römischer Herrscher, führte den julianischen Kalender ein (um 102-44 v. Chr.)'),
}


KIND = {'male': ('męskie', 'männlicher'), 'female': ('żeńskie', 'weiblicher')}
NEUTER = lambda w: re.sub('ki$', 'kie', re.sub('i$', 'i', w))


def translate(o, lang):
    """The IAU text in Polish or German, or None when it does not follow a known pattern."""
    i = 0 if lang == 'pl' else 1
    o = re.sub(r'\s*\(Spelling changed.*?\)\s*$', '', o.strip()).replace('(?)', '?').replace('astronaut named', 'astronaut-named')
    if o.rstrip('.') in PLACE or o in PLACE: return PLACE.get(o) and PLACE[o][i] or PLACE[o.rstrip('.')][i]
    many = re.findall(r'(?:^|[;,.]\s*(?:and |also for )?)((?:[^()]|\((?!c?\.? ?\d|unkn))*\([^()]*\d[^()]*\))', o)
    if len(many) > 1 and len(re.sub(r'[\s;,.]|and|also for', '', o)) <= sum(len(re.sub(r'[\s;,.]|and|also for', '', x)) for x in many) + 2:
        got = [translate(x, lang) for x in many]
        return '; '.join(got) if all(got) else None
    m = re.fullmatch(r'["“](.+?)[.]?["”][.]?(.*)', o)
    if m and m[1] in QUOTED and not m[2].strip(): return ('„' + QUOTED[m[1]][i] + ('”' if lang == 'pl' else '“'))
    m = re.fullmatch(r'([A-Z]\w+) (male|female)(?: first)? name\.?', o)
    if m and m[1] in NAT:
        return f'Imię {KIND[m[2]][0]} ({NAT[m[1]][0]}e)'.replace('kie)', 'kie)').replace('kie)', 'kie)') if lang == 'pl' else f'{KIND[m[2]][1].capitalize()} Vorname ({NAT[m[1]][2]})'
    m = re.fullmatch(r'Astronaut[- ]named (?:feature|crater), (Apollo \d+) site\.?', o)
    if m: return f'Nazwa nadana przez astronautów, miejsce lądowania {m[1]}' if lang == 'pl' else f'Von den Astronauten benannt, Landestelle von {m[1]}'
    if re.fullmatch(r'Named (?:from|for) nearby crater\.?', o): return 'Nazwa od pobliskiego krateru' if lang == 'pl' else 'Nach dem nahen Krater benannt'
    if re.fullmatch(r'Within crater(?: of same name)?\.?', o): return 'Leży w kraterze o tej samej nazwie' if lang == 'pl' else 'Liegt im gleichnamigen Krater'
    m = re.fullmatch(r'(?:(.*?); )?(.+?) ?\(([^()]*)\)\.?', o)
    if not m: return None
    who, what, when = m[1] or '', m[2].strip(' ;,'), m[3]
    if ';' in who or re.search(r'[a-z]{4,}.*(of|the|and) ', who) or re.search(r'[A-Za-z]{5,}', re.sub(r'unkn(own)?|flourished', '', when)): return None
    nobel = re.search(r'[;,]? Nobel laureate$|[;,] Nobel Prize winner \d{4}$', what)
    if nobel: what = what[:nobel.start()].strip(' ;,')
    b = re.fullmatch(r'(\w+)-born,? (.+)', what)
    if b and b[1] in BORN: what = b[2]
    w = re.fullmatch(r'((?:[A-Z][\w]+(?:-[A-Z]\w+)?)(?: African| Zealander)?) ((?:Earth |Antarctic |Egypt)?[a-z].*)', what)
    if not w: return None
    first = re.split(r'[ ,]', who)[0] if who else ''
    f = 1 if first in WOMEN else 0
    nat = nationality(w[1], f, lang)
    jobs = [j for j in re.split(r', and |, | and |/', w[2]) if j]
    if not nat or any(j not in PRO for j in jobs): return None
    if nobel: jobs.append('Nobel laureate')
    k = f if lang == 'pl' else 2 + f
    jobs = [PRO[j][k] for j in jobs]
    when = date(when, lang)
    if b and b[1] in BORN: when += (', urodzon' + ('a' if f else 'y') + ' w ' if lang == 'pl' else ', geboren in ') + BORN[b[1]][i]
    return (f'{who}; ' if who else '') + f'{nat} {", ".join(jobs)} ({when})'


def depth(h, lat, lon, d):
    """Median rim height minus floor, in metres; None when the rim cannot be measured."""
    r = d / 2 / R
    t = np.radians(np.arange(0, 360, 5))
    la, lo = np.radians(lat), np.radians(lon)

    def ring(k):
        a = r * k
        p = np.arcsin(np.sin(la) * np.cos(a) + np.cos(la) * np.sin(a) * np.cos(t))
        q = lo + np.arctan2(np.sin(t) * np.sin(a) * np.cos(la), np.cos(a) - np.sin(la) * np.sin(p))
        y = np.clip(((90 - np.degrees(p)) * 64).astype(int), 0, 11519)
        return h[y, ((np.degrees(q) + 180) % 360 * 64).astype(int) % 23040].astype(np.float32) / 2
    rim = np.median(np.max([ring(k) for k in np.arange(.85, 1.16, .05)], 0))
    floor = np.percentile(np.concatenate([ring(k) for k in np.arange(.02, .5, .04)]), 10)
    return float(rim - floor)


def main(src, out):
    rec = [x.as_dict() for x in shapefile.Reader(str(src / 'gaz/MOON_nomenclature_center_pts.shp'), encoding='utf-8').records()]
    h = tifffile.imread(src / 'ldem_64_uint.tif')
    s = xlrd.open_workbook(src / 'losiak.xls').sheet_by_name('Database')
    plain = lambda n: re.sub(r'[^a-z0-9 ]', '', n.lower().translate(str.maketrans('äöüéèêëàâáåçñøóôíîïúûãõ', 'aoueeeeaaaacnoooiiiuuao')))
    ages, deep = {}, {}
    for i in range(1, s.nrows):
        r = s.row_values(i)
        ages[plain(r[0])] = (str(r[50]).strip(), float(r[1] or 0)); deep[plain(r[0])] = r[11]
    cnt, big, small, orig, check = Counter(), [], [], {'en': [], 'pl': [], 'de': []}, []
    rec.sort(key=lambda x: -x['diameter'])
    for x in rec:
        code = x['code']
        if code not in TYPES: print('type', code, x['type']); continue
        n, d = x['name'].strip(), x['diameter']
        lon = (x['center_lon'] + 180) % 360 - 180
        dep = round(depth(h, x['center_lat'], lon, d) / 10) * 10 if code in ('AA', 'SF') and d >= 10 else 0
        if dep < 100: dep = 0
        m = deep.get(plain(n))
        if dep and isinstance(m, float) and m > 0: check.append((dep / 1000 - m, d, n, dep, m))
        row = [n, round(x['center_lat'], 2), round(lon, 2), round(d, 1 if d < 100 else 0), dep]
        if code == 'SF': small.append(row); continue
        a = ages.get(plain(n)) if code == 'AA' else None
        age = a[0] if a and abs(a[1] - d) < .25 * d + 2 else ''
        row += [TYPES.index(code), age, int(x['approvaldt'][:4]), int(x['link'].rsplit('/', 1)[1])]
        o = re.sub(r'\s+', ' ', x['origin'] or '').strip()
        pl, de = translate(o, 'pl'), translate(o, 'de')
        cnt['translated' if pl and de else 'english'] += 1
        also = ALSO.get(n, ('', ''))
        q = re.fullmatch(r'["“](.+?)[.]?["”].*', o)
        if code in ('ME', 'OC', 'SI', 'LC', 'PA') and q and q[1] in QUOTED: also = QUOTED[q[1]]
        row += [also[0], also[1]]
        big.append(row); orig['en'].append(o); orig['pl'].append(pl or '~' + o); orig['de'].append(de or '~' + o)
    check.sort()
    e = np.array([c[0] for c in check])
    print(cnt, 'ages', Counter(r[6] for r in big).most_common(30))
    print(f'depth against {len(e)} values measured by Arthur/Pike: median {np.median(e):+.2f} km, middle 80 % {np.percentile(e, 10):+.2f}..{np.percentile(e, 90):+.2f}')
    for c in check[:6] + check[-6:]: print(c)
    dump = lambda o, f: (out / f).write_text(json.dumps(o, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    dump({'v': 1, 'updated': max(x['approvaldt'] for x in rec)[:10].replace('/', '-'), 'types': TYPES, 'rows': big}, 'names-v1.json')
    dump({'v': 1, 'rows': small}, 'small-v1.json')
    for k, v in orig.items(): dump(v, f'origin-{k}-v1.json')


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
