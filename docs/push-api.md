# Nerd Astro · Web Push API (contract for the backend)

The website (static, `nerd-astro-website/`) is the push **client**. This file is what the push **server** must implement.
Client code: `components/pwa/PushPanel.tsx` (settings), `public/sw.js` (receives pushes), `lib/pwa.ts` (topics, texts).

## Configuration: `public/push-config.json`

```json
{ "publicKey": "", "endpoint": "/sirilapp/nerd-astro-push/api" }
```

- `publicKey` – the VAPID public key, base64url (uncompressed P-256 point, 65 bytes → 87 characters). **Empty = push not live yet**: the panel says "wkrótce / coming soon" and sends nothing.
- `endpoint` – base URL of the API, same origin as the site (the page's CSP has `connect-src 'self'`). Paths below are relative to it.
- The file is fetched with `cache: no-cache`, so a key can be put in without rebuilding the site (just replace the file in `out/` on the server).

## Common rules

- All requests: `POST`, `Content-Type: application/json`, body ≤ 4 KB. No cookies, no auth (the push endpoint URL is the secret).
- Responses: `2xx` = done (body ignored; `{"ok":true}` suggested). Anything else = the client shows a generic error.
- Requests come from the same origin; CORS is not needed. Rate-limit per IP (e.g. 30 requests / 10 min).
- Validate: `endpoint` must be `https://` and belong to a known push service (FCM, Mozilla, Apple `web.push.apple.com`, Windows `notify.windows.com`); unknown topics are ignored; `lang` ∈ `pl|en|de` (default `en`).

### Topics (strings, stable ids)

| id | meaning | when to send |
|---|---|---|
| `launch-60` | rocket launch | 1 h before T-0 (use the live launch feed; re-check NET, skip if scrubbed) |
| `launch-10` | rocket launch | 10 min before T-0 |
| `eclipse` | solar / lunar eclipse | day before + ~1 h before the visible phase |
| `meteor-shower` | meteor shower peak | evening of the peak |
| `supermoon` | supermoon | evening of the full moon |
| `conjunction` | planet conjunctions | evening of closest approach |
| `iss` | visible ISS pass over the user's place | ~10 min before a visible pass; **only if `loc` was sent** |
| `curiosity` | curiosity of the day | **max 1 per day** per subscription |

### `loc` (optional)

`{ "lat": 52.2, "lon": 21.0 }` – already rounded to **0.1°** by the client; the server must round again (never store more precision) and must accept subscriptions without it. The client only sends it when the user ticked the consent box and chose `iss`. Without `loc`, ignore `iss`.

## `POST /subscribe`

Creates or replaces a subscription (upsert by `subscription.endpoint`).

```json
{
  "subscription": { "endpoint": "https://fcm.googleapis.com/fcm/send/…", "expirationTime": null, "keys": { "p256dh": "…", "auth": "…" } },
  "topics": ["launch-60", "eclipse", "iss"],
  "lang": "pl",
  "loc": { "lat": 52.2, "lon": 21.0 },
  "oldEndpoint": "https://…"
}
```

- `subscription` is `PushSubscription.toJSON()`.
- `loc` – optional, see above.
- `oldEndpoint` – optional; sent by the service worker on `pushsubscriptionchange` (the push service rotated the subscription). Delete the old row and store the new one with the same choices.

## `POST /topics`

Changes the choices of an existing subscription.

```json
{ "endpoint": "https://fcm.googleapis.com/fcm/send/…", "topics": ["launch-10"], "lang": "de", "loc": { "lat": 50.1, "lon": 8.7 } }
```

- `loc` missing = delete the stored location. `404` if the endpoint is unknown (the client then shows an error; the user can turn notifications off and on again).

## `POST /unsubscribe`

```json
{ "endpoint": "https://fcm.googleapis.com/fcm/send/…" }
```

- Delete **everything** stored for this endpoint. Always answer `2xx` (also for unknown endpoints). The client unsubscribes in the browser even if this call fails.
- Also delete rows on their own when the push service answers `404` or `410` to a send.

## Push payload (server → service worker)

Encrypted per RFC 8291 (`aes128gcm`), VAPID (RFC 8292) with `sub: mailto:…`. Use `TTL` matching the event (e.g. `launch-10`: 600 s; `curiosity`: 43200 s) and `Urgency: high` for launches / ISS.
The body is JSON; all fields optional except `title`:

```json
{
  "title": "Falcon 9 · Starlink 12-3 za 10 min",
  "body": "Start z Cape Canaveral o 21:04. Transmisja na żywo w aplikacji.",
  "url": "/sirilapp/nerd-astro/pl/launches/",
  "tag": "launch-abc123",
  "lang": "pl",
  "ts": 1765828800000,
  "image": "/sirilapp/nerd-astro/img/hero.jpg"
}
```

- `url` – where a tap leads; must be inside `/sirilapp/nerd-astro/` (anything else is replaced by the home page). Use the subscriber's `lang` in the path.
- `tag` – same tag replaces an earlier notification (e.g. the 1 h launch reminder is replaced by the 10 min one); the user is alerted again.
- `icon` / `badge` are set by the service worker (`/icons/icon-192.png`, `/icons/badge-96.png`); `icon` may be overridden with a path inside the site.
- Texts are written by the server in the subscriber's language.

## Privacy note (for the privacy page)

**PL** – Powiadomienia (opcjonalne). Jeśli włączysz powiadomienia, zapisujemy na naszym serwerze tylko: adres push Twojej przeglądarki (losowy adres nadany przez dostawcę przeglądarki – Google, Mozillę, Apple lub Microsoft), wybrane tematy, język i – tylko jeśli wybierzesz przeloty ISS i wyrazisz na to zgodę – lokalizację zaokrągloną do 0,1° (ok. 11 km). Nie zbieramy imienia, e-maila ani dokładnej pozycji. Treść powiadomień jest szyfrowana i przechodzi przez serwer dostawcy przeglądarki. Gdy wyłączysz powiadomienia (w ustawieniach na stronie albo blokując je w przeglądarce), wszystkie te dane są usuwane.

**EN** – Notifications (optional). If you turn notifications on, our server stores only: your browser's push address (a random address issued by your browser vendor – Google, Mozilla, Apple or Microsoft), the topics you chose, the language and – only if you choose ISS passes and agree to it – your location rounded to 0.1° (about 11 km). We do not collect your name, e-mail or exact position. Notification content is encrypted and passes through your browser vendor's push service. When you turn notifications off (in the settings on the site or by blocking them in the browser), all of this data is deleted.

**DE** – Benachrichtigungen (optional). Wenn du Benachrichtigungen einschaltest, speichert unser Server nur: die Push-Adresse deines Browsers (eine zufällige Adresse deines Browser-Anbieters – Google, Mozilla, Apple oder Microsoft), die gewählten Themen, die Sprache und – nur wenn du ISS-Überflüge wählst und zustimmst – deinen auf 0,1° (etwa 11 km) gerundeten Standort. Name, E-Mail oder genaue Position erfassen wir nicht. Der Inhalt der Benachrichtigungen ist verschlüsselt und läuft über den Push-Dienst deines Browser-Anbieters. Wenn du Benachrichtigungen ausschaltest (in den Einstellungen auf der Seite oder durch Blockieren im Browser), werden all diese Daten gelöscht.
