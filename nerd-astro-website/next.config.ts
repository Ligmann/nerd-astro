import type { NextConfig } from 'next';

// Static export: `npm run build` produces out/ - plain HTML/CSS/JS for any hosting (GitHub Pages, FTP...).
// BASE_PATH: sub-folder on the server, e.g. /nerd-astro for https://<user>.github.io/nerd-astro
const base = process.env.BASE_PATH ?? '';

const config: NextConfig = {
  output: 'export',
  basePath: base,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: base },
  reactStrictMode: true,
  poweredByHeader: false,
};

export default config;
