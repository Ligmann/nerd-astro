// Calendar file (RFC 5545) made in the browser.
export type IcsEvent = { id: string; start: number; end: number; title: string; text: string };
const stamp = (t: number) => new Date(Math.round(t / 60e3) * 60e3).toISOString().replace(/[-:]|\.\d{3}/g, '');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[;,]/g, (c) => `\\${c}`);
/** Lines of at most 75 octets. */
function fold(line: string) {
  const e = new TextEncoder(); let out = '', n = 0;
  for (const c of line) { const k = e.encode(c).length; if (n + k > 74) { out += '\r\n '; n = 1; } out += c; n += k; }
  return out;
}
export function ics(list: IcsEvent[], name: string, now = Date.now()) {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nerd Astro//Moon//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${esc(name)}`,
    ...list.flatMap((e) => ['BEGIN:VEVENT', `UID:${e.id}@nerd-astro-moon`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(e.start)}`, `DTEND:${stamp(Math.max(e.end, e.start + 60e3))}`, `SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(e.text)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT']),
    'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
export function download(list: IcsEvent[], name: string, file: string) {
  const a = document.createElement('a'), href = URL.createObjectURL(new Blob([ics(list, name)], { type: 'text/calendar;charset=utf-8' }));
  a.href = href; a.download = file; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(href), 5000);
}
