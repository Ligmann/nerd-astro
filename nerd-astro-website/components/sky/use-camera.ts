'use client';
// Rear camera of the phone behind the sky map. The picture only goes from the camera to the <video> element on this page:
// nothing is recorded, sent or stored. All tracks stop when the view is left, the page is hidden or the map is closed.
import { useCallback, useEffect, useRef, useState } from 'react';

export type CamErr = 'insecure' | 'none' | 'denied' | 'busy' | 'fail';
const KEY = 'na-sky-cam';
/** Field of view along the long side of the video. Main cameras of phones (about 26 mm equivalent) have 63–70°. */
export const CAM_FL = 65;
export const camSaved = (): { fl: number; off: number } => { try { const x = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return { fl: Number.isFinite(x.fl) ? x.fl : CAM_FL, off: Number.isFinite(x.off) ? x.off : 0 }; } catch { return { fl: CAM_FL, off: 0 }; } };
export const camSave = (fl: number, off: number) => { try { localStorage.setItem(KEY, JSON.stringify({ fl: +fl.toFixed(2), off: +off.toFixed(2) })); } catch { /* private mode */ } };

const errOf = (x: unknown): CamErr => { const n = (x as { name?: string })?.name ?? ''; return n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError' ? 'denied' : n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError' ? 'none' : n === 'NotReadableError' || n === 'AbortError' || n === 'TrackStartError' ? 'busy' : 'fail'; };

export function useCamera(video: React.RefObject<HTMLVideoElement | null>, onErr: (e: CamErr) => void) {
  const [on, setOn] = useState(false), stream = useRef<MediaStream | null>(null), want = useRef(false), err = useRef(onErr); err.current = onErr;
  const kill = useCallback(() => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; const v = video.current; if (v) { v.pause(); v.srcObject = null; } }, [video]);
  const open = useCallback(async (): Promise<CamErr | ''> => {
    if (!window.isSecureContext) return 'insecure';
    if (!navigator.mediaDevices?.getUserMedia) return 'none';
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      if (!want.current || document.hidden) { s.getTracks().forEach((t) => t.stop()); return ''; }
      kill(); stream.current = s; const v = video.current;
      if (v) { v.muted = true; v.playsInline = true; v.srcObject = s; await v.play().catch(() => {}); }
      return '';
    } catch (x) { return errOf(x); }
  }, [kill, video]);
  const stop = useCallback(() => { want.current = false; kill(); setOn(false); }, [kill]);
  /** Must run inside the tap (iOS asks for the camera only then). */
  const start = useCallback(() => { want.current = true; setOn(true); void open().then((e) => { if (e) { stop(); err.current(e); } }); }, [open, stop]);
  useEffect(() => {
    const vis = () => { if (!want.current) return; if (document.hidden) kill(); else void open().then((e) => { if (e) { stop(); err.current(e); } }); };
    document.addEventListener('visibilitychange', vis); window.addEventListener('pagehide', kill);
    return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', kill); want.current = false; kill(); };
  }, [kill, open, stop]);
  return { on, start, stop };
}
