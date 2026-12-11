# nerd-astro-website

The Nerd Astro website: Next.js 15 (App Router), static export, English / Polish / German.

- `/` picks the visitor's language and redirects to `/en/`, `/pl/` or `/de/`
- home page: plugins, real before/after, install in 3 steps, invitation to contribute, idea / improvement / bug form
  (opens a pre-filled GitHub issue form, no backend)
- `/<lang>/plugins/<slug>/`: one page per plugin (clodeai, cockpit, hotpixels, background)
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
