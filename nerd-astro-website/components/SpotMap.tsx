'use client';
import 'leaflet/dist/leaflet.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';
import type { Lang } from '@/lib/site';
import { LP_ATTRIB, LP_TILES, ZONES, bortleColor, zoneAt, type Zone } from '@/lib/lightpollution';
import { reversePlace, type Place } from '@/lib/geocode';
import { starSky } from '@/lib/starsky';
import PlaceSearch from './PlaceSearch';

type Spot = {
  id: string; lat: number; lng: number; name: string; place?: string; bortle?: number | null; sqm?: number | null;
  zone?: string | null; note?: string; target?: string; created: string; photo?: string; thumb?: string;
};

// Backend (PHP on the same host, deployed outside the static site so a site deploy never wipes the data).
const API = process.env.NEXT_PUBLIC_SPOTS_API || '/nerd-astro-spots/api.php';
const POLAND: [[number, number], [number, number]] = [[49.0, 14.1], [54.9, 24.2]];
// How far the map may be panned. It must stay much larger than Poland: with a box only a little larger than the
// country, the first view (fitted to Poland) already filled it, so the map could barely move or not at all.
const PAN_BOUNDS: [[number, number], [number, number]] = [[36, -10], [66, 50]];
const inPoland = (lat: number, lng: number) => lat >= 48.5 && lat <= 55.3 && lng >= 13.5 && lng <= 24.7;

const T = {
  en: {
    hud: { cursor: 'Cursor', zoom: 'Zoom', sky: 'Sky here', hint: 'click to pick · drag the pin to adjust' },
    lab: { search: 'Find a place', picked: 'Target', log: 'Spot log', legend: 'Bortle scale', dark: 'dark', bright: 'bright' },
    count: (n: number) => (n === 1 ? '1 spot' : `${n} spots`), add: '+ Add your spot', lp: 'Light pollution', loading: 'Loading spots…',
    loadErr: 'Could not load spots right now.', empty: 'No spots yet. Be the first one.',
    pick: 'Click the map, search for an address above, or use your location.',
    search: { ph: 'Search an address or place…', locate: 'My location', locating: 'Locating…', none: 'Nothing found. Try a town or village name.', err: 'Search is not available right now. Click the map instead.' },
    loc: { insecure: 'Your browser shares location only with HTTPS pages, and this address is still plain HTTP. Type the address above or click the map.', denied: 'Location access is blocked for this site. Allow it in the browser (the icon next to the address bar) or type the address.', unavailable: 'Your device could not find its position. Type the address or click the map.', timeout: 'Finding your position took too long. Try again or type the address.' },
    coords: 'Coordinates',
    here: 'Picked place', atlas: 'Atlas says', zone: 'zone', bortleAbout: 'about Bortle', noAtlas: 'Atlas not available here, pick it yourself.',
    addHere: 'Add this spot', cancel: 'Cancel', bortle: 'Sky (Bortle)', bortleHint: 'suggested from the atlas, change it if you know better',
    sqm: 'SQM reading (optional)', sqmPh: 'e.g. 21.4', name: 'Name, surname or nickname', place: 'Place name', placePh: 'e.g. Bieszczady, Wetlina pass',
    target: 'What did you shoot (optional)', targetPh: 'e.g. M31, Milky Way', note: 'Note (access, horizon, tips)', photo: 'Astro photo (optional)',
    photoHint: 'JPG/PNG. Location data is removed from the file.', send: 'Send for approval', sending: 'Uploading…', sent: 'Thank you. Your spot is waiting for approval and will appear on the map once it is approved.',
    errs: { name: 'Enter a name or nickname (min. 2 characters).', where: 'The spot must be in Poland.', rate: 'Too many spots from you in the last hour, try later.', photo: 'This photo could not be read. Try a JPG.', full: 'Too many spots are waiting for approval right now, try again in a few days.', any: 'Something went wrong, try again.' },
    outside: 'This place is outside Poland. The map collects spots in Poland only.',
    home: 'After approval the exact point is public, so others can find the spot. Do not add your own home, or private land without the owner’s permission.',
    pub: 'We check every spot before it is published. After approval, everything you send here is public. Please add only places that are legal to visit.',
    bortleNames: ['', 'excellent dark sky', 'truly dark', 'rural', 'rural/suburban', 'suburban', 'bright suburban', 'suburban/urban', 'city', 'inner city'],
    by: 'by', shot: 'Shot', noPhoto: 'no photo', drawing: 'Drawing of a starry sky',
  },
  pl: {
    hud: { cursor: 'Kursor', zoom: 'Zoom', sky: 'Niebo tutaj', hint: 'kliknij, żeby wybrać · przeciągnij pinezkę, żeby poprawić' },
    lab: { search: 'Znajdź miejsce', picked: 'Cel', log: 'Dziennik miejscówek', legend: 'Skala Bortle', dark: 'ciemno', bright: 'jasno' },
    count: (n: number) => (n === 1 ? '1 miejscówka' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? `${n} miejscówki` : `${n} miejscówek`),
    add: '+ Dodaj swoją miejscówkę', lp: 'Zanieczyszczenie światłem', loading: 'Wczytuję miejscówki…',
    loadErr: 'Nie udało się teraz wczytać miejscówek.', empty: 'Jeszcze pusto. Dodaj pierwszą.',
    pick: 'Kliknij na mapie, wpisz adres powyżej albo użyj swojej lokalizacji.',
    search: { ph: 'Wpisz adres lub miejscowość…', locate: 'Moja lokalizacja', locating: 'Szukam…', none: 'Nic nie znaleziono. Spróbuj nazwy miejscowości.', err: 'Wyszukiwarka jest teraz niedostępna. Kliknij na mapie.' },
    loc: { insecure: 'Przeglądarka udostępnia lokalizację tylko stronom HTTPS, a ten adres działa jeszcze po HTTP. Wpisz adres powyżej albo kliknij na mapie.', denied: 'Dostęp do lokalizacji jest zablokowany dla tej strony. Zezwól na niego w przeglądarce (ikona przy pasku adresu) albo wpisz adres.', unavailable: 'Urządzenie nie ustaliło swojej pozycji. Wpisz adres albo kliknij na mapie.', timeout: 'Ustalanie pozycji trwało za długo. Spróbuj jeszcze raz albo wpisz adres.' },
    coords: 'Współrzędne',
    here: 'Wybrane miejsce', atlas: 'Atlas mówi', zone: 'strefa', bortleAbout: 'ok. Bortle', noAtlas: 'Brak danych atlasu, wybierz sam.',
    addHere: 'Dodaj tę miejscówkę', cancel: 'Anuluj', bortle: 'Niebo (Bortle)', bortleHint: 'podpowiedź z atlasu, zmień, jeśli wiesz lepiej',
    sqm: 'Pomiar SQM (opcjonalnie)', sqmPh: 'np. 21,4', name: 'Imię, nazwisko lub pseudonim', place: 'Nazwa miejsca', placePh: 'np. Bieszczady, Przełęcz Wyżna',
    target: 'Co było na zdjęciu (opcjonalnie)', targetPh: 'np. M31, Droga Mleczna', note: 'Notatka (dojazd, horyzont, wskazówki)', photo: 'Zdjęcie astro (opcjonalnie)',
    photoHint: 'JPG/PNG. Dane o lokalizacji są usuwane z pliku.', send: 'Wyślij do zatwierdzenia', sending: 'Wysyłam…', sent: 'Dziękujemy. Twoja miejscówka czeka na zatwierdzenie i pojawi się na mapie, gdy ją zaakceptujemy.',
    errs: { name: 'Wpisz imię lub pseudonim (min. 2 znaki).', where: 'Miejscówka musi być w Polsce.', rate: 'Za dużo miejscówek w ostatniej godzinie, spróbuj później.', photo: 'Nie da się odczytać zdjęcia. Spróbuj JPG.', full: 'Teraz zbyt wiele miejscówek czeka na zatwierdzenie, spróbuj za kilka dni.', any: 'Coś poszło nie tak, spróbuj jeszcze raz.' },
    outside: 'To miejsce jest poza Polską. Mapa zbiera miejscówki tylko z Polski.',
    home: 'Po zatwierdzeniu dokładny punkt będzie publiczny, żeby inni mogli tam trafić. Nie dodawaj własnego domu ani prywatnego terenu bez zgody właściciela.',
    pub: 'Każdą miejscówkę sprawdzamy przed publikacją. Po zatwierdzeniu wszystko, co tu wyślesz, jest publiczne. Dodawaj tylko miejsca, do których można legalnie wejść.',
    bortleNames: ['', 'idealnie ciemne niebo', 'naprawdę ciemne', 'wiejskie', 'wieś/przedmieścia', 'przedmieścia', 'jasne przedmieścia', 'przedmieścia/miasto', 'miasto', 'centrum miasta'],
    by: 'dodał(a)', shot: 'Na zdjęciu', noPhoto: 'brak zdjęcia', drawing: 'Rysunek gwiaździstego nieba',
  },
  de: {
    hud: { cursor: 'Cursor', zoom: 'Zoom', sky: 'Himmel hier', hint: 'klicken zum Wählen · Pin ziehen zum Korrigieren' },
    lab: { search: 'Ort finden', picked: 'Ziel', log: 'Platz-Logbuch', legend: 'Bortle-Skala', dark: 'dunkel', bright: 'hell' },
    count: (n: number) => (n === 1 ? '1 Platz' : `${n} Plätze`), add: '+ Eigenen Platz hinzufügen', lp: 'Lichtverschmutzung', loading: 'Plätze werden geladen…',
    loadErr: 'Plätze konnten gerade nicht geladen werden.', empty: 'Noch leer. Sei der Erste.',
    pick: 'Klicke auf die Karte, suche oben eine Adresse oder nutze deinen Standort.',
    search: { ph: 'Adresse oder Ort suchen…', locate: 'Mein Standort', locating: 'Suche…', none: 'Nichts gefunden. Versuch einen Ortsnamen.', err: 'Die Suche ist gerade nicht verfügbar. Klicke auf die Karte.' },
    loc: { insecure: 'Der Browser gibt den Standort nur an HTTPS-Seiten weiter, und diese Adresse läuft noch über HTTP. Gib oben die Adresse ein oder klicke auf die Karte.', denied: 'Der Standortzugriff ist für diese Seite blockiert. Erlaube ihn im Browser (Symbol neben der Adressleiste) oder gib die Adresse ein.', unavailable: 'Dein Gerät konnte seine Position nicht bestimmen. Gib die Adresse ein oder klicke auf die Karte.', timeout: 'Die Standortsuche hat zu lange gedauert. Versuch es noch mal oder gib die Adresse ein.' },
    coords: 'Koordinaten',
    here: 'Gewählter Ort', atlas: 'Der Atlas sagt', zone: 'Zone', bortleAbout: 'etwa Bortle', noAtlas: 'Keine Atlasdaten hier, wähle selbst.',
    addHere: 'Diesen Platz hinzufügen', cancel: 'Abbrechen', bortle: 'Himmel (Bortle)', bortleHint: 'Vorschlag aus dem Atlas, ändere ihn, wenn du es besser weißt',
    sqm: 'SQM-Messung (optional)', sqmPh: 'z. B. 21,4', name: 'Name, Nachname oder Nickname', place: 'Ortsname', placePh: 'z. B. Bieszczady, Wetlina-Pass',
    target: 'Was hast du fotografiert (optional)', targetPh: 'z. B. M31, Milchstraße', note: 'Notiz (Anfahrt, Horizont, Tipps)', photo: 'Astrofoto (optional)',
    photoHint: 'JPG/PNG. Standortdaten werden aus der Datei entfernt.', send: 'Zur Freigabe senden', sending: 'Wird hochgeladen…', sent: 'Danke. Dein Platz wartet auf die Freigabe und erscheint danach auf der Karte.',
    errs: { name: 'Gib einen Namen oder Nickname ein (min. 2 Zeichen).', where: 'Der Platz muss in Polen liegen.', rate: 'Zu viele Plätze in der letzten Stunde, versuch es später.', photo: 'Das Foto ist nicht lesbar. Versuch ein JPG.', full: 'Gerade warten zu viele Plätze auf die Freigabe, versuch es in ein paar Tagen.', any: 'Etwas ist schiefgelaufen, versuch es noch mal.' },
    outside: 'Dieser Ort liegt außerhalb Polens. Die Karte sammelt nur Plätze in Polen.',
    home: 'Nach der Freigabe ist der genaue Punkt öffentlich, damit andere den Platz finden. Trage nicht dein Zuhause ein und kein Privatgelände ohne Erlaubnis des Eigentümers.',
    pub: 'Wir prüfen jeden Platz vor der Veröffentlichung. Nach der Freigabe ist alles, was du hier sendest, öffentlich. Bitte nur Orte eintragen, die man legal betreten darf.',
    bortleNames: ['', 'perfekt dunkel', 'wirklich dunkel', 'ländlich', 'ländlich/Vorort', 'Vorort', 'heller Vorort', 'Vorort/Stadt', 'Stadt', 'Innenstadt'],
    by: 'von', shot: 'Motiv', noPhoto: 'kein Foto', drawing: 'Zeichnung eines Sternenhimmels',
  },
} as const;

/** Six decimals (about 10 cm): only cuts meaningless digits. */
const six = (v: number) => +v.toFixed(6);

const dms = (v: number, pos: string, neg: string) => {
  const a = Math.abs(v), d = Math.floor(a), m = Math.floor((a - d) * 60), sec = Math.round(((a - d) * 60 - m) * 60) % 60;
  return `${d}°${String(m).padStart(2, '0')}′${String(sec).padStart(2, '0')}″${v >= 0 ? pos : neg}`;
};

type Pick = { lat: number; lng: number; zone: Zone | null | 'loading'; place: Place | null | 'loading' };

/** Shrinks the photo in the browser (faster upload, EXIF incl. GPS dropped). Falls back to the original file. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.9));
    return b ?? file;
  } catch { return file; }
}

export default function SpotMap({ lang }: { lang: Lang }) {
  const t = T[lang];
  const box = useRef<HTMLDivElement>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const lpLayer = useRef<Leaflet.TileLayer | null>(null);
  const spotLayer = useRef<Leaflet.LayerGroup | null>(null);
  const pinRef = useRef<Leaflet.Marker | null>(null);
  const markers = useRef(new Map<string, Leaflet.Marker>());
  const formRef = useRef<HTMLFormElement>(null);

  const [spots, setSpots] = useState<Spot[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [lpOn, setLpOn] = useState(true);
  const [pick, setPick] = useState<Pick | null>(null);
  const [adding, setAdding] = useState(false);   // panel shows the "click the map" hint
  const [form, setForm] = useState(false);       // panel shows the form
  const [bortle, setBortle] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);   // free the old photo preview
  const [status, setStatus] = useState<'' | 'sending' | 'sent'>('');
  const [err, setErr] = useState('');
  const [locMsg, setLocMsg] = useState('');
  const [locating, setLocating] = useState(false);
  const [place, setPlace] = useState('');
  const placeTouched = useRef(false);
  const [ready, setReady] = useState(false);
  const hudPos = useRef<HTMLSpanElement>(null);
  const hudZoom = useRef<HTMLSpanElement>(null);
  const hudSky = useRef<HTMLSpanElement>(null);

  const apiUrl = () => new URL(API, window.location.href);
  const fileUrl = (rel?: string) => (rel ? new URL(rel, apiUrl()).toString() : '');

  // choose a place: pin + atlas lookup + a readable name (from the search result, or reverse geocoded)
  const choose = useCallback((la: number, lo: number, known?: Place) => {
    const lat = six(la), lng = six(lo);
    const same = (p: Pick | null) => !!p && p.lat === lat && p.lng === lng;
    setPick({ lat, lng, zone: 'loading', place: known ?? 'loading' });
    setErr(''); setStatus(''); setLocMsg('');
    if (!placeTouched.current) setPlace(known?.short ?? '');
    zoneAt(lat, lng).then((z) => {
      setPick((p) => (same(p) ? { ...p!, zone: z } : p));
      if (z) setBortle(String(z.bortle));
    });
    if (!known) reversePlace(lat, lng, lang).then((pl) => {
      setPick((p) => (same(p) ? { ...p!, place: pl } : p));
      if (pl && !placeTouched.current) setPlace(pl.short);
    });
  }, [lang]);

  // map setup (Leaflet touches window, so it is loaded on the client only)
  useEffect(() => {
    let dead = false;
    (async () => {
      const lf = (await import('leaflet')).default;
      if (dead || !box.current || map.current) return;
      L.current = lf;
      const m = lf.map(box.current, { zoomControl: true, minZoom: 5, maxBounds: PAN_BOUNDS, maxBoundsViscosity: 0.8, scrollWheelZoom: false, zoomSnap: 0.25 });
      // on wide screens the panel floats over the right side: keep Poland clear of it
      const wide = box.current.clientWidth > 1000;
      m.fitBounds(POLAND, wide ? { paddingTopLeft: [40, 40], paddingBottomRight: [440, 60] } : { padding: [10, 10] });
      // the page scrolls over the map until the map is clicked
      m.on('click focus', () => m.scrollWheelZoom.enable());
      m.on('mouseout blur', () => m.scrollWheelZoom.disable());
      lf.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18, className: 'base-tiles',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(m);
      lpLayer.current = lf.tileLayer(LP_TILES, {
        minZoom: 2, maxNativeZoom: 8, maxZoom: 18, tileSize: 1024, zoomOffset: -2, opacity: 0.42, className: 'lp-tiles', attribution: LP_ATTRIB,
      }).addTo(m);
      // graticule: 1° lines with chart labels
      const grat = lf.layerGroup().addTo(m);
      const gl = { color: '#ece6d9', weight: 1, opacity: 0.16, dashArray: '2 7', interactive: false };
      const [[s0, w0], [n0, e0]] = PAN_BOUNDS;
      for (let la = s0; la <= n0; la++) lf.polyline([[la, w0], [la, e0]], gl).addTo(grat);
      for (let lo = w0; lo <= e0; lo++) lf.polyline([[s0, lo], [n0, lo]], gl).addTo(grat);
      const glab = (txt: string, at: [number, number]) => lf.marker(at, { interactive: false, keyboard: false, icon: lf.divIcon({ className: 'grat-l', html: txt, iconSize: [40, 14], iconAnchor: [-4, 16] }) }).addTo(grat);
      for (let la = 50; la <= 54; la++) glab(`${la}°N`, [la, 14]);
      for (let lo = 15; lo <= 24; lo++) glab(`${lo}°E`, [49, lo]);
      lf.control.scale({ metric: true, imperial: false, position: 'bottomright' }).addTo(m);
      // live readout under the cursor
      let tick = 0;
      const showZoom = () => { if (hudZoom.current) hudZoom.current.textContent = `z ${m.getZoom().toFixed(1)}`; };
      m.on('zoomend', showZoom); showZoom();
      m.on('mousemove', (e: Leaflet.LeafletMouseEvent) => {
        const { lat, lng } = e.latlng;
        if (hudPos.current) hudPos.current.textContent = `${dms(lat, 'N', 'S')}  ${dms(lng, 'E', 'W')}`;
        const id = ++tick;
        setTimeout(() => {
          if (id !== tick) return;
          zoneAt(lat, lng).then((z) => {
            if (id !== tick || !hudSky.current) return;
            hudSky.current.textContent = z ? `Bortle ${z.bortle} · ${z.sqm.toFixed(2)} mag/″²` : '—';
            hudSky.current.style.setProperty('--c', z ? bortleColor(z.bortle) : 'transparent');
          });
        }, 90);
      });
      spotLayer.current = lf.layerGroup().addTo(m);
      m.on('click', (e: Leaflet.LeafletMouseEvent) => choose(e.latlng.lat, e.latlng.lng));
      map.current = m;
      setReady(true);
    })();
    return () => { dead = true; map.current?.remove(); map.current = null; };
  }, [choose]);

  // load spots
  const load = useCallback(() => {
    fetch(apiUrl().toString(), { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => { setSpots(Array.isArray(j.spots) ? j.spots : []); setLoadErr(false); })
      .catch(() => { setSpots([]); setLoadErr(true); });
  }, []);
  useEffect(load, [load]);

  // spots -> markers (DOM built with textContent: user text is never parsed as HTML)
  useEffect(() => {
    const lf = L.current, layer = spotLayer.current;
    if (!lf || !layer || !spots) return;
    layer.clearLayers();
    markers.current.clear();
    for (const s of spots) {
      const col = bortleColor(s.bortle);
      const el = document.createElement('div');
      el.className = s.thumb ? 'spot-pin spot-pin--photo' : 'spot-pin';
      el.style.setProperty('--c', col);
      el.appendChild(document.createElement('i'));
      if (s.thumb) { const im = document.createElement('img'); im.src = fileUrl(s.thumb); im.alt = ''; im.loading = 'lazy'; el.appendChild(im); }
      const size = s.thumb ? 52 : 26;
      const mk = lf.marker([s.lat, s.lng], { icon: lf.divIcon({ html: el, className: '', iconSize: [size, size], iconAnchor: [size / 2, size / 2] }), title: s.name, riseOnHover: true });
      mk.bindPopup(() => popup(s), { maxWidth: 300, minWidth: 240, className: 'spot-popup', autoPanPaddingTopLeft: [20, 20], autoPanPaddingBottomRight: [20, 20], autoPanPadding: [20, 110] });
      mk.addTo(layer);
      markers.current.set(s.id, mk);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spots, lang, ready]);

  function popup(s: Spot): HTMLElement {
    const root = document.createElement('div');
    root.className = 'sp';
    if (s.photo) {
      const a = document.createElement('a'); a.href = fileUrl(s.photo); a.target = '_blank'; a.rel = 'noopener'; a.className = 'sp__img';
      const im = document.createElement('img'); im.src = fileUrl(s.thumb || s.photo); im.alt = s.target || s.place || s.name;
      a.appendChild(im); root.appendChild(a);
    } else {
      const d = document.createElement('div'); d.className = 'sp__img sp__img--none';
      const im = document.createElement('img'); im.src = starSky(s.id); im.alt = t.drawing;
      const l = document.createElement('span'); l.textContent = t.noPhoto;
      d.append(im, l); root.appendChild(d);
    }
    const add = (tag: string, cls: string, text: string) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; root.appendChild(e); return e; };
    add('b', 'sp__place', s.place || `${s.lat.toFixed(3)}, ${s.lng.toFixed(3)}`);
    add('span', 'sp__by', `${t.by} ${s.name} · ${new Date(s.created).toLocaleDateString(lang)}`);
    add('span', 'sp__pos', `${s.lat}, ${s.lng}`);
    const meta: string[] = [];
    if (s.bortle) meta.push(`Bortle ${s.bortle} · ${t.bortleNames[s.bortle]}`);
    if (s.sqm) meta.push(`SQM ${s.sqm.toFixed(2)}`);
    if (meta.length) { const m = add('span', 'sp__sky', meta.join(' · ')); m.style.setProperty('--c', bortleColor(s.bortle)); }
    if (s.target) add('span', 'sp__t', `${t.shot}: ${s.target}`);
    if (s.note) add('p', 'sp__note', s.note);
    return root;
  }

  // light pollution toggle
  useEffect(() => {
    const m = map.current, l = lpLayer.current;
    if (!m || !l) return;
    if (lpOn && !m.hasLayer(l)) l.addTo(m);
    if (!lpOn && m.hasLayer(l)) m.removeLayer(l);
  }, [lpOn, ready]);

  // pin for the chosen place
  useEffect(() => {
    const lf = L.current, m = map.current;
    if (!lf || !m) return;
    if (!pick) { pinRef.current?.remove(); pinRef.current = null; return; }
    if (!pinRef.current) {
      const el = document.createElement('div'); el.className = 'pick-pin';
      el.innerHTML = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle class="pp-spin" cx="32" cy="32" r="27"/><circle cx="32" cy="32" r="17"/><path d="M32 2v12M32 50v12M2 32h12M50 32h12"/><circle class="pp-dot" cx="32" cy="32" r="2.6"/></svg>';
      pinRef.current = lf.marker([pick.lat, pick.lng], { draggable: true, icon: lf.divIcon({ html: el, className: '', iconSize: [64, 64], iconAnchor: [32, 32] }), zIndexOffset: 1000 }).addTo(m);
      pinRef.current.on('dragend', () => { const p = pinRef.current!.getLatLng(); choose(p.lat, p.lng); });
    } else pinRef.current.setLatLng([pick.lat, pick.lng]);
  }, [pick, choose]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const locate = () => {
    setLocMsg(''); setAdding(true);
    // browsers expose geolocation only in a secure context (HTTPS or localhost)
    if (!window.isSecureContext || !navigator.geolocation) { setLocMsg(t.loc.insecure); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        const { latitude: lat, longitude: lng } = p.coords;
        choose(lat, lng); map.current?.flyTo([lat, lng], 12, { duration: 1 });
      },
      (e) => { setLocating(false); setLocMsg(e.code === 1 ? t.loc.denied : e.code === 3 ? t.loc.timeout : t.loc.unavailable); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };

  const found = (p: Place) => {
    const m = map.current;
    if (m) {
      if (p.extent) m.flyToBounds([[p.extent[3], p.extent[0]], [p.extent[1], p.extent[2]]], { maxZoom: 13, duration: 1 });
      else m.flyTo([p.lat, p.lng], 13, { duration: 1 });
    }
    setAdding(true);
    choose(p.lat, p.lng, p);
  };

  const reset = () => {
    setForm(false); setAdding(false); setPick(null); setPhoto(null); setPreview(''); setErr(''); setBortle(''); setLocMsg('');
    setPlace(''); placeTouched.current = false;
    formRef.current?.reset();
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!pick || status === 'sending') return;
    const fd = new FormData(e.currentTarget);
    if (String(fd.get('name') || '').trim().length < 2) { setErr(t.errs.name); return; }
    fd.set('lat', String(pick.lat)); fd.set('lng', String(pick.lng)); fd.set('bortle', bortle);
    fd.set('sqm', String(fd.get('sqm') || '').replace(',', '.'));
    if (pick.zone && pick.zone !== 'loading') fd.set('zone', pick.zone.id);
    fd.delete('photo');
    setStatus('sending'); setErr(''); // before shrinking the photo, so a double click sends one spot
    try {
      if (photo) fd.set('photo', await shrink(photo), 'photo.jpg');
      const r = await fetch(apiUrl().toString(), { method: 'POST', body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) {
        const k = j.error as keyof typeof t.errs;
        setErr(t.errs[k] ?? t.errs.any); setStatus(''); return;
      }
      setStatus('sent');
      setForm(false); setAdding(false); setPick(null); setPhoto(null); setPreview(''); setPlace(''); placeTouched.current = false; formRef.current?.reset();
    } catch { setErr(t.errs.any); setStatus(''); }
  };

  const zone = pick && pick.zone !== 'loading' ? pick.zone : null;

  return (
    <div className="spots">
      <div className="spots__mapbox">
        <div ref={box} className="spots__map" />
        <span className="spots__vig" aria-hidden="true" />
        <span className="spots__corner spots__corner--tl" aria-hidden="true" /><span className="spots__corner spots__corner--tr" aria-hidden="true" />
        <span className="spots__corner spots__corner--bl" aria-hidden="true" /><span className="spots__corner spots__corner--br" aria-hidden="true" />
        <div className="spots__tools">
          <button type="button" className={`spots__tog${lpOn ? ' spots__tog--on' : ''}`} onClick={() => setLpOn((v) => !v)} aria-pressed={lpOn}>
            <span className="spots__sw" aria-hidden="true" />{t.lp}
          </button>
        </div>
        {lpOn && (
          <div className="spots__legend" aria-hidden="true">
            <small>{t.lab.legend}</small>
            <ol>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((b) => <li key={b} style={{ ['--c' as string]: `rgb(${(ZONES.findLast((z) => z.bortle === b) ?? ZONES[ZONES.length - 1]).rgb.join(',')})` }}><i />{b}</li>)}
            </ol>
            <span><em>{t.lab.dark}</em><em>{t.lab.bright}</em></span>
          </div>
        )}
        <div className="spots__hud" aria-hidden="true">
          <span><small>{t.hud.cursor}</small><span ref={hudPos}>—</span></span>
          <span className="spots__hudsky"><small>{t.hud.sky}</small><span ref={hudSky}>—</span></span>
          <span><small>{t.hud.zoom}</small><span ref={hudZoom}>—</span></span>
          <span className="spots__hudhint">{t.hud.hint}</span>
        </div>
      </div>

      <aside className="spots__panel">
        <p className="spots__lab">{t.lab.search}</p>
        <PlaceSearch lang={lang} t={t.search} onPick={found} onLocate={locate} locating={locating}
                     near={() => { const c = map.current?.getCenter(); return c && map.current!.getZoom() > 7 ? { lat: c.lat, lng: c.lng } : null; }} />
        {locMsg && <p className="spots__warn" role="alert">{locMsg}</p>}
        {form && pick ? (
          <form ref={formRef} className="spots__form" onSubmit={submit} noValidate>
            <Picked pick={pick} t={t} />
            <p className="spots__home">{t.home}</p>
            <label className="field"><span>{t.name}</span><input name="name" maxLength={40} autoComplete="nickname" required /></label>
            <label className="field"><span>{t.place}</span><input name="place" maxLength={60} placeholder={t.placePh} value={place} onChange={(e) => { placeTouched.current = true; setPlace(e.target.value); }} /></label>
            <div className="spots__row">
              <label className="field">
                <span>{t.bortle}</span>
                <select value={bortle} onChange={(e) => setBortle(e.target.value)}>
                  <option value="">-</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((b) => <option key={b} value={b}>{b} · {t.bortleNames[b]}</option>)}
                </select>
              </label>
              <label className="field"><span>{t.sqm}</span><input name="sqm" inputMode="decimal" placeholder={t.sqmPh} maxLength={6} /></label>
            </div>
            {zone && <p className="spots__hint">{t.bortleHint}</p>}
            <label className="field"><span>{t.target}</span><input name="target" maxLength={60} placeholder={t.targetPh} /></label>
            <label className="field"><span>{t.note}</span><textarea name="note" maxLength={300} rows={3} /></label>
            <label className="spots__photo">
              <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" onChange={(e) => {
                const f = e.target.files?.[0] ?? null; setPhoto(f); setPreview(f ? URL.createObjectURL(f) : '');
              }} />
              {preview ? <img src={preview} alt="" /> : <span className="spots__drop">＋</span>}
              <span><b>{t.photo}</b><small>{t.photoHint}</small></span>
            </label>
            <input name="website" className="spots__hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />
            {err && <p className="idea__err" role="alert">{err}</p>}
            <div className="spots__actions">
              <button className="btn btn--primary" disabled={status === 'sending'}>{status === 'sending' ? t.sending : t.send}</button>
              <button type="button" className="btn btn--line" onClick={reset}>{t.cancel}</button>
            </div>
            <p className="spots__pub muted">{t.pub}</p>
          </form>
        ) : (
          <>
            {status === 'sent' && <p className="spots__ok" role="status">{t.sent}</p>}
            {pick ? (
              <div className="spots__picked spots__picked--big">
                <Picked pick={pick} t={t} bare />
                {!inPoland(pick.lat, pick.lng) && <p className="spots__hint">{t.outside}</p>}
                <div className="spots__actions">
                  {inPoland(pick.lat, pick.lng) && <button type="button" className="btn btn--primary" onClick={() => setForm(true)}>{t.addHere}</button>}
                  <button type="button" className="btn btn--line" onClick={reset}>{t.cancel}</button>
                </div>
              </div>
            ) : adding ? (
              <div className="spots__picked spots__picked--big">
                <p>{t.pick}</p>
                <div className="spots__actions"><button type="button" className="btn btn--line" onClick={reset}>{t.cancel}</button></div>
              </div>
            ) : (
              <button type="button" className="btn btn--primary spots__add" onClick={() => setAdding(true)}>{t.add}</button>
            )}

            <div className="spots__list">
              <p className="spots__lab"><span>{t.lab.log}</span><b>{spots ? t.count(spots.length) : t.loading}</b></p>
              {loadErr && <p className="muted">{t.loadErr}</p>}
              {spots && !loadErr && spots.length === 0 && (
                <div className="spots__empty">
                  <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="15" /><path d="M24 3v9M24 36v9M3 24h9M36 24h9" /><circle cx="24" cy="24" r="1.8" /></svg>
                  <p>{t.empty}</p>
                </div>
              )}
              <ul>
                {spots?.map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => {
                      map.current?.flyTo([s.lat, s.lng], Math.max(map.current.getZoom(), 10), { duration: 0.8 });
                      setTimeout(() => markers.current.get(s.id)?.openPopup(), 850);
                    }}>
                      <img src={s.thumb ? fileUrl(s.thumb) : starSky(s.id)} alt="" loading="lazy" />
                      <span><b>{s.place || `${s.lat.toFixed(2)}, ${s.lng.toFixed(2)}`}</b><small>{s.name}{s.bortle ? ` · Bortle ${s.bortle}` : ''}{s.thumb ? '' : ` · ${t.noPhoto}`}</small></span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

function Picked({ pick, t, bare }: { pick: Pick; t: (typeof T)[Lang]; bare?: boolean }) {
  const pl = pick.place;
  const body = (
    <>
      <small>{t.here}</small>
      {pl === 'loading' ? <b className="spots__pname spots__sky--wait">…</b> : pl ? (
        <span className="spots__pname"><b>{pl.main}</b>{pl.sub && <em>{pl.sub}</em>}</span>
      ) : null}
      <span className="spots__coords">{t.coords}: <b>{pick.lat}, {pick.lng}</b></span>
      <Sky zone={pick.zone} t={t} />
    </>
  );
  return bare ? body : <div className="spots__picked">{body}</div>;
}

function Sky({ zone, t }: { zone: Zone | null | 'loading'; t: (typeof T)[Lang] }) {
  if (zone === 'loading') return <span className="spots__sky spots__sky--wait">…</span>;
  if (!zone) return <span className="spots__sky">{t.noAtlas}</span>;
  return (
    <span className="spots__sky" style={{ ['--c' as string]: bortleColor(zone.bortle) }}>
      <i />{t.atlas}: {t.zone} {zone.id} · ~{zone.sqm.toFixed(2)} mag/″² · {t.bortleAbout} {zone.bortle} ({t.bortleNames[zone.bortle]})
    </span>
  );
}
