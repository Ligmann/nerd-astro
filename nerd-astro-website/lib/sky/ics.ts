// Calendar file (RFC 5545) with a reminder one hour before. Written in the browser; nothing is sent.
export type IcsItem = { start: number; end: number; title: string; text: string; uid: string };
const t = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** Lines of at most 75 bytes; a continuation starts with a space. */
function fold(l: string) { const e = new TextEncoder(), out: string[] = []; let cur = '', n = 0; for (const c of l) { const b = e.encode(c).length; if (n + b > 73) { out.push(cur); cur = ' '; n = 1; } cur += c; n += b; } out.push(cur); return out.join('\r\n'); }
export function ics(items: IcsItem[], now = Date.now()) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nerd Astro//SkyNightStar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const i of items) L.push('BEGIN:VEVENT', `UID:${i.uid}@skynightstar`, `DTSTAMP:${t(now)}`, `DTSTART:${t(i.start)}`, `DTEND:${t(Math.max(i.end, i.start + 6e4))}`, `SUMMARY:${esc(i.title)}`, `DESCRIPTION:${esc(i.text)}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(i.title)}`, 'TRIGGER:-PT1H', 'END:VALARM', 'END:VEVENT');
  return [...L, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
export function download(name: string, text: string, type: string) { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type })); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); }
