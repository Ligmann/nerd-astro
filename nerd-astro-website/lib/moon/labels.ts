// Labels over a globe: helpers shared by the Moon and the other moons.
/** Rectangles of the controls over the globe, relative to it: labels under them are hidden (they could not be tapped either). */
export function blocked(stage: HTMLElement | null, sel: string) {
  if (!stage) return () => false;
  const o = stage.getBoundingClientRect(), r = [...stage.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((q) => q.width).map((q) => [q.left - o.left - 4, q.top - o.top - 4, q.right - o.left + 4, q.bottom - o.top + 4]);
  return (x: number, y: number, w: number) => r.some(([a, b, c, d]) => x < c && x + w > a && y - 9 < d && y + 9 > b);
}
