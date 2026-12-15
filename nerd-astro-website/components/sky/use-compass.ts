'use client';
// "Point at the sky": the camera side of the phone gives the direction. Angles of the W3C Device Orientation specification.
import { useCallback, useRef } from 'react';
import type { SkyEngine } from '@/lib/sky/engine';
import { RAD, type V } from '@/lib/sky/vec';

type Ev = DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number };
export function useCompass(e: React.RefObject<SkyEngine | null>, onFail: () => void) {
  const off = useRef<(() => void) | null>(null), wait = useRef(0);
  const stop = useCallback(() => { clearTimeout(wait.current); off.current?.(); off.current = null; e.current?.setCompass(false); }, [e]);
  const start = useCallback(async () => {
    const D = window.DeviceOrientationEvent as (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }) | undefined; if (!D) { onFail(); return; }
    if (D.requestPermission) { try { if (await D.requestPermission() !== 'granted') { onFail(); return; } } catch { onFail(); return; } }
    let got = false, shift: number | null = null; const abs = 'ondeviceorientationabsolute' in window, name = abs ? 'deviceorientationabsolute' : 'deviceorientation';
    const on = (x: Event) => {
      const q = x as Ev; if (q.alpha === null || q.beta === null || q.gamma === null || !e.current) return; let a = q.alpha;
      const b = q.beta * RAD, g = q.gamma * RAD;
      if (typeof q.webkitCompassHeading === 'number') {          // iOS: alpha starts anywhere, the heading corrects it while the phone is not upright
        if ((q.webkitCompassAccuracy ?? 0) >= 0 && (shift === null || Math.abs(q.beta) < 60)) { const d = (((360 - q.webkitCompassHeading - q.alpha) % 360) + 540) % 360 - 180; shift = shift === null ? d : shift + (((d - shift + 540) % 360) - 180) * 0.05; } a += shift ?? 0;
      } else if (!abs && !q.absolute) return;                     // only relative angles: north is unknown
      if (!got) { got = true; e.current.setCompass(true); } const A = a * RAD, ca = Math.cos(A), sa = Math.sin(A), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
      const X: V = [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg], Y: V = [-sa * cb, ca * cb, sb], Z: V = [ca * sg + sa * sb * cg, sa * sg - ca * sb * cg, cb * cg];
      const o = (screen.orientation?.angle ?? 0) * RAD, c = Math.cos(o), s = Math.sin(o); e.current.setLook([-Z[0], -Z[1], -Z[2]], [Y[0] * c + X[0] * s, Y[1] * c + X[1] * s, Y[2] * c + X[2] * s]);
    };
    off.current?.(); clearTimeout(wait.current); window.addEventListener(name, on); off.current = () => window.removeEventListener(name, on); wait.current = window.setTimeout(() => { if (!got) { off.current?.(); off.current = null; onFail(); } }, 1800);
  }, [e, onFail]);
  return { start, stop };
}
