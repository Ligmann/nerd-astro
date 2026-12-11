import type { ReactNode } from 'react';
import '../globals.css';

export const metadata = { title: 'Nerd Astro · plugins for Siril' };

export default function RootRedirectLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
