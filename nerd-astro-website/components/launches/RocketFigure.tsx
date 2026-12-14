import type { Rocket } from '@/lib/launches/data.mjs';

/**
 * Simplified rocket: height and width are to scale (data of the source), the nose, the stage joints and the
 * engine are only drawn in. `k` is pixels per metre, the rocket stands on y = base, centred on x.
 */
function Core({ h, d, stages, k, x, base, id }: { h: number; d: number; stages: number; k: number; x: number; base: number; id: string }) {
  const w = Math.max(d * k, 2.5);
  const bell = Math.min(w * 0.55, h * 0.06), body = h - bell;
  const nose = Math.min(w * 1.9, h * 0.2), top = base - h, foot = base - bell;
  const l = x - w / 2, r = x + w / 2;
  const n = Math.min(Math.max(stages, 1), 4);
  // joints: the first stage is the longest one
  const joints = Array.from({ length: n - 1 }, (_, i) => foot - body * [[0.58], [0.46, 0.7], [0.38, 0.58, 0.74]][n - 2][i]);
  return (
    <g>
      <path d={`M${x - w * 0.22} ${foot} L${x - w * 0.36} ${base} H${x + w * 0.36} L${x + w * 0.22} ${foot} Z`} fill="#4b545f" />
      <path d={`M${l} ${foot} V${top + nose} C${l} ${top + nose * 0.45} ${x - w * 0.12} ${top + nose * 0.08} ${x} ${top} C${x + w * 0.12} ${top + nose * 0.08} ${r} ${top + nose * 0.45} ${r} ${top + nose} V${foot} Z`}
        fill={`url(#${id})`} stroke="#59636e" strokeWidth={Math.min(1, w * 0.12)} />
      {joints.map((y) => <rect key={y} x={l} y={y} width={w} height={Math.max(w * 0.34, 1.5)} fill="#2b323b" />)}
      <rect x={l} y={foot - Math.max(w * 0.3, 1.5)} width={w} height={Math.max(w * 0.3, 1.5)} fill="var(--lx-flame)" />
    </g>
  );
}

type Shape = { rocket: Rocket; k: number; x: number; base: number; id: string };

// For these the source gives the whole width with the side boosters. Core diameter in metres and booster height as a
// part of the rocket; without them the drawing would be one absurdly thick tube.
const SIDES: [RegExp, number, number][] = [
  [/^Falcon Heavy/, 3.66, 0.64], [/^Soyuz/, 2.95, 0.43], [/^Angara A5/, 2.9, 0.46], [/^Proton/, 4.1, 0.38],
];

export function RocketShape({ rocket, k, x, base, id }: Shape) {
  const h = rocket.length * k, wide = rocket.diameter;
  const side = SIDES.find(([name, core]) => name.test(rocket.name) && wide > core * 1.5);
  const d = side ? side[1] : wide, b = side ? (wide - d) / 2 : 0;
  return (
    <g>
      <defs>
        <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#aab4c0" /><stop offset=".28" stopColor="#ffffff" /><stop offset=".62" stopColor="#dfe5eb" /><stop offset="1" stopColor="#7d8894" />
        </linearGradient>
      </defs>
      {side && [-1, 1].map((s) => <Core key={s} h={h * side[2]} d={b} stages={1} k={k} x={x + s * ((d + b) / 2) * k} base={base} id={id} />)}
      <Core h={h} d={d} stages={side ? Math.min(rocket.stages, 2) : rocket.stages} k={k} x={x} base={base} id={id} />
    </g>
  );
}

/** The big drawing with a metre scale next to the next launch. */
export default function RocketFigure({ rocket, flying = false }: { rocket: Rocket; flying?: boolean }) {
  const W = 360, H = 440, base = 400;
  const metres = Math.max(30, Math.ceil(rocket.length / 10) * 10 + 5);
  const k = (base - 24) / metres;
  const step = metres > 90 ? 20 : 10;
  const ticks = Array.from({ length: Math.floor(metres / step) + 1 }, (_, i) => i * step);
  const X = 200;
  return (
    <svg className={`rfig${flying ? ' rfig--fly' : ''}`} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" preserveAspectRatio="xMidYMax meet">
      {ticks.map((m) => (
        <g key={m} className="rfig__tick">
          <line x1={-900} x2={1260} y1={base - m * k} y2={base - m * k} className={m ? '' : 'is-ground'} />
          <text x={14} y={base - m * k - 6}>{m} m</text>
        </g>
      ))}
      {flying && <path className="rfig__flame" d={`M${X - rocket.diameter * k * 0.4} ${base} Q${X} ${base + 90} ${X + rocket.diameter * k * 0.4} ${base} Z`} />}
      {rocket.length > 0 && <RocketShape rocket={rocket} k={k} x={X} base={base} id="rfig-body" />}
      {rocket.length > 0 && (
        <g className="rfig__man" transform={`translate(${X + (rocket.diameter * k) / 2 + 22} ${base}) scale(${(1.8 * k) / 18})`}>
          <circle cx="0" cy="-15.6" r="2.4" /><path d="M-3 -12.4 h6 v6 h-1.4 V0 h-3.2 V-6.4 H-3 Z" />
        </g>
      )}
    </svg>
  );
}
