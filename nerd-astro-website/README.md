# nerd-astro-website

The Nerd Astro website: Next.js 15 (App Router), static export, English / Polish / German.

- `/` picks the visitor's language and redirects to `/en/`, `/pl/` or `/de/`
- home page: plugins, real before/after, install in 3 steps, invitation to contribute, idea / improvement / bug form
  (opens a pre-filled GitHub issue form, no backend)
- `/<lang>/plugins/<slug>/`: one page per plugin (clodeai, cockpit, hotpixels, background)
- `/<lang>/launches/`: rocket launches. Next launch with a countdown and the schedule, `archive/` with a search over every
  launch since 2020, `agencies/` with the launch providers and their rockets
- downloads are served by the site itself: `scripts/prepare-downloads.mjs` copies the plugins from the repository
  into `public/downloads/` and builds `nerd-astro.zip` before every build

Texts: `lib/i18n.ts` (interface) and `lib/plugins.ts` (plugin pages). Images: `public/img/` (the author's own data).

## Rocket launches
Data: [Launch Library 2](https://thespacedevs.com/llapi) by The Space Devs, free, 15 requests per hour per address, credited on every
page of the section. The build never uses the network: it reads files committed to the repository, written by
`npm run launches` (`scripts/fetch-launches.mjs`):
- `public/data/launches/index.json` and `text.json`: the archive, loaded by the browser on the archive page only
- `data/launches/`: the saved schedule, agencies and the date of the data, built into the pages

The browser adds newer launches itself (`lib/launches/feed.ts`): answers are kept in localStorage for 15 minutes (5 around a launch),
and when the API is down or the limit is used up the saved data is shown with its date. Because the browser asks only for the 60 latest
launches since the last update, run `npm run launches` and commit the result about once a month. It asks only for records changed since the last run;
`-- --full` downloads everything again (over an hour because of the limit; it can be stopped and continued).

Descriptions are in English, as the source gives them. Photos from the source are not used: most have no clear licence.
The rocket drawings are our own, made from the height and width in the data.

## Commands (Node 20+)
```
npm install
npm run dev          # local preview
npm run launches     # update the launch archive (network)
npm run build        # static site in out/ (no base path)
npm run build:ovh    # base path /nerd-astro for the OVH test server
npm run deploy:ovh   # build:ovh + upload out/ to www/nerd-astro/ (lftp, credentials from ~/.netrc)
```
Other hosting: set `BASE_PATH` (sub-folder) and `NEXT_PUBLIC_SITE_URL` (public address, used for the sitemap), then upload `out/`.
