// Installable app + Web Push (client side). Texts, push topics and small browser helpers.
// The push backend is described in docs/push-api.md.
import { u, type Lang } from './site';

/** Topic ids sent to the push backend (stable: the server stores them). */
export const TOPICS = ['launch-60', 'launch-10', 'eclipse', 'meteor-shower', 'supermoon', 'conjunction', 'iss', 'curiosity'] as const;
export type Topic = (typeof TOPICS)[number];

/** Location for ISS passes: rounded to 0.1° (about 11 km) before it is stored or sent. */
export type Loc = { lat: number; lon: number };
export const roundLoc = (lat: number, lon: number): Loc => ({ lat: Math.round(lat * 10) / 10, lon: Math.round(lon * 10) / 10 });

export type PushConfig = { publicKey: string; endpoint: string };

/** Scope of the app's service worker: the whole site, and nothing outside it. */
export const SW_SCOPE = () => u('/');
export const SW_URL = () => u('/sw.js');

/** The registration of the app's worker (not the offline worker of /sky/, whose scope is narrower). */
export const appRegistration = async () => {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined;
  const r = await navigator.serviceWorker.getRegistration(`${location.origin}${SW_SCOPE()}`);
  return r && new URL(r.scope).pathname === SW_SCOPE() ? r : undefined;
};

export const loadPushConfig = async (): Promise<PushConfig | null> => {
  try {
    const r = await fetch(u('/push-config.json'), { cache: 'no-cache' });
    if (!r.ok) return null;
    const j = (await r.json()) as Partial<PushConfig>;
    return typeof j.publicKey === 'string' && typeof j.endpoint === 'string' ? { publicKey: j.publicKey.trim(), endpoint: j.endpoint.replace(/\/$/, '') } : null;
  } catch { return null; }
};

export const b64urlToBytes = (s: string) => {
  const b = atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(b.length));
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
};

export const isIos = () => typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
/** Safari on iOS (Chrome/Firefox/Edge on iOS cannot add a web app with its own icon the same way). */
export const isIosSafari = () => isIos() && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(navigator.userAgent);
export const isStandalone = () => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

/** localStorage keys (everything stays on the device). */
export const KEY = { iosHint: 'na-pwa-ios-hint', install: 'na-pwa-install', push: 'na-push' } as const;

export type PushPrefs = { topics: Topic[]; lang: Lang; loc?: Loc; sendLoc: boolean };

type T = {
  install: string; installClose: string; iosHint: string; iosHintClose: string; update: string; updateBtn: string; updateClose: string;
  push: {
    title: string; lead: string; soon: string; unsupported: string; iosFirst: string; denied: string;
    groups: { launches: string; sky: string; iss: string; curiosity: string };
    topics: Record<Topic, string>; curiosityNote: string;
    issNote: string; locBtn: string; locManual: string; lat: string; lon: string; locSend: string; locHave: (l: Loc) => string; locErr: string; locNeeded: string;
    lang: string; on: string; save: string; off: string; saved: string; offDone: string; err: string; active: string; working: string;
    privacy: string;
  };
};

export const PWA_T: Record<Lang, T> = {
  pl: {
    install: 'Zainstaluj aplikację', installClose: 'Nie teraz', update: 'Nowa wersja', updateBtn: 'Odśwież', updateClose: 'Zamknij',
    iosHint: 'Dodaj do ekranu głównego: Udostępnij → Do ekranu początkowego', iosHintClose: 'Zamknij podpowiedź',
    push: {
      title: 'Powiadomienia', lead: 'Wybierz, o czym mamy Ci przypominać. Możesz to zmienić albo wyłączyć w każdej chwili.',
      soon: 'Powiadomienia ruszą wkrótce. Możesz już wybrać tematy, a włączysz je, gdy serwer będzie gotowy.',
      unsupported: 'Ta przeglądarka nie obsługuje powiadomień push.',
      iosFirst: 'Na iPhonie powiadomienia działają tylko w aplikacji dodanej do ekranu głównego (iOS 16.4+). Najpierw: Udostępnij → Do ekranu początkowego, potem otwórz Nerd Astro z ikony i wróć tutaj.',
      denied: 'Powiadomienia są zablokowane w ustawieniach przeglądarki. Odblokuj je dla tej strony i spróbuj jeszcze raz.',
      groups: { launches: 'Starty rakiet', sky: 'Zjawiska na niebie', iss: 'Przeloty ISS', curiosity: 'Ciekawostki' },
      topics: { 'launch-60': '1 godzinę przed startem', 'launch-10': '10 minut przed startem', eclipse: 'Zaćmienia', 'meteor-shower': 'Roje meteorów', supermoon: 'Superksiężyc', conjunction: 'Koniunkcje planet', iss: 'Widoczne przeloty ISS nad moim miejscem', curiosity: 'Ciekawostka dnia' },
      curiosityNote: 'Najwyżej jedna dziennie.',
      issNote: 'Do przelotów potrzebne jest Twoje przybliżone miejsce. Zaokrąglamy je do 0,1° (ok. 11 km) i trzymamy na tym urządzeniu. Na serwer wysyłamy je tylko, jeśli zaznaczysz zgodę poniżej.',
      locBtn: 'Użyj mojej lokalizacji', locManual: 'albo wpisz ręcznie', lat: 'Szer.', lon: 'Dł.', locSend: 'Zgadzam się wysłać zaokrągloną lokalizację na serwer powiadomień',
      locHave: (l) => `Miejsce: ${l.lat.toFixed(1)}°, ${l.lon.toFixed(1)}° (zaokrąglone)`, locErr: 'Nie udało się pobrać lokalizacji.', locNeeded: 'Przeloty ISS wymagają lokalizacji i zgody na jej wysłanie.',
      lang: 'Język powiadomień', on: 'Włącz powiadomienia', save: 'Zapisz tematy', off: 'Wyłącz powiadomienia', saved: 'Zapisano.', offDone: 'Powiadomienia wyłączone, dane usunięte z serwera.', err: 'Coś poszło nie tak. Spróbuj ponownie później.', active: 'Powiadomienia są włączone na tym urządzeniu.', working: 'Chwilę…',
      privacy: 'Przechowujemy tylko: adres push Twojej przeglądarki, wybrane tematy, język i – jeśli się zgodzisz – lokalizację zaokrągloną do 0,1°. Po wyłączeniu powiadomień wszystko jest usuwane.',
    },
  },
  en: {
    install: 'Install the app', installClose: 'Not now', update: 'New version', updateBtn: 'Refresh', updateClose: 'Close',
    iosHint: 'Add to Home Screen: Share → Add to Home Screen', iosHintClose: 'Close hint',
    push: {
      title: 'Notifications', lead: 'Choose what we should remind you about. You can change or turn this off at any time.',
      soon: 'Notifications are coming soon. You can pick topics now and switch them on once the server is ready.',
      unsupported: 'This browser does not support push notifications.',
      iosFirst: 'On iPhone, notifications only work in the app added to the Home Screen (iOS 16.4+). First: Share → Add to Home Screen, then open Nerd Astro from the icon and come back here.',
      denied: 'Notifications are blocked in the browser settings. Allow them for this site and try again.',
      groups: { launches: 'Rocket launches', sky: 'Sky events', iss: 'ISS passes', curiosity: 'Curiosities' },
      topics: { 'launch-60': '1 hour before launch', 'launch-10': '10 minutes before launch', eclipse: 'Eclipses', 'meteor-shower': 'Meteor showers', supermoon: 'Supermoon', conjunction: 'Planet conjunctions', iss: 'Visible ISS passes over my place', curiosity: 'Curiosity of the day' },
      curiosityNote: 'At most one a day.',
      issNote: 'Passes need your approximate place. We round it to 0.1° (about 11 km) and keep it on this device. It is sent to the server only if you tick the consent below.',
      locBtn: 'Use my location', locManual: 'or type it in', lat: 'Lat', lon: 'Lon', locSend: 'I agree to send the rounded location to the notification server',
      locHave: (l) => `Place: ${l.lat.toFixed(1)}°, ${l.lon.toFixed(1)}° (rounded)`, locErr: 'Could not get the location.', locNeeded: 'ISS passes need a location and consent to send it.',
      lang: 'Notification language', on: 'Turn on notifications', save: 'Save topics', off: 'Turn off notifications', saved: 'Saved.', offDone: 'Notifications off, data deleted from the server.', err: 'Something went wrong. Please try again later.', active: 'Notifications are on for this device.', working: 'One moment…',
      privacy: 'We store only: your browser’s push address, the chosen topics, the language and – if you agree – your location rounded to 0.1°. Turning notifications off deletes all of it.',
    },
  },
  de: {
    install: 'App installieren', installClose: 'Nicht jetzt', update: 'Neue Version', updateBtn: 'Neu laden', updateClose: 'Schließen',
    iosHint: 'Zum Home-Bildschirm: Teilen → Zum Home-Bildschirm', iosHintClose: 'Hinweis schließen',
    push: {
      title: 'Benachrichtigungen', lead: 'Wähle, woran wir dich erinnern sollen. Du kannst das jederzeit ändern oder abschalten.',
      soon: 'Benachrichtigungen kommen bald. Du kannst schon Themen wählen und sie einschalten, sobald der Server bereit ist.',
      unsupported: 'Dieser Browser unterstützt keine Push-Benachrichtigungen.',
      iosFirst: 'Auf dem iPhone funktionieren Benachrichtigungen nur in der zum Home-Bildschirm hinzugefügten App (iOS 16.4+). Zuerst: Teilen → Zum Home-Bildschirm, dann Nerd Astro über das Symbol öffnen und hierher zurückkehren.',
      denied: 'Benachrichtigungen sind in den Browser-Einstellungen blockiert. Erlaube sie für diese Seite und versuche es erneut.',
      groups: { launches: 'Raketenstarts', sky: 'Himmelsereignisse', iss: 'ISS-Überflüge', curiosity: 'Kuriositäten' },
      topics: { 'launch-60': '1 Stunde vor dem Start', 'launch-10': '10 Minuten vor dem Start', eclipse: 'Finsternisse', 'meteor-shower': 'Meteorströme', supermoon: 'Supermond', conjunction: 'Planetenkonjunktionen', iss: 'Sichtbare ISS-Überflüge über meinem Ort', curiosity: 'Kuriosität des Tages' },
      curiosityNote: 'Höchstens eine pro Tag.',
      issNote: 'Für Überflüge brauchen wir deinen ungefähren Ort. Wir runden ihn auf 0,1° (etwa 11 km) und speichern ihn auf diesem Gerät. An den Server geht er nur, wenn du unten zustimmst.',
      locBtn: 'Meinen Standort verwenden', locManual: 'oder von Hand eingeben', lat: 'Breite', lon: 'Länge', locSend: 'Ich stimme zu, den gerundeten Standort an den Benachrichtigungsserver zu senden',
      locHave: (l) => `Ort: ${l.lat.toFixed(1)}°, ${l.lon.toFixed(1)}° (gerundet)`, locErr: 'Standort konnte nicht ermittelt werden.', locNeeded: 'ISS-Überflüge brauchen einen Standort und die Zustimmung, ihn zu senden.',
      lang: 'Sprache der Benachrichtigungen', on: 'Benachrichtigungen einschalten', save: 'Themen speichern', off: 'Benachrichtigungen ausschalten', saved: 'Gespeichert.', offDone: 'Benachrichtigungen aus, Daten vom Server gelöscht.', err: 'Etwas ist schiefgelaufen. Bitte später erneut versuchen.', active: 'Benachrichtigungen sind auf diesem Gerät an.', working: 'Einen Moment…',
      privacy: 'Wir speichern nur: die Push-Adresse deines Browsers, die gewählten Themen, die Sprache und – wenn du zustimmst – den auf 0,1° gerundeten Standort. Beim Ausschalten wird alles gelöscht.',
    },
  },
};

/** Manifest texts per language (one app id, start page in the language it was installed from). */
export const MANIFEST_T: Record<Lang, { description: string; sky: string; launches: string; moon: string }> = {
  pl: { description: 'Niebo dziś w nocy, starty rakiet, Księżyc i darmowe wtyczki do Siril.', sky: 'Niebo dziś', launches: 'Starty', moon: 'Księżyc' },
  en: { description: 'Tonight’s sky, rocket launches, the Moon and free plugins for Siril.', sky: 'Sky tonight', launches: 'Launches', moon: 'Moon' },
  de: { description: 'Der Himmel heute Nacht, Raketenstarts, der Mond und kostenlose Plugins für Siril.', sky: 'Himmel heute', launches: 'Starts', moon: 'Mond' },
};
