# nerd-astro-website

The Nerd Astro website: Next.js 15 (App Router), static export, English / Polish / German.

- `/` picks the visitor's language and redirects to `/en/`, `/pl/` or `/de/`
- home page: plugins, real before/after, install in 3 steps, invitation to contribute, idea / improvement / bug form
  (opens a pre-filled GitHub issue form, no backend)
- `/<lang>/plugins/<slug>/`: one page per plugin (clodeai, cockpit, hotpixels, background)
- `/<lang>/launches/`: rocket launches. Next launch with a countdown and the schedule, `archive/` with a search over every
  launch since Sputnik (1957), `agencies/` with the launch providers and their rockets, `trajectories/` with the solar system and the
  paths of space probes (see below)
- `/<lang>/orbit/`: live Earth orbit (see below)
- downloads are served by the site itself: `scripts/prepare-downloads.mjs` copies the plugins from the repository
  into `public/downloads/` and builds `nerd-astro.zip` before every build

Texts: `lib/i18n.ts` (interface) and `lib/plugins.ts` (plugin pages). Images: `public/img/` (the author's own data).

## Rocket launches
Data: [Launch Library 2](https://thespacedevs.com/llapi) by The Space Devs, free, 15 requests per hour per address, credited on every
page of the section. The build never uses the network: it reads files committed to the repository, written by
`npm run launches` (`scripts/fetch-launches.mjs`):
- `public/data/launches/list.json`: every launch without its description, loaded by the archive page
- `public/data/launches/words.json`: which word is in which description, loaded with the first search
- `public/data/launches/y/<year>.json`: descriptions, videos and crews, loaded for the launches on the screen
- `data/launches/`: the saved schedule, agencies and the date of the data, built into the pages

Archive films about old launches are in `public/data/launches/films.json`, a list written by hand with the title, source and rights
of every film. `npm run launches` never changes it. After an edit run `npm run films` (with `-- --web` it also checks that every film
still opens). We only link to the films or show the player of the site that has them.

Visitors never contact The Space Devs. The server writes one file with the next launches and those of the last 45 days:
```
node scripts/fetch-launches-live.mjs /path/to/nerd-astro-orbit    # every 5 minutes; asks the API itself only when needed (5-7 requests an hour)
```
It writes `launches-live.json` (about 100-250 KB, gzip 30-60 KB) next to the orbit data, replaced atomically; on failure the old file stays,
the exit code is 1 and nothing is asked for 15 minutes. The page (`lib/launches/feed.ts`) reads it every 3 minutes (every minute around a launch)
from `NEXT_PUBLIC_LAUNCHES_DATA`, or from the folder of `NEXT_PUBLIC_ORBIT_DATA`. A file older than an hour is shown with its date; without a
readable file the page shows the data built into it, also with its date. Serve the file with `Cache-Control: no-cache`.
Because the file covers only 45 days, run `npm run launches` and commit the result about once a month. It asks only for records changed since the last run;
`-- --full` downloads everything again (five to six hours because of the limit; it can be stopped and continued).

Descriptions are in English, as the source gives them. Photos from the source are not used: most have no clear licence.
The rocket drawings are our own, made from the height and width in the data.

## Commands (Node 20+)
```
npm install
npm run dev          # local preview
npm run launches     # update the launch archive (network)
npm run trajectories # update the paths of space probes (network)
npm run build        # static site in out/ (no base path)
npm run build:ovh    # base path /nerd-astro for the OVH test server
npm run deploy:ovh   # build:ovh + upload out/ to www/nerd-astro/ (lftp, credentials from ~/.netrc)
```
Other hosting: set `BASE_PATH` (sub-folder) and `NEXT_PUBLIC_SITE_URL` (public address, used for the sitemap), then upload `out/`.

## Solar system (`/<lang>/launches/trajectories/`)
Every mission to the Moon, the planets, small bodies and the Sun since 1958, on a canvas without a library (`lib/trajectory/scene.ts`).
The browser gets `public/data/trajectories/`: `index.json`, the planets, all paths simplified in one file, and the exact path of a mission
when it is opened. Files are written by `npm run trajectories` (`scripts/fetch-trajectories.mjs`):
- positions: NASA/JPL Horizons, one request at a time, answers kept in `.cache/trajectories/` (can be stopped and continued);
  flights Horizons does not have: SPICE kernels of NAIF (`scripts/trajectories/spice.py`, needed only once)
- flights without data get a curve calculated from the launch and arrival dates, always marked and dotted on the page
- `-- --check` compares the written files with fresh Horizons positions at other times

Run it about once a month and after every manoeuvre or launch worth showing: the files hold predictions, and the page shows the date they end.
Missions, dates, results and states are kept by hand in `data/trajectory/catalog.mjs` (texts in `about.ts`); paths are listed in
`scripts/trajectories/missions.mjs`. After checking the states of the missions, change `CHECKED` in `lib/trajectory/text.ts`.

## SkyNightStar (`/<lang>/sky/`, `tonight/`, `calendar/`)
Planetarium, plan of the night and calendar of events. Analysis and decisions: `docs/skynightstar-analysis.md` (Polish).
Code: `components/sky/`, `lib/sky/` (texts in `lib/sky/text.ts`), styles in `app/[lang]/sky/sky.css`.
- **Map**: `lib/sky/engine.ts` is a WebGL 2 engine without React and without three.js; `shaders.ts` holds its programs. `#debug` in the address puts it on `window.sky`.
- **Calculations**: `ephem.ts` (astronomy-engine, two-body orbits for comets and asteroids, fitted ellipses for moons), `plan.ts` (nights, rise and set, events, best objects; runs in `sky.worker.ts`).
- **Private data**: place, lists and equipment are only in localStorage (`na-sky`). Shared links hold the object, time and field after `#`, never the place.
- **Outside requests**: none by default. Two buttons say what they send before use: the light pollution atlas (one map tile) and the cloud forecast (Open-Meteo, coordinates rounded to 0.1 degree).
- **Data** in `public/sky/` (names carry a version: a changed file needs a new number, the old one is cached for a year). Made by `scripts/sky/make-sky-data.mjs`, `make-sky-places.mjs`, `make-sky-media.mjs`, `fit-moons.mjs`.
  Orbital elements of comets and asteroids (`small-v1.bin`) should be refreshed about twice a year, the meteor shower table (`lib/sky/meteors.ts`) once a year.
- **Sources and licences**: list `SOURCES` in `lib/sky/text.ts`, shown on the page. HYG/AT-HYG and OpenNGC are CC BY-SA 4.0, so the files made from them are too.
- **Offline**: `public/sky-sw.js`, scope `/<lang>/sky/` only. Change the cache name `C` when its rules change.

## Main menu
The "Space" group is one list in `lib/space-menu.ts`. A page that is not published yet has `ready: false`; change it when the page is merged.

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

Categories: the file brings a category per object, `refine` in `lib/orbit/groups.ts` corrects it in the browser (docked modules, spare navigation satellites, telescopes,
missing members of Earth series) and the same file divides every category into groups by name, owner, orbit, launch date and radar size. Texts: `lib/orbit/groups-text.ts`.
Objects with exactly the same elements fly joined together and are one dot. `status` (CelesTrak's operational status) and `missing` (catalogued objects that are not in the file)
are optional fields: without them the page hides the group "status" and uses the numbers of December 2026.
Addresses: `?sat=25544` one object, `?cat=rocket&f=family:proton,decade:1980` one category with filters.

### Station and telescopes (`/<lang>/orbit/telescopes/`)
A page without three.js. `?obj=hubble` opens one object (keys in `lib/orbit/telescopes.ts`). Code: `components/orbit/telescopes/`, interface texts in `lib/orbit/telescopes-text.ts`.

- **Facts and status** are written by hand in `lib/orbit/telescopes.ts`, each with its source. After checking them again, change `CHECKED`.
- **Positions** come from `telescopes.json.gz`, which `fetch-orbit-data.mjs` writes next to the catalogue: elements near the Earth every run, paths of distant telescopes
  (NASA/JPL Horizons) once a week. The page finds it by the address in `NEXT_PUBLIC_ORBIT_DATA`; the fallback is `public/orbit/telescopes-snapshot.json.gz`.
  First time on a server: copy the new script and run it once with `--telescopes` (no CelesTrak download). When a path ends, the page says so and draws nothing.
- **"Now over"** uses `public/orbit/places-v1.json`, a half-degree grid of countries and seas made by `scripts/make-places.mjs` from Natural Earth.
- **Crew and docked ships** come from Launch Library 2 (two requests in every run of the same script). A list older than 14 days is not shown.
- **NASA streams**: the numbers in `components/orbit/telescopes/Video.tsx` change when NASA restarts a stream.

The tabs above both pages are in `lib/orbit/views.ts`. The "Solar System" tab is hidden until `SOLAR_SYSTEM` there holds an address.

Sources: CelesTrak (elements, satellite catalogue); NASA Blue Marble and Black Marble through NASA GIBS (public domain, credit NASA); star positions from the
Bright Star Catalogue, 5th edition, precessed to 2026.95 (`stars-v1.bin`: right ascension, declination, magnitude, B-V as 16-bit numbers). When a picture changes, change the
version in its file name: pictures are cached for a year.

## Moon (`/<lang>/moon/`)

The Moon now with a globe and guided walks, plus pages for events: `events/` (calendar), `supermoon/`, `eclipses/`, `full-moons/`, `observing/`. Code lives in `app/[lang]/moon`, `components/moon`, `lib/moon`; files in `public/moon`.

- All positions come from `astronomy-engine` in the visitor's browser (`lib/moon/astro.ts`). The place stays in `localStorage` (`na-moon-place`). No request leaves the site.
- `public/moon` files are cached for good, so a changed file needs a new `-vN` name and the same name in the code.
- The scripts in `scripts/moon` make those files from public data: `make_globe.py` (LROC colour map, LOLA relief), `make_patches.py` (fine relief for the walks), `make_names.py` (IAU/USGS gazetteer), `make_cities.py` (Natural Earth), `make_full.py` (disc for the size comparison). `check.mjs` compares the computed values with JPL Horizons, USNO and NASA.
- New stops and routes: `lib/moon/places.ts`. Landing sites: `lib/moon/sites.ts`. Every fact there needs a source.

## Planets, small bodies, meteors (`/<lang>/solar-system/`)
Three pages on the drawing engine of the trajectories (`lib/trajectory/engine.ts`): planets with their events, asteroids and comets
(`small-bodies/`), meteors with fireballs and meteorites (`meteors/`). Code in `components/solar/` and `lib/solar/`, texts in
`planets-text.ts`, `small-text.ts`, `meteors-text.ts` and `impacts.ts`. Planets, the Moon and the moons of Jupiter are calculated in the
browser by `astronomy-engine` (MIT).

Files in `public/data/`, loaded only by the page and the tab that needs them:
- `planets/events.bin.gz`: `node scripts/make-planet-events.mjs` (no network, 1700 to 2200; needed again only when the rules change);
- `planets/moons.json`: `node scripts/make-moons.mjs` (orbits fitted to Horizons, 1950 to 2050);
- `smallbodies/`: `npm run smallbodies` (`scripts/fetch-smallbodies.mjs`, NASA/JPL SBDB, CNEOS, Horizons; one request at a time, answers
  kept in `.cache/smallbodies/`, can be stopped and continued). The list of bodies is `data/smallbodies/catalog.mjs`. Run it a few times
  a year, and when a comet or an asteroid is added. After a change of the files raise `V` in `lib/solar/small.ts`;
- `smallbodies/meteorites.json`: `node scripts/make-meteorites.mjs`.

Daily news (passes, risk list, new comets, fireballs): `node scripts/fetch-smallbodies-live.mjs <dir>` writes `smallbodies.json.gz`
(45 KB, about 20 requests). The browser looks for it next to the file named in `NEXT_PUBLIC_ORBIT_DATA`; without it the page shows the
copy `public/data/smallbodies/live.json.gz`. The script shares nothing with `fetch-orbit-data.mjs`.

`scripts/check-solar-system.mts` compares positions, passes and event times with Horizons (the command is in the file).
Meteor showers (`lib/solar/showers.ts`) follow the yearly calendar of the IMO: check the list once a year.
