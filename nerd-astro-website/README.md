# nerd-astro-website

The Nerd Astro website: Next.js 15 (App Router), static export, English / Polish / German.

- `/` picks the visitor's language and redirects to `/en/`, `/pl/` or `/de/`
- home page: plugins, real before/after, install in 3 steps, invitation to contribute, idea / improvement / bug form
  (opens a pre-filled GitHub issue form, no backend)
- `/<lang>/plugins/<slug>/`: one page per plugin (clodeai, cockpit, hotpixels, background)
- `/<lang>/orbit/`: live Earth orbit (see below)
- downloads are served by the site itself: `scripts/prepare-downloads.mjs` copies the plugins from the repository
  into `public/downloads/` and builds `nerd-astro.zip` before every build

Texts: `lib/i18n.ts` (interface) and `lib/plugins.ts` (plugin pages). Images: `public/img/` (the author's own data).

## Commands (Node 20+)
```
npm install
npm run dev          # local preview
npm run build        # static site in out/ (no base path)
npm run build:ovh    # base path /nerd-astro for the OVH test server
npm run deploy:ovh   # build:ovh + upload out/ to www/nerd-astro/ (lftp, credentials from ~/.netrc)
```
Other hosting: set `BASE_PATH` (sub-folder) and `NEXT_PUBLIC_SITE_URL` (public address, used for the sitemap), then upload `out/`.

## Live orbit (`/<lang>/orbit/`)
3D globe (three.js) with about 31,000 tracked objects. Positions are computed in the browser with SGP4 (satellite.js) in a Web Worker.
Code: `components/orbit/`, `lib/orbit/` (texts in `lib/orbit/text.ts`), styles in `app/[lang]/orbit/orbit.css`.

Data: visitors never contact CelesTrak. The server downloads the elements and serves one file:
```
node scripts/fetch-orbit-data.mjs /path/to/nerd-astro-orbit    # every 6 hours; about 5 MB, once a day 12 MB
```
It writes `catalog.json.gz` (about 1.1 MB) and `status.json` (time and counts, for monitoring). Files are replaced atomically; on failure the old
file stays and the exit code is 1. It refuses to run more often than every 2 hours (`--force` skips this) because CelesTrak blocks repeated downloads.
Serve the directory with `Cache-Control: no-cache` (the page revalidates with ETag / Last-Modified). Both `application/gzip` and `Content-Encoding: gzip` work.

Build variable: `NEXT_PUBLIC_ORBIT_DATA=/path/on/the/site/catalog.json.gz`. Without it, or when the file cannot be read, the page uses the dated copy
`public/orbit/catalog-snapshot.json.gz`. Refresh that copy by replacing it with a newer `catalog.json.gz`.

Sources: CelesTrak (elements, satellite catalogue); NASA Blue Marble and Black Marble through NASA GIBS (public domain, credit NASA); star positions from the
Bright Star Catalogue, 5th edition, precessed to 2026.95 (`stars-v1.bin`: right ascension, declination, magnitude, B-V as 16-bit numbers). When a picture changes, change the
version in its file name: pictures are cached for a year.
